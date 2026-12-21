"""Groq's OpenAI-compatible chat API with strict JSON Schema output.

Never logged or raised: the key, the prompt, the model's reply and its reasoning.
"""
import asyncio
import json
import random
import time
from typing import Any, Callable

import httpx

from app.config.logging import get_logger
from app.providers.llm.base import LLMConfigurationError, LLMError, LLMProvider
from app.providers.llm.guard import RequestGuard, parse_duration
from app.providers.llm.schema import SchemaError, check_strict, validate

ENDPOINT = "https://api.groq.com/openai/v1/chat/completions"
# Connecting is quick or not at all. An address that does not answer should cost little, so a retry, which may be
# given another address, still fits in the budget.
CONNECT_TIMEOUT_SECONDS = 3.0
logger = get_logger("hirelens-ai.llm")


def _error_text(response: httpx.Response) -> str:
    """The provider's own error message, lower-cased, only for classifying it. Never logged."""
    try:
        return str(response.json().get("error", {}).get("message", "")).lower()
    except (ValueError, AttributeError):
        return ""


def _classify(response: httpx.Response) -> LLMError:
    status, text = response.status_code, _error_text(response)
    model_problem = "model" in text and any(w in text for w in ("not exist", "not found", "decommission", "does not have access"))
    if status == 401:
        return LLMError("auth", "The language-model provider did not accept the API key.")
    if status == 403:
        return LLMError("permission", "The account may not use this model or feature.")
    if status == 404 or (status == 400 and model_problem):
        return LLMError("model_not_found", "The configured model is not available.")
    if status == 429:
        retry_after = parse_duration(response.headers.get("retry-after"))
        return LLMError("rate_limited", "The provider's rate limit was reached.", retryable=True, retry_after=retry_after)
    if status == 400 and "json" in text and ("validat" in text or "schema" in text):
        return LLMError("invalid_output", "The model's answer did not match the required format.")
    if status == 498 or status >= 500:
        return LLMError("provider_error", f"The provider failed ({status}).", retryable=True)
    return LLMError("bad_request", f"The provider rejected the request ({status}).")


