from __future__ import annotations

import asyncio
import time

import pytest
from starlette.websockets import WebSocketDisconnect


def _connect_presence(client, client_id: str | None = None):
    ws = client.websocket_connect("/ws/presence")
    return ws


def _recv_until_activity(ws, max_msgs: int = 8) -> dict:
    for _ in range(max_msgs):
        msg = ws.receive_json()
        if msg.get("type") == "activity_update":
            return msg
    raise AssertionError("Did not receive activity_update")


def test_initial_activity_is_zero(client):
    res = client.get("/api/v1/activity")
    assert res.status_code == 200
    assert res.json() == {"online": 0, "playing_now": 0}
    assert res.headers.get("cache-control") == "no-store"


def test_single_user_and_guest_online_lifecycle(client):
    # Guest connecting via query param or hello without client_id
    with client.websocket_connect("/ws/presence") as ws_guest:
        ws_guest.send_json({"type": "hello", "payload": {}})
        evt = _recv_until_activity(ws_guest)
        assert evt["payload"] == {"online": 1, "playing_now": 0}
        # Privacy: no user identifiers or room codes exposed
        assert set(evt["payload"].keys()) == {"online", "playing_now"}

        # Heartbeat ping returns pong and keeps user online
        ws_guest.send_json({"type": "ping", "payload": {}})
        pong = ws_guest.receive_json()
        assert pong["type"] == "pong"
        assert client.get("/api/v1/activity").json() == {"online": 1, "playing_now": 0}

    # Disconnecting immediately removes user
    assert client.get("/api/v1/activity").json() == {"online": 0, "playing_now": 0}


def test_multiple_users_online_and_realtime_broadcast(client):
    with client.websocket_connect("/ws/presence?client_id=user-dipu-01") as ws1:
        assert _recv_until_activity(ws1)["payload"] == {"online": 1, "playing_now": 0}

        with client.websocket_connect("/ws/presence?client_id=user-nahid-02") as ws2:
            assert _recv_until_activity(ws2)["payload"] == {"online": 2, "playing_now": 0}
            # Existing subscriber receives real-time update automatically
            assert _recv_until_activity(ws1)["payload"] == {"online": 2, "playing_now": 0}

            with client.websocket_connect("/ws/presence?client_id=user-anisha-03") as ws3:
                assert _recv_until_activity(ws3)["payload"] == {"online": 3, "playing_now": 0}
                assert _recv_until_activity(ws1)["payload"] == {"online": 3, "playing_now": 0}
                assert _recv_until_activity(ws2)["payload"] == {"online": 3, "playing_now": 0}

            # ws3 disconnected -> ws1 and ws2 notified
            assert _recv_until_activity(ws1)["payload"] == {"online": 2, "playing_now": 0}
            assert _recv_until_activity(ws2)["payload"] == {"online": 2, "playing_now": 0}

        # ws2 disconnected -> ws1 notified
        assert _recv_until_activity(ws1)["payload"] == {"online": 1, "playing_now": 0}

    assert client.get("/api/v1/activity").json() == {"online": 0, "playing_now": 0}


def test_multiple_tabs_deduplicated_and_browser_refresh(client):
    cid = "client-farah-multitab"

    # Open 3 tabs with the same client_id -> must count as 1 online user
    with client.websocket_connect("/ws/presence") as tab1:
        tab1.send_json({"type": "hello", "payload": {"client_id": cid}})
        assert _recv_until_activity(tab1)["payload"] == {"online": 1, "playing_now": 0}

        with client.websocket_connect("/ws/presence") as tab2:
            tab2.send_json({"type": "hello", "payload": {"client_id": cid}})
            assert _recv_until_activity(tab2)["payload"] == {"online": 1, "playing_now": 0}

            with client.websocket_connect("/ws/presence") as tab3:
                tab3.send_json({"type": "hello", "payload": {"client_id": cid}})
                assert _recv_until_activity(tab3)["payload"] == {"online": 1, "playing_now": 0}
                assert client.get("/api/v1/activity").json() == {"online": 1, "playing_now": 0}

            # Tab 3 closed -> still 1 online
            assert client.get("/api/v1/activity").json() == {"online": 1, "playing_now": 0}

        # Tab 2 closed -> still 1 online
        assert client.get("/api/v1/activity").json() == {"online": 1, "playing_now": 0}

    # Final tab closed -> drops to 0
    assert client.get("/api/v1/activity").json() == {"online": 0, "playing_now": 0}

    # Browser refresh: disconnect + reconnect with same client_id -> returns cleanly to 1
    with client.websocket_connect("/ws/presence") as refreshed:
        refreshed.send_json({"type": "hello", "payload": {"client_id": cid}})
        assert _recv_until_activity(refreshed)["payload"] == {"online": 1, "playing_now": 0}

    assert client.get("/api/v1/activity").json() == {"online": 0, "playing_now": 0}


