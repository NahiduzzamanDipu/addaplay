from __future__ import annotations

from fastapi import APIRouter, Depends, Header, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_db
from app.schemas.packs import PackCreateRequest, PackUpdateRequest
from app.services import pack_service

router = APIRouter(prefix="/api/v1/packs", tags=["packs"])


@router.get("")
async def list_packs(
    game_type: str | None = None,
    cultural_mode: str | None = None,
    x_creator_token: str | None = Header(default=None, alias="X-Creator-Token"),
    session: AsyncSession = Depends(get_db),
) -> dict:
    packs = await pack_service.list_packs(
        session,
        game_type=game_type,
        cultural_mode=cultural_mode,
        creator_token=x_creator_token,
    )
    return {"packs": packs, "total": len(packs)}


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_pack(
    payload: PackCreateRequest,
    x_creator_token: str | None = Header(default=None, alias="X-Creator-Token"),
    session: AsyncSession = Depends(get_db),
) -> dict:
    pack = await pack_service.create_pack(session, payload, x_creator_token)
    return {"pack": pack}


@router.put("/{pack_id}")
async def update_pack(
    pack_id: str,
    payload: PackUpdateRequest,
    x_creator_token: str | None = Header(default=None, alias="X-Creator-Token"),
    session: AsyncSession = Depends(get_db),
) -> dict:
    pack = await pack_service.update_pack(session, pack_id, payload, x_creator_token)
    return {"pack": pack}


@router.delete("/{pack_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_pack(
    pack_id: str,
    x_creator_token: str | None = Header(default=None, alias="X-Creator-Token"),
    session: AsyncSession = Depends(get_db),
) -> Response:
    await pack_service.delete_pack(session, pack_id, x_creator_token)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
