from __future__ import annotations

import json
import time

from app.games.base import GameError, RoomPlayer
from app.games.guess_the_spy.engine import GuessTheSpyEngine


def _make_players(count: int) -> tuple[list[RoomPlayer], dict[str, RoomPlayer]]:
    plist = [
        RoomPlayer(
            id=f"p{i}",
            nickname=f"Cousin{i}",
            avatar_id="tiger",
            is_host=(i == 1),
            ready=True,
            joined_order=i,
        )
        for i in range(1, count + 1)
    ]
    return plist, {p.id: p for p in plist}


SAMPLE_CONTENT = {
    "word_pairs": [
        {
            "id": "wp-mango",
            "category_en": "Bangladeshi Fruits",
            "category_bn": "দেশি ফল",
            "common_word_en": "Mango",
            "common_word_bn": "আম",
            "common_aliases": ["aam", "am", "mango"],
            "spy_word_en": "Jackfruit",
            "spy_word_bn": "কাঁঠাল",
            "difficulty": "easy",
        }
    ]
}


def _receive_until(ws, expected_type: str, predicate=None, max_messages: int = 25) -> dict:
    for _ in range(max_messages):
        msg = ws.receive_json()
        if msg["type"] == expected_type and (predicate is None or predicate(msg)):
            return msg
    raise AssertionError(f"Did not receive '{expected_type}'")


def test_guess_the_spy_vote_validation_duplicate_self_and_late_vote():
    # Arrange
    engine = GuessTheSpyEngine()
    plist, pmap = _make_players(4)
    tr = engine.initialize(plist, {"spy_count": 1, "allow_spy_last_guess": False}, SAMPLE_CONTENT)
    state = tr.state

    # Voting before voting phase -> VOTING_CLOSED
    try:
        engine.handle_action(state, "p1", "cast_vote", {"target_id": "p2"}, True, pmap)
        raise AssertionError("Expected VOTING_CLOSED")
    except GameError as exc:
        assert exc.code == "VOTING_CLOSED"

    # Advance to HINT_ROUND -> VOTING
    engine.handle_action(state, "p1", "advance_phase", {}, True, pmap)
    engine.handle_action(state, "p1", "start_voting", {}, True, pmap)
    assert state["phase"] == "VOTING"

    # Self-vote rejected
    try:
        engine.handle_action(state, "p1", "cast_vote", {"target_id": "p1"}, True, pmap)
        raise AssertionError("Expected CANNOT_VOTE_SELF")
    except GameError as exc:
        assert exc.code == "CANNOT_VOTE_SELF"

    # First valid vote succeeds
    engine.handle_action(state, "p1", "cast_vote", {"target_id": "p2"}, True, pmap)

    # Duplicate vote rejected
    try:
        engine.handle_action(state, "p1", "cast_vote", {"target_id": "p3"}, True, pmap)
        raise AssertionError("Expected ALREADY_VOTED")
    except GameError as exc:
        assert exc.code == "ALREADY_VOTED"

    # Timeout closes voting -> late vote rejected
    token = state["timer_token"]
    engine.handle_timeout(state, "VOTING", token, pmap)
    assert state["phase"] != "VOTING"
    try:
        engine.handle_action(state, "p3", "cast_vote", {"target_id": "p2"}, False, pmap)
        raise AssertionError("Expected VOTING_CLOSED")
    except GameError as exc:
        assert exc.code == "VOTING_CLOSED"