class GroqProvider(LLMProvider):
    name = "groq"
    live = True

    def __init__(
        self,
        *,
        api_key: str,
        model: str,
        timeout_seconds: float,
        max_retries: int,
        max_output_tokens: int,
        budget_seconds: float,
        guard: RequestGuard,
        transport: httpx.AsyncBaseTransport | None = None,
        sleep: Callable[[float], Any] = asyncio.sleep,
        jitter: Callable[[], float] = random.random,
        clock: Callable[[], float] = time.monotonic,
    ):
        if not api_key.strip():
            raise LLMConfigurationError("LLM_PROVIDER=groq needs LLM_API_KEY.")
        if not model.strip():
            raise LLMConfigurationError("LLM_PROVIDER=groq needs LLM_MODEL.")
        self._key = api_key.strip()
        self.model = model.strip()
        self.timeout_seconds = timeout_seconds
        self.max_retries = max_retries
        self.max_output_tokens = max_output_tokens
        self.budget_seconds = budget_seconds
        self.guard = guard
        self._transport, self._sleep, self._jitter, self._clock = transport, sleep, jitter, clock

    def __repr__(self) -> str:  # Keeps the key out of tracebacks and debug output.
        return f"GroqProvider(model={self.model!r})"

    def describe(self) -> dict[str, Any]:
        return {**super().describe(), **self.guard.state()}

    def _body(self, prompt: str, schema: dict, instructions: str | None, name: str) -> dict:
        messages = ([{"role": "system", "content": instructions}] if instructions else []) + [
            {"role": "user", "content": prompt}
        ]
        return {
            "model": self.model,
            "messages": messages,
            "response_format": {"type": "json_schema", "json_schema": {"name": name, "strict": True, "schema": schema}},
            "max_completion_tokens": self.max_output_tokens,
            "temperature": 0,
            "reasoning_effort": "low",
            "include_reasoning": False,  # The reasoning is never used, so it is not sent back.
        }

    def _read(self, response: httpx.Response, schema: dict) -> tuple[dict, dict | None]:
        try:
            data = response.json()
            choice = data["choices"][0]
            message = choice.get("message") or {}
        except (ValueError, KeyError, IndexError, TypeError) as exc:
            raise LLMError("invalid_output", "The provider's reply was not in the expected form.") from exc
        usage = data.get("usage") if isinstance(data.get("usage"), dict) else None
        if message.get("refusal"):
            raise LLMError("refused", "The model declined to answer.")
        finish = choice.get("finish_reason")
        if finish == "length":
            raise LLMError("truncated", "The answer was cut off at the output limit.")
        if finish not in (None, "stop"):
            raise LLMError("incomplete", "The model did not finish its answer.")
        content = message.get("content")
        if not isinstance(content, str) or not content.strip():
            raise LLMError("invalid_output", "The model returned no answer.")
        try:
            result = json.loads(content)
            validate(result, schema)
        except (ValueError, SchemaError) as exc:
            raise LLMError("invalid_output", "The model's answer did not match the required format.") from exc
        return result, usage

    async def generate_structured_output(
        self,
        prompt: str,
        response_schema: dict[str, Any],
        *,
        instructions: str | None = None,
        schema_name: str = "result",
        correlation_id: str | None = None,
    ) -> dict[str, Any]:
        check_strict(response_schema)
        self.guard.check()
        started = self._clock()
        deadline = started + self.budget_seconds
        body = self._body(prompt, response_schema, instructions, schema_name)
        attempt, error = 0, None
        while True:
            attempt += 1
            semaphore = await self.guard.acquire(deadline)
            try:
                remaining = deadline - self._clock()
                if remaining <= 0.2:
                    raise LLMError("timeout", "No time was left for the request.", retryable=False)
                try:
                    limit = min(self.timeout_seconds, remaining)
                    timeout = httpx.Timeout(limit, connect=min(CONNECT_TIMEOUT_SECONDS, limit))
                    async with httpx.AsyncClient(transport=self._transport, timeout=timeout) as client:
                        response = await client.post(ENDPOINT, json=body, headers={"Authorization": f"Bearer {self._key}"})
                except httpx.TimeoutException as exc:
                    raise LLMError("timeout", "The provider did not answer in time.", retryable=True) from exc
                except httpx.HTTPError as exc:
                    raise LLMError("network", "The provider could not be reached.", retryable=True) from exc
                self.guard.note_headers(response.headers)
                if response.status_code != 200:
                    raise _classify(response)
                result, usage = self._read(response, response_schema)
                self.guard.succeeded(usage)
                self._log("ok", attempt, started, correlation_id, usage)
                return result
            except LLMError as exc:
                error = exc
                self.guard.failed(exc)
            finally:
                semaphore.release()

            # Exponential backoff with full jitter, never less than the provider asked for, never past the deadline.
            delay = max(min(4.0, 0.5 * 2 ** (attempt - 1)) * self._jitter(), error.retry_after or 0)
            if not error.retryable or attempt > self.max_retries or self._clock() + delay >= deadline:
                self._log(error.code, attempt, started, correlation_id, None)
                raise error
            await self._sleep(delay)

    def _log(self, outcome: str, attempts: int, started: float, correlation_id: str | None, usage: dict | None) -> None:
        extra = {"correlation_id": correlation_id} if correlation_id else {}
        tokens = f" tokens={usage.get('prompt_tokens')}/{usage.get('completion_tokens')}" if usage else ""
        logger.info(
            f"llm provider=groq model={self.model} outcome={outcome} attempts={attempts} "
            f"ms={round((self._clock() - started) * 1000)}{tokens}",
            extra=extra,
        )