def test_playing_now_dedup_room_join_leave_and_reconnect(client):
    # Create room (REST create alone does NOT count as Playing Now until player connects to room)
    c1 = client.post(
        "/api/v1/rooms",
        json={
            "nickname": "Dipu",
            "avatar_id": "tiger",
            "max_players": 6,
            "privacy": "private",
            "selected_game": "ludo",
        },
    ).json()
    code = c1["room_code"]
    t1 = c1["session_token"]

    c2 = client.post(
        f"/api/v1/rooms/{code}/join",
        json={"nickname": "Nahid", "avatar_id": "cricket"},
    ).json()
    t2 = c2["session_token"]

    # User browsing homepage only (no room WS) -> online=1, playing_now=0
    with client.websocket_connect("/ws/presence?client_id=cid-browser-only") as ws_browser:
        assert _recv_until_activity(ws_browser)["payload"] == {"online": 1, "playing_now": 0}

        # Dipu connects to presence (two tabs) AND joins room WS with same client_id -> deduplicated!
        with client.websocket_connect("/ws/presence?client_id=cid-dipu-shared") as ws_dipu_tab1:
            assert _recv_until_activity(ws_dipu_tab1)["payload"] == {"online": 2, "playing_now": 0}
            assert _recv_until_activity(ws_browser)["payload"] == {"online": 2, "playing_now": 0}

            with client.websocket_connect("/ws/presence?client_id=cid-dipu-shared") as ws_dipu_tab2:
                assert _recv_until_activity(ws_dipu_tab2)["payload"] == {"online": 2, "playing_now": 0}

                with client.websocket_connect(f"/ws/rooms/{code}") as ws_room1:
                    ws_room1.send_json(
                        {
                            "type": "auth",
                            "payload": {"token": t1, "client_id": "cid-dipu-shared"},
                        }
                    )
                    assert ws_room1.receive_json()["type"] == "state_sync"

                    # Online stays 2 (deduplicated!), Playing Now becomes 1
                    assert _recv_until_activity(ws_browser)["payload"] == {"online": 2, "playing_now": 1}
                    assert client.get("/api/v1/activity").json() == {"online": 2, "playing_now": 1}

                    # Nahid connects directly to room WS (even without /ws/presence) -> online=3, playing_now=2
                    with client.websocket_connect(f"/ws/rooms/{code}") as ws_room2:
                        ws_room2.send_json(
                            {
                                "type": "auth",
                                "payload": {"token": t2, "client_id": "cid-nahid-room"},
                            }
                        )
                        assert ws_room2.receive_json()["type"] == "state_sync"
                        assert _recv_until_activity(ws_browser)["payload"] == {"online": 3, "playing_now": 2}

                        # Nahid explicitly leaves the room -> immediately drops playing_now to 1
                        ws_room2.send_json({"type": "leave_room", "payload": {}})
                        assert _recv_until_activity(ws_browser)["payload"] == {"online": 2, "playing_now": 1}

                    # Dipu disconnects unexpectedly (room WS exits) -> playing_now=0, Dipu still online via presence tabs
                assert _recv_until_activity(ws_browser)["payload"] == {"online": 2, "playing_now": 0}

                # Dipu reconnects to the room -> playing_now returns to 1 without double counting online
                with client.websocket_connect(f"/ws/rooms/{code}") as ws_room1_reconn:
                    ws_room1_reconn.send_json(
                        {
                            "type": "auth",
                            "payload": {"token": t1, "client_id": "cid-dipu-shared"},
                        }
                    )
                    assert ws_room1_reconn.receive_json()["type"] == "state_sync"
                    assert _recv_until_activity(ws_browser)["payload"] == {"online": 2, "playing_now": 1}

                    # Host closes the room -> playing_now immediately becomes 0
                    ws_room1_reconn.send_json({"type": "host_close_room", "payload": {}})
                    assert _recv_until_activity(ws_browser)["payload"] == {"online": 2, "playing_now": 0}

    assert client.get("/api/v1/activity").json() == {"online": 0, "playing_now": 0}