def test_guess_the_spy_tied_votes_revote_and_host_decision():
    # Arrange
    engine = GuessTheSpyEngine()
    plist, pmap = _make_players(4)
    state = engine.initialize(
        plist,
        {"spy_count": 1, "allow_spy_last_guess": False, "tie_break_rule": "revote_then_host"},
        SAMPLE_CONTENT,
    ).state
    state["spy_ids"] = ["p4"]
    engine.handle_action(state, "p1", "advance_phase", {}, True, pmap)
    engine.handle_action(state, "p1", "start_voting", {}, True, pmap)

    # Act — 2 votes for p2, 2 votes for p3 -> Tie!
    engine.handle_action(state, "p1", "cast_vote", {"target_id": "p2"}, True, pmap)
    engine.handle_action(state, "p4", "cast_vote", {"target_id": "p2"}, False, pmap)
    engine.handle_action(state, "p2", "cast_vote", {"target_id": "p3"}, False, pmap)
    engine.handle_action(state, "p3", "cast_vote", {"target_id": "p3" if False else "p4"}, False, pmap)
    # Wait: p3 voted p4 so p2 got 2, p3 got 1, p4 got 1. Let's make an exact 2-2 tie instead:
    state2 = engine.initialize(
        plist,
        {"spy_count": 1, "allow_spy_last_guess": False, "tie_break_rule": "revote_then_host"},
        SAMPLE_CONTENT,
    ).state
    state2["spy_ids"] = ["p4"]
    engine.handle_action(state2, "p1", "advance_phase", {}, True, pmap)
    engine.handle_action(state2, "p1", "start_voting", {}, True, pmap)

    engine.handle_action(state2, "p1", "cast_vote", {"target_id": "p2"}, True, pmap)
    engine.handle_action(state2, "p3", "cast_vote", {"target_id": "p2"}, False, pmap)
    engine.handle_action(state2, "p2", "cast_vote", {"target_id": "p3"}, False, pmap)
    engine.handle_action(state2, "p4", "cast_vote", {"target_id": "p3"}, False, pmap)

    # Assert — enters TIE_DISCUSSION between p2 and p3
    assert state2["phase"] == "TIE_DISCUSSION"
    assert set(state2["tied_ids"]) == {"p2", "p3"}

    # Act — move to REVOTE and tie again (2-2)
    engine.handle_action(state2, "p1", "advance_phase", {}, True, pmap)
    assert state2["phase"] == "REVOTE"
    engine.handle_action(state2, "p1", "cast_vote", {"target_id": "p2"}, True, pmap)
    engine.handle_action(state2, "p3", "cast_vote", {"target_id": "p2"}, False, pmap)
    engine.handle_action(state2, "p2", "cast_vote", {"target_id": "p3"}, False, pmap)
    engine.handle_action(state2, "p4", "cast_vote", {"target_id": "p3"}, False, pmap)

    # Assert — enters HOST_TIE_DECISION
    assert state2["phase"] == "HOST_TIE_DECISION"

    # Act — Host eliminates p2 (innocent) -> 3 players left (p1, p3, p4 spy), continues to ELIMINATION_REVEAL
    tr_elim = engine.handle_action(
        state2, "p1", "host_tie_decide", {"decision": "eliminate", "target_id": "p2"}, True, pmap
    )
    assert tr_elim.finished is False
    assert state2["phase"] == "ELIMINATION_REVEAL"
    assert "p2" in state2["eliminated_ids"]


