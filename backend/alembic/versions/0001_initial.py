"""Initial AddaPlay schema

Revision ID: 0001_initial
Revises:
Create Date: 2026-12-13
"""
from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0001_initial"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "content_packs",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("slug", sa.String(length=80), nullable=False, unique=True),
        sa.Column("game_type", sa.String(length=40), nullable=False),
        sa.Column("title_en", sa.String(length=120), nullable=False),
        sa.Column("title_bn", sa.String(length=120), nullable=False),
        sa.Column("description_en", sa.String(length=300), nullable=False),
        sa.Column("description_bn", sa.String(length=300), nullable=False),
        sa.Column("cultural_mode", sa.String(length=40), nullable=False),
        sa.Column("is_builtin", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("owner_token_hash", sa.String(length=64), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_content_packs_slug", "content_packs", ["slug"], unique=True)
    op.create_index("ix_content_packs_game_type", "content_packs", ["game_type"])
    op.create_index("ix_content_packs_cultural_mode", "content_packs", ["cultural_mode"])
    op.create_index("ix_content_packs_owner_token_hash", "content_packs", ["owner_token_hash"])

    op.create_table(
        "word_pairs",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column(
            "pack_id",
            sa.String(length=36),
            sa.ForeignKey("content_packs.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("category_en", sa.String(length=80), nullable=False),
        sa.Column("category_bn", sa.String(length=80), nullable=False),
        sa.Column("common_word_en", sa.String(length=80), nullable=False),
        sa.Column("common_word_bn", sa.String(length=80), nullable=False),
        sa.Column("common_aliases", sa.JSON(), nullable=False),
        sa.Column("spy_word_en", sa.String(length=80), nullable=False),
        sa.Column("spy_word_bn", sa.String(length=80), nullable=False),
        sa.Column("difficulty", sa.String(length=20), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_word_pairs_pack_id", "word_pairs", ["pack_id"])
    op.create_index("ix_word_pairs_difficulty", "word_pairs", ["difficulty"])

    op.create_table(
        "prompt_items",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column(
            "pack_id",
            sa.String(length=36),
            sa.ForeignKey("content_packs.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("prompt_type", sa.String(length=30), nullable=False),
        sa.Column("text_en", sa.String(length=400), nullable=False),
        sa.Column("text_bn", sa.String(length=400), nullable=False),
        sa.Column("intensity", sa.String(length=20), nullable=False),
        sa.Column("cultural_mode", sa.String(length=40), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_prompt_items_pack_id", "prompt_items", ["pack_id"])
    op.create_index("ix_prompt_items_prompt_type", "prompt_items", ["prompt_type"])
    op.create_index("ix_prompt_items_cultural_mode", "prompt_items", ["cultural_mode"])

    op.create_table(
        "room_records",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("room_code", sa.String(length=6), nullable=False, unique=True),
        sa.Column("privacy", sa.String(length=16), nullable=False),
        sa.Column("max_players", sa.Integer(), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("host_nickname", sa.String(length=40), nullable=False),
        sa.Column("selected_game", sa.String(length=40), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("closed_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index("ix_room_records_room_code", "room_records", ["room_code"], unique=True)

    op.create_table(
        "match_histories",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("room_code", sa.String(length=6), nullable=False),
        sa.Column("game_type", sa.String(length=40), nullable=False),
        sa.Column("winner_summary_en", sa.String(length=240), nullable=False),
        sa.Column("winner_summary_bn", sa.String(length=240), nullable=False),
        sa.Column("rounds_played", sa.Integer(), nullable=False),
        sa.Column("player_count", sa.Integer(), nullable=False),
        sa.Column("result_payload", sa.JSON(), nullable=False),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("ended_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_match_histories_room_code", "match_histories", ["room_code"])
    op.create_index("ix_match_histories_game_type", "match_histories", ["game_type"])

    op.create_table(
        "match_player_scores",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column(
            "match_id",
            sa.String(length=36),
            sa.ForeignKey("match_histories.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("nickname", sa.String(length=40), nullable=False),
        sa.Column("avatar_id", sa.String(length=40), nullable=False),
        sa.Column("score", sa.Integer(), nullable=False),
        sa.Column("is_winner", sa.Boolean(), nullable=False),
        sa.Column("role", sa.String(length=40), nullable=True),
    )
    op.create_index("ix_match_player_scores_match_id", "match_player_scores", ["match_id"])


def downgrade() -> None:
    op.drop_table("match_player_scores")
    op.drop_table("match_histories")
    op.drop_table("room_records")
    op.drop_table("prompt_items")
    op.drop_table("word_pairs")
    op.drop_table("content_packs")
