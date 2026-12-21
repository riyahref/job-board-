from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    ai_service_port: int = 8000
    # The default is published, so it is accepted only outside production.
    ai_internal_secret: str = "dev-internal-secret"
    # "production" turns on the startup checks. Render sets RENDER=true on every service, which counts too.
    ai_env: str = "development"
    render: bool = False
    ai_max_file_bytes: int = 5 * 1024 * 1024
    ai_request_timeout_seconds: int = 15

    # Language model. `deterministic` uses none and needs no key.
    llm_provider: str = "deterministic"
    llm_api_key: str = Field(default="", repr=False)
    llm_model: str = "openai/gpt-oss-120b"
    llm_timeout_seconds: float = Field(default=8.0, gt=0, le=60)
    llm_max_retries: int = Field(default=2, ge=0, le=5)
    llm_max_concurrency: int = Field(default=1, ge=1, le=8)
    llm_max_output_tokens: int = Field(default=2048, ge=256, le=16384)
    # The API waits 15 s for the AI service, so one task must finish, retries included, well before that.
    llm_total_budget_seconds: float = Field(default=10.0, gt=0, le=60)
    # Below Groq's free plan for openai/gpt-oss-120b (10 per minute, 100 per day), per process.
    llm_max_requests_per_minute: int = Field(default=8, ge=1, le=1000)
    llm_max_requests_per_day: int = Field(default=80, ge=1, le=1_000_000)
    llm_failure_threshold: int = Field(default=3, ge=1, le=20)
    llm_cooldown_seconds: float = Field(default=60.0, ge=1, le=3600)
    # Both must be true, and the request must carry the user's consent, before candidate data leaves the service.
    llm_allow_candidate_data: bool = False
    llm_zero_data_retention_confirmed: bool = False

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    @property
    def production(self) -> bool:
        return self.ai_env.strip().lower() == "production" or self.render


settings = Settings()