def test_guess_the_spy_survival_victory_and_multi_spy_rules():
    # Arrange — 5 players, 2 spies (p4, p5)
    engine = GuessTheSpyEngine()
    plist, pmap = _make_players(5)
    state = engine.initialize(
        plist,
        {"spy_count": 2, "allow_spy_last_guess": False, "spy_win_threshold": 2},
        SAMPLE_CONTENT,
    ).state
    state["spy_ids"] = ["p4", "p5"]

    # Assert — Multi-spy privacy: p4 private state must NOT expose p5
    p4_private = engine.serialize_private_state(state, "p4")
    assert p4_private["is_spy"] is True
    assert "p5" not in json.dumps(p4_private)

    # Act — Eliminate 1 spy (p5): 3 civilians (p1,p2,p3) vs 1 spy (p4) -> game MUST continue!
    engine.handle_action(state, "p1", "advance_phase", {}, True, pmap)
    engine.handle_action(state, "p1", "start_voting", {}, True, pmap)
    for voter in ("p1", "p2", "p3", "p4"):
        engine.handle_action(state, voter, "cast_vote", {"target_id": "p5"}, voter == "p1", pmap)
    tr = engine.handle_action(state, "p5", "cast_vote", {"target_id": "p1"}, False, pmap)
    assert tr.finished is False
    assert state["phase"] == "ELIMINATION_REVEAL"

    # Next round: eliminate civilian p2 -> 2 civs vs 1 spy (3 alive) -> still continues
    engine.handle_action(state, "p1", "next_round", {}, True, pmap)
    engine.handle_action(state, "p1", "start_voting", {}, True, pmap)
    engine.handle_action(state, "p1", "cast_vote", {"target_id": "p2"}, True, pmap)
    engine.handle_action(state, "p3", "cast_vote", {"target_id": "p2"}, False, pmap)
    engine.handle_action(state, "p4", "cast_vote", {"target_id": "p2"}, False, pmap)
    tr2 = engine.handle_action(state, "p2", "cast_vote", {"target_id": "p4"}, False, pmap)
    assert tr2.finished is False

    # Next round: eliminate civilian p3 -> 1 civ vs 1 spy (2 alive) -> SPY WINS!
    engine.handle_action(state, "p1", "next_round", {}, True, pmap)
    engine.handle_action(state, "p1", "start_voting", {}, True, pmap)
    engine.handle_action(state, "p1", "cast_vote", {"target_id": "p3"}, True, pmap)
    engine.handle_action(state, "p4", "cast_vote", {"target_id": "p3"}, False, pmap)
    tr3 = engine.handle_action(state, "p3", "cast_vote", {"target_id": "p4"}, False, pmap)
    assert tr3.finished is True
    assert state["winner_team"] == "spy"
    assert state["win_reason"] == "spy_survived"


def test_guess_the_spy_private_final_guess_is_server_checked():
    # Arrange — Host (p1) IS the Spy!
    engine = GuessTheSpyEngine()
    plist, pmap = _make_players(4)
    state = engine.initialize(
        plist,
        {"spy_count": 1, "allow_spy_last_guess": True},
        SAMPLE_CONTENT,
    ).state
    state["spy_ids"] = ["p1"]
    engine.handle_action(state, "p1", "advance_phase", {}, True, pmap)
    engine.handle_action(state, "p1", "start_voting", {}, True, pmap)

    # Eliminate p1 (the Host & Spy)
    engine.handle_action(state, "p2", "cast_vote", {"target_id": "p1"}, False, pmap)
    engine.handle_action(state, "p3", "cast_vote", {"target_id": "p1"}, False, pmap)
    engine.handle_action(state, "p4", "cast_vote", {"target_id": "p1"}, False, pmap)
    engine.handle_action(state, "p1", "cast_vote", {"target_id": "p2"}, True, pmap)

    assert state["phase"] == "SPY_LAST_GUESS"
    assert state["spy_last_guess_player_id"] == "p1"
    public_before_guess = engine.serialize_public_state(state, pmap)
    public_wire = json.dumps(public_before_guess, ensure_ascii=False)
    assert "Mango" not in public_wire
    assert "আম" not in public_wire
    assert "spy_review_info" not in public_before_guess

    # An unlisted typo cannot be approved by a reviewer and reveal the word.
    tr_wrong = engine.handle_action(state, "p1", "submit_spy_guess", {"guess": "Fazli Aam"}, True, pmap)
    assert tr_wrong.finished is True
    assert state["phase"] == "FINISHED"
    assert state["winner_team"] == "civilians"
    assert state["win_reason"] == "spies_eliminated"

    # Also verify exact Banglish alias ("aam") steals immediately without review
    state_alias = engine.initialize(plist, {"spy_count": 1, "allow_spy_last_guess": True}, SAMPLE_CONTENT).state
    state_alias["spy_ids"] = ["p4"]
    engine.handle_action(state_alias, "p1", "advance_phase", {}, True, pmap)
    engine.handle_action(state_alias, "p1", "start_voting", {}, True, pmap)
    for voter in ("p1", "p2", "p3"):
        engine.handle_action(state_alias, voter, "cast_vote", {"target_id": "p4"}, voter == "p1", pmap)
    engine.handle_action(state_alias, "p4", "cast_vote", {"target_id": "p1"}, False, pmap)
    tr_alias = engine.handle_action(state_alias, "p4", "submit_spy_guess", {"guess": "  AAM! "}, False, pmap)
    assert tr_alias.finished is True
    assert state_alias["winner_team"] == "spy"
    assert state_alias["win_reason"] == "spy_guessed_word"


