from __future__ import annotations

from fastapi import APIRouter, Depends, Header, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_db
from app.db.models import MatchHistory
from app.games.base import GameError
from app.services.rate_limiter import enforce_ip_rate_limit
from app.services.room_manager import RoomManager

router = APIRouter(prefix="/api/v1/rooms", tags=["history"])


@router.get("/{room_code}/history")
async def get_room_history(
    room_code: str,
    request: Request,
    x_player_token: str | None = Header(default=None, alias="X-Player-Token"),
    session: AsyncSession = Depends(get_db),
) -> dict:
    enforce_ip_rate_limit(request, scope="room_history", rate_per_min=30, burst=15)
    manager: RoomManager = request.app.state.room_manager
    try:
        room, _ = manager.authenticate_token(room_code, x_player_token)
    except GameError as exc:
        raise HTTPException(
            status_code=exc.status_code,
            detail={
                "code": exc.code,
                "message_en": exc.message_en,
                "message_bn": exc.message_bn,
            },
        )

    stmt = (
        select(MatchHistory)
        .where(MatchHistory.room_code == room.code)
        .order_by(MatchHistory.ended_at.desc())
        .limit(25)
    )
    rows = (await session.scalars(stmt)).all()
    return {
        "room_code": room.code,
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
