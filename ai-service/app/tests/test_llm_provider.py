"""The Groq adapter, the provider factory and the request guard. No request leaves this machine."""
import asyncio
import json
import logging

import httpx
import pytest
from pydantic import ValidationError

from app.config.settings import Settings
from app.providers.llm.base import LLMConfigurationError, LLMError
from app.providers.llm.deterministic import DeterministicProvider
from app.providers.llm.factory import build_provider
from app.providers.llm.groq import ENDPOINT, GroqProvider
from app.providers.llm.guard import RequestGuard, parse_duration
from app.providers.llm.schema import SchemaError, check_strict

KEY = "gsk_test_key_that_must_never_appear_anywhere"
SCHEMA = {
    "type": "object",
    "additionalProperties": False,
    "required": ["skills"],
    "properties": {"skills": {"type": "array", "items": {"type": "string"}}},
}
PROMPT = "<job_posting>Python developer, private prompt text</job_posting>"


class Clock:
    """Time that moves only when the code sleeps."""

    def __init__(self):
        self.now = 1000.0
        self.slept: list[float] = []

    def __call__(self) -> float:
        return self.now

    async def sleep(self, seconds: float) -> None:
        self.slept.append(seconds)
        self.now += seconds


def reply(content=None, *, status=200, finish="stop", headers=None, refusal=None, extra_message=None, raw=None):
    if raw is not None:
        return httpx.Response(status, content=raw, headers=headers)
    if status != 200:
        return httpx.Response(status, json={"error": {"message": content or "error", "type": "x"}}, headers=headers)
    message = {"role": "assistant", "content": content, **(extra_message or {})}
    if refusal:
        message["refusal"] = refusal
    body = {
        "model": "openai/gpt-oss-120b",
        "choices": [{"index": 0, "finish_reason": finish, "message": message}],
        "usage": {"prompt_tokens": 50, "completion_tokens": 20, "total_tokens": 70},
    }
    return httpx.Response(200, json=body, headers=headers)


def make(responses, *, retries=2, budget=10.0, per_minute=8, per_day=80, threshold=3, clock=None):
    """A provider whose transport answers with `responses` in order and records each request."""
    clock = clock or Clock()
    sent: list[httpx.Request] = []
    queue = list(responses)

    def handler(request: httpx.Request) -> httpx.Response:
        sent.append(request)
        item = queue.pop(0)
        if isinstance(item, Exception):
            raise item
        return item

    guard = RequestGuard(
        max_concurrency=1, per_minute=per_minute, per_day=per_day, failure_threshold=threshold,
        cooldown_seconds=60, clock=clock, sleep=clock.sleep,
    )
    provider = GroqProvider(
        api_key=KEY, model="openai/gpt-oss-120b", timeout_seconds=8, max_retries=retries, max_output_tokens=1024,
        budget_seconds=budget, guard=guard, transport=httpx.MockTransport(handler), sleep=clock.sleep,
        jitter=lambda: 1.0, clock=clock,
    )
    return provider, sent, clock


def run(provider):
    return asyncio.run(provider.generate_structured_output(PROMPT, SCHEMA, instructions="Read the posting."))


def failure(provider) -> LLMError:
    with pytest.raises(LLMError) as caught:
        run(provider)
    return caught.value


# ── success ──────────────────────────────────────────────────
def test_valid_answer_is_returned_and_the_request_is_strict():
    provider, sent, _ = make([reply(json.dumps({"skills": ["Python"]}), extra_message={"reasoning": "secret thoughts"})])
    assert run(provider) == {"skills": ["Python"]}
    request = sent[0]
    body = json.loads(request.content)
    assert str(request.url) == ENDPOINT
    assert request.headers["Authorization"] == f"Bearer {KEY}"
    assert body["model"] == "openai/gpt-oss-120b"
    assert body["response_format"]["json_schema"]["strict"] is True
    assert body["response_format"]["json_schema"]["schema"] == SCHEMA
    assert body["include_reasoning"] is False
    # Instructions and the untrusted document are separate messages.
    assert [m["role"] for m in body["messages"]] == ["system", "user"]
    assert body["messages"][1]["content"] == PROMPT
    assert provider.guard.usage["prompt_tokens"] == 50
    # A silent address fails fast, so a retry fits in the budget; the answer itself may take longer.
    timeout = request.extensions["timeout"]
    assert timeout["connect"] == 3.0 and timeout["read"] == 8