def test_guess_the_spy_each_caught_spy_gets_one_guess():
    engine = GuessTheSpyEngine()
    plist, pmap = _make_players(5)
    state = engine.initialize(plist, {"spy_count": 2}, SAMPLE_CONTENT).state
    state["spy_ids"] = ["p4", "p5"]
    engine.handle_action(state, "p1", "advance_phase", {}, True, pmap)
    engine.handle_action(state, "p1", "start_voting", {}, True, pmap)
    for voter in ("p1", "p2", "p3"):
        engine.handle_action(state, voter, "cast_vote", {"target_id": "p4"}, voter == "p1", pmap)
    engine.handle_action(state, "p4", "cast_vote", {"target_id": "p1"}, False, pmap)
    engine.handle_action(state, "p5", "cast_vote", {"target_id": "p1"}, False, pmap)

    assert state["phase"] == "SPY_LAST_GUESS"
    wrong = engine.handle_action(state, "p4", "submit_spy_guess", {"guess": "not mango"}, False, pmap)
    assert wrong.finished is False
    assert state["phase"] == "ELIMINATION_REVEAL"
    assert "p5" in state["alive_ids"]

    engine.handle_action(state, "p1", "next_round", {}, True, pmap)
    engine.handle_action(state, "p1", "start_voting", {}, True, pmap)
    for voter in ("p1", "p2", "p3"):
        engine.handle_action(state, voter, "cast_vote", {"target_id": "p5"}, voter == "p1", pmap)
    engine.handle_action(state, "p5", "cast_vote", {"target_id": "p1"}, False, pmap)

    assert state["phase"] == "SPY_LAST_GUESS"
    right = engine.handle_action(state, "p5", "submit_spy_guess", {"guess": "AAM"}, False, pmap)
    assert right.finished is True
    assert state["winner_team"] == "spy"


def test_guess_the_spy_host_cannot_submit_another_players_hint_or_skip_when_disabled():
    engine = GuessTheSpyEngine()
    plist, pmap = _make_players(4)
    state = engine.initialize(
        plist,
        {"allow_spy_last_guess": False, "allow_host_skip_turn": False, "turn_order_mode": "join_order"},
        SAMPLE_CONTENT,
    ).state
    state["turn_order"] = ["p2", "p3", "p4", "p1"]
    for pid in pmap:
        engine.handle_action(state, pid, "confirm_word", {}, pid == "p1", pmap)

    try:
        engine.handle_action(state, "p1", "submit_hint", {"text": "host speaks for p2"}, True, pmap)
        raise AssertionError("Expected NOT_YOUR_TURN")
    except GameError as exc:
        assert exc.code == "NOT_YOUR_TURN"
    assert state["hints"] == []

    try:
        engine.handle_action(state, "p1", "skip_turn", {}, True, pmap)
        raise AssertionError("Expected SKIP_DISABLED")
    except GameError as exc:
        assert exc.code == "SKIP_DISABLED"


def test_guess_the_spy_player_counts_and_configuration_validation():
    engine = GuessTheSpyEngine()
    for count, spies in ((3, 1), (5, 2), (10, 3), (25, 3)):
        plist, pmap = _make_players(count)
        settings = engine.validate_settings({"spy_count": spies}, count)
        engine.validate_start(plist, settings)
        state = engine.initialize(plist, settings, SAMPLE_CONTENT).state
        assert len(state["spy_ids"]) == spies
        assert set(state["alive_ids"]) == set(pmap)

    small_players, _ = _make_players(3)
    try:
        engine.validate_start(small_players, {"spy_count": 2})
        raise AssertionError("Expected NOT_ENOUGH_PLAYERS")
    except GameError as exc:
        assert exc.code == "NOT_ENOUGH_PLAYERS"

    validated = engine.validate_settings(
        {
            "turn_timer_seconds": "invalid",
            "discussion_seconds": 9999,
            "voting_seconds": -10,
            "max_voting_rounds": 0,
            "max_tie_break_revotes": 99,
            "turn_order_mode": "untrusted-value",
        },
        5,
    )
    assert validated["turn_timer_seconds"] == 30
    assert validated["discussion_seconds"] == 300
    assert validated["voting_seconds"] == 15
    assert validated["max_voting_rounds"] == 1
    assert validated["max_tie_break_revotes"] == 3
    assert validated["turn_order_mode"] == "random"


