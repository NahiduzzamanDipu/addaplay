from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app


@pytest.fixture
def test_settings(tmp_path: Path) -> Settings:
    db_path = tmp_path / "test_addaplay.db"
    return Settings(
        environment="test",
        database_url=f"sqlite+aiosqlite:///{db_path.as_posix()}",
        redis_url="",
        reconnect_grace_seconds=0.35,
        host_reconnect_grace_seconds=0.2,
        room_idle_ttl_seconds=5.0,
        countdown_seconds=0.05,
        enable_rate_limiting=False,
        frontend_dist_dir=str(tmp_path / "no_dist"),
    )


@pytest.fixture
def app(test_settings: Settings):
    return create_app(test_settings)


@pytest.fixture
def client(app):
    with TestClient(app) as test_client:
        yield test_client
