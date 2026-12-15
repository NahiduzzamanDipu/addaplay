from __future__ import annotations

import asyncio
import logging
import re
import time
import uuid
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any

from fastapi import WebSocket

logger = logging.getLogger(__name__)

CLIENT_ID_RE = re.compile(r"^[A-Za-z0-9_-]{4,64}$")
ACTIVE_PLAYING_ROOM_STATUSES = frozenset({"lobby", "countdown", "in_game"})


def utcnow_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def sanitize_client_id(raw: str | None) -> str | None:
    if not raw or not isinstance(raw, str):
        return None
    cleaned = raw.strip()
    if CLIENT_ID_RE.match(cleaned):
        return cleaned
    return None


@dataclass
class PresenceConnection:
    conn_id: str
    client_id: str
    websocket: WebSocket
    last_seen_monotonic: float


class PresenceManager:
    """Real-time, deduplicated platform presence and active-game activity tracker.

    Guarantees:
    - Multiple browser tabs sharing the same `client_id` count once as Online.
    - A user connected to both `/ws/presence` and `/ws/rooms/{code}` (or across
      multiple rooms/tabs) counts once in Online and once in Playing Now.
    - Playing Now ONLY counts users with an active connected WebSocket inside a
      live room (`lobby`, `countdown`, `in_game`).
    - Stale connections whose heartbeats lapse past `presence_ttl_seconds` are
      reaped automatically; disconnected users are never counted permanently.
    - Broadcasts only aggregate `{online, playing_now}` counts (never identities
      or private room details), and only when counts actually change.
    - Supports optional Redis ZSET mirroring when a Redis state store is active,
      with zero database queries on heartbeats.
    """

    def __init__(
        self,
        ttl_seconds: float = 45.0,
        sweep_interval_seconds: float = 10.0,
        redis_client: Any | None = None,
    ) -> None:
        self.ttl_seconds = max(1.0, float(ttl_seconds))
        self.sweep_interval_seconds = max(0.2, float(sweep_interval_seconds))
        self._redis = redis_client
        self._redis_online_key = "addaplay:presence:online"
        self._redis_playing_key = "addaplay:presence:playing"

        self._lock = asyncio.Lock()
        self._connections: dict[str, PresenceConnection] = {}
        self._client_conns: dict[str, set[str]] = {}
        # Active playing sessions: (room_code, player_id) -> client_id
        self._playing_sessions: dict[tuple[str, str], str] = {}
        self._last_broadcast: tuple[int, int] | None = None
        self._sweeper_task: asyncio.Task[Any] | None = None

    def start(self) -> None:
        if self._sweeper_task is None or self._sweeper_task.done():
            self._sweeper_task = asyncio.create_task(self._sweep_loop())

    async def shutdown(self) -> None:
        task = self._sweeper_task
        self._sweeper_task = None
        if task is not None and not task.done():
            task.cancel()
            try:
                await task
            except asyncio.CancelledError:
                pass
        async with self._lock:
            sockets = [c.websocket for c in self._connections.values()]
            self._connections.clear()
            self._client_conns.clear()
            self._playing_sessions.clear()
            self._last_broadcast = None
        for ws in sockets:
            try:
                await ws.close(code=1000, reason="Server shutting down")
            except Exception:
                pass

    # ── Presence WebSocket Lifecycle ──────────────────────────────────────

    async def connect(self, websocket: WebSocket, raw_client_id: str | None) -> tuple[str, str]:
        conn_id = uuid.uuid4().hex
        client_id = sanitize_client_id(raw_client_id) or f"guest-{conn_id[:16]}"
        now = time.monotonic()

        async with self._lock:
            self._connections[conn_id] = PresenceConnection(
                conn_id=conn_id,
                client_id=client_id,
                websocket=websocket,
                last_seen_monotonic=now,
            )
            self._client_conns.setdefault(client_id, set()).add(conn_id)
            await self._mirror_redis_online_locked(client_id)
            counts = await self._compute_counts_locked()

            # Always send immediate snapshot to the newly connected socket
            await self._send_safe(websocket, self._build_event(counts))
            # Broadcast to all other subscribers only if aggregate counts changed
            if counts != self._last_broadcast:
                self._last_broadcast = counts
                await self._broadcast_counts_locked(counts, exclude_conn_id=conn_id)

        return conn_id, client_id

    async def heartbeat(self, conn_id: str) -> None:
        async with self._lock:
            conn = self._connections.get(conn_id)
            if conn is None:
                return
            conn.last_seen_monotonic = time.monotonic()
            await self._mirror_redis_online_locked(conn.client_id)

    async def disconnect(self, conn_id: str) -> None:
        async with self._lock:
            conn = self._connections.pop(conn_id, None)
            if conn is None:
                return
            conns = self._client_conns.get(conn.client_id)
            if conns is not None:
                conns.discard(conn_id)
                if not conns:
                    self._client_conns.pop(conn.client_id, None)
                    await self._remove_redis_online_locked(conn.client_id)
            await self._maybe_broadcast_locked()

    # ── Active Game Room Participation Hooks ──────────────────────────────

    async def mark_player_in_room(
        self,
        room_code: str,
        player_id: str,
        room_status: str,
        raw_client_id: str | None = None,
    ) -> None:
        """Register or update a connected player's active-game participation."""
        key = (room_code, player_id)
        async with self._lock:
            if room_status in ACTIVE_PLAYING_ROOM_STATUSES:
                existing = self._playing_sessions.get(key)
                client_id = sanitize_client_id(raw_client_id) or existing or f"player-{player_id}"
                self._playing_sessions[key] = client_id
                await self._mirror_redis_playing_locked(client_id)
            else:
                old_cid = self._playing_sessions.pop(key, None)
                if old_cid is not None:
                    await self._maybe_remove_redis_playing_locked(old_cid)
            await self._maybe_broadcast_locked()

    async def mark_player_left_room(self, room_code: str, player_id: str) -> None:
        key = (room_code, player_id)
        async with self._lock:
            old_cid = self._playing_sessions.pop(key, None)
            if old_cid is None:
                return
            await self._maybe_remove_redis_playing_locked(old_cid)
            await self._maybe_broadcast_locked()

    async def touch_player_in_room(self, room_code: str, player_id: str) -> None:
        """Refresh Redis playing TTL on room heartbeat without DB queries."""
        if self._redis is None:
            return
        async with self._lock:
            cid = self._playing_sessions.get((room_code, player_id))
            if cid is not None:
                await self._mirror_redis_playing_locked(cid)

    async def sync_room_status(
        self,
        room_code: str,
        room_status: str,
        connected_players: dict[str, str | None],
    ) -> None:
        """Synchronize all connected players of a room when its status transitions."""
        async with self._lock:
            stale_keys = [k for k in self._playing_sessions if k[0] == room_code]
            removed_cids: set[str] = set()
            for k in stale_keys:
                cid = self._playing_sessions.pop(k, None)
                if cid is not None:
                    removed_cids.add(cid)

            if room_status in ACTIVE_PLAYING_ROOM_STATUSES:
                for pid, raw_cid in connected_players.items():
                    cid = sanitize_client_id(raw_cid) or f"player-{pid}"
                    self._playing_sessions[(room_code, pid)] = cid
                    removed_cids.discard(cid)
                    await self._mirror_redis_playing_locked(cid)

            for cid in removed_cids:
                await self._maybe_remove_redis_playing_locked(cid)

            await self._maybe_broadcast_locked()

    # ── Public Aggregate Read ─────────────────────────────────────────────

    async def get_counts(self) -> dict[str, int]:
        async with self._lock:
            online, playing_now = await self._compute_counts_locked()
            return {"online": online, "playing_now": playing_now}

    async def sweep_stale_connections(self) -> int:
        """Evict connections whose heartbeats expired beyond `ttl_seconds`."""
        now = time.monotonic()
        stale: list[PresenceConnection] = []
        async with self._lock:
            for conn_id, conn in list(self._connections.items()):
                if now - conn.last_seen_monotonic > self.ttl_seconds:
                    stale.append(self._connections.pop(conn_id))
                    conns = self._client_conns.get(conn.client_id)
                    if conns is not None:
                        conns.discard(conn_id)
                        if not conns:
                            self._client_conns.pop(conn.client_id, None)
                            await self._remove_redis_online_locked(conn.client_id)
            if stale:
                await self._maybe_broadcast_locked()

        for conn in stale:
            try:
                await conn.websocket.close(code=4008, reason="PRESENCE_TIMEOUT")
            except Exception:
                pass
        return len(stale)

    # ── Internal Helpers ──────────────────────────────────────────────────

    async def _sweep_loop(self) -> None:
        while True:
            try:
                await asyncio.sleep(self.sweep_interval_seconds)
                await self.sweep_stale_connections()
            except asyncio.CancelledError:
                return
            except Exception as exc:  # pragma: no cover
                logger.warning("Presence sweep error: %s", exc)

    async def _compute_counts_locked(self) -> tuple[int, int]:
        if self._redis is not None:
            try:
                now_unix = time.time()
                await self._redis.zremrangebyscore(self._redis_online_key, "-inf", now_unix)
                await self._redis.zremrangebyscore(self._redis_playing_key, "-inf", now_unix)
                online_members = set(await self._redis.zrange(self._redis_online_key, 0, -1))
                playing_members = set(await self._redis.zrange(self._redis_playing_key, 0, -1))
                # Always ensure online >= playing_now via union
                all_online = online_members | playing_members
                return len(all_online), len(playing_members)
            except Exception as exc:  # pragma: no cover
                logger.warning("Redis presence read failed; using in-memory counts: %s", exc)

        playing_clients = set(self._playing_sessions.values())
        online_clients = set(self._client_conns.keys()) | playing_clients
        return len(online_clients), len(playing_clients)

    async def _maybe_broadcast_locked(self) -> None:
        counts = await self._compute_counts_locked()
        if counts == self._last_broadcast:
            return
        self._last_broadcast = counts
        await self._broadcast_counts_locked(counts)

    async def _broadcast_counts_locked(
        self,
        counts: tuple[int, int],
        exclude_conn_id: str | None = None,
    ) -> None:
        if not self._connections:
            return
        msg = self._build_event(counts)
        dead_ids: list[str] = []
        for conn_id, conn in list(self._connections.items()):
            if exclude_conn_id and conn_id == exclude_conn_id:
                continue
            ok = await self._send_safe(conn.websocket, msg)
            if not ok:
                dead_ids.append(conn_id)
        for conn_id in dead_ids:
            dead = self._connections.pop(conn_id, None)
            if dead is not None:
                conns = self._client_conns.get(dead.client_id)
                if conns is not None:
                    conns.discard(conn_id)
                    if not conns:
                        self._client_conns.pop(dead.client_id, None)

    def _build_event(self, counts: tuple[int, int]) -> dict[str, Any]:
        return {
            "type": "activity_update",
            "timestamp": utcnow_iso(),
            "payload": {
                "online": counts[0],
                "playing_now": counts[1],
            },
        }

    async def _send_safe(self, ws: WebSocket, data: dict[str, Any]) -> bool:
        try:
            await ws.send_json(data)
            return True
        except Exception:
            return False

    async def _mirror_redis_online_locked(self, client_id: str) -> None:
        if self._redis is None:
            return
        try:
            expiry = time.time() + self.ttl_seconds
            await self._redis.zadd(self._redis_online_key, {client_id: expiry})
        except Exception:  # pragma: no cover
            pass

    async def _remove_redis_online_locked(self, client_id: str) -> None:
        if self._redis is None:
            return
        try:
            await self._redis.zrem(self._redis_online_key, client_id)
        except Exception:  # pragma: no cover
            pass

    async def _mirror_redis_playing_locked(self, client_id: str) -> None:
        if self._redis is None:
            return
        try:
            expiry = time.time() + max(self.ttl_seconds, 600.0)
            await self._redis.zadd(self._redis_playing_key, {client_id: expiry})
        except Exception:  # pragma: no cover
            pass

    async def _maybe_remove_redis_playing_locked(self, client_id: str) -> None:
        if self._redis is None:
            return
        if client_id in self._playing_sessions.values():
            return
        try:
            await self._redis.zrem(self._redis_playing_key, client_id)
        except Exception:  # pragma: no cover
            pass