def test_guess_the_spy_vote_only_mode_ends_at_configured_round_limit():
    engine = GuessTheSpyEngine()
    plist, pmap = _make_players(4)
    state = engine.initialize(
        plist,
        {"allow_elimination": False, "max_voting_rounds": 1, "allow_spy_last_guess": False},
        SAMPLE_CONTENT,
    ).state
    state["spy_ids"] = ["p4"]
    engine.handle_action(state, "p1", "advance_phase", {}, True, pmap)
    engine.handle_action(state, "p1", "start_voting", {}, True, pmap)
    for voter, target in (("p1", "p4"), ("p2", "p4"), ("p3", "p4"), ("p4", "p1")):
        transition = engine.handle_action(state, voter, "cast_vote", {"target_id": target}, voter == "p1", pmap)

    assert transition.finished is False
    assert state["phase"] == "ELIMINATION_REVEAL"
    assert len(state["alive_ids"]) == 4
    assert state["voting_history"][-1]["outcome"] == "vote_only"
    final = engine.handle_action(state, "p1", "next_round", {}, True, pmap)
    assert final.finished is True
    assert state["winner_team"] == "civilians"


def test_guess_the_spy_websocket_privacy_reconnect_and_history(client):
    # Arrange — 3 players over real WebSockets
    p1 = client.post(
        "/api/v1/rooms",
        json={"nickname": "Tariq", "avatar_id": "tiger", "max_players": 6, "privacy": "private"},
    ).json()
    code = p1["room_code"]
    p2 = client.post(f"/api/v1/rooms/{code}/join", json={"nickname": "Zara", "avatar_id": "lotus"}).json()
    p3 = client.post(f"/api/v1/rooms/{code}/join", json={"nickname": "Nabil", "avatar_id": "cricket"}).json()

    with (
        client.websocket_connect(f"/ws/rooms/{code}?token={p1['session_token']}") as ws1,
        client.websocket_connect(f"/ws/rooms/{code}?token={p2['session_token']}") as ws2,
        client.websocket_connect(f"/ws/rooms/{code}?token={p3['session_token']}") as ws3,
    ):
        ws1.receive_json()
        ws2.receive_json()
        ws3.receive_json()

        # Select a specific bilingual category and disable the final-guess phase.
        ws1.send_json(
            {
                "type": "host_update_settings",
                "payload": {
                    "settings": {
                        "allow_spy_last_guess": False,
                        "pack_id": "world-knowledge-mix",
                        "category_id": "animals",
                    }
                },
            }
        )
        ws1.send_json({"type": "host_start_game", "payload": {}})

        # Wait for in_game state_sync on all 3 sockets
        s1 = _receive_until(ws1, "state_sync", predicate=lambda m: m["payload"]["room"]["status"] == "in_game")
        s2 = _receive_until(ws2, "state_sync", predicate=lambda m: m["payload"]["room"]["status"] == "in_game")
        s3 = _receive_until(ws3, "state_sync", predicate=lambda m: m["payload"]["room"]["status"] == "in_game")

        # Cannot join mid-game -> GAME_ALREADY_STARTED
        late_join = client.post(
            f"/api/v1/rooms/{code}/join",
            json={"nickname": "LateCousin", "avatar_id": "owl"},
        )
        assert late_join.status_code == 409
        assert late_join.json()["detail"]["code"] == "GAME_ALREADY_STARTED"

        # Identify Spy & Civilians strictly from their own private frames
        players_info = [
            (p1["player_id"], ws1, s1["payload"]),
            (p2["player_id"], ws2, s2["payload"]),
            (p3["player_id"], ws3, s3["payload"]),
        ]
        spies = [info for info in players_info if info[2]["game_private"]["is_spy"]]
        civs = [info for info in players_info if not info[2]["game_private"]["is_spy"]]
        assert len(spies) == 1
        assert len(civs) == 2
        assert s1["payload"]["game_public"]["category_en"] == "Animals"
        assert all(info[2]["game_private"]["word_en"] in {"Tiger", "Lion"} for info in players_info)

        spy_id, spy_ws, spy_payload = spies[0]
        spy_word_en = spy_payload["game_private"]["word_en"]
        common_word_en = civs[0][2]["game_private"]["word_en"]
        assert spy_word_en != common_word_en

        # STRICT WIRE-LEVEL PRIVACY CHECK: Civilian's wire payload must NEVER contain spy_word or spy_id in secrets
        for _, _, civ_payload in civs:
            wire = json.dumps(civ_payload)
            assert spy_word_en not in wire
            assert "spy_ids" not in civ_payload["game_public"]

        # Confirm words -> HINT_ROUND -> start_voting
        for _, ws, _ in players_info:
            ws.send_json({"type": "game_action", "payload": {"action": "confirm_word", "data": {}}})
        _receive_until(ws1, "game_state_updated", predicate=lambda m: m["payload"]["public"]["phase"] == "HINT_ROUND")

        ws1.send_json({"type": "game_action", "payload": {"action": "start_voting", "data": {}}})
        _receive_until(ws1, "game_state_updated", predicate=lambda m: m["payload"]["public"]["phase"] == "VOTING")

        # One civilian votes for Spy -> verify vote target is NOT leaked in public state to others
        civ0_id, civ0_ws, _ = civs[0]
        civ1_id, civ1_ws, _ = civs[1]
        civ0_ws.send_json({"type": "game_action", "payload": {"action": "cast_vote", "data": {"target_id": spy_id}}})
        mid_vote = _receive_until(
            spy_ws,
            "game_state_updated",
            predicate=lambda m: civ0_id in m["payload"]["public"]["voted_ids"],
        )
        assert "votes" not in mid_vote["payload"]["public"]
        assert mid_vote["payload"]["private"]["my_vote_target_id"] is None

        # Remaining players vote -> Spy eliminated -> RESULTS
        civ1_ws.send_json({"type": "game_action", "payload": {"action": "cast_vote", "data": {"target_id": spy_id}}})
        spy_ws.send_json({"type": "game_action", "payload": {"action": "cast_vote", "data": {"target_id": civ0_id}}})

        results_sync = _receive_until(
            ws1,
            "state_sync",
            predicate=lambda m: m["payload"]["room"]["status"] == "results",
        )
        assert results_sync["payload"]["results"]["winner_team"] == "civilians"
        assert results_sync["payload"]["results"]["common_word_en"] == common_word_en
        assert results_sync["payload"]["results"]["spy_word_en"] == spy_word_en

    # Assert — Unauthenticated room history is blocked (401); authenticated succeeds
    unauth_history = client.get(f"/api/v1/rooms/{code}/history")
    assert unauth_history.status_code == 401

    history_res = client.get(
        f"/api/v1/rooms/{code}/history",
        headers={"X-Player-Token": p1["session_token"]},
    )
    assert history_res.status_code == 200
    matches = history_res.json()["matches"]
    assert len(matches) == 1
    assert matches[0]["game_type"] == "guess_the_spy"


