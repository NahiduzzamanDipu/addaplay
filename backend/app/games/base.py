from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Any


class GameError(Exception):
    """Domain validation error returned to clients with bilingual messages."""

    def __init__(
        self,
        code: str,
        message_en: str,
        message_bn: str,
        status_code: int = 400,
    ) -> None:
        super().__init__(message_en)
        self.code = code
        self.message_en = message_en
        self.message_bn = message_bn
        self.status_code = status_code


@dataclass(slots=True)
class RoomPlayer:
    id: str
    nickname: str
    avatar_id: str
    is_host: bool = False
    ready: bool = False
    connection_status: str = "connected"  # connected | reconnecting | disconnected
    score: int = 0
    joined_order: int = 0

    def to_public_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "nickname": self.nickname,
            "avatar_id": self.avatar_id,
            "is_host": self.is_host,
            "ready": self.ready,
            "connection_status": self.connection_status,
            "score": self.score,
        }


@dataclass(slots=True)
class TimerSpec:
    phase: str
    seconds: float
    timer_token: str


@dataclass(slots=True)
class EngineEvent:
    kind: str
    text_en: str
    text_bn: str
    data: dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        return {
            "kind": self.kind,
            "text_en": self.text_en,
            "text_bn": self.text_bn,
            "data": self.data,
        }


@dataclass(slots=True)
class EngineTransition:
    state: dict[str, Any]
    events: list[EngineEvent] = field(default_factory=list)
    next_timer: TimerSpec | None = None
    clear_timer: bool = False
    finished: bool = False


@dataclass(slots=True)
class MatchResultData:
    winner_summary_en: str
    winner_summary_bn: str
    rounds_played: int
    player_scores: list[dict[str, Any]]
    result_payload: dict[str, Any]


@dataclass(slots=True)
class GameMetadata:
    id: str
    slug: str
    name_en: str
    name_bn: str
    tagline_en: str
    tagline_bn: str
    description_en: str
    description_bn: str
    category_id: str
    category_en: str
    category_bn: str
    min_players: int
    max_players: int
    duration_minutes: str
    difficulty: str  # Easy | Medium | Strategic
    accent_from: str
    accent_to: str
    theme_key: str
    playable: bool
    featured: bool = False
    popular: bool = False
    rules_en: list[str] = field(default_factory=list)
    rules_bn: list[str] = field(default_factory=list)
    content_pack_type: str | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "slug": self.slug,
            "name_en": self.name_en,
            "name_bn": self.name_bn,
            "tagline_en": self.tagline_en,
            "tagline_bn": self.tagline_bn,
            "description_en": self.description_en,
            "description_bn": self.description_bn,
            "category_id": self.category_id,
            "category_en": self.category_en,
            "category_bn": self.category_bn,
            "min_players": self.min_players,
            "max_players": self.max_players,
            "duration_minutes": self.duration_minutes,
            "difficulty": self.difficulty,
            "accent_from": self.accent_from,
            "accent_to": self.accent_to,
            "theme_key": self.theme_key,
            "playable": self.playable,
            "featured": self.featured,
            "popular": self.popular,
            "rules_en": self.rules_en,
            "rules_bn": self.rules_bn,
            "content_pack_type": self.content_pack_type,
        }


class BaseGameEngine(ABC):
    """Contract for every pluggable AddaPlay multiplayer game."""

    game_id: str
    meta: GameMetadata

    @abstractmethod
    def default_settings(self) -> dict[str, Any]:
        """Return default settings dictionary."""

    @abstractmethod
    def validate_settings(self, settings: dict[str, Any], player_count: int) -> dict[str, Any]:
        """Normalize and validate host-configured settings."""

    def validate_start(self, players: list[RoomPlayer], settings: dict[str, Any]) -> None:
        if len(players) < self.meta.min_players:
            raise GameError(
                "NOT_ENOUGH_PLAYERS",
                f"At least {self.meta.min_players} players are required to start {self.meta.name_en}.",
                f"{self.meta.name_bn} শুরু করতে কমপক্ষে {self.meta.min_players} জন খেলোয়াড় প্রয়োজন।",
            )
        if len(players) > self.meta.max_players:
            raise GameError(
                "TOO_MANY_PLAYERS",
                f"At most {self.meta.max_players} players can play {self.meta.name_en}.",
                f"{self.meta.name_bn} সর্বোচ্চ {self.meta.max_players} জন খেলতে পারবে।",
            )
        self.validate_settings(settings, len(players))

    @abstractmethod
    def initialize(
        self,
        players: list[RoomPlayer],
        settings: dict[str, Any],
        content: dict[str, Any],
    ) -> EngineTransition:
        """Build initial JSON-serializable game state and optional starting timer."""

    @abstractmethod
    def handle_action(
        self,
        state: dict[str, Any],
        actor_id: str,
        action: str,
        data: dict[str, Any],
        is_host: bool,
        players: dict[str, RoomPlayer],
    ) -> EngineTransition:
        """Process a validated player or host action."""

    @abstractmethod
    def handle_timeout(
        self,
        state: dict[str, Any],
        expected_phase: str,
        timer_token: str,
        players: dict[str, RoomPlayer],
    ) -> EngineTransition:
        """Handle phase timer expiry safely."""

    @abstractmethod
    def handle_player_leave(
        self,
        state: dict[str, Any],
        player_id: str,
        players: dict[str, RoomPlayer],
    ) -> EngineTransition:
        """Adjust active turn/vote/win state when a player disconnects permanently or is kicked."""

    @abstractmethod
    def serialize_public_state(
        self,
        state: dict[str, Any],
        players: dict[str, RoomPlayer],
    ) -> dict[str, Any]:
        """Return strictly public state visible to everyone in the room (NEVER leak secrets)."""

    @abstractmethod
    def serialize_private_state(
        self,
        state: dict[str, Any],
        player_id: str,
    ) -> dict[str, Any]:
        """Return strictly private state intended ONLY for `player_id`."""

    @abstractmethod
    def build_results(
        self,
        state: dict[str, Any],
        players: dict[str, RoomPlayer],
    ) -> MatchResultData:
        """Build sanitized post-game results summary and player score updates."""
