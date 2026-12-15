from __future__ import annotations

import asyncio

import httpx
import pytest


def test_create_inspect_and_join_room(client):
    # Act — create
    create_res = client.post(
        "/api/v1/rooms",
        json={
            "nickname": "Dipu",
            "avatar_id": "tiger",
            "max_players": 4,
            "privacy": "public",
        },
    )

    # Assert — create
    assert create_res.status_code == 201
    created = create_res.json()
    code = created["room_code"]
    assert len(code) == 6
    assert created["is_host"] is True
    assert created["session_token"]

    # Act — inspect & public list
    inspect_res = client.get(f"/api/v1/rooms/{code}")
    public_res = client.get("/api/v1/rooms/public")

    assert inspect_res.status_code == 200
    assert inspect_res.json()["joinable"] is True
    assert any(r["code"] == code for r in public_res.json()["rooms"])

    # Act — join
    join_res = client.post(
        f"/api/v1/rooms/{code}/join",
        json={"nickname": "Tania", "avatar_id": "mango"},
    )
    assert join_res.status_code == 200
    joined = join_res.json()
    assert joined["is_host"] is False
    assert len(joined["players"]) == 2

    # Act — verify /me session route protection
    me_ok = client.get(
        f"/api/v1/rooms/{code}/me",
        headers={"X-Player-Token": joined["session_token"]},
    )
    me_bad = client.get(
        f"/api/v1/rooms/{code}/me",
        headers={"X-Player-Token": "wrong-token"},
    )
    assert me_ok.status_code == 200
    assert me_ok.json()["you"]["nickname"] == "Tania"
    assert me_bad.status_code == 401


@pytest.mark.parametrize("bad_code", ["123", "TOOLONGCODE", "AB$123"])
def test_invalid_room_code_returns_400(client, bad_code):
    # Act
    res = client.post(
        f"/api/v1/rooms/{bad_code}/join",
        json={"nickname": "Rafiq", "avatar_id": "chai"},
    )

    # Assert
    assert res.status_code == 400
    assert res.json()["detail"]["code"] == "INVALID_ROOM_CODE"


def test_room_not_found_returns_404(client):
    # Act
    res = client.post(
        "/api/v1/rooms/ZZZZ99/join",
        json={"nickname": "Rafiq", "avatar_id": "chai"},
    )

    # Assert
    assert res.status_code == 404
    assert res.json()["detail"]["code"] == "ROOM_NOT_FOUND"


def test_duplicate_nickname_and_room_full_errors(client):
    # Arrange
    created = client.post(
        "/api/v1/rooms",
        json={"nickname": "Nabila", "avatar_id": "star", "max_players": 2, "privacy": "private"},
    ).json()
    code = created["room_code"]

    # Act — duplicate nickname (case-insensitive)
    dup_res = client.post(
        f"/api/v1/rooms/{code}/join",
        json={"nickname": "  nabila ", "avatar_id": "fox"},
    )
    assert dup_res.status_code == 409
    assert dup_res.json()["detail"]["code"] == "DUPLICATE_NICKNAME"

    # Act — second player fills room
    p2 = client.post(
        f"/api/v1/rooms/{code}/join",
        json={"nickname": "Farhan", "avatar_id": "cricket"},
    )
    assert p2.status_code == 200

    # Act — third player rejected as ROOM_FULL
    p3 = client.post(
        f"/api/v1/rooms/{code}/join",
        json={"nickname": "Sadia", "avatar_id": "owl"},
    )
    assert p3.status_code == 409
    assert p3.json()["detail"]["code"] == "ROOM_FULL"


async def test_two_players_joining_last_seat_simultaneously(app):
    # Arrange — room with max_players = 2 (1 seat left after host)
    async with app.router.lifespan_context(app):
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as ac:
            created = (
                await ac.post(
                    "/api/v1/rooms",
                    json={"nickname": "HostOne", "avatar_id": "tiger", "max_players": 2, "privacy": "private"},
                )
            ).json()
            code = created["room_code"]

            # Act — concurrent join requests racing for the last seat
            res1, res2 = await asyncio.gather(
                ac.post(f"/api/v1/rooms/{code}/join", json={"nickname": "CousinA", "avatar_id": "mango"}),
                ac.post(f"/api/v1/rooms/{code}/join", json={"nickname": "CousinB", "avatar_id": "chai"}),
            )

            # Assert — strictly one succeeds (200) and one gets ROOM_FULL (409)
            statuses = sorted([res1.status_code, res2.status_code])
            assert statuses == [200, 409]
            failed = res1 if res1.status_code == 409 else res2
            assert failed.json()["detail"]["code"] == "ROOM_FULL"


