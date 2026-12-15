from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "AddaPlay"
    environment: str = "development"
    database_url: str = "sqlite+aiosqlite:///./addaplay.db"
    redis_url: str = ""
    allowed_origins: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:8000"

    reconnect_grace_seconds: float = 90.0
    host_reconnect_grace_seconds: float = 15.0
    room_idle_ttl_seconds: float = 600.0
    presence_ttl_seconds: float = 45.0
    presence_sweep_interval_seconds: float = 10.0
    countdown_seconds: float = 3.0
    max_rooms: int = 500
    max_custom_packs: int = 200
    max_ws_payload_bytes: int = 32768
    max_http_body_bytes: int = 131072  # 128 KB
    enable_rate_limiting: bool = True

    frontend_dist_dir: str = "../frontend/dist"

    @field_validator("database_url", mode="before")
    @classmethod
    def normalize_database_url(cls, value: str) -> str:
        if not value:
            return "sqlite+aiosqlite:///./addaplay.db"
        if value.startswith("postgres://"):
            return "postgresql+asyncpg://" + value[len("postgres://") :]
        if value.startswith("postgresql://") and "+asyncpg" not in value:
            return "postgresql+asyncpg://" + value[len("postgresql://") :]
        return value

    @property
    def cors_origins(self) -> list[str]:
        return [item.strip() for item in self.allowed_origins.split(",") if item.strip()]

    @property
    def resolved_frontend_dist(self) -> Path:
        raw = Path(self.frontend_dist_dir)
        if raw.is_absolute():
            return raw
        return (Path(__file__).resolve().parent.parent / raw).resolve()


@lru_cache
def get_settings() -> Settings:
    return Settings()