def test_guess_the_spy_midgame_reconnect_preserves_secret_word(client):
    # Arrange
    p1 = client.post(
        "/api/v1/rooms",
        json={"nickname": "HostA", "avatar_id": "tiger", "max_players": 5, "privacy": "private"},
    ).json()
    code = p1["room_code"]
    p2 = client.post(f"/api/v1/rooms/{code}/join", json={"nickname": "CousinB", "avatar_id": "mango"}).json()
    p3 = client.post(f"/api/v1/rooms/{code}/join", json={"nickname": "CousinC", "avatar_id": "chai"}).json()

    with (
        client.websocket_connect(f"/ws/rooms/{code}?token={p1['session_token']}") as ws1,
        client.websocket_connect(f"/ws/rooms/{code}?token={p3['session_token']}") as ws3,
    ):
        ws1.receive_json()
        ws3.receive_json()

        with client.websocket_connect(f"/ws/rooms/{code}?token={p2['session_token']}") as ws2:
            ws2.receive_json()
            ws1.send_json({"type": "host_start_game", "payload": {}})
            sync_before = _receive_until(
                ws2, "state_sync", predicate=lambda m: m["payload"]["room"]["status"] == "in_game"
            )
            orig_word = sync_before["payload"]["game_private"]["word_en"]
            orig_role = sync_before["payload"]["game_private"]["role"]

        # Reconnect P2 mid-game within grace window
        with client.websocket_connect(f"/ws/rooms/{code}?token={p2['session_token']}") as ws2_re:
            sync_after = ws2_re.receive_json()
            assert sync_after["type"] == "state_sync"
            assert sync_after["payload"]["room"]["status"] == "in_game"
            assert sync_after["payload"]["game_private"]["word_en"] == orig_word
            assert sync_after["payload"]["game_private"]["role"] == orig_role


