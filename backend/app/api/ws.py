from __future__ import annotations

import asyncio
import json
from urllib.parse import urlparse

from fastapi import APIRouter, Query, WebSocket, WebSocketDisconnect
from pydantic import ValidationError

from app.games.base import GameError
from app.schemas.rooms import WSClientEnvelope
from app.services.rate_limiter import SocketRateLimiter
from app.services.room_manager import RoomManager, utcnow_iso

router = APIRouter(tags=["websocket"])


def _is_origin_allowed(websocket: WebSocket) -> bool:
    """Prevent Cross-Site WebSocket Hijacking (CSWSH) via strict Origin validation."""
    origin = websocket.headers.get("origin")
    if not origin:
        # Non-browser clients / same-origin test clients omit Origin
        return True
    parsed_origin = urlparse(origin)
    if parsed_origin.scheme not in ("http", "https") or not parsed_origin.netloc:
        return False

    host_header = (websocket.headers.get("host") or "").strip().lower()
    if host_header and parsed_origin.netloc.lower() == host_header:
        return True

    allowed_origins: list[str] = websocket.app.state.settings.cors_origins
    normalized_origin = f"{parsed_origin.scheme}://{parsed_origin.netloc}".lower()
    return normalized_origin in {o.rstrip("/").lower() for o in allowed_origins}


@router.websocket("/ws/rooms/{room_code}")
async def room_websocket(
    websocket: WebSocket,
    room_code: str,
    token: str | None = Query(default=None),
) -> None:
    if not _is_origin_allowed(websocket):
        await websocket.close(code=1008, reason="ORIGIN_NOT_ALLOWED")
        return

    manager: RoomManager = websocket.app.state.room_manager
    max_bytes: int = websocket.app.state.settings.max_ws_payload_bytes
    limiter = SocketRateLimiter()

    already_accepted = False
    auth_token = token

    # Preferred secure flow: client connects without token in URL and sends {"type": "auth", "payload": {"token": "..."}}
    if not auth_token:
        await websocket.accept()
        already_accepted = True
        try:
            raw_auth = await asyncio.wait_for(websocket.receive_text(), timeout=5.0)
            if len(raw_auth.encode("utf-8")) > max_bytes:
                await websocket.close(code=1009, reason="PAYLOAD_TOO_LARGE")
                return
            auth_envelope = WSClientEnvelope.model_validate(json.loads(raw_auth))
            if auth_envelope.type == "auth" and isinstance(auth_envelope.payload.get("token"), str):
                auth_token = auth_envelope.payload["token"]
        except (asyncio.TimeoutError, json.JSONDecodeError, ValidationError, WebSocketDisconnect):
            await websocket.send_json(
                {
                    "type": "error",
                    "timestamp": utcnow_iso(),
                    "payload": {
                        "code": "UNAUTHORIZED",
                        "message_en": "Missing or invalid room authentication handshake.",
                        "message_bn": "রুম অথেনটিকেশন সঠিক নয়।",
                    },
                }
            )
            await websocket.close(code=4001, reason="UNAUTHORIZED")
            return

    try:
        room, player_id = await manager.connect_socket(
            room_code, auth_token, websocket, already_accepted=already_accepted
        )
    except GameError as exc:
        if not already_accepted:
            await websocket.accept()
        await websocket.send_json(
            {
                "type": "error",
                "timestamp": utcnow_iso(),
                "payload": {
                    "code": exc.code,
                    "message_en": exc.message_en,
                    "message_bn": exc.message_bn,
                },
            }
        )
        await websocket.close(code=4001, reason=exc.code)
        return

    try:
        while True:
            raw_text = await websocket.receive_text()
            if len(raw_text.encode("utf-8")) > max_bytes:
                await websocket.send_json(
                    {
                        "type": "error",
                        "timestamp": utcnow_iso(),
                        "payload": {
                            "code": "PAYLOAD_TOO_LARGE",
                            "message_en": "Message payload exceeds limit.",
                            "message_bn": "মেসেজটি অনেক বড়।",
                        },
                    }
                )
                continue

            if not limiter.allow_message():
                await websocket.send_json(
                    {
                        "type": "error",
                        "timestamp": utcnow_iso(),
                        "payload": {
                            "code": "RATE_LIMITED",
                            "message_en": "Slow down! Too many actions at once.",
                            "message_bn": "একটু ধীরে! একসাথে অনেকবার চাপ দিচ্ছেন।",
                        },
                    }
                )
                continue

            try:
                raw_json = json.loads(raw_text)
                envelope = WSClientEnvelope.model_validate(raw_json)
            except (json.JSONDecodeError, ValidationError):
                await websocket.send_json(
                    {
                        "type": "error",
                        "timestamp": utcnow_iso(),
                        "payload": {
                            "code": "MALFORMED_MESSAGE",
                            "message_en": "Invalid message format.",
                            "message_bn": "মেসেজ ফরম্যাট সঠিক নয়।",
                        },
                    }
                )
                continue

            if envelope.type == "send_reaction" and not limiter.allow_reaction():
                continue

            try:
                await manager.handle_ws_message(
                    room=room,
                    player_id=player_id,
                    msg_type=envelope.type,
                    payload=envelope.payload,
                    request_id=envelope.request_id,
                )
            except GameError as exc:
                await websocket.send_json(
                    {
                        "type": "error",
                        "timestamp": utcnow_iso(),
                        "payload": {
                            "request_id": envelope.request_id,
                            "code": exc.code,
                            "message_en": exc.message_en,
                            "message_bn": exc.message_bn,
                        },
                    }
                )
    except (WebSocketDisconnect, asyncio.CancelledError):
        pass
    except Exception:
        pass
    finally:
        asyncio.create_task(manager.disconnect_socket(room, player_id, websocket))
