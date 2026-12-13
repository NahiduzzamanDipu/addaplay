from __future__ import annotations

import json
import logging
from typing import Any, Protocol

logger = logging.getLogger(__name__)


class RoomStateStore(Protocol):
    kind: str

    async def save_room(self, room_code: str, snapshot: dict[str, Any], ttl_seconds: int) -> None: ...
    async def load_room(self, room_code: str) -> dict[str, Any] | None: ...
    async def delete_room(self, room_code: str) -> None: ...
    async def close(self) -> None: ...


class InMemoryStateStore:
    kind: str = "memory"

    def __init__(self) -> None:
        self._store: dict[str, dict[str, Any]] = {}

    async def save_room(self, room_code: str, snapshot: dict[str, Any], ttl_seconds: int) -> None:
        self._store[room_code] = snapshot

    async def load_room(self, room_code: str) -> dict[str, Any] | None:
        return self._store.get(room_code)

    async def delete_room(self, room_code: str) -> None:
        self._store.pop(room_code, None)

    async def close(self) -> None:
        self._store.clear()


class RedisStateStore:
    kind: str = "redis"

    def __init__(self, redis_url: str) -> None:
        from redis import asyncio as aioredis

        self._client = aioredis.from_url(redis_url, decode_responses=True)
        self._prefix = "addaplay:room:"

    async def ping(self) -> bool:
        return bool(await self._client.ping())

    async def save_room(self, room_code: str, snapshot: dict[str, Any], ttl_seconds: int) -> None:
        await self._client.set(
            f"{self._prefix}{room_code}",
            json.dumps(snapshot, ensure_ascii=False),
            ex=max(60, int(ttl_seconds)),
        )

    async def load_room(self, room_code: str) -> dict[str, Any] | None:
        raw = await self._client.get(f"{self._prefix}{room_code}")
        return json.loads(raw) if raw else None

    async def delete_room(self, room_code: str) -> None:
        await self._client.delete(f"{self._prefix}{room_code}")

    async def close(self) -> None:
        await self._client.aclose()


async def build_state_store(redis_url: str) -> RoomStateStore:
    if not redis_url:
        return InMemoryStateStore()
    try:
        store = RedisStateStore(redis_url)
        await store.ping()
        logger.info("Connected to RedisStateStore.")
        return store
    except Exception as exc:  # pragma: no cover - fallback for misconfigured redis
        logger.warning("Redis unavailable (%s); falling back to InMemoryStateStore.", exc)
        return InMemoryStateStore()
