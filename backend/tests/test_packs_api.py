from __future__ import annotations

import pytest


VERBATIM_BANGLA_PROMPTS = [
    "কে সবচেয়ে বেশি দেরি করে?",
    "কে সবচেয়ে বেশি খাবার খায়?",
    "কে সবচেয়ে বেশি নাটক করে?",
    "কে পরিবারের সবচেয়ে বড় গোয়েন্দা?",
    "কে সবচেয়ে বেশি মোবাইল ব্যবহার করে?",
]


def test_health_and_games_catalog(client):
    # Act
    health_res = client.get("/api/v1/health")
    games_res = client.get("/api/v1/games")

    # Assert
    assert health_res.status_code == 200
    assert health_res.json()["status"] == "ok"

    assert games_res.status_code == 200
    body = games_res.json()
    assert body["total"] == 13
    assert len(body["categories"]) == 8
    playable_ids = {g["id"] for g in body["games"] if g["playable"]}
    assert playable_ids == {
        "guess_the_spy",
        "ludo",
        "killer_killer",
        "chor_police",
        "draw_and_guess",
        "snakes_and_ladders",
        "housie_bingo",
        "pass_the_bomb",
        "uno",
        "charades",
        "gk_quiz",
        "truth_or_dare",
        "most_likely_to",
    }


@pytest.mark.parametrize(
    "slug,expected_id",
    [
        ("guess-the-spy", "guess_the_spy"),
        ("ludo", "ludo"),
        ("killer-killer", "killer_killer"),
        ("chor-police", "chor_police"),
        ("draw-and-guess", "draw_and_guess"),
        ("snakes-and-ladders", "snakes_and_ladders"),
        ("housie-bingo", "housie_bingo"),
        ("pass-the-bomb", "pass_the_bomb"),
        ("truth-or-dare", "truth_or_dare"),
        ("most-likely-to", "most_likely_to"),
        ("uno", "uno"),
    ],
)
def test_get_game_detail_by_slug(client, slug, expected_id):
    # Act
    res = client.get(f"/api/v1/games/{slug}")

    # Assert
    assert res.status_code == 200
    assert res.json()["game"]["id"] == expected_id
    assert len(res.json()["game"]["rules_en"]) >= 3
    assert len(res.json()["game"]["rules_bn"]) >= 3


def test_seeded_packs_include_all_verbatim_bangla_prompts(client):
    # Act
    res = client.get("/api/v1/packs", params={"game_type": "most_likely_to"})

    # Assert
    assert res.status_code == 200
    packs = res.json()["packs"]
    assert len(packs) >= 3
    all_bn_texts = {
        item["text_bn"]
        for pack in packs
        for item in pack["prompt_items"]
    }
    for required_prompt in VERBATIM_BANGLA_PROMPTS:
        assert required_prompt in all_bn_texts


def test_guess_the_spy_word_library_covers_world_and_bangladesh_categories(client):
    response = client.get("/api/v1/packs", params={"game_type": "word_pairs"})
    assert response.status_code == 200
    packs = response.json()["packs"]
    world_pack = next(pack for pack in packs if pack["slug"] == "world-knowledge-mix")
    bd_pack = next(pack for pack in packs if pack["slug"] == "bangladesh-special-words")
    categories = {pair["category_en"] for pair in world_pack["word_pairs"]}
    assert {
        "Fruits",
        "Animals",
        "Food",
        "Countries",
        "Cities",
        "Sports",
        "Movies",
        "Technology",
        "Professions",
        "Household Items",
        "Famous Personalities",
        "General Knowledge",
        "Funny Words",
    } <= categories
    assert {pair["category_bn"] for pair in bd_pack["word_pairs"]} >= {"বাংলাদেশ স্পেশাল", "মজার শব্দ"}


def test_custom_pack_crud_and_creator_ownership(client):
    # Arrange
    owner_headers = {"X-Creator-Token": "device-owner-123"}
    other_headers = {"X-Creator-Token": "device-stranger-999"}
    payload = {
        "game_type": "word_pairs",
        "title_en": "Noakhali Cousins Pack",
        "title_bn": "নোয়াখালী কাজিনস প্যাক",
        "description_en": "Inside jokes and local favorites",
        "description_bn": "কাজিনদের নিজস্ব মজার শব্দ",
        "cultural_mode": "cousins_night",
        "word_pairs": [
            {
                "category_en": "Food",
                "category_bn": "খাবার",
                "common_word_en": "Chotpoti",
                "common_word_bn": "চটপটি",
                "common_aliases": ["chotpoti"],
                "spy_word_en": "Fuchka",
                "spy_word_bn": "ফুচকা",
                "difficulty": "easy",
            }
        ],
    }

    # Act — create
    create_res = client.post("/api/v1/packs", json=payload, headers=owner_headers)
    assert create_res.status_code == 201
    created = create_res.json()["pack"]
    pack_id = created["id"]
    assert created["can_edit"] is True
    assert created["is_builtin"] is False

    # Act — stranger cannot edit or delete
    stranger_edit = client.put(
        f"/api/v1/packs/{pack_id}",
        json={"title_en": "Hacked Pack"},
        headers=other_headers,
    )
    stranger_del = client.delete(f"/api/v1/packs/{pack_id}", headers=other_headers)

    # Assert — 403 for stranger
    assert stranger_edit.status_code == 403
    assert stranger_del.status_code == 403

    # Act — owner edits and deletes
    owner_edit = client.put(
        f"/api/v1/packs/{pack_id}",
        json={"title_en": "Updated Cousins Pack"},
        headers=owner_headers,
    )
    assert owner_edit.status_code == 200
    assert owner_edit.json()["pack"]["title_en"] == "Updated Cousins Pack"

    owner_del = client.delete(f"/api/v1/packs/{pack_id}", headers=owner_headers)
    assert owner_del.status_code == 204


def test_builtin_pack_cannot_be_edited_or_deleted(client):
    # Arrange
    packs = client.get("/api/v1/packs").json()["packs"]
    builtin_id = next(p["id"] for p in packs if p["is_builtin"])
    headers = {"X-Creator-Token": "any-device-token"}

    # Act
    edit_res = client.put(
        f"/api/v1/packs/{builtin_id}",
        json={"title_en": "Overwrite Builtin"},
        headers=headers,
    )
    del_res = client.delete(f"/api/v1/packs/{builtin_id}", headers=headers)

    # Assert
    assert edit_res.status_code == 403
    assert del_res.status_code == 403
