from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_db
from app.db.models import MatchHistory

router = APIRouter(prefix="/api/v1/rooms", tags=["history"])


@router.get("/{room_code}/history")
async def get_room_history(room_code: str, session: AsyncSession = Depends(get_db)) -> dict:
    code = room_code.strip().upper()
    stmt = (
        select(MatchHistory)
        .where(MatchHistory.room_code == code)
        .order_by(MatchHistory.ended_at.desc())
        .limit(25)
    )
    rows = (await session.scalars(stmt)).all()
    return {
        "room_code": code,
        "matches": [
            {
                "id": row.id,
                "game_type": row.game_type,
                "winner_summary_en": row.winner_summary_en,
                "winner_summary_bn": row.winner_summary_bn,
                "rounds_played": row.rounds_played,
                "player_count": row.player_count,
                "result_payload": row.result_payload,
                "started_at": row.started_at.isoformat() if row.started_at else None,
                "ended_at": row.ended_at.isoformat() if row.ended_at else None,
            }
            for row in rows
        ],
    }
