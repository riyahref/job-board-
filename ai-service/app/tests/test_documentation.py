"""The public AI service serves no API documentation in production; development keeps it."""
import importlib.util
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

import app.main
from app.config.settings import Settings, settings
from app.main import documentation_urls

VALID = "k" * 44  # The length of a value Render generates.
DOC_PATHS = ["/docs", "/redoc", "/openapi.json"]


def config(**values) -> Settings:
    # No .env file and no RENDER from the machine running the tests.
    return Settings(_env_file=None, **{"render": False, **values})


def load_main(monkeypatch, **values):
    """A fresh copy of app/main.py, built under these settings. The shared app.main stays as it was."""
    for name, value in values.items():
        monkeypatch.setattr(settings, name, value)
    spec = importlib.util.spec_from_file_location("main_under_test", Path(app.main.__file__))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_production_turns_documentation_off():
    off = {"docs_url": None, "redoc_url": None, "openapi_url": None}
    assert documentation_urls(config(ai_env="production")) == off
    assert documentation_urls(config(render=True)) == off


def test_development_keeps_the_fastapi_defaults():
    assert documentation_urls(config()) == {}


@pytest.mark.parametrize("environment", [{"ai_env": "production"}, {"render": True}])
def test_production_serves_no_documentation(monkeypatch, environment):
    main = load_main(monkeypatch, ai_internal_secret=VALID, **environment)
    with TestClient(main.app) as client:
        for path in DOC_PATHS:
            assert client.get(path).status_code == 404, path
        # Everything else answers as before.
        assert client.get("/health").status_code == 200
        assert client.get("/ready").status_code == 200
        assert client.get("/api/v1/gap/roles").status_code == 401
        assert client.get("/api/v1/gap/roles", headers={"X-Internal-Secret": VALID}).status_code == 200
        assert client.post("/api/v1/gap/analyze", json={}).status_code == 401


def test_development_serves_documentation(monkeypatch):
    main = load_main(monkeypatch, ai_env="development", render=False)
    with TestClient(main.app) as client:
        for path in DOC_PATHS:
            assert client.get(path).status_code == 200, path
        assert "/api/v1/gap/roles" in client.get("/openapi.json").json()["paths"]
        assert client.get("/health").status_code == 200