def test_same_user_in_multiple_rooms_counted_once(client):
    r1 = client.post(
        "/api/v1/rooms",
        json={"nickname": "Dipu", "avatar_id": "tiger", "max_players": 4, "privacy": "private", "selected_game": "ludo"},
    ).json()
    r2 = client.post(
        "/api/v1/rooms",
        json={"nickname": "Dipu", "avatar_id": "tiger", "max_players": 4, "privacy": "private", "selected_game": "uno"},
    ).json()

    cid = "cid-dipu-two-rooms"
    with client.websocket_connect(f"/ws/rooms/{r1['room_code']}") as ws1:
        ws1.send_json({"type": "auth", "payload": {"token": r1["session_token"], "client_id": cid}})
        assert ws1.receive_json()["type"] == "state_sync"
        assert client.get("/api/v1/activity").json() == {"online": 1, "playing_now": 1}

        with client.websocket_connect(f"/ws/rooms/{r2['room_code']}") as ws2:
            ws2.send_json({"type": "auth", "payload": {"token": r2["session_token"], "client_id": cid}})
            assert ws2.receive_json()["type"] == "state_sync"
            # Same person across two rooms counts ONCE for online and ONCE for playing_now
            assert client.get("/api/v1/activity").json() == {"online": 1, "playing_now": 1}

        # Still playing in room 1 after closing room 2 tab
        assert client.get("/api/v1/activity").json() == {"online": 1, "playing_now": 1}

    assert client.get("/api/v1/activity").json() == {"online": 0, "playing_now": 0}


def test_stale_heartbeat_eviction(app, client):
    pm = app.state.presence_manager
    assert pm._sweeper_task is not None and not pm._sweeper_task.done()

    with client.websocket_connect("/ws/presence?client_id=cid-stale-user") as ws_stale:
        assert _recv_until_activity(ws_stale)["payload"] == {"online": 1, "playing_now": 0}

        with client.websocket_connect("/ws/presence?client_id=cid-active-user") as ws_active:
            assert _recv_until_activity(ws_active)["payload"] == {"online": 2, "playing_now": 0}

            # Simulate stale connection whose heartbeat lapsed beyond TTL
            for conn in pm._connections.values():
                if conn.client_id == "cid-stale-user":
                    conn.last_seen_monotonic = time.monotonic() - (pm.ttl_seconds + 5.0)

            # Active user sends heartbeat ping
            ws_active.send_json({"type": "ping", "payload": {}})
            assert ws_active.receive_json()["type"] == "pong"

            # Run stale reaper on the FastAPI app's event loop
            evicted = client.portal.call(pm.sweep_stale_connections)
            assert evicted == 1

            # Active user stays counted; stale user is evicted
            assert client.get("/api/v1/activity").json() == {"online": 1, "playing_now": 0}


def test_presence_websocket_blocks_foreign_origin(client):
    with pytest.raises(WebSocketDisconnect) as exc_info:
        with client.websocket_connect(
            "/ws/presence",
            headers={"origin": "https://evil.example.com"},
        ):
            pass
    assert exc_info.value.code == 1008
    assert client.get("/api/v1/activity").json() == {"online": 0, "playing_now": 0}
