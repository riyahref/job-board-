from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    ai_service_port: int = 8000
    ai_internal_secret: str = "dev-internal-secret"
    ai_max_file_bytes: int = 5 * 1024 * 1024
    ai_request_timeout_seconds: int = 15
    llm_provider: str = "deterministic"
    llm_api_key: str = ""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


settings = Settings()
