import hmac
from fastapi import Header, HTTPException, status
from app.config.settings import Settings, settings

# Published in this repository, so anyone could use them to call the service. The API refuses the same values.
PUBLISHED_SECRETS = {"dev-internal-secret", "change-me-in-production"}
MIN_SECRET_LENGTH = 32


def internal_secret_problem(config: Settings) -> str | None:
    """Why AI_INTERNAL_SECRET is unsafe in production, or None. Development accepts any value."""
    if not config.production:
        return None
    secret = config.ai_internal_secret.strip()
    if not secret:
        return "AI_INTERNAL_SECRET is not set."
    if secret in PUBLISHED_SECRETS:
        return "AI_INTERNAL_SECRET is a published example value."
    if len(secret) < MIN_SECRET_LENGTH:
        return f"AI_INTERNAL_SECRET is shorter than {MIN_SECRET_LENGTH} characters."
    return None


async def verify_internal_secret(
    x_internal_secret: str | None = Header(default=None, alias="X-Internal-Secret"),
) -> None:
    if not x_internal_secret or not hmac.compare_digest(
        x_internal_secret, settings.ai_internal_secret
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing internal service authentication.",
        )
