from __future__ import annotations

import time


def _receive_until(ws, expected_type: str, predicate=None, max_messages: int = 20) -> dict:
    for _ in range(max_messages):
        msg = ws.receive_json()
        if msg["type"] == expected_type and (predicate is None or predicate(msg)):
            return msg
    raise AssertionError(f"Did not receive matching event '{expected_type}' within {max_messages} frames")


def test_realtime_lobby_sync_ready_kick_and_close(client):
    # Arrange
    host = client.post(
        "/api/v1/rooms",
        json={"nickname": "Arif", "avatar_id": "tiger", "max_players": 6, "privacy": "private"},
    ).json()
    code = host["room_code"]

    with client.websocket_connect(f"/ws/rooms/{code}?token={host['session_token']}") as ws_host:
        sync = ws_host.receive_json()
        assert sync["type"] == "state_sync"
        assert len(sync["payload"]["players"]) == 1

        # Act — Player 2 joins via REST and connects WS
        p2 = client.post(
            f"/api/v1/rooms/{code}/join",
            json={"nickname": "Mitu", "avatar_id": "lotus"},
        ).json()
        lobby_update = _receive_until(ws_host, "lobby_updated")
        assert len(lobby_update["payload"]["players"]) == 2

        with client.websocket_connect(f"/ws/rooms/{code}?token={p2['session_token']}") as ws_p2:
            p2_sync = ws_p2.receive_json()
            assert p2_sync["type"] == "state_sync"
            assert p2_sync["payload"]["you"]["nickname"] == "Mitu"

            # Act — P2 toggles ready
            ws_p2.send_json({"type": "toggle_ready", "payload": {"ready": True}})
            host_update = _receive_until(
                ws_host,
                "lobby_updated",
                predicate=lambda m: any(
                    p["nickname"] == "Mitu" and p["ready"] for p in m["payload"]["players"]
                ),
            )
            mitu = next(p for p in host_update["payload"]["players"] if p["nickname"] == "Mitu")
            assert mitu["ready"] is True

            # Act — Non-host cannot kick host
            ws_p2.send_json(
                {
                    "type": "host_kick_player",
                    "payload": {"target_player_id": host["player_id"]},
                }
            )
            err = _receive_until(ws_p2, "error")
            assert err["payload"]["code"] == "HOST_ONLY"

            # Act — Host kicks P2
            ws_host.send_json(
                {
                    "type": "host_kick_player",
                    "payload": {"target_player_id": p2["player_id"]},
                }
            )
            kicked = _receive_until(ws_p2, "player_kicked")
            assert kicked["type"] == "player_kicked"

        # Act — Host closes room
        ws_host.send_json({"type": "host_close_room", "payload": {}})
        closed = _receive_until(ws_host, "room_closed")
        assert closed["payload"]["reason"] == "closed_by_host"

    # Assert — closed room is no longer found
    assert client.get(f"/api/v1/rooms/{code}").status_code == 404


def test_host_disconnect_transfers_host_automatically(client):
    # Arrange
    host = client.post(
        "/api/v1/rooms",
        json={"nickname": "HostBhai", "avatar_id": "crown", "max_players": 5, "privacy": "private"},
    ).json()
    code = host["room_code"]
    p2 = client.post(
        f"/api/v1/rooms/{code}/join",
        json={"nickname": "CousinTwo", "avatar_id": "mango"},
    ).json()

    with client.websocket_connect(f"/ws/rooms/{code}?token={p2['session_token']}") as ws_p2:
        ws_p2.receive_json()  # state_sync

        with client.websocket_connect(f"/ws/rooms/{code}?token={host['session_token']}") as ws_host:
            ws_host.receive_json()  # state_sync
            # Host disconnects when exiting this inner context!

        # Wait slightly past host_reconnect_grace_seconds (0.2s in test_settings)
        time.sleep(0.32)
        transferred = _receive_until(ws_p2, "host_transferred")
        assert transferred["payload"]["new_host_id"] == p2["player_id"]
        assert transferred["payload"]["new_host_nickname"] == "CousinTwo"


def test_player_reconnect_restores_session(client):
    # Arrange
    host = client.post(
        "/api/v1/rooms",
        json={"nickname": "Sami", "avatar_id": "tiger", "max_players": 5, "privacy": "private"},
    ).json()
    code = host["room_code"]
    p2 = client.post(
        f"/api/v1/rooms/{code}/join",
        json={"nickname": "Raisa", "avatar_id": "panda"},
    ).json()

    with client.websocket_connect(f"/ws/rooms/{code}?token={host['session_token']}") as ws_host:
        ws_host.receive_json()

        # Connect & drop P2
        with client.websocket_connect(f"/ws/rooms/{code}?token={p2['session_token']}") as ws_p2:
            ws_p2.receive_json()

        status_ev = _receive_until(ws_host, "player_status_changed")
        assert status_ev["payload"]["connection_status"] in ("connected", "reconnecting")

        # Reconnect P2 within reconnect grace window
        with client.websocket_connect(f"/ws/rooms/{code}?token={p2['session_token']}") as ws_p2_again:
            sync = ws_p2_again.receive_json()
            assert sync["type"] == "state_sync"
            assert sync["payload"]["you"]["id"] == p2["player_id"]
            assert sync["payload"]["you"]["connection_status"] == "connected"


