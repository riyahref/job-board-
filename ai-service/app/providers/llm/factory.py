"""Chooses the provider from LLM_PROVIDER. Nothing switches providers on its own."""
from app.config.settings import Settings, settings as default_settings
from app.providers.llm.base import LLMConfigurationError, LLMProvider
from app.providers.llm.deterministic import DeterministicProvider
from app.providers.llm.groq import GroqProvider
from app.providers.llm.guard import RequestGuard

SUPPORTED = ("deterministic", "groq")
_provider: LLMProvider | None = None


def build_provider(config: Settings, **overrides) -> LLMProvider:
    name = config.llm_provider.strip().lower()
    if name == "deterministic":
        return DeterministicProvider()
    if name == "groq":
        guard = overrides.pop("guard", None) or RequestGuard(
            max_concurrency=config.llm_max_concurrency,
            per_minute=config.llm_max_requests_per_minute,
            per_day=config.llm_max_requests_per_day,
            failure_threshold=config.llm_failure_threshold,
            cooldown_seconds=config.llm_cooldown_seconds,
        )
        return GroqProvider(
            api_key=config.llm_api_key,
            model=config.llm_model,
            timeout_seconds=config.llm_timeout_seconds,
            max_retries=config.llm_max_retries,
            max_output_tokens=config.llm_max_output_tokens,
            budget_seconds=config.llm_total_budget_seconds,
            guard=guard,
            **overrides,
        )
    raise LLMConfigurationError(f"Unknown LLM_PROVIDER. Use one of: {', '.join(SUPPORTED)}.")


def get_provider() -> LLMProvider:
    global _provider
    if _provider is None:
        _provider = build_provider(default_settings)
    return _provider


def set_provider(provider: LLMProvider | None) -> None:
    """For tests. `None` makes the next call build it from the settings again."""
    global _provider
    _provider = provider
