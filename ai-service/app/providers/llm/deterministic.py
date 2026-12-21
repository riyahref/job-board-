from typing import Any

from app.providers.llm.base import LLMError, LLMProvider


class DeterministicProvider(LLMProvider):
    """No language model. Every analysis comes from the rule-based parsers and the matching engine.

    Asking it to generate is a programming error: callers check `live` first.
    """

    name = "deterministic"
    live = False
    model = None

    async def generate_structured_output(self, prompt: str, response_schema: dict[str, Any], **_: Any) -> dict[str, Any]:
        raise LLMError("disabled", "No language model is configured (LLM_PROVIDER=deterministic).")