def test_multiple_rooms_run_simultaneously_isolated(client):
    # Arrange
    r1 = client.post(
        "/api/v1/rooms",
        json={"nickname": "RoomOneHost", "avatar_id": "tiger", "max_players": 4, "privacy": "private"},
    ).json()
    r2 = client.post(
        "/api/v1/rooms",
        json={"nickname": "RoomTwoHost", "avatar_id": "fox", "max_players": 4, "privacy": "private"},
    ).json()
    assert r1["room_code"] != r2["room_code"]

    # Act — join separate players into each room
    client.post(f"/api/v1/rooms/{r1['room_code']}/join", json={"nickname": "PlayerA", "avatar_id": "chai"})
    client.post(f"/api/v1/rooms/{r2['room_code']}/join", json={"nickname": "PlayerB", "avatar_id": "owl"})

    # Assert — completely isolated player lists
    s1 = client.get(
        f"/api/v1/rooms/{r1['room_code']}/me",
        headers={"X-Player-Token": r1["session_token"]},
    ).json()
    s2 = client.get(
        f"/api/v1/rooms/{r2['room_code']}/me",
        headers={"X-Player-Token": r2["session_token"]},
    ).json()
    assert {p["nickname"] for p in s1["players"]} == {"RoomOneHost", "PlayerA"}
    assert {p["nickname"] for p in s2["players"]} == {"RoomTwoHost", "PlayerB"}


def test_ludo_websocket_roll_move_and_duplicate_action_sync(client, monkeypatch):
    import app.games.ludo.engine as ludo_module

    class FixedSix:
        @staticmethod
        def shuffle(values):
            return None

        @staticmethod
        def randint(_minimum, _maximum):
            return 6

    monkeypatch.setattr(ludo_module, "RNG", FixedSix())
    host = client.post(
        "/api/v1/rooms",
        json={"nickname": "LudoHost", "avatar_id": "tiger", "max_players": 4, "privacy": "private"},
    ).json()
    code = host["room_code"]
    guest = client.post(
        f"/api/v1/rooms/{code}/join",
        json={"nickname": "LudoGuest", "avatar_id": "lotus"},
    ).json()

    with (
        client.websocket_connect(f"/ws/rooms/{code}?token={host['session_token']}") as ws_host,
        client.websocket_connect(f"/ws/rooms/{code}?token={guest['session_token']}") as ws_guest,
    ):
        ws_host.receive_json()
        ws_guest.receive_json()
        ws_host.send_json({
            "type": "host_select_game",
            "payload": {"game_id": "ludo", "settings": {"turn_seconds": 60}},
        })
        _receive_until(ws_host, "lobby_updated", lambda message: message["payload"]["room"]["selected_game"] == "ludo")
        ws_host.send_json({"type": "host_start_game", "payload": {}})
        host_game = _receive_until(
            ws_host, "state_sync", lambda message: message["payload"]["room"]["status"] == "in_game"
        )
        guest_game = _receive_until(
            ws_guest, "state_sync", lambda message: message["payload"]["room"]["status"] == "in_game"
        )

        public = host_game["payload"]["game_public"]
        assert guest_game["payload"]["game_public"] == public
        assert public["step"] == "ROLL"
        active_ws = ws_host if public["current_player_id"] == host["player_id"] else ws_guest
        active_ws.send_json({
            "type": "game_action",
            "request_id": "ludo-roll-once",
            "payload": {"action": "roll_dice", "data": {}},
        })
        rolled = _receive_until(
            ws_host, "game_state_updated", lambda message: message["payload"]["public"]["step"] == "MOVE"
        )
        _receive_until(ws_guest, "game_state_updated", lambda message: message["payload"]["public"]["step"] == "MOVE")
        assert rolled["payload"]["public"]["last_dice"] == 6
        assert rolled["payload"]["public"]["movable_indices"] == [0, 1, 2, 3]

        # Replaying the exact network request is acknowledged as a no-op instead of rerolling.
        active_ws.send_json({
            "type": "game_action",
            "request_id": "ludo-roll-once",
            "payload": {"action": "roll_dice", "data": {}},
        })
        duplicate_result = _receive_until(ws_host, "game_state_updated")
        assert duplicate_result["payload"]["public"]["step"] == "MOVE"
        assert duplicate_result["payload"]["public"]["last_dice"] == 6

        active_ws.send_json({
            "type": "game_action",
            "request_id": "ludo-move-once",
            "payload": {"action": "move_token", "data": {"token_index": 0}},
        })
        moved = _receive_until(
            ws_guest,
            "game_state_updated",
            lambda message: message["payload"]["public"]["step"] == "ROLL"
            and message["payload"]["public"]["tokens"][public["current_house"]][0] == 0,
        )
        assert moved["payload"]["public"]["tokens"][public["current_house"]][0] == 0
