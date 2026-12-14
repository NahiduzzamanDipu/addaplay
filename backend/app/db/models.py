from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, JSON, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def gen_uuid() -> str:
    return str(uuid.uuid4())


class ContentPack(Base):
    __tablename__ = "content_packs"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=gen_uuid)
    slug: Mapped[str] = mapped_column(String(80), unique=True, index=True, nullable=False)
    game_type: Mapped[str] = mapped_column(String(40), index=True, nullable=False)
    title_en: Mapped[str] = mapped_column(String(120), nullable=False)
    title_bn: Mapped[str] = mapped_column(String(120), nullable=False)
    description_en: Mapped[str] = mapped_column(String(300), default="", nullable=False)
    description_bn: Mapped[str] = mapped_column(String(300), default="", nullable=False)
    cultural_mode: Mapped[str] = mapped_column(
        String(40), index=True, default="general_bd", nullable=False
    )
    is_builtin: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    owner_token_hash: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    word_pairs: Mapped[list[WordPair]] = relationship(
        back_populates="pack", cascade="all, delete-orphan", lazy="selectin"
    )
    prompt_items: Mapped[list[PromptItem]] = relationship(
        back_populates="pack", cascade="all, delete-orphan", lazy="selectin"
    )


class WordPair(Base):
    __tablename__ = "word_pairs"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=gen_uuid)
    pack_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("content_packs.id", ondelete="CASCADE"), index=True, nullable=False
    )
    category_en: Mapped[str] = mapped_column(String(80), nullable=False)
    category_bn: Mapped[str] = mapped_column(String(80), nullable=False)
    common_word_en: Mapped[str] = mapped_column(String(80), nullable=False)
    common_word_bn: Mapped[str] = mapped_column(String(80), nullable=False)
    common_aliases: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    spy_word_en: Mapped[str] = mapped_column(String(80), nullable=False)
    spy_word_bn: Mapped[str] = mapped_column(String(80), nullable=False)
    difficulty: Mapped[str] = mapped_column(String(20), index=True, default="medium", nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )

    pack: Mapped[ContentPack] = relationship(back_populates="word_pairs")


class PromptItem(Base):
    __tablename__ = "prompt_items"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=gen_uuid)
    pack_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("content_packs.id", ondelete="CASCADE"), index=True, nullable=False
    )
    prompt_type: Mapped[str] = mapped_column(String(30), index=True, nullable=False)
    text_en: Mapped[str] = mapped_column(String(400), nullable=False)
    text_bn: Mapped[str] = mapped_column(String(400), nullable=False)
    intensity: Mapped[str] = mapped_column(String(20), default="fun", nullable=False)
    cultural_mode: Mapped[str] = mapped_column(
        String(40), index=True, default="general_bd", nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )

    pack: Mapped[ContentPack] = relationship(back_populates="prompt_items")


class RoomRecord(Base):
    __tablename__ = "room_records"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=gen_uuid)
    room_code: Mapped[str] = mapped_column(String(6), unique=True, index=True, nullable=False)
    privacy: Mapped[str] = mapped_column(String(16), default="private", nullable=False)
    max_players: Mapped[int] = mapped_column(Integer, default=25, nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="lobby", nullable=False)
    host_nickname: Mapped[str] = mapped_column(String(40), nullable=False)
    selected_game: Mapped[str | None] = mapped_column(String(40), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )
    closed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class MatchHistory(Base):
    __tablename__ = "match_histories"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=gen_uuid)
    room_code: Mapped[str] = mapped_column(String(6), index=True, nullable=False)
    game_type: Mapped[str] = mapped_column(String(40), index=True, nullable=False)
    winner_summary_en: Mapped[str] = mapped_column(String(240), nullable=False)
    winner_summary_bn: Mapped[str] = mapped_column(String(240), nullable=False)
    rounds_played: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    player_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    result_payload: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    started_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )
    ended_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )

    player_scores: Mapped[list[MatchPlayerScore]] = relationship(
        back_populates="match", cascade="all, delete-orphan", lazy="selectin"
    )


class MatchPlayerScore(Base):
    __tablename__ = "match_player_scores"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=gen_uuid)
    match_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("match_histories.id", ondelete="CASCADE"), index=True, nullable=False
    )
    nickname: Mapped[str] = mapped_column(String(40), nullable=False)
    avatar_id: Mapped[str] = mapped_column(String(40), nullable=False)
    score: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    is_winner: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    role: Mapped[str | None] = mapped_column(String(40), nullable=True)

    match: Mapped[MatchHistory] = relationship(back_populates="player_scores")
