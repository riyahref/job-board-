"""Recent answers, kept in memory, so asking the same thing again costs none of the small daily allowance."""
from collections import OrderedDict
from typing import Any

from app.providers.llm.base import LLMProvider


class AnswerCache:
    def __init__(self, size: int = 256):
        self._size = size
        self._answers: OrderedDict[tuple[str, str | None, str], dict[str, Any]] = OrderedDict()

    def clear(self) -> None:
        self._answers.clear()

    async def ask(self, provider: LLMProvider, prompt: str, schema: dict[str, Any], **options: Any) -> dict[str, Any]:
        """Failures are not kept. The model is part of the key, so a changed one is asked again."""
        key = (provider.name, provider.model, prompt)
        if key in self._answers:
            self._answers.move_to_end(key)
            return self._answers[key]
        answer = await provider.generate_structured_output(prompt, schema, **options)
        self._answers[key] = answer
        if len(self._answers) > self._size:
            self._answers.popitem(last=False)
        return answer
