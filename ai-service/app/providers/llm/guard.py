"""Keeps requests to a provider within its limits and stops sending while it is failing.

One guard per process. Several processes or replicas each have their own, so their limits add up.
"""
import asyncio
import re
import time
from collections import deque
from datetime import datetime, timezone
from typing import Callable

from app.providers.llm.base import LLMError

# Failures that say the settings are wrong. Retrying would only use up the allowance.
CONFIGURATION_FAILURES = {"auth", "permission", "model_not_found"}


def parse_duration(value: str | None) -> float | None:
    """Groq writes reset times as '2m59.56s', '7.66s' or '28m48s'."""
    if not value:
        return None
    try:
        return float(value)
    except ValueError:
        pass
    parts = re.fullmatch(r"(?:(\d+(?:\.\d+)?)h)?(?:(\d+(?:\.\d+)?)m(?!s))?(?:(\d+(?:\.\d+)?)s)?(?:(\d+(?:\.\d+)?)ms)?", value.strip())
    if not parts or not any(parts.groups()):
        return None
    h, m, s, ms = (float(p) if p else 0.0 for p in parts.groups())
    return h * 3600 + m * 60 + s + ms / 1000


class RequestGuard:
    def __init__(
        self,
        *,
        max_concurrency: int,
        per_minute: int,
        per_day: int,
        failure_threshold: int,
        cooldown_seconds: float,
        configuration_cooldown_seconds: float = 600.0,
        clock: Callable[[], float] = time.monotonic,
        today: Callable[[], str] = lambda: datetime.now(timezone.utc).date().isoformat(),
        sleep: Callable[[float], object] = asyncio.sleep,
    ):
        self.max_concurrency = max_concurrency
        self.per_minute = per_minute
        self.per_day = per_day
        self.failure_threshold = failure_threshold
        self.cooldown_seconds = cooldown_seconds
        self.configuration_cooldown_seconds = configuration_cooldown_seconds
        self.clock, self.today, self.sleep = clock, today, sleep
        self._semaphores: dict[int, asyncio.Semaphore] = {}
        self._sent: deque[float] = deque()
        self._day, self._day_count = today(), 0
        self.blocked_until = 0.0
        self.block_reason: str | None = None
        self.consecutive_failures = 0
        self.usage = {"requests": 0, "succeeded": 0, "failed": 0, "prompt_tokens": 0, "completion_tokens": 0}

    # ── state ────────────────────────────────────────────────
    def _roll_day(self) -> None:
        if self.today() != self._day:
            self._day, self._day_count = self.today(), 0
            self.usage = dict.fromkeys(self.usage, 0)

    def check(self) -> None:
        """Raise at once when nothing may be sent, so callers do not wait for a request that cannot happen."""
        self._roll_day()
        wait = self.blocked_until - self.clock()
        if wait > 0:
            raise LLMError("cooling_down", "The language model is paused after recent failures or limits.", retry_after=wait)
        if self._day_count >= self.per_day:
            raise LLMError("daily_limit", "The daily allowance for language-model requests is used up.")

    def state(self) -> dict:
        self._roll_day()
        wait = max(0.0, self.blocked_until - self.clock())
        return {
            "state": "cooling_down" if wait else "available",
            "cooling_down_seconds": round(wait),
            "reason": self.block_reason if wait else None,
            "requests_today": self._day_count,
            "daily_allowance": self.per_day,
            "usage_today": dict(self.usage),
        }

    def _block(self, seconds: float, reason: str) -> None:
        until = self.clock() + seconds
        if until > self.blocked_until:
            self.blocked_until, self.block_reason = until, reason

    # ── sending ──────────────────────────────────────────────
    def _semaphore(self) -> asyncio.Semaphore:
        loop = id(asyncio.get_running_loop())
        if loop not in self._semaphores:
            self._semaphores[loop] = asyncio.Semaphore(self.max_concurrency)
        return self._semaphores[loop]

    async def acquire(self, deadline: float) -> asyncio.Semaphore:
        """Wait for a free slot and the per-minute window, but never past `deadline`."""
        semaphore = self._semaphore()
        try:
            await asyncio.wait_for(semaphore.acquire(), timeout=max(0.0, deadline - self.clock()))
        except asyncio.TimeoutError as exc:
            raise LLMError("busy", "Other language-model requests are still running.", retryable=False) from exc
        try:
            self.check()
            while True:
                now = self.clock()
                while self._sent and now - self._sent[0] >= 60:
                    self._sent.popleft()
                if len(self._sent) < self.per_minute:
                    break
                wait = 60 - (now - self._sent[0])
                if now + wait > deadline:
                    raise LLMError("minute_limit", "Too many language-model requests this minute.", retry_after=wait)
                await self.sleep(wait)
            self._sent.append(self.clock())
            self._day_count += 1
            self.usage["requests"] += 1
            return semaphore
        except BaseException:
            semaphore.release()
            raise

    def note_headers(self, headers) -> None:
        """Pause before the provider refuses: Groq's request headers count per day, token headers per minute."""
        def number(name: str) -> float | None:
            try:
                return float(headers.get(name))
            except (TypeError, ValueError):
                return None

        if number("x-ratelimit-remaining-requests") == 0:
            self._block(parse_duration(headers.get("x-ratelimit-reset-requests")) or 3600, "provider_daily_limit")
        if number("x-ratelimit-remaining-tokens") == 0:
            self._block(parse_duration(headers.get("x-ratelimit-reset-tokens")) or 60, "provider_minute_limit")

    def succeeded(self, usage: dict | None) -> None:
        self.consecutive_failures = 0
        self.usage["succeeded"] += 1
        for key in ("prompt_tokens", "completion_tokens"):
            value = (usage or {}).get(key)
            if isinstance(value, int):
                self.usage[key] += value

    def failed(self, error: LLMError) -> None:
        self.usage["failed"] += 1
        if error.code in CONFIGURATION_FAILURES:
            self._block(self.configuration_cooldown_seconds, error.code)
            return
        if error.code == "rate_limited":
            self._block(error.retry_after or self.cooldown_seconds, "rate_limited")
        if error.code in {"rate_limited", "provider_error", "timeout", "network"}:
            self.consecutive_failures += 1
            if self.consecutive_failures >= self.failure_threshold:
                self._block(self.cooldown_seconds, "repeated_failures")
                self.consecutive_failures = 0
