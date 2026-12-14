from __future__ import annotations

from fastapi import APIRouter, Header, HTTPException, Request, status

from app.games.base import GameError
from app.schemas.rooms import CreateRoomRequest, JoinRoomRequest
from app.services.rate_limiter import enforce_ip_rate_limit
from app.services.room_manager import RoomManager

router = APIRouter(prefix="/api/v1/rooms", tags=["rooms"])


def _manager(request: Request) -> RoomManager:
    return request.app.state.room_manager


def _raise_http(exc: GameError) -> None:
    raise HTTPException(
        status_code=exc.status_code,
        detail={
            "code": exc.code,
            "message_en": exc.message_en,
            "message_bn": exc.message_bn,
        },
    )


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_room(payload: CreateRoomRequest, request: Request) -> dict:
    enforce_ip_rate_limit(request, scope="create_room", rate_per_min=10, burst=5)
    try:
        return await _manager(request).create_room(
            nickname=payload.nickname,
            avatar_id=payload.avatar_id,
            max_players=payload.max_players,
            privacy=payload.privacy,
            selected_game=payload.selected_game,
            game_settings=payload.game_settings,
        )
    except GameError as exc:
        _raise_http(exc)


@router.get("/public")
async def list_public_rooms(request: Request) -> dict:
    enforce_ip_rate_limit(request, scope="list_public", rate_per_min=60, burst=20)
    rooms = await _manager(request).list_public_rooms()
    return {"rooms": rooms, "total": len(rooms)}


@router.get("/{room_code}")
async def inspect_room(room_code: str, request: Request) -> dict:
    enforce_ip_rate_limit(request, scope="inspect_room", rate_per_min=60, burst=35)
    try:
        return await _manager(request).inspect_room(room_code)
    except GameError as exc:
        _raise_http(exc)


@router.post("/{room_code}/join")
async def join_room(room_code: str, payload: JoinRoomRequest, request: Request) -> dict:
    enforce_ip_rate_limit(request, scope="join_room", rate_per_min=60, burst=35)
    try:
        return await _manager(request).join_room(
            raw_code=room_code,
            nickname=payload.nickname,
            avatar_id=payload.avatar_id,
        )
    except GameError as exc:
        _raise_http(exc)


@router.get("/{room_code}/me")
async def get_room_session(
    room_code: str,
    request: Request,
    x_player_token: str | None = Header(default=None, alias="X-Player-Token"),
) -> dict:
    enforce_ip_rate_limit(request, scope="room_me", rate_per_min=90, burst=40)
    try:
        return await _manager(request).get_player_session_state(room_code, x_player_token)
    except GameError as exc:
        _raise_http(exc)
