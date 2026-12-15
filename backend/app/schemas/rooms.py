from __future__ import annotations

import re
from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator

from app.schemas.packs import clean_text

ROOM_CODE_RE = re.compile(r"^[A-Z0-9]{6}$")
MAX_ROOM_PLAYERS = 25
MAX_LUDO_PLAYERS = 6
VALID_AVATAR_IDS = {
    "tiger",
    "rickshaw",
    "mango",
    "chai",
    "cricket",
    "star",
    "crown",
    "detective",
    "guitar",
    "cat",
    "panda",
    "fox",
    "owl",
    "rocket",
    "lotus",
    "drum",
    "boat",
    "kite",
    "lion",
    "penguin",
    "unicorn",
    "pizza",
    "sunflower",
    "football",
    "butterfly",
}


def sanitize_nickname(value: str) -> str:
    cleaned = clean_text(value)
    cleaned = re.sub(r"\s+", " ", cleaned)
    if len(cleaned) < 2 or len(cleaned) > 20:
        raise ValueError("Nickname must be between 2 and 20 characters.")
    return cleaned


def sanitize_avatar(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = clean_text(value).lower()
    if not cleaned or cleaned == "auto":
        return None
    return cleaned if cleaned in VALID_AVATAR_IDS else None


class CreateRoomRequest(BaseModel):
    nickname: str = Field(min_length=2, max_length=24)
    avatar_id: str | None = Field(default=None, max_length=32)
    max_players: int = Field(default=MAX_ROOM_PLAYERS, ge=2, le=MAX_ROOM_PLAYERS)
    privacy: Literal["private", "public"] = "private"
    selected_game: str | None = Field(default="guess_the_spy", max_length=40)
    game_settings: dict[str, Any] | None = Field(default=None)

    @field_validator("nickname", mode="before")
    @classmethod
    def check_nickname(cls, value: str) -> str:
        return sanitize_nickname(value)

    @field_validator("avatar_id", mode="before")
    @classmethod
    def check_avatar(cls, value: str | None) -> str | None:
        return sanitize_avatar(value)


class JoinRoomRequest(BaseModel):
    nickname: str = Field(min_length=2, max_length=24)
    avatar_id: str | None = Field(default=None, max_length=32)

    @field_validator("nickname", mode="before")
    @classmethod
    def check_nickname(cls, value: str) -> str:
        return sanitize_nickname(value)

    @field_validator("avatar_id", mode="before")
    @classmethod
    def check_avatar(cls, value: str | None) -> str | None:
        return sanitize_avatar(value)


class WSClientEnvelope(BaseModel):
    type: str = Field(min_length=1, max_length=60)
    request_id: str | None = Field(default=None, max_length=64)
    payload: dict[str, Any] = Field(default_factory=dict)