def test_host_can_choose_1_2_or_3_spies_in_lobby_and_enforces_start_minimums(client):
    # Engine-level: validate_settings preserves 1/2/3 even with 1 player in lobby; clamps outside 1..3
    engine = GuessTheSpyEngine()
    for chosen in (1, 2, 3):
        assert engine.validate_settings({"spy_count": chosen}, player_count=1)["spy_count"] == chosen
    assert engine.validate_settings({"spy_count": 0}, player_count=10)["spy_count"] == 1
    assert engine.validate_settings({"spy_count": 5}, player_count=25)["spy_count"] == 3

    # Start validation requires 5+ for 2 spies and 7+ for 3 spies
    p4, _ = _make_players(4)
    p5, _ = _make_players(5)
    p6, _ = _make_players(6)
    p7, _ = _make_players(7)
    p25, _ = _make_players(25)

    try:
        engine.validate_start(p4, {"spy_count": 2})
        raise AssertionError("Expected NOT_ENOUGH_PLAYERS for 2 spies with 4 players")
    except GameError as exc:
        assert exc.code == "NOT_ENOUGH_PLAYERS"

    engine.validate_start(p5, {"spy_count": 2})
    s2 = engine.initialize(p5, {"spy_count": 2}, SAMPLE_CONTENT).state
    assert len(s2["spy_ids"]) == 2

    try:
        engine.validate_start(p6, {"spy_count": 3})
        raise AssertionError("Expected NOT_ENOUGH_PLAYERS for 3 spies with 6 players")
    except GameError as exc:
        assert exc.code == "NOT_ENOUGH_PLAYERS"

    engine.validate_start(p7, {"spy_count": 3})
    s3 = engine.initialize(p7, {"spy_count": 3}, SAMPLE_CONTENT).state
    assert len(s3["spy_ids"]) == 3

    engine.validate_start(p25, {"spy_count": 3})
    s25 = engine.initialize(p25, {"spy_count": 3}, SAMPLE_CONTENT).state
    assert len(s25["spy_ids"]) == 3
    assert len(s25["alive_ids"]) == 25

    # WebSocket lobby: solo host can switch spy_count 1 -> 2 -> 3 and raise room max_players to 25
    host = client.post(
        "/api/v1/rooms",
        json={"nickname": "SpyHost", "max_players": 10, "privacy": "private"},
    ).json()
    code = host["room_code"]

    with client.websocket_connect(f"/ws/rooms/{code}?token={host['session_token']}") as ws:
        ws.receive_json()  # state_sync
        for desired in (2, 3, 1, 3):
            ws.send_json({"type": "host_update_settings", "payload": {"settings": {"spy_count": desired}}})
            upd = _receive_until(ws, "lobby_updated")
            assert upd["payload"]["room"]["game_settings"]["spy_count"] == desired

        ws.send_json({"type": "host_update_room", "payload": {"max_players": 25}})
        upd_room = _receive_until(ws, "lobby_updated")
        assert upd_room["payload"]["room"]["max_players"] == 25

        ws.send_json({"type": "host_update_room", "payload": {"max_players": 26}})
        err = _receive_until(ws, "error")
        assert err["payload"]["code"] == "INVALID_PLAYER_LIMIT"