# ── errors that are not retried ──────────────────────────────
@pytest.mark.parametrize(
    "response, code",
    [
        (reply("Invalid API Key", status=401), "auth"),
        (reply("forbidden", status=403), "permission"),
        (reply("not found", status=404), "model_not_found"),
        (reply("The model `gpt-9` does not exist or you do not have access to it.", status=400), "model_not_found"),
        (reply("bad parameter", status=400), "bad_request"),
        (reply("not json at all"), "invalid_output"),
        (reply(json.dumps({"skills": "Python"})), "invalid_output"),  # Wrong type.
        (reply(json.dumps({})), "invalid_output"),  # Missing field.
        (reply(json.dumps({"skills": [], "note": "x"})), "invalid_output"),  # Unexpected field.
        (reply(""), "invalid_output"),
        (reply(raw=b"<html>gateway</html>"), "invalid_output"),
        (reply(json.dumps({"skills": ["Py"]}), finish="length"), "truncated"),
        (reply(None, refusal="I can't help with that."), "refused"),
        (reply(json.dumps({"skills": []}), finish="content_filter"), "incomplete"),
    ],
)
def test_errors_without_retry(response, code):
    provider, sent, _ = make([response])
    error = failure(provider)
    assert error.code == code
    assert len(sent) == 1


def test_wrong_key_or_model_pauses_further_requests():
    provider, sent, _ = make([reply("Invalid API Key", status=401)])
    assert failure(provider).code == "auth"
    assert failure(provider).code == "cooling_down"  # Not sent again.
    assert len(sent) == 1


# ── retries ──────────────────────────────────────────────────
def test_rate_limit_waits_for_retry_after_then_succeeds():
    ok = reply(json.dumps({"skills": []}))
    provider, sent, clock = make([reply("slow down", status=429, headers={"retry-after": "2"}), ok])
    assert run(provider) == {"skills": []}
    assert len(sent) == 2
    assert clock.slept and clock.slept[0] >= 2


def test_retries_are_bounded():
    provider, sent, _ = make([reply("x", status=503)] * 10, retries=2, threshold=10)
    error = failure(provider)
    assert error.code == "provider_error"
    assert len(sent) == 3  # One try and two retries.


def test_backoff_grows_exponentially():
    provider, _, clock = make([reply("x", status=500)] * 3 + [reply(json.dumps({"skills": []}))], retries=3, threshold=10)
    run(provider)
    assert clock.slept == [0.5, 1.0, 2.0]


def test_retry_after_longer_than_the_budget_is_not_waited_for():
    provider, sent, clock = make([reply("x", status=429, headers={"retry-after": "30"})], budget=10)
    assert failure(provider).code == "rate_limited"
    assert len(sent) == 1 and clock.slept == []
    assert failure(provider).code == "cooling_down"  # Respected for later requests too.


@pytest.mark.parametrize("exc, code", [(httpx.ReadTimeout("slow"), "timeout"), (httpx.ConnectError("down"), "network")])
def test_timeouts_and_network_errors_are_retried_then_reported(exc, code):
    provider, sent, _ = make([exc, exc, exc], retries=2, threshold=10)
    assert failure(provider).code == code
    assert len(sent) == 3


# ── free-tier protection ─────────────────────────────────────
def test_repeated_failures_open_the_circuit():
    provider, sent, clock = make([reply("x", status=500)] * 3, retries=0, threshold=3)
    for _ in range(3):
        assert failure(provider).code == "provider_error"
    assert failure(provider).code == "cooling_down"
    assert len(sent) == 3
    clock.now += 61
    provider.guard.check()  # After the cooldown, requests may go out again.