async def test_ludo_rejects_the_seventh_simultaneous_join(app):
    async with app.router.lifespan_context(app):
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as ac:
            created = await ac.post(
                "/api/v1/rooms",
                json={"nickname": "LudoHost", "max_players": 6, "privacy": "private", "selected_game": "ludo"},
            )
            code = created.json()["room_code"]
            for index in range(2, 6):
                joined = await ac.post(f"/api/v1/rooms/{code}/join", json={"nickname": f"Ludo{index}"})
                assert joined.status_code == 200

            res1, res2 = await asyncio.gather(
                ac.post(f"/api/v1/rooms/{code}/join", json={"nickname": "LudoFive"}),
                ac.post(f"/api/v1/rooms/{code}/join", json={"nickname": "LudoSix"}),
            )
            assert sorted([res1.status_code, res2.status_code]) == [200, 409]
            inspect = await ac.get(f"/api/v1/rooms/{code}")
            assert inspect.json()["room"]["player_count"] == 6
            assert inspect.json()["room"]["max_players"] == 6


def test_room_supports_25_players_with_unique_avatars_and_rejects_26th(client):
    # Ludo has its own six-seat cap; the other large-room games retain 25 seats.
    catalog = client.get("/api/v1/games").json()["games"]
    assert len(catalog) == 13
    assert all(g["max_players"] == (6 if g["id"] == "ludo" else 25) for g in catalog)

    ludo_too_big = client.post(
        "/api/v1/rooms",
        json={"nickname": "LudoHost", "max_players": 7, "privacy": "private", "selected_game": "ludo"},
    )
    assert ludo_too_big.status_code == 422
    assert ludo_too_big.json()["detail"]["code"] == "INVALID_PLAYER_LIMIT"

    ludo_room = client.post(
        "/api/v1/rooms",
        json={"nickname": "LudoHost", "max_players": 6, "privacy": "private", "selected_game": "ludo"},
    )
    assert ludo_room.status_code == 201
    ludo_code = ludo_room.json()["room_code"]
    for idx in range(2, 7):
        assert client.post(f"/api/v1/rooms/{ludo_code}/join", json={"nickname": f"Ludo{idx}"}).status_code == 200
    full_ludo = client.post(f"/api/v1/rooms/{ludo_code}/join", json={"nickname": "LudoSeven"})
    assert full_ludo.status_code == 409
    assert full_ludo.json()["detail"]["code"] == "ROOM_FULL"
    assert full_ludo.json()["detail"]["message_en"] == "This Ludo room is full. Maximum 6 players allowed."

    # Creating room with >25 players rejected by schema
    too_big = client.post(
        "/api/v1/rooms",
        json={"nickname": "HostBig", "max_players": 26, "privacy": "private"},
    )
    assert too_big.status_code == 422

    # Create room with default/25 max players & optional spy_count=3
    created = client.post(
        "/api/v1/rooms",
        json={
            "nickname": "HostDipu",
            "max_players": 25,
            "privacy": "private",
            "selected_game": "guess_the_spy",
            "game_settings": {"spy_count": 3},
        },
    )
    assert created.status_code == 201
    host_data = created.json()
    code = host_data["room_code"]
    assert host_data["room"]["max_players"] == 25
    assert host_data["room"]["game_settings"]["spy_count"] == 3

    avatars = [host_data["avatar_id"]]
    for idx in range(2, 26):
        res = client.post(f"/api/v1/rooms/{code}/join", json={"nickname": f"Cousin{idx}"})
        assert res.status_code == 200
        avatars.append(res.json()["avatar_id"])

    # All 25 players joined with 25 unique avatars
    assert len(avatars) == 25
    assert len(set(avatars)) == 25

    # 26th player gets ROOM_FULL
    extra = client.post(f"/api/v1/rooms/{code}/join", json={"nickname": "Cousin26"})
    assert extra.status_code == 409
    assert extra.json()["detail"]["code"] == "ROOM_FULL"
