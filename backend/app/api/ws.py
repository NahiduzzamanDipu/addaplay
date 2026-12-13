from __future__ import annotations

import asyncio
import json

from fastapi import APIRouter, Query, WebSocket, WebSocketDisconnect
from pydantic import ValidationError

from app.games.base import GameError
from app.schemas.rooms import WSClientEnvelope
from app.services.rate_limiter import SocketRateLimiter
from app.services.room_manager import RoomManager, utcnow_iso

router = APIRouter(tags=["websocket"])


@router.websocket("/ws/rooms/{room_code}")
async def room_websocket(
    websocket: WebSocket,
    room_code: str,
    token: str | None = Query(default=None),
) -> None:
    manager: RoomManager = websocket.app.state.room_manager
    max_bytes: int = websocket.app.state.settings.max_ws_payload_bytes
    limiter = SocketRateLimiter()

    try:
        room, player_id = await manager.connect_socket(room_code, token, websocket)
    except GameError as exc:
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
