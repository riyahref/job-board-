from abc import ABC, abstractmethod
from typing import Any


class LLMError(Exception):
    """A request to a language model that gave no usable result.

    `code` is safe to show and store. The message never contains the key, the prompt or the provider's reply.
    """

    def __init__(self, code: str, message: str, *, retryable: bool = False, retry_after: float | None = None):
        super().__init__(message)
        self.code = code
        self.retryable = retryable
        self.retry_after = retry_after


class LLMConfigurationError(ValueError):
    """The provider settings cannot work. Raised when the service starts, not on the first request."""


class LLMProvider(ABC):
    """Abstract interface for LLM providers."""

    name: str = "unknown"
    live: bool = False  # True only when a real model answers.
    model: str | None = None

    @abstractmethod
    async def generate_structured_output(
        self,
        prompt: str,
        response_schema: dict[str, Any],
        *,
        instructions: str | None = None,
        schema_name: str = "result",
        correlation_id: str | None = None,
    ) -> dict[str, Any]:
        """Return a dictionary that matches `response_schema`, or raise `LLMError`.

        `instructions` go in a separate system message; `prompt` carries the untrusted document.
        """
        raise NotImplementedError

    def describe(self) -> dict[str, Any]:
        """For diagnostics. Never includes the key."""
        return {"provider": self.name, "live": self.live, "model": self.model}
