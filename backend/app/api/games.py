from __future__ import annotations

from fastapi import APIRouter, HTTPException

from app.games.registry import GAME_CATEGORIES, GAME_REGISTRY

router = APIRouter(prefix="/api/v1/games", tags=["games"])


@router.get("")
async def list_games(category: str | None = None, playable_only: bool = False) -> dict:
    games = GAME_REGISTRY.list_catalog()
    if category and category != "all":
        games = [g for g in games if g["category_id"] == category]
    if playable_only:
        games = [g for g in games if g["playable"]]
    return {
        "categories": GAME_CATEGORIES,
        "games": games,
        "total": len(games),
    }


@router.get("/{identifier}")
async def get_game(identifier: str) -> dict:
    game = GAME_REGISTRY.get_by_slug_or_id(identifier)
    if game is None:
        raise HTTPException(
            status_code=404,
            detail={
                "code": "GAME_NOT_FOUND",
                "message_en": "Game not found in the AddaPlay catalog.",
                "message_bn": "আড্ডাপ্লে লাইব্রেরিতে এই খেলাটি পাওয়া যায়নি।",
            },
        )
    return {"game": game}
