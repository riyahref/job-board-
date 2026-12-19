import hmac
from fastapi import Header, HTTPException, status
from app.config.settings import settings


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
