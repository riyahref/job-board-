"""AI_INTERNAL_SECRET must be real in production; development keeps the published default."""
import pytest
from fastapi.testclient import TestClient

from app.config.settings import Settings, settings
from app.main import app
from app.security.authentication import internal_secret_problem

VALID = "k" * 44  # The length of a value Render generates.


def config(**values) -> Settings:
    # No .env file and no RENDER from the machine running the tests.
    return Settings(_env_file=None, **{"render": False, **values})


@pytest.mark.parametrize(
    "secret, problem",
    [
        ("", "not set"),
        ("   ", "not set"),
        ("dev-internal-secret", "published example"),
        ("change-me-in-production", "published example"),
        ("short-but-private", "shorter than 32"),
    ],
)
def test_production_refuses_unsafe_secrets(secret, problem):
    assert problem in internal_secret_problem(config(ai_env="production", ai_internal_secret=secret))


def test_production_accepts_a_long_private_secret():
    assert internal_secret_problem(config(ai_env="production", ai_internal_secret=VALID)) is None


def test_render_counts_as_production():
    unsafe = config(render=True, ai_internal_secret="dev-internal-secret")
    assert unsafe.production
    assert "published example" in internal_secret_problem(unsafe)
    assert internal_secret_problem(config(render=True, ai_internal_secret=VALID)) is None


def test_render_flag_is_read_from_the_environment(monkeypatch):
    monkeypatch.setenv("RENDER", "true")
    assert Settings(_env_file=None).production


def test_development_keeps_the_default_secret():
    local = config()
    assert not local.production
    assert local.ai_internal_secret == "dev-internal-secret"
    assert internal_secret_problem(local) is None


@pytest.mark.parametrize("secret", ["", "dev-internal-secret"])
def test_startup_fails_in_production_with_an_unsafe_secret(monkeypatch, secret):
    monkeypatch.setattr(settings, "ai_env", "production")
    monkeypatch.setattr(settings, "ai_internal_secret", secret)
    with pytest.raises(RuntimeError, match="AI_INTERNAL_SECRET"):
        with TestClient(app):
            pass


def test_startup_succeeds_in_production_with_a_valid_secret(monkeypatch):
    monkeypatch.setattr(settings, "ai_env", "production")
    monkeypatch.setattr(settings, "ai_internal_secret", VALID)
    with TestClient(app) as client:
        assert client.get("/health").status_code == 200
        assert client.get("/api/v1/gap/roles").status_code == 401
        assert client.get("/api/v1/gap/roles", headers={"X-Internal-Secret": VALID}).status_code == 200
