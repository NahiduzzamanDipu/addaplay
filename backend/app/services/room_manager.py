from __future__ import annotations

import asyncio
import logging
import secrets
import time
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from typing import Any

from fastapi import WebSocket
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.config import Settings
from app.db.models import MatchHistory, MatchPlayerScore, RoomRecord
from app.games.base import BaseGameEngine, EngineTransition, GameError, RoomPlayer, TimerSpec
from app.games.registry import GAME_REGISTRY
from app.schemas.rooms import MAX_LUDO_PLAYERS, MAX_ROOM_PLAYERS, ROOM_CODE_RE, VALID_AVATAR_IDS, sanitize_avatar, sanitize_nickname
from app.services import pack_service
from app.services.presence_manager import PresenceManager, sanitize_client_id
from app.services.state_store import RoomStateStore

logger = logging.getLogger(__name__)

CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
ALLOWED_REACTIONS = {"😂", "🔥", "😱", "👑", "🕵️", "👏", "💀", "🎉", "❤️", "🤯"}


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def utcnow_iso() -> str:
    return utcnow().isoformat()


def _cancel_task_safely(task: asyncio.Task[Any] | None) -> None:
    if task is not None and not task.done() and task is not asyncio.current_task():
        task.cancel()


@dataclass
class ActiveTimer:
    phase: str
    timer_token: str
    duration_seconds: float
    ends_at_monotonic: float
    ends_at_utc: datetime
    paused: bool = False
    remaining_seconds: float = 0.0
    task: asyncio.Task[Any] | None = None

    def to_public_dict(self) -> dict[str, Any]:
        if self.paused:
            rem = max(0.0, self.remaining_seconds)
            ends_iso = None
        else:
            rem = max(0.0, self.ends_at_monotonic - time.monotonic())
            ends_iso = self.ends_at_utc.isoformat()
        return {
            "phase": self.phase,
            "ends_at": ends_iso,
            "remaining_seconds": round(rem, 1),
            "paused": self.paused,
        }


@dataclass
class ActiveRoom:
    code: str
    privacy: str
    max_players: int
    host_id: str
    status: str = "lobby"  # lobby | countdown | in_game | results | closed
    selected_game: str = "guess_the_spy"
    game_settings: dict[str, Any] = field(default_factory=dict)
    created_at: datetime = field(default_factory=utcnow)
    started_at: datetime | None = None
    last_activity: float = field(default_factory=time.monotonic)
    next_join_order: int = 0

    players: dict[str, RoomPlayer] = field(default_factory=dict)
    tokens: dict[str, str] = field(default_factory=dict)  # session_token -> player_id
    player_tokens: dict[str, str] = field(default_factory=dict)  # player_id -> session_token
    sockets: dict[str, WebSocket] = field(default_factory=dict)  # player_id -> WebSocket
    player_client_ids: dict[str, str] = field(default_factory=dict)  # player_id -> anonymous client_id

    game_state: dict[str, Any] | None = None
    last_results: dict[str, Any] | None = None
    recent_word_pair_ids: list[str] = field(default_factory=list)
    active_timer: ActiveTimer | None = None

    lock: asyncio.Lock = field(default_factory=asyncio.Lock)
    countdown_task: asyncio.Task[Any] | None = None
    reconnect_tasks: dict[str, asyncio.Task[Any]] = field(default_factory=dict)
    host_grace_task: asyncio.Task[Any] | None = None
    idle_task: asyncio.Task[Any] | None = None

    def to_room_summary(self) -> dict[str, Any]:
        return {
            "code": self.code,
            "privacy": self.privacy,
            "max_players": self.max_players,
            "player_count": len(self.players),
            "connected_count": sum(
                1 for p in self.players.values() if p.connection_status == "connected"
            ),
            "status": self.status,
            "host_id": self.host_id,
            "selected_game": self.selected_game,
            "game_settings": self.game_settings,
            "timer": self.active_timer.to_public_dict() if self.active_timer else None,
            "created_at": self.created_at.isoformat(),
        }

    def sorted_players(self) -> list[RoomPlayer]:
        return sorted(self.players.values(), key=lambda p: p.joined_order)

    def to_snapshot(self) -> dict[str, Any]:
        return {
            "code": self.code,
            "privacy": self.privacy,
            "max_players": self.max_players,
            "host_id": self.host_id,
            "status": self.status,
            "selected_game": self.selected_game,
            "game_settings": self.game_settings,
            "players": [p.to_public_dict() for p in self.sorted_players()],
            "game_state": self.game_state,
            "last_results": self.last_results,
            "recent_word_pair_ids": self.recent_word_pair_ids[-5:],
        }