def test_daily_allowance_is_never_exceeded():
    ok = json.dumps({"skills": []})
    provider, sent, _ = make([reply(ok), reply(ok), reply(ok)], per_day=2)
    run(provider), run(provider)
    assert failure(provider).code == "daily_limit"
    assert len(sent) == 2


def test_per_minute_limit_does_not_wait_past_the_budget():
    ok = json.dumps({"skills": []})
    provider, sent, _ = make([reply(ok), reply(ok)], per_minute=1, budget=10)
    run(provider)
    assert failure(provider).code == "minute_limit"
    assert len(sent) == 1


def test_provider_headers_pause_before_a_refusal():
    exhausted = {"x-ratelimit-remaining-requests": "0", "x-ratelimit-reset-requests": "28m48s"}
    provider, sent, _ = make([reply(json.dumps({"skills": []}), headers=exhausted)])
    run(provider)
    error = failure(provider)
    assert error.code == "cooling_down" and error.retry_after == pytest.approx(1728, abs=1)
    assert len(sent) == 1


@pytest.mark.parametrize("text, seconds", [("2m59.56s", 179.56), ("7.66s", 7.66), ("28m48s", 1728), ("1h2m", 3720), ("5", 5), ("x", None)])
def test_reset_durations(text, seconds):
    assert parse_duration(text) == (pytest.approx(seconds) if seconds is not None else None)


# ── secrets ──────────────────────────────────────────────────
def test_key_and_prompt_never_reach_errors_or_logs(caplog):
    caplog.set_level(logging.INFO)
    for response in (reply("Invalid API Key", status=401), reply("x", status=500), reply("not json")):
        provider, _, _ = make([response], retries=0)
        error = failure(provider)
        text = f"{error} {error!r} {error.code} {provider!r} {provider.describe()}"
        assert KEY not in text and "private prompt" not in text
    provider, _, _ = make([reply(json.dumps({"skills": ["Python"]}))])
    run(provider)
    assert "outcome=ok" in caplog.text
    assert KEY not in caplog.text and "private prompt" not in caplog.text and "Python" not in caplog.text


# ── factory and settings ─────────────────────────────────────
def test_deterministic_needs_no_key():
    provider = build_provider(Settings(llm_provider="deterministic", llm_api_key=""))
    assert isinstance(provider, DeterministicProvider) and provider.live is False
    with pytest.raises(LLMError) as caught:
        asyncio.run(provider.generate_structured_output("x", SCHEMA))
    assert caught.value.code == "disabled"


def test_groq_is_selected_explicitly_and_checks_its_settings():
    provider = build_provider(Settings(llm_provider="Groq", llm_api_key=KEY, llm_model="openai/gpt-oss-120b"))
    assert isinstance(provider, GroqProvider) and provider.live and provider.model == "openai/gpt-oss-120b"
    assert KEY not in repr(provider) and KEY not in str(provider.describe())
    with pytest.raises(LLMConfigurationError, match="LLM_API_KEY"):
        build_provider(Settings(llm_provider="groq", llm_api_key=" "))
    with pytest.raises(LLMConfigurationError, match="LLM_MODEL"):
        build_provider(Settings(llm_provider="groq", llm_api_key=KEY, llm_model=""))
    with pytest.raises(LLMConfigurationError, match="Unknown LLM_PROVIDER"):
        build_provider(Settings(llm_provider="openai", llm_api_key=KEY))


@pytest.mark.parametrize("field, value", [("llm_max_retries", 99), ("llm_max_concurrency", 0), ("llm_timeout_seconds", 0)])
def test_unsafe_settings_are_refused(field, value):
    with pytest.raises(ValidationError):
        Settings(**{field: value})


def test_only_strict_schemas_are_sent():
    with pytest.raises(SchemaError):
        check_strict({"type": "object", "properties": {"a": {"type": "string"}}, "required": []})
    provider, sent, _ = make([])
    with pytest.raises(SchemaError):
        asyncio.run(provider.generate_structured_output("x", {"type": "object", "properties": {}}))
    assert sent == []
