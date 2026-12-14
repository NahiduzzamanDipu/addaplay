from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from app.config import Settings
from app.main import create_app


def _make_prod_app(tmp_path: Path, enable_rate_limiting: bool = True):
    dist = tmp_path / "dist"
    dist.mkdir()
    (dist / "index.html").write_text("<html><body>AddaPlay</body></html>", encoding="utf-8")
    settings = Settings(
        environment="production",
        database_url=f"sqlite+aiosqlite:///{(tmp_path / 'sec.db').as_posix()}",
        allowed_origins="",
        enable_rate_limiting=enable_rate_limiting,
        frontend_dist_dir=str(dist),
    )
    return create_app(settings)


def test_security_headers_and_docs_disabled_in_production(tmp_path: Path):
    # Arrange
    app = _make_prod_app(tmp_path)

    with TestClient(app) as client:
        # Act
        health = client.get("/api/v1/health")
        docs = client.get("/docs")
        openapi = client.get("/openapi.json")

        # Assert — hardening headers
        assert health.status_code == 200
        assert health.headers["x-content-type-options"] == "nosniff"
        assert health.headers["x-frame-options"] == "DENY"
        assert health.headers["referrer-policy"] == "strict-origin-when-cross-origin"
        assert "camera=(self)" in health.headers["permissions-policy"]
        assert "frame-ancestors 'none'" in health.headers["content-security-policy"]
        assert "max-age=31536000" in health.headers["strict-transport-security"]
        assert health.headers["cache-control"] == "no-store"

        # Assert — API docs hidden in production
        assert docs.status_code == 404
        assert openapi.status_code == 404


def test_oversized_http_body_rejected_with_413(tmp_path: Path):
    # Arrange
    app = _make_prod_app(tmp_path, enable_rate_limiting=False)
    oversized = "A" * 140_000

    with TestClient(app) as client:
        # Act
        res = client.post(
            "/api/v1/rooms",
            content=oversized,
            headers={"Content-Type": "application/json"},
        )

        # Assert
        assert res.status_code == 413


def test_websocket_first_frame_auth_and_cswsh_origin_block(tmp_path: Path):
    # Arrange
    app = _make_prod_app(tmp_path, enable_rate_limiting=False)

    with TestClient(app) as client:
        created = client.post(
            "/api/v1/rooms",
            json={"nickname": "SecHost", "avatar_id": "tiger", "max_players": 4, "privacy": "private"},
        ).json()
        code = created["room_code"]

        # Act & Assert — foreign Origin rejected (CSWSH defense)
        with pytest.raises(WebSocketDisconnect):
            with client.websocket_connect(
                f"/ws/rooms/{code}",
                headers={"origin": "https://evil-attacker.example"},
            ):
                pass

        # Act & Assert — tokenless URL + valid first-frame auth handshake succeeds
        with client.websocket_connect(f"/ws/rooms/{code}") as ws:
            ws.send_json({"type": "auth", "payload": {"token": created["session_token"]}})
            sync = ws.receive_json()
            assert sync["type"] == "state_sync"
            assert sync["payload"]["you"]["nickname"] == "SecHost"

        # Act & Assert — bad token in first-frame auth returns error and closes
        with client.websocket_connect(f"/ws/rooms/{code}") as ws_bad:
            ws_bad.send_json({"type": "auth", "payload": {"token": "forged-token"}})
            err = ws_bad.receive_json()
            assert err["type"] == "error"
            assert err["payload"]["code"] == "INVALID_SESSION"


def test_ip_rate_limiting_blocks_room_creation_flood(tmp_path: Path):
    # Arrange
    app = _make_prod_app(tmp_path, enable_rate_limiting=True)

    with TestClient(app) as client:
        # Act — burst limit on create_room is 5
        statuses = [
            client.post(
                "/api/v1/rooms",
                json={"nickname": f"Host{i}", "avatar_id": "tiger", "max_players": 4, "privacy": "private"},
            ).status_code
            for i in range(7)
        ]

        # Assert — initial burst allowed, subsequent flood gets 429
        assert 201 in statuses
        assert 429 in statuses


def test_spa_path_traversal_does_not_leak_files(tmp_path: Path):
    # Arrange
    secret_sibling = tmp_path / "dist_secret"
    secret_sibling.mkdir()
    (secret_sibling / "leak.txt").write_text("TOP_SECRET_DATA", encoding="utf-8")
    app = _make_prod_app(tmp_path, enable_rate_limiting=False)

    with TestClient(app) as client:
        # Act
        res = client.get("/../dist_secret/leak.txt")

        # Assert — never leaks sibling directory content
        assert "TOP_SECRET_DATA" not in res.text