class RoomManager:
    """Concurrency-safe coordinator for all live multiplayer rooms and WebSockets."""

    def __init__(
        self,
        settings: Settings,
        session_factory: async_sessionmaker[AsyncSession],
        state_store: RoomStateStore,
        presence_manager: PresenceManager | None = None,
    ) -> None:
        self.settings = settings
        self.session_factory = session_factory
        self.state_store = state_store
        self.presence_manager = presence_manager
        self._rooms: dict[str, ActiveRoom] = {}
        self._global_lock = asyncio.Lock()

    async def _sync_room_presence_locked(self, room: ActiveRoom) -> None:
        if self.presence_manager is None:
            return
        connected = {
            pid: room.player_client_ids.get(pid)
            for pid in room.sockets
            if pid in room.players
        }
        await self.presence_manager.sync_room_status(room.code, room.status, connected)

    def _generate_room_code(self) -> str:
        for _ in range(100):
            code = "".join(secrets.choice(CODE_ALPHABET) for _ in range(6))
            if code not in self._rooms:
                return code
        raise GameError(
            "ROOM_CAPACITY_REACHED",
            "Unable to allocate a new room code right now.",
            "এই মুহূর্তে নতুন রুম কোড তৈরি করা যাচ্ছে না।",
            status_code=503,
        )

    def _normalize_code(self, raw_code: str) -> str:
        code = raw_code.strip().upper()
        if not ROOM_CODE_RE.match(code):
            raise GameError(
                "INVALID_ROOM_CODE",
                "Room code must be exactly 6 letters or numbers (e.g. K7P9XZ).",
                "রুম কোড অবশ্যই ৬ অক্ষর বা সংখ্যার হতে হবে (যেমন: K7P9XZ)।",
                status_code=400,
            )
        return code

    def get_room_or_raise(self, raw_code: str) -> ActiveRoom:
        code = self._normalize_code(raw_code)
        room = self._rooms.get(code)
        if room is None or room.status == "closed":
            raise GameError(
                "ROOM_NOT_FOUND",
                f"Room {code} was not found or has already closed.",
                f"রুম {code} পাওয়া যায়নি অথবা বন্ধ হয়ে গেছে।",
                status_code=404,
            )
        return room

    def authenticate_token(self, raw_code: str, token: str | None) -> tuple[ActiveRoom, RoomPlayer]:
        room = self.get_room_or_raise(raw_code)
        if not token:
            raise GameError(
                "UNAUTHORIZED",
                "Missing room session token.",
                "রুম সেশন টোকেন পাওয়া যায়নি।",
                status_code=401,
            )
        player_id = room.tokens.get(token)
        if not player_id or player_id not in room.players:
            raise GameError(
                "INVALID_SESSION",
                "Your room session is invalid or expired. Please rejoin.",
                "আপনার রুম সেশন সঠিক নয় বা মেয়াদ শেষ হয়েছে। অনুগ্রহ করে আবার যোগ দিন।",
                status_code=401,
            )
        return room, room.players[player_id]

    def _pick_unique_avatar(
        self, used_avatars: list[str], requested: str | None = None
    ) -> str:
        sanitized = sanitize_avatar(requested)
        if sanitized is not None and sanitized not in used_avatars:
            return sanitized
        available = sorted(VALID_AVATAR_IDS - set(used_avatars))
        if available:
            return secrets.choice(available)
        if sanitized is not None:
            return sanitized
        # If room has >25 players, pick among the least-used avatars
        counts = {av: used_avatars.count(av) for av in VALID_AVATAR_IDS}
        min_count = min(counts.values())
        least_used = [av for av, cnt in counts.items() if cnt == min_count]
        return secrets.choice(least_used)

    async def create_room(
        self,
        nickname: str,
        avatar_id: str | None,
        max_players: int,
        privacy: str,
        selected_game: str | None = "guess_the_spy",
        game_settings: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        async with self._global_lock:
            if len(self._rooms) >= self.settings.max_rooms:
                raise GameError(
                    "SERVER_BUSY",
                    "Too many active rooms right now. Please try again shortly.",
                    "এই মুহূর্তে অনেক রুম চালু আছে। একটু পর আবার চেষ্টা করুন।",
                    status_code=503,
                )
            code = self._generate_room_code()

            game_id = selected_game or "guess_the_spy"
            engine = GAME_REGISTRY.get_engine(game_id)
            if engine is None:
                game_id = "guess_the_spy"
                engine = GAME_REGISTRY.get_engine(game_id)
            if game_id == "ludo" and max_players > MAX_LUDO_PLAYERS:
                raise GameError(
                    "INVALID_PLAYER_LIMIT",
                    f"Ludo rooms can have at most {MAX_LUDO_PLAYERS} players.",
                    f"লুডু রুমে সর্বোচ্চ {MAX_LUDO_PLAYERS} জন খেলতে পারবেন।",
                    status_code=422,
                )
            default_settings = engine.default_settings() if engine else {}
            if engine and isinstance(game_settings, dict):
                default_settings = engine.validate_settings(
                    {**default_settings, **game_settings}, 1
                )

            player_id = str(uuid.uuid4())
            token = secrets.token_urlsafe(32)
            assigned_avatar = self._pick_unique_avatar([], avatar_id)
            host = RoomPlayer(
                id=player_id,
                nickname=sanitize_nickname(nickname),
                avatar_id=assigned_avatar,
                is_host=True,
                ready=True,
                connection_status="connected",
                joined_order=0,
            )

            room = ActiveRoom(
                code=code,
                privacy=privacy,
                max_players=max_players,
                host_id=player_id,
                selected_game=game_id,
                game_settings=default_settings,
                next_join_order=1,
            )
            room.players[player_id] = host
            room.tokens[token] = player_id
            room.player_tokens[player_id] = token
            self._rooms[code] = room

        async with self.session_factory() as session:
            session.add(
                RoomRecord(
                    room_code=code,
                    privacy=privacy,
                    max_players=max_players,
                    status="lobby",
                    host_nickname=host.nickname,
                    selected_game=game_id,
                )
            )
            await session.commit()

        await self._persist_snapshot(room)
        return {
            "room_code": code,
            "player_id": player_id,
            "avatar_id": host.avatar_id,
            "session_token": token,
            "is_host": True,
            "room": room.to_room_summary(),
            "players": [p.to_public_dict() for p in room.sorted_players()],
        }

    async def inspect_room(self, raw_code: str) -> dict[str, Any]:
        room = self.get_room_or_raise(raw_code)
        async with room.lock:
            capacity = min(room.max_players, MAX_LUDO_PLAYERS) if room.selected_game == "ludo" else room.max_players
            room_summary = room.to_room_summary()
            room_summary["max_players"] = capacity
            return {
                "room": room_summary,
                "joinable": room.status == "lobby" and len(room.players) < capacity,
            }

    async def list_public_rooms(self) -> list[dict[str, Any]]:
        result: list[dict[str, Any]] = []
        for room in list(self._rooms.values()):
            capacity = min(room.max_players, MAX_LUDO_PLAYERS) if room.selected_game == "ludo" else room.max_players
            if (
                room.privacy == "public"
                and room.status == "lobby"
                and len(room.players) < capacity
            ):
                host = room.players.get(room.host_id)
                result.append(
                    {
                        "code": room.code,
                        "host_nickname": host.nickname if host else "Host",
                        "selected_game": room.selected_game,
                        "player_count": len(room.players),
                        "max_players": capacity,
                        "created_at": room.created_at.isoformat(),
                    }
                )
        return result

    async def join_room(self, raw_code: str, nickname: str, avatar_id: str | None = None) -> dict[str, Any]:
        room = self.get_room_or_raise(raw_code)
        clean_nick = sanitize_nickname(nickname)

        async with room.lock:
            if room.status == "closed":
                raise GameError(
                    "ROOM_NOT_FOUND",
                    f"Room {room.code} has closed.",
                    f"রুম {room.code} বন্ধ হয়ে গেছে।",
                    status_code=404,
                )
            if room.status not in ("lobby",):
                raise GameError(
                    "GAME_ALREADY_STARTED",
                    "This game has already started. Wait for the host to return to the lobby.",
                    "খেলা ইতোমধ্যেই শুরু হয়ে গেছে। হোস্ট লবিতে ফেরা পর্যন্ত অপেক্ষা করুন।",
                    status_code=409,
                )
            capacity = min(room.max_players, MAX_LUDO_PLAYERS) if room.selected_game == "ludo" else room.max_players
            if len(room.players) >= capacity:
                raise GameError(
                    "ROOM_FULL",
                    (
                        "This Ludo room is full. Maximum 6 players allowed."
                        if room.selected_game == "ludo" and capacity == MAX_LUDO_PLAYERS
                        else f"Room {room.code} is full ({capacity}/{capacity} players)."
                    ),
                    (
                        "এই লুডু রুমটি পূর্ণ। সর্বোচ্চ ৬ জন খেলতে পারবেন।"
                        if room.selected_game == "ludo" and capacity == MAX_LUDO_PLAYERS
                        else f"রুম {room.code} পূর্ণ হয়ে গেছে ({capacity}/{capacity} জন)।"
                    ),
                    status_code=409,
                )
            existing_lower = {p.nickname.strip().lower() for p in room.players.values()}
            if clean_nick.lower() in existing_lower:
                raise GameError(
                    "DUPLICATE_NICKNAME",
                    f"The nickname '{clean_nick}' is already taken in this room. Pick another!",
                    f"'{clean_nick}' নামটি এই রুমে ইতোমধ্যেই নেওয়া হয়েছে। অন্য একটি নাম দিন!",
                    status_code=409,
                )

            player_id = str(uuid.uuid4())
            token = secrets.token_urlsafe(32)
            used_avatars = [p.avatar_id for p in room.players.values()]
            assigned_avatar = self._pick_unique_avatar(used_avatars, avatar_id)
            player = RoomPlayer(
                id=player_id,
                nickname=clean_nick,
                avatar_id=assigned_avatar,
                is_host=False,
                ready=False,
                connection_status="connected",
                joined_order=room.next_join_order,
            )
            room.next_join_order += 1
            room.players[player_id] = player
            room.tokens[token] = player_id
            room.player_tokens[player_id] = token
            room.last_activity = time.monotonic()
            selected_engine = GAME_REGISTRY.get_engine(room.selected_game)
            if selected_engine is not None:
                room.game_settings = selected_engine.validate_settings(room.game_settings, len(room.players))

            if room.idle_task and not room.idle_task.done():
                room.idle_task.cancel()
                room.idle_task = None

            await self._broadcast_lobby_locked(room)
            await self._persist_snapshot(room)

            return {
                "room_code": room.code,
                "player_id": player_id,
                "avatar_id": player.avatar_id,
                "session_token": token,
                "is_host": False,
                "room": room.to_room_summary(),
                "players": [p.to_public_dict() for p in room.sorted_players()],
            }

    async def get_player_session_state(self, raw_code: str, token: str | None) -> dict[str, Any]:
        room, player = self.authenticate_token(raw_code, token)
        async with room.lock:
            return self._build_state_sync_payload_locked(room, player.id)

    async def connect_socket(
        self,
        raw_code: str,
        token: str | None,
        websocket: WebSocket,
        already_accepted: bool = False,
        client_id: str | None = None,
    ) -> tuple[ActiveRoom, str]:
        room, player = self.authenticate_token(raw_code, token)
        if not already_accepted:
            await websocket.accept()

        async with room.lock:
            player_id = player.id
            old_ws = room.sockets.get(player_id)
            if old_ws is not None and old_ws is not websocket:
                try:
                    await old_ws.close(code=4000, reason="Replaced by new connection")
                except Exception:
                    pass

            room.sockets[player_id] = websocket
            clean_client_id = sanitize_client_id(client_id)
            if clean_client_id:
                room.player_client_ids[player_id] = clean_client_id
            player.connection_status = "connected"
            room.last_activity = time.monotonic()

            if self.presence_manager is not None:
                await self.presence_manager.mark_player_in_room(
                    room.code,
                    player_id,
                    room.status,
                    room.player_client_ids.get(player_id),
                )

            # Cancel pending disconnect/host/idle grace timers
            _cancel_task_safely(room.reconnect_tasks.pop(player_id, None))
            if player_id == room.host_id:
                _cancel_task_safely(room.host_grace_task)
                room.host_grace_task = None
            _cancel_task_safely(room.idle_task)
            room.idle_task = None

            # Send full personalized state_sync to connecting player
            await self._send_safe(
                websocket,
                {
                    "type": "state_sync",
                    "timestamp": utcnow_iso(),
                    "payload": self._build_state_sync_payload_locked(room, player_id),
                },
            )
            # Notify others about connection status & roster
            await self._broadcast_raw_locked(
                room,
                {
                    "type": "player_status_changed",
                    "timestamp": utcnow_iso(),
                    "payload": {"player_id": player_id, "connection_status": "connected"},
                },
                exclude_player_id=player_id,
            )
            await self._broadcast_lobby_locked(room, exclude_player_id=player_id)
        return room, player_id

    async def disconnect_socket(self, room: ActiveRoom, player_id: str, websocket: WebSocket) -> None:
        async with room.lock:
            if room.status == "closed":
                return
            if room.sockets.get(player_id) is not websocket:
                return
            room.sockets.pop(player_id, None)
            if self.presence_manager is not None:
                await self.presence_manager.mark_player_left_room(room.code, player_id)

            player = room.players.get(player_id)
            if player is None:
                return

            player.connection_status = "reconnecting"
            await self._broadcast_raw_locked(
                room,
                {
                    "type": "player_status_changed",
                    "timestamp": utcnow_iso(),
                    "payload": {"player_id": player_id, "connection_status": "reconnecting"},
                },
            )
            await self._broadcast_lobby_locked(room)

            # Schedule player reconnect grace timer
            existing_task = room.reconnect_tasks.pop(player_id, None)
            if existing_task and not existing_task.done():
                existing_task.cancel()
            room.reconnect_tasks[player_id] = asyncio.create_task(
                self._handle_reconnect_expiry(room.code, player_id)
            )

            # Schedule shorter host grace transfer timer if host disconnected
            if player_id == room.host_id:
                if room.host_grace_task and not room.host_grace_task.done():
                    room.host_grace_task.cancel()
                room.host_grace_task = asyncio.create_task(
                    self._handle_host_grace_expiry(room.code, player_id)
                )

            # If nobody connected, start idle room cleanup timer
            if not room.sockets:
                if room.idle_task and not room.idle_task.done():
                    room.idle_task.cancel()
                room.idle_task = asyncio.create_task(self._handle_idle_expiry(room.code))

    async def _handle_host_grace_expiry(self, room_code: str, previous_host_id: str) -> None:
        try:
            await asyncio.sleep(self.settings.host_reconnect_grace_seconds)
        except asyncio.CancelledError:
            return

        room = self._rooms.get(room_code)
        if not room:
            return

        async with room.lock:
            if room.status == "closed" or room.host_id != previous_host_id:
                return
            prev_host = room.players.get(previous_host_id)
            if prev_host and prev_host.connection_status == "connected":
                return

            await self._transfer_host_to_next_locked(room, reason="host_disconnected")

    async def _handle_reconnect_expiry(self, room_code: str, player_id: str) -> None:
        try:
            await asyncio.sleep(self.settings.reconnect_grace_seconds)
        except asyncio.CancelledError:
            return

        room = self._rooms.get(room_code)
        if not room:
            return

        async with room.lock:
            if room.status == "closed":
                return
            player = room.players.get(player_id)
            if player is None or player.connection_status == "connected":
                return

            if room.status in ("lobby", "results"):
                await self._remove_player_locked(room, player_id, reason="disconnected")
            else:
                player.connection_status = "disconnected"
                await self._broadcast_raw_locked(
                    room,
                    {
                        "type": "player_status_changed",
                        "timestamp": utcnow_iso(),
                        "payload": {"player_id": player_id, "connection_status": "disconnected"},
                    },
                )
                engine = GAME_REGISTRY.get_engine(room.selected_game)
                if engine and room.game_state is not None:
                    transition = engine.handle_player_leave(room.game_state, player_id, room.players)
                    await self._apply_engine_transition_locked(room, engine, transition)

    async def _handle_idle_expiry(self, room_code: str) -> None:
        try:
            await asyncio.sleep(self.settings.room_idle_ttl_seconds)
        except asyncio.CancelledError:
            return

        room = self._rooms.get(room_code)
        if not room:
            return

        async with room.lock:
            if room.sockets or room.status == "closed":
                return
            await self._close_room_locked(room, reason="idle_timeout")

    async def handle_ws_message(
        self,
        room: ActiveRoom,
        player_id: str,
        msg_type: str,
        payload: dict[str, Any],
        request_id: str | None = None,
    ) -> None:
        if msg_type == "ping":
            ws = room.sockets.get(player_id)
            if ws:
                if self.presence_manager is not None:
                    await self.presence_manager.touch_player_in_room(room.code, player_id)
                await self._send_safe(ws, {"type": "pong", "timestamp": utcnow_iso(), "payload": {}})
            return

        if msg_type == "send_reaction":
            emoji = str(payload.get("emoji", "")).strip()
            if emoji not in ALLOWED_REACTIONS:
                return
            async with room.lock:
                player = room.players.get(player_id)
                if not player:
                    return
                await self._broadcast_raw_locked(
                    room,
                    {
                        "type": "reaction_burst",
                        "timestamp": utcnow_iso(),
                        "payload": {
                            "player_id": player_id,
                            "nickname": player.nickname,
                            "emoji": emoji,
                        },
                    },
                )
            return

        async with room.lock:
            if room.status == "closed":
                raise GameError("ROOM_CLOSED", "Room is closed.", "রুম বন্ধ হয়ে গেছে।")
            player = room.players.get(player_id)
            if not player:
                raise GameError("NOT_IN_ROOM", "Player is not in this room.", "খেলোয়াড় এই রুমে নেই।")

            room.last_activity = time.monotonic()
            is_host = room.host_id == player_id

            if msg_type == "toggle_ready":
                if room.status != "lobby":
                    raise GameError(
                        "NOT_IN_LOBBY",
                        "Ready status can only be toggled in the lobby.",
                        "শুধুমাত্র লবিতে রেডি স্ট্যাটাস পরিবর্তন করা যাবে।",
                    )
                player.ready = bool(payload.get("ready", not player.ready))
                await self._broadcast_lobby_locked(room)

            elif msg_type == "update_avatar":
                used = [p.avatar_id for pid, p in room.players.items() if pid != player_id]
                player.avatar_id = self._pick_unique_avatar(
                    used, str(payload.get("avatar_id", ""))
                )
                await self._broadcast_lobby_locked(room)

            elif msg_type == "leave_room":
                await self._remove_player_locked(room, player_id, reason="left")

            elif msg_type == "host_select_game":
                self._require_host(is_host)
                if room.status not in ("lobby", "results"):
                    raise GameError(
                        "GAME_IN_PROGRESS",
                        "End the current game before selecting a different one.",
                        "অন্য খেলা বেছে নেওয়ার আগে বর্তমান খেলা শেষ করুন।",
                    )
                game_id = str(payload.get("game_id", "")).strip()
                engine = GAME_REGISTRY.get_engine(game_id)
                if engine is None:
                    raise GameError(
                        "GAME_NOT_PLAYABLE",
                        "This game is coming soon in Phase 3 and cannot be started yet.",
                        "এই খেলাটি পরবর্তী আপডেটে আসছে, এখনই শুরু করা যাবে না।",
                    )
                if game_id == "ludo":
                    if len(room.players) > MAX_LUDO_PLAYERS:
                        raise GameError(
                            "ROOM_TOO_LARGE_FOR_LUDO",
                            "This room has more than 6 players. Remove players before choosing Ludo.",
                            "এই রুমে ৬ জনের বেশি খেলোয়াড় আছে। লুডু বেছে নেওয়ার আগে খেলোয়াড় কমান।",
                            status_code=409,
                        )
                    room.max_players = min(room.max_players, MAX_LUDO_PLAYERS)
                room.selected_game = game_id
                incoming_settings = payload.get("settings")
                if isinstance(incoming_settings, dict):
                    merged = {**engine.default_settings(), **incoming_settings}
                    room.game_settings = engine.validate_settings(merged, len(room.players))
                else:
                    room.game_settings = engine.default_settings()
                if room.status == "results":
                    room.status = "lobby"
                    room.game_state = None
                    room.last_results = None
                    await self._sync_room_presence_locked(room)
                await self._update_room_record_status(room)
                await self._broadcast_lobby_locked(room)

            elif msg_type == "host_update_settings":
                self._require_host(is_host)
                engine = GAME_REGISTRY.get_engine(room.selected_game)
                if engine is None:
                    raise GameError("GAME_NOT_PLAYABLE", "Selected game unavailable.", "নির্বাচিত খেলাটি পাওয়া যায়নি।")
                raw_settings = payload.get("settings")
                if not isinstance(raw_settings, dict):
                    raise GameError("INVALID_SETTINGS", "Settings must be an object.", "সেটিংস সঠিক নয়।")
                merged = {**room.game_settings, **raw_settings}
                room.game_settings = engine.validate_settings(merged, len(room.players))
                await self._broadcast_lobby_locked(room)

            elif msg_type == "host_update_room":
                self._require_host(is_host)
                if "max_players" in payload:
                    new_max = int(payload["max_players"])
                    player_limit = MAX_LUDO_PLAYERS if room.selected_game == "ludo" else MAX_ROOM_PLAYERS
                    if new_max < len(room.players) or new_max < 2 or new_max > player_limit:
                        raise GameError(
                            "INVALID_PLAYER_LIMIT",
                            f"Player limit must be between current player count and {player_limit}.",
                            f"খেলোয়াড় সংখ্যা বর্তমান খেলোয়াড় থেকে {player_limit}-এর মধ্যে হতে হবে।",
                        )
                    room.max_players = new_max
                if "privacy" in payload and payload["privacy"] in ("private", "public"):
                    room.privacy = payload["privacy"]
                await self._update_room_record_status(room)
                await self._broadcast_lobby_locked(room)

            elif msg_type == "host_kick_player":
                self._require_host(is_host)
                target_id = str(payload.get("target_player_id", ""))
                if target_id == room.host_id:
                    raise GameError("CANNOT_KICK_HOST", "Host cannot kick themselves.", "হোস্ট নিজেকে বের করতে পারবেন না।")
                if target_id not in room.players:
                    raise GameError("PLAYER_NOT_FOUND", "Player not found.", "খেলোয়াড় পাওয়া যায়নি।")
                target_ws = room.sockets.pop(target_id, None)
                if target_ws:
                    await self._send_safe(
                        target_ws,
                        {
                            "type": "player_kicked",
                            "timestamp": utcnow_iso(),
                            "payload": {"reason": "Removed by host"},
                        },
                    )
                    try:
                        await target_ws.close(code=4003, reason="Kicked by host")
                    except Exception:
                        pass
                await self._remove_player_locked(room, target_id, reason="kicked")

            elif msg_type == "host_transfer":
                self._require_host(is_host)
                target_id = str(payload.get("target_player_id", ""))
                target = room.players.get(target_id)
                if target is None:
                    raise GameError("PLAYER_NOT_FOUND", "Player not found.", "খেলোয়াড় পাওয়া যায়নি।")
                if target_id == room.host_id:
                    return
                await self._set_host_locked(room, target_id, reason="host_manual_transfer")

            elif msg_type in ("host_start_game", "host_play_again"):
                self._require_host(is_host)
                if room.status not in ("lobby", "results"):
                    raise GameError(
                        "GAME_ALREADY_STARTED",
                        "A game is already running in this room.",
                        "এই রুমে ইতোমধ্যেই একটি খেলা চলছে।",
                    )
                await self._start_game_countdown_locked(room)

            elif msg_type == "host_end_game":
                self._require_host(is_host)
                if room.status == "countdown":
                    if room.countdown_task and not room.countdown_task.done():
                        room.countdown_task.cancel()
                    room.status = "lobby"
                    await self._sync_room_presence_locked(room)
                    await self._broadcast_state_sync_all_locked(room)
                elif room.status == "in_game":
                    engine = GAME_REGISTRY.get_engine(room.selected_game)
                    self._cancel_timer_locked(room)
                    if engine and room.game_state is not None:
                        await self._finalize_match_locked(room, engine, ended_early=True)
                    else:
                        room.status = "lobby"
                        await self._sync_room_presence_locked(room)
                        await self._broadcast_state_sync_all_locked(room)

            elif msg_type == "host_return_lobby":
                self._require_host(is_host)
                self._cancel_timer_locked(room)
                if room.countdown_task and not room.countdown_task.done():
                    room.countdown_task.cancel()
                room.status = "lobby"
                room.game_state = None
                room.last_results = None
                for p in room.players.values():
                    p.ready = p.is_host
                await self._sync_room_presence_locked(room)
                await self._update_room_record_status(room)
                await self._broadcast_state_sync_all_locked(room)

            elif msg_type == "host_close_room":
                self._require_host(is_host)
                await self._close_room_locked(room, reason="closed_by_host")

            elif msg_type == "game_action":
                if room.status != "in_game" or room.game_state is None:
                    raise GameError(
                        "NO_ACTIVE_GAME",
                        "No game is currently in progress.",
                        "এই মুহূর্তে কোনো খেলা চলছে না।",
                    )
                action = str(payload.get("action", "")).strip()
                data = payload.get("data") if isinstance(payload.get("data"), dict) else {}
                if room.selected_game == "ludo" and request_id:
                    data = {**data, "_request_id": request_id}

                # Shared host timer controls usable across every game
                if action == "pause_timer":
                    self._require_host(is_host)
                    await self._pause_timer_locked(room)
                elif action == "resume_timer":
                    self._require_host(is_host)
                    await self._resume_timer_locked(room)
                elif action == "extend_timer":
                    self._require_host(is_host)
                    extra = float(data.get("seconds", 30))
                    await self._extend_timer_locked(room, max(5.0, min(120.0, extra)))
                else:
                    engine = GAME_REGISTRY.get_engine(room.selected_game)
                    if engine is None:
                        raise GameError("ENGINE_MISSING", "Game engine unavailable.", "গেম ইঞ্জিন পাওয়া যায়নি।")
                    transition = engine.handle_action(
                        room.game_state, player_id, action, data, is_host, room.players
                    )
                    await self._apply_engine_transition_locked(room, engine, transition)

            else:
                raise GameError(
                    "UNKNOWN_EVENT",
                    f"Unsupported event type '{msg_type}'.",
                    f"অজানা ইভেন্ট '{msg_type}'।",
                )

            await self._persist_snapshot(room)

            if request_id and player_id in room.sockets:
                await self._send_safe(
                    room.sockets[player_id],
                    {
                        "type": "action_ack",
                        "timestamp": utcnow_iso(),
                        "payload": {"request_id": request_id, "ok": True},
                    },
                )

    def _require_host(self, is_host: bool) -> None:
        if not is_host:
            raise GameError(
                "HOST_ONLY",
                "Only the room host can perform this action.",
                "শুধুমাত্র রুম হোস্ট এটি করতে পারবেন।",
                status_code=403,
            )

    async def _start_game_countdown_locked(self, room: ActiveRoom) -> None:
        engine = GAME_REGISTRY.get_engine(room.selected_game)
        if engine is None:
            raise GameError(
                "GAME_NOT_PLAYABLE",
                "Selected game is not playable yet.",
                "নির্বাচিত খেলাটি এখনো খেলার জন্য প্রস্তুত নয়।",
            )
        players_list = room.sorted_players()
        validated_settings = engine.validate_settings(room.game_settings, len(players_list))
        room.game_settings = validated_settings
        engine.validate_start(players_list, validated_settings)

        room.status = "countdown"
        room.last_results = None
        await self._sync_room_presence_locked(room)
        await self._update_room_record_status(room)
        await self._broadcast_lobby_locked(room)

        if room.countdown_task and not room.countdown_task.done():
            room.countdown_task.cancel()
        room.countdown_task = asyncio.create_task(self._run_countdown_and_launch(room.code))

    async def _run_countdown_and_launch(self, room_code: str) -> None:
        try:
            total = self.settings.countdown_seconds
            steps = [3, 2, 1]
            step_delay = total / 3.0 if total > 0 else 0.0
            for sec in steps:
                room = self._rooms.get(room_code)
                if not room:
                    return
                async with room.lock:
                    if room.status != "countdown":
                        return
                    await self._broadcast_raw_locked(
                        room,
                        {
                            "type": "countdown_tick",
                            "timestamp": utcnow_iso(),
                            "payload": {"seconds_remaining": sec},
                        },
                    )
                if step_delay > 0:
                    await asyncio.sleep(step_delay)
        except asyncio.CancelledError:
            return

        room = self._rooms.get(room_code)
        if not room:
            return

        async with room.lock:
            if room.status != "countdown":
                return
            engine = GAME_REGISTRY.get_engine(room.selected_game)
            if engine is None:
                room.status = "lobby"
                return
            players_list = room.sorted_players()
            try:
                engine.validate_start(players_list, room.game_settings)
            except GameError as exc:
                room.status = "lobby"
                await self._broadcast_raw_locked(
                    room,
                    {
                        "type": "error",
                        "timestamp": utcnow_iso(),
                        "payload": {
                            "code": exc.code,
                            "message_en": exc.message_en,
                            "message_bn": exc.message_bn,
                        },
                    },
                )
                await self._broadcast_state_sync_all_locked(room)
                return

            try:
                async with self.session_factory() as session:
                    content = await pack_service.load_game_content(
                        session, room.selected_game, room.game_settings
                    )
                if room.selected_game == "guess_the_spy":
                    pairs = content.get("word_pairs", [])
                    recent = set(room.recent_word_pair_ids[-5:])
                    fresh_pairs = [pair for pair in pairs if str(pair.get("id", "")) not in recent]
                    if fresh_pairs:
                        content["word_pairs"] = fresh_pairs
                transition = engine.initialize(players_list, room.game_settings, content)
            except GameError as exc:
                room.status = "lobby"
                await self._broadcast_raw_locked(
                    room,
                    {
                        "type": "error",
                        "timestamp": utcnow_iso(),
                        "payload": {
                            "code": exc.code,
                            "message_en": exc.message_en,
                            "message_bn": exc.message_bn,
                        },
                    },
                )
                await self._broadcast_state_sync_all_locked(room)
                return

            room.status = "in_game"
            room.started_at = utcnow()
            room.game_state = transition.state
            if room.selected_game == "guess_the_spy":
                pair_id = str((transition.state.get("word_pair") or {}).get("id", ""))
                if pair_id:
                    room.recent_word_pair_ids = [
                        *[item for item in room.recent_word_pair_ids if item != pair_id],
                        pair_id,
                    ][-5:]
            await self._sync_room_presence_locked(room)
            await self._update_room_record_status(room)

            if transition.next_timer:
                self._start_timer_locked(room, transition.next_timer)
            else:
                self._cancel_timer_locked(room)

            await self._broadcast_state_sync_all_locked(room)
            await self._persist_snapshot(room)

    async def _apply_engine_transition_locked(
        self,
        room: ActiveRoom,
        engine: BaseGameEngine,
        transition: EngineTransition,
    ) -> None:
        room.game_state = transition.state

        if transition.finished:
            self._cancel_timer_locked(room)
            await self._finalize_match_locked(room, engine, ended_early=False)
            return

        if transition.clear_timer:
            self._cancel_timer_locked(room)
        if transition.next_timer is not None:
            self._start_timer_locked(room, transition.next_timer)

        await self._broadcast_game_state_locked(
            room,
            engine,
            events=[ev.to_dict() for ev in transition.events],
        )

    async def _finalize_match_locked(
        self,
        room: ActiveRoom,
        engine: BaseGameEngine,
        ended_early: bool = False,
    ) -> None:
        assert room.game_state is not None
        result_data = engine.build_results(room.game_state, room.players)

        # Update cumulative room scores
        score_map = {ps["player_id"]: ps.get("round_points", 0) for ps in result_data.player_scores}
        for pid, delta in score_map.items():
            if pid in room.players:
                room.players[pid].score += int(delta)

        # Enrich player scores with total room score
        enriched_scores = []
        for ps in result_data.player_scores:
            pid = ps["player_id"]
            enriched_scores.append(
                {
                    **ps,
                    "total_score": room.players[pid].score if pid in room.players else ps.get("score", 0),
                }
            )

        payload = {
            "game_id": room.selected_game,
            "ended_early": ended_early,
            "winner_summary_en": result_data.winner_summary_en,
            "winner_summary_bn": result_data.winner_summary_bn,
            "rounds_played": result_data.rounds_played,
            "player_scores": enriched_scores,
            **result_data.result_payload,
        }

        room.status = "results"
        room.last_results = payload
        await self._sync_room_presence_locked(room)
        ended_at = utcnow()
        started_at = room.started_at or ended_at

        async with self.session_factory() as session:
            history = MatchHistory(
                room_code=room.code,
                game_type=room.selected_game,
                winner_summary_en=result_data.winner_summary_en[:240],
                winner_summary_bn=result_data.winner_summary_bn[:240],
                rounds_played=result_data.rounds_played,
                player_count=len(room.players),
                result_payload=payload,
                started_at=started_at,
                ended_at=ended_at,
            )
            session.add(history)
            await session.flush()
            for ps in enriched_scores:
                session.add(
                    MatchPlayerScore(
                        match_id=history.id,
                        nickname=ps["nickname"][:40],
                        avatar_id=ps["avatar_id"][:40],
                        score=int(ps.get("score", 0)),
                        is_winner=bool(ps.get("is_winner", False)),
                        role=ps.get("role"),
                    )
                )
            await session.commit()

        await self._update_room_record_status(room)
        await self._broadcast_state_sync_all_locked(room)
        await self._persist_snapshot(room)

    def _start_timer_locked(self, room: ActiveRoom, spec: TimerSpec) -> None:
        self._cancel_timer_locked(room)
        if spec.seconds <= 0:
            return
        now_mono = time.monotonic()
        ends_utc = utcnow() + timedelta(seconds=spec.seconds)
        timer = ActiveTimer(
            phase=spec.phase,
            timer_token=spec.timer_token,
            duration_seconds=spec.seconds,
            ends_at_monotonic=now_mono + spec.seconds,
            ends_at_utc=ends_utc,
            paused=False,
            remaining_seconds=spec.seconds,
        )
        timer.task = asyncio.create_task(
            self._run_phase_timer(room.code, spec.phase, spec.timer_token, spec.seconds)
        )
        room.active_timer = timer

    def _cancel_timer_locked(self, room: ActiveRoom) -> None:
        if room.active_timer:
            _cancel_task_safely(room.active_timer.task)
        room.active_timer = None

    async def _pause_timer_locked(self, room: ActiveRoom) -> None:
        timer = room.active_timer
        if not timer or timer.paused:
            return
        if timer.task and not timer.task.done():
            timer.task.cancel()
        timer.remaining_seconds = max(1.0, timer.ends_at_monotonic - time.monotonic())
        timer.paused = True
        timer.task = None
        await self._broadcast_timer_locked(room)

    async def _resume_timer_locked(self, room: ActiveRoom) -> None:
        timer = room.active_timer
        if not timer or not timer.paused:
            return
        rem = max(1.0, timer.remaining_seconds)
        timer.paused = False
        timer.ends_at_monotonic = time.monotonic() + rem
        timer.ends_at_utc = utcnow() + timedelta(seconds=rem)
        timer.task = asyncio.create_task(
            self._run_phase_timer(room.code, timer.phase, timer.timer_token, rem)
        )
        await self._broadcast_timer_locked(room)

    async def _extend_timer_locked(self, room: ActiveRoom, extra_seconds: float) -> None:
        timer = room.active_timer
        if not timer:
            return
        if timer.paused:
            timer.remaining_seconds += extra_seconds
        else:
            if timer.task and not timer.task.done():
                timer.task.cancel()
            rem = max(1.0, timer.ends_at_monotonic - time.monotonic()) + extra_seconds
            timer.remaining_seconds = rem
            timer.ends_at_monotonic = time.monotonic() + rem
            timer.ends_at_utc = utcnow() + timedelta(seconds=rem)
            timer.task = asyncio.create_task(
                self._run_phase_timer(room.code, timer.phase, timer.timer_token, rem)
            )
        await self._broadcast_timer_locked(room)

    async def _run_phase_timer(
        self, room_code: str, expected_phase: str, timer_token: str, delay: float
    ) -> None:
        try:
            await asyncio.sleep(delay)
        except asyncio.CancelledError:
            return

        room = self._rooms.get(room_code)
        if not room:
            return

        async with room.lock:
            if room.status != "in_game" or room.game_state is None:
                return
            if not room.active_timer or room.active_timer.timer_token != timer_token:
                return
            room.active_timer = None
            engine = GAME_REGISTRY.get_engine(room.selected_game)
            if engine is None:
                return
            transition = engine.handle_timeout(
                room.game_state, expected_phase, timer_token, room.players
            )
            await self._apply_engine_transition_locked(room, engine, transition)
            await self._persist_snapshot(room)

    async def _remove_player_locked(self, room: ActiveRoom, player_id: str, reason: str) -> None:
        _cancel_task_safely(room.reconnect_tasks.pop(player_id, None))
        token = room.player_tokens.pop(player_id, None)
        if token:
            room.tokens.pop(token, None)
        room.sockets.pop(player_id, None)
        room.player_client_ids.pop(player_id, None)
        if self.presence_manager is not None:
            await self.presence_manager.mark_player_left_room(room.code, player_id)
        removed = room.players.pop(player_id, None)
        if removed is None:
            return

        if not room.players:
            await self._close_room_locked(room, reason="all_players_left")
            return

        if room.host_id == player_id:
            await self._transfer_host_to_next_locked(room, reason=f"host_{reason}")

        if room.status == "lobby":
            selected_engine = GAME_REGISTRY.get_engine(room.selected_game)
            if selected_engine is not None:
                room.game_settings = selected_engine.validate_settings(room.game_settings, len(room.players))

        if room.status == "in_game" and room.game_state is not None:
            engine = GAME_REGISTRY.get_engine(room.selected_game)
            if engine:
                transition = engine.handle_player_leave(room.game_state, player_id, room.players)
                await self._apply_engine_transition_locked(room, engine, transition)
        await self._broadcast_lobby_locked(room)

    async def _transfer_host_to_next_locked(self, room: ActiveRoom, reason: str) -> None:
        candidates = [
            p
            for p in room.sorted_players()
            if p.id != room.host_id and p.connection_status == "connected"
        ]
        if not candidates:
            candidates = [p for p in room.sorted_players() if p.id != room.host_id]
        if not candidates:
            return
        await self._set_host_locked(room, candidates[0].id, reason=reason)

    async def _set_host_locked(self, room: ActiveRoom, new_host_id: str, reason: str) -> None:
        _cancel_task_safely(room.host_grace_task)
        room.host_grace_task = None
        for p in room.players.values():
            p.is_host = p.id == new_host_id
        room.host_id = new_host_id
        new_host = room.players[new_host_id]
        if room.status == "lobby":
            new_host.ready = True
        await self._broadcast_raw_locked(
            room,
            {
                "type": "host_transferred",
                "timestamp": utcnow_iso(),
                "payload": {
                    "new_host_id": new_host.id,
                    "new_host_nickname": new_host.nickname,
                    "reason": reason,
                },
            },
        )
        await self._broadcast_lobby_locked(room)

    async def _close_room_locked(self, room: ActiveRoom, reason: str) -> None:
        if room.status == "closed":
            return
        room.status = "closed"
        self._cancel_timer_locked(room)
        _cancel_task_safely(room.countdown_task)
        _cancel_task_safely(room.host_grace_task)
        _cancel_task_safely(room.idle_task)
        for t in room.reconnect_tasks.values():
            _cancel_task_safely(t)
        room.reconnect_tasks.clear()

        await self._broadcast_raw_locked(
            room,
            {
                "type": "room_closed",
                "timestamp": utcnow_iso(),
                "payload": {"reason": reason},
            },
        )
        for ws in list(room.sockets.values()):
            try:
                await ws.close(code=1000, reason="Room closed")
            except Exception:
                pass
        room.sockets.clear()
        room.player_client_ids.clear()
        await self._sync_room_presence_locked(room)
        self._rooms.pop(room.code, None)
        await self.state_store.delete_room(room.code)
        await self._update_room_record_status(room, closed=True)

    def _build_state_sync_payload_locked(self, room: ActiveRoom, player_id: str) -> dict[str, Any]:
        engine = GAME_REGISTRY.get_engine(room.selected_game)
        game_public: dict[str, Any] | None = None
        game_private: dict[str, Any] | None = None
        if room.status == "in_game" and room.game_state is not None and engine is not None:
            game_public = engine.serialize_public_state(room.game_state, room.players)
            game_private = engine.serialize_private_state(room.game_state, player_id)

        me = room.players.get(player_id)
        return {
            "room": room.to_room_summary(),
            "players": [p.to_public_dict() for p in room.sorted_players()],
            "you": me.to_public_dict() if me else None,
            "game_public": game_public,
            "game_private": game_private,
            "results": room.last_results,
        }

    async def _broadcast_state_sync_all_locked(self, room: ActiveRoom) -> None:
        for pid, ws in list(room.sockets.items()):
            payload = self._build_state_sync_payload_locked(room, pid)
            await self._send_safe(
                ws,
                {
                    "type": "state_sync",
                    "timestamp": utcnow_iso(),
                    "payload": payload,
                },
            )

    async def _broadcast_game_state_locked(
        self,
        room: ActiveRoom,
        engine: BaseGameEngine,
        events: list[dict[str, Any]] | None = None,
    ) -> None:
        assert room.game_state is not None
        public_state = engine.serialize_public_state(room.game_state, room.players)
        timer_dict = room.active_timer.to_public_dict() if room.active_timer else None
        for pid, ws in list(room.sockets.items()):
            private_state = engine.serialize_private_state(room.game_state, pid)
            await self._send_safe(
                ws,
                {
                    "type": "game_state_updated",
                    "timestamp": utcnow_iso(),
                    "payload": {
                        "public": public_state,
                        "private": private_state,
                        "timer": timer_dict,
                        "events": events or [],
                    },
                },
            )

    async def _broadcast_lobby_locked(
        self, room: ActiveRoom, exclude_player_id: str | None = None
    ) -> None:
        await self._broadcast_raw_locked(
            room,
            {
                "type": "lobby_updated",
                "timestamp": utcnow_iso(),
                "payload": {
                    "room": room.to_room_summary(),
                    "players": [p.to_public_dict() for p in room.sorted_players()],
                },
            },
            exclude_player_id=exclude_player_id,
        )

    async def _broadcast_timer_locked(self, room: ActiveRoom) -> None:
        await self._broadcast_raw_locked(
            room,
            {
                "type": "timer_sync",
                "timestamp": utcnow_iso(),
                "payload": {
                    "timer": room.active_timer.to_public_dict() if room.active_timer else None
                },
            },
        )

    async def _broadcast_raw_locked(
        self,
        room: ActiveRoom,
        message: dict[str, Any],
        exclude_player_id: str | None = None,
    ) -> None:
        for pid, ws in list(room.sockets.items()):
            if exclude_player_id and pid == exclude_player_id:
                continue
            await self._send_safe(ws, message)

    async def _send_safe(self, ws: WebSocket, data: dict[str, Any]) -> None:
        try:
            await ws.send_json(data)
        except Exception:
            pass

    async def _persist_snapshot(self, room: ActiveRoom) -> None:
        if room.status == "closed":
            return
        try:
            await self.state_store.save_room(
                room.code,
                room.to_snapshot(),
                ttl_seconds=int(self.settings.room_idle_ttl_seconds) * 2,
            )
        except Exception as exc:  # pragma: no cover
            logger.warning("Failed to persist room snapshot %s: %s", room.code, exc)

    async def _update_room_record_status(self, room: ActiveRoom, closed: bool = False) -> None:
        try:
            async with self.session_factory() as session:
                rec = await session.scalar(
                    select(RoomRecord).where(RoomRecord.room_code == room.code)
                )
                if rec:
                    rec.status = room.status
                    rec.selected_game = room.selected_game
                    rec.max_players = room.max_players
                    rec.privacy = room.privacy
                    if closed:
                        rec.closed_at = utcnow()
                    await session.commit()
        except Exception as exc:  # pragma: no cover
            logger.warning("Failed to update room record %s: %s", room.code, exc)

    async def shutdown(self) -> None:
        for room in list(self._rooms.values()):
            async with room.lock:
                await self._close_room_locked(room, reason="server_shutdown")
        await self.state_store.close()
