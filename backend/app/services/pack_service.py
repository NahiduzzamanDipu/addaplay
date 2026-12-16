from __future__ import annotations

import hashlib
import hmac
import re
import secrets
from typing import Any

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import ContentPack, PromptItem, WordPair
from app.schemas.packs import PackCreateRequest, PackUpdateRequest


def hash_creator_token(token: str | None) -> str | None:
    if not token or not token.strip():
        return None
    return hashlib.sha256(token.strip().encode("utf-8")).hexdigest()


def make_slug(title: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")[:48] or "custom-pack"
    suffix = secrets.token_hex(3)
    return f"{base}-{suffix}"


def _category_key(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", value.casefold()).strip("-")


def prefer_unseen_word_pairs(word_pairs: list[dict[str, Any]], recent_ids: set[str]) -> list[dict[str, Any]]:
    """Avoid recent repeats when a category has alternatives; never empty a small pack."""
    fresh = [pair for pair in word_pairs if str(pair.get("id", "")) not in recent_ids]
    return fresh or word_pairs


def serialize_pack(pack: ContentPack, creator_token_hash: str | None = None) -> dict[str, Any]:
    can_edit = (
        not pack.is_builtin
        and creator_token_hash is not None
        and pack.owner_token_hash is not None
        and hmac.compare_digest(pack.owner_token_hash, creator_token_hash)
    )
    return {
        "id": pack.id,
        "slug": pack.slug,
        "game_type": pack.game_type,
        "title_en": pack.title_en,
        "title_bn": pack.title_bn,
        "description_en": pack.description_en,
        "description_bn": pack.description_bn,
        "cultural_mode": pack.cultural_mode,
        "is_builtin": pack.is_builtin,
        "can_edit": can_edit,
        "item_count": len(pack.word_pairs) if pack.game_type == "word_pairs" else len(pack.prompt_items),
        "word_pairs": [
            {
                "id": wp.id,
                "category_en": wp.category_en,
                "category_bn": wp.category_bn,
                "common_word_en": wp.common_word_en,
                "common_word_bn": wp.common_word_bn,
                "common_aliases": wp.common_aliases or [],
                "spy_word_en": wp.spy_word_en,
                "spy_word_bn": wp.spy_word_bn,
                "difficulty": wp.difficulty,
            }
            for wp in pack.word_pairs
        ],
        "prompt_items": [
            {
                "id": item.id,
                "prompt_type": item.prompt_type,
                "text_en": item.text_en,
                "text_bn": item.text_bn,
                "intensity": item.intensity,
                "cultural_mode": item.cultural_mode,
            }
            for item in pack.prompt_items
        ],
        "created_at": pack.created_at.isoformat() if pack.created_at else None,
        "updated_at": pack.updated_at.isoformat() if pack.updated_at else None,
    }


async def list_packs(
    session: AsyncSession,
    game_type: str | None = None,
    cultural_mode: str | None = None,
    creator_token: str | None = None,
) -> list[dict[str, Any]]:
    stmt = select(ContentPack).order_by(ContentPack.is_builtin.desc(), ContentPack.created_at.asc())
    if game_type:
        stmt = stmt.where(ContentPack.game_type == game_type)
    if cultural_mode and cultural_mode != "all":
        stmt = stmt.where(ContentPack.cultural_mode == cultural_mode)
    result = await session.scalars(stmt)
    token_hash = hash_creator_token(creator_token)
    return [serialize_pack(p, token_hash) for p in result.all()]


async def create_pack(
    session: AsyncSession,
    payload: PackCreateRequest,
    creator_token: str | None,
    max_custom_packs: int = 200,
) -> dict[str, Any]:
    token_hash = hash_creator_token(creator_token)
    if not token_hash:
        raise HTTPException(
            status_code=400,
            detail={
                "code": "MISSING_CREATOR_TOKEN",
                "message_en": "X-Creator-Token header is required to create a custom pack.",
                "message_bn": "কাস্টম প্যাক তৈরি করতে X-Creator-Token প্রয়োজন।",
            },
        )

    custom_count = await session.scalar(
        select(func.count()).select_from(ContentPack).where(ContentPack.is_builtin.is_(False))
    )
    if (custom_count or 0) >= max_custom_packs:
        raise HTTPException(
            status_code=429,
            detail={
                "code": "PACK_LIMIT_REACHED",
                "message_en": "Custom pack storage limit reached on this server.",
                "message_bn": "এই সার্ভারে কাস্টম প্যাকের সর্বোচ্চ সীমা পূর্ণ হয়েছে।",
            },
        )

    if payload.game_type == "word_pairs" and not payload.word_pairs:
        raise HTTPException(
            status_code=400,
            detail={
                "code": "EMPTY_PACK",
                "message_en": "Please include at least one word pair.",
                "message_bn": "কমপক্ষে এক জোড়া শব্দ যোগ করুন।",
            },
        )
    if payload.game_type != "word_pairs" and not payload.prompt_items:
        raise HTTPException(
            status_code=400,
            detail={
                "code": "EMPTY_PACK",
                "message_en": "Please include at least one question or prompt.",
                "message_bn": "কমপক্ষে একটি প্রশ্ন বা চ্যালেঞ্জ যোগ করুন।",
            },
        )

    pack = ContentPack(
        slug=make_slug(payload.title_en),
        game_type=payload.game_type,
        title_en=payload.title_en,
        title_bn=payload.title_bn,
        description_en=payload.description_en,
        description_bn=payload.description_bn,
        cultural_mode=payload.cultural_mode,
        is_builtin=False,
        owner_token_hash=token_hash,
    )
    session.add(pack)
    await session.flush()

    for wp in payload.word_pairs:
        session.add(
            WordPair(
                pack_id=pack.id,
                category_en=wp.category_en,
                category_bn=wp.category_bn,
                common_word_en=wp.common_word_en,
                common_word_bn=wp.common_word_bn,
                common_aliases=wp.common_aliases,
                spy_word_en=wp.spy_word_en,
                spy_word_bn=wp.spy_word_bn,
                difficulty=wp.difficulty,
            )
        )

    for item in payload.prompt_items:
        session.add(
            PromptItem(
                pack_id=pack.id,
                prompt_type=item.prompt_type,
                text_en=item.text_en,
                text_bn=item.text_bn,
                intensity=item.intensity,
                cultural_mode=item.cultural_mode,
            )
        )

    await session.commit()
    await session.refresh(pack)
    return serialize_pack(pack, token_hash)


async def update_pack(
    session: AsyncSession,
    pack_id: str,
    payload: PackUpdateRequest,
    creator_token: str | None,
) -> dict[str, Any]:
    pack = await session.get(ContentPack, pack_id)
    if pack is None:
        raise HTTPException(
            status_code=404,
            detail={
                "code": "PACK_NOT_FOUND",
                "message_en": "Content pack not found.",
                "message_bn": "কনটেন্ট প্যাক পাওয়া যায়নি।",
            },
        )
    token_hash = hash_creator_token(creator_token)
    if pack.is_builtin:
        raise HTTPException(
            status_code=403,
            detail={
                "code": "BUILTIN_PACK_IMMUTABLE",
                "message_en": "Built-in AddaPlay packs cannot be modified.",
                "message_bn": "বিল্ট-ইন আড্ডাপ্লে প্যাক পরিবর্তন করা যাবে না।",
            },
        )
    if not token_hash or not pack.owner_token_hash or not hmac.compare_digest(pack.owner_token_hash, token_hash):
        raise HTTPException(
            status_code=403,
            detail={
                "code": "PACK_FORBIDDEN",
                "message_en": "Only the device that created this custom pack can edit it.",
                "message_bn": "শুধুমাত্র যে ডিভাইস থেকে প্যাকটি তৈরি করা হয়েছে, সেখান থেকেই এডিট করা যাবে।",
            },
        )

    if payload.title_en is not None:
        pack.title_en = payload.title_en
    if payload.title_bn is not None:
        pack.title_bn = payload.title_bn
    if payload.description_en is not None:
        pack.description_en = payload.description_en
    if payload.description_bn is not None:
        pack.description_bn = payload.description_bn
    if payload.cultural_mode is not None:
        pack.cultural_mode = payload.cultural_mode

    if payload.word_pairs is not None and pack.game_type == "word_pairs":
        pack.word_pairs.clear()
        await session.flush()
        for wp in payload.word_pairs:
            pack.word_pairs.append(
                WordPair(
                    pack_id=pack.id,
                    category_en=wp.category_en,
                    category_bn=wp.category_bn,
                    common_word_en=wp.common_word_en,
                    common_word_bn=wp.common_word_bn,
                    common_aliases=wp.common_aliases,
                    spy_word_en=wp.spy_word_en,
                    spy_word_bn=wp.spy_word_bn,
                    difficulty=wp.difficulty,
                )
            )

    if payload.prompt_items is not None and pack.game_type != "word_pairs":
        pack.prompt_items.clear()
        await session.flush()
        for item in payload.prompt_items:
            pack.prompt_items.append(
                PromptItem(
                    pack_id=pack.id,
                    prompt_type=item.prompt_type,
                    text_en=item.text_en,
                    text_bn=item.text_bn,
                    intensity=item.intensity,
                    cultural_mode=item.cultural_mode,
                )
            )

    await session.commit()
    await session.refresh(pack)
    return serialize_pack(pack, token_hash)


async def delete_pack(
    session: AsyncSession,
    pack_id: str,
    creator_token: str | None,
) -> None:
    pack = await session.get(ContentPack, pack_id)
    if pack is None:
        raise HTTPException(
            status_code=404,
            detail={
                "code": "PACK_NOT_FOUND",
                "message_en": "Content pack not found.",
                "message_bn": "কনটেন্ট প্যাক পাওয়া যায়নি।",
            },
        )
    token_hash = hash_creator_token(creator_token)
    if pack.is_builtin:
        raise HTTPException(
            status_code=403,
            detail={
                "code": "BUILTIN_PACK_IMMUTABLE",
                "message_en": "Built-in AddaPlay packs cannot be deleted.",
                "message_bn": "বিল্ট-ইন আড্ডাপ্লে প্যাক মুছে ফেলা যাবে না।",
            },
        )
    if not token_hash or not pack.owner_token_hash or not hmac.compare_digest(pack.owner_token_hash, token_hash):
        raise HTTPException(
            status_code=403,
            detail={
                "code": "PACK_FORBIDDEN",
                "message_en": "Only the device that created this custom pack can delete it.",
                "message_bn": "শুধুমাত্র যে ডিভাইস থেকে প্যাকটি তৈরি করা হয়েছে, সেখান থেকেই মুছে ফেলা যাবে।",
            },
        )
    await session.delete(pack)
    await session.commit()


async def load_game_content(
    session: AsyncSession,
    game_id: str,
    settings: dict[str, Any],
) -> dict[str, Any]:
    """Fetch bilingual words or prompts from DB according to pack_id/cultural_mode/difficulty."""
    pack_id = settings.get("pack_id", "random")
    cultural_mode = settings.get("cultural_mode", "all")

    if game_id == "guess_the_spy":
        stmt = select(WordPair)
        if pack_id and pack_id != "random":
            # Allow selecting by pack UUID or slug
            pack = await session.scalar(
                select(ContentPack).where(
                    (ContentPack.id == pack_id) | (ContentPack.slug == pack_id)
                )
            )
            if not pack or pack.game_type != "word_pairs":
                return {"word_pairs": []}
            stmt = stmt.where(WordPair.pack_id == pack.id)
        difficulty = settings.get("difficulty", "mixed")
        if difficulty and difficulty != "mixed":
            stmt = stmt.where(WordPair.difficulty == difficulty)
        rows = list((await session.scalars(stmt)).all())
        category_id = str(settings.get("category_id", "all"))
        if category_id and category_id != "all":
            rows = [row for row in rows if _category_key(row.category_en) == category_id]

        return {
            "word_pairs": [
                {
                    "id": wp.id,
                    "category_en": wp.category_en,
                    "category_bn": wp.category_bn,
                    "common_word_en": wp.common_word_en,
                    "common_word_bn": wp.common_word_bn,
                    "common_aliases": wp.common_aliases or [],
                    "spy_word_en": wp.spy_word_en,
                    "spy_word_bn": wp.spy_word_bn,
                    "difficulty": wp.difficulty,
                }
                for wp in rows
            ]
        }

    if game_id == "truth_or_dare":
        stmt = select(PromptItem).where(PromptItem.prompt_type.in_(["truth", "dare"]))
        if pack_id and pack_id != "random":
            pack = await session.scalar(
                select(ContentPack).where(
                    (ContentPack.id == pack_id) | (ContentPack.slug == pack_id)
                )
            )
            if pack:
                stmt = stmt.where(PromptItem.pack_id == pack.id)
        elif cultural_mode and cultural_mode != "all":
            mode_rows = (await session.scalars(stmt.where(PromptItem.cultural_mode == cultural_mode))).all()
            if mode_rows:
                rows = mode_rows
            else:
                rows = (await session.scalars(stmt)).all()
        else:
            rows = (await session.scalars(stmt)).all()

        if "rows" not in locals():
            rows = (await session.scalars(stmt)).all()
        if not rows:
            rows = (
                await session.scalars(
                    select(PromptItem).where(PromptItem.prompt_type.in_(["truth", "dare"]))
                )
            ).all()

        intensity = settings.get("intensity", "all")
        if intensity == "mild":
            filtered = [r for r in rows if r.intensity == "mild"]
            if len(filtered) >= 4:
                rows = filtered
        elif intensity == "fun":
            filtered = [r for r in rows if r.intensity in ("mild", "fun")]
            if len(filtered) >= 4:
                rows = filtered

        return {
            "truths": [
                {
                    "id": r.id,
                    "text_en": r.text_en,
                    "text_bn": r.text_bn,
                    "intensity": r.intensity,
                    "cultural_mode": r.cultural_mode,
                }
                for r in rows
                if r.prompt_type == "truth"
            ],
            "dares": [
                {
                    "id": r.id,
                    "text_en": r.text_en,
                    "text_bn": r.text_bn,
                    "intensity": r.intensity,
                    "cultural_mode": r.cultural_mode,
                }
                for r in rows
                if r.prompt_type == "dare"
            ],
        }

    if game_id == "most_likely_to":
        stmt = select(PromptItem).where(PromptItem.prompt_type == "most_likely_to")
        if pack_id and pack_id != "random":
            pack = await session.scalar(
                select(ContentPack).where(
                    (ContentPack.id == pack_id) | (ContentPack.slug == pack_id)
                )
            )
            if pack:
                stmt = stmt.where(PromptItem.pack_id == pack.id)
        elif cultural_mode and cultural_mode != "all":
            mode_rows = (await session.scalars(stmt.where(PromptItem.cultural_mode == cultural_mode))).all()
            if len(mode_rows) >= 5:
                rows = mode_rows
            else:
                rows = (await session.scalars(stmt)).all()
        else:
            rows = (await session.scalars(stmt)).all()

        if "rows" not in locals():
            rows = (await session.scalars(stmt)).all()
        if not rows:
            rows = (
                await session.scalars(
                    select(PromptItem).where(PromptItem.prompt_type == "most_likely_to")
                )
            ).all()

        return {
            "questions": [
                {
                    "id": r.id,
                    "text_en": r.text_en,
                    "text_bn": r.text_bn,
                    "intensity": r.intensity,
                    "cultural_mode": r.cultural_mode,
                }
                for r in rows
            ]
        }

    return {}
