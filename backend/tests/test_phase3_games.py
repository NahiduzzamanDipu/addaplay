from __future__ import annotations

import json

from app.games.base import GameError, RoomPlayer
from app.games.charades.engine import CharadesEngine
from app.games.gk_quiz.engine import GkQuizEngine
from app.games.mafia.engine import MafiaEngine
from app.games.never_have_i_ever.engine import NeverHaveIEverEngine
from app.games.uno.engine import UnoEngine
from app.games.word_association.engine import WordAssociationEngine


def _make_players(n: int) -> tuple[list[RoomPlayer], dict[str, RoomPlayer]]:
    plist = [
        RoomPlayer(id=f"p{i}", nickname=f"P{i}", avatar_id="tiger", is_host=(i == 1), ready=True, joined_order=i)
        for i in range(1, n + 1)
    ]
    return plist, {p.id: p for p in plist}


def test_auto_unique_avatars_assigned_for_every_player(client):
    # Arrange & Act — create room & join 7 players with NO avatar_id sent
    host = client.post(
        "/api/v1/rooms",
        json={"nickname": "HostDipu", "max_players": 10, "privacy": "private"},
    ).json()
    code = host["room_code"]
    avatars = [host["avatar_id"]]

    for i in range(7):
        joined = client.post(
            f"/api/v1/rooms/{code}/join",
            json={"nickname": f"Cousin{i}"},
        ).json()
        avatars.append(joined["avatar_id"])

    # Assert — all 8 players received distinct unique avatars
    assert len(avatars) == 8
    assert len(set(avatars)) == 8


def test_mafia_night_actions_privacy_and_win():
    # Arrange — 5 players
    engine = MafiaEngine()
    plist, pmap = _make_players(5)
    state = engine.initialize(plist, {"mafia_count": 1}, {}).state

    mafia_id = next(pid for pid, r in state["roles"].items() if r == "mafia")
    doctor_id = next(pid for pid, r in state["roles"].items() if r == "doctor")
    det_id = next(pid for pid, r in state["roles"].items() if r == "detective")
    villager_id = next(pid for pid, r in state["roles"].items() if r == "villager")

    # Privacy check: villager never sees mafia role in public or private state
    pub_json = json.dumps(engine.serialize_public_state(state, pmap))
    assert "roles" not in pub_json
    assert engine.serialize_private_state(state, villager_id)["role"] == "villager"

    # Confirm roles -> NIGHT
    for p in plist:
        engine.handle_action(state, p.id, "confirm_role", {}, p.is_host, pmap)
    assert state["phase"] == "NIGHT"

    # Doctor saves villager, Mafia targets villager, Detective investigates mafia
    engine.handle_action(state, doctor_id, "night_action", {"target_id": villager_id}, doctor_id == "p1", pmap)
    engine.handle_action(state, det_id, "night_action", {"target_id": mafia_id}, det_id == "p1", pmap)
    engine.handle_action(state, mafia_id, "night_action", {"target_id": villager_id}, mafia_id == "p1", pmap)

    assert state["phase"] == "DAY_ANNOUNCE"
    assert state["last_night_summary"]["saved"] is True
    assert engine.serialize_private_state(state, det_id)["detective_results"][0]["is_mafia"] is True

    # Vote out mafia -> villagers win!
    engine.handle_action(state, "p1", "advance_phase", {}, True, pmap)
    for p in plist:
        target = mafia_id if p.id != mafia_id else villager_id
        tr = engine.handle_action(state, p.id, "cast_vote", {"target_id": target}, p.is_host, pmap)
    assert tr.finished is True
    assert state["winner_team"] == "villagers"


def test_uno_card_play_draw_and_adda_shout():
    # Arrange — 2 players
    engine = UnoEngine()
    plist, pmap = _make_players(2)
    state = engine.initialize(plist, {"starting_cards": 5}, {}).state
    cur = state["turn_order"][state["turn_index"]]
    other = next(pid for pid in state["turn_order"] if pid != cur)

    # Give current player a deterministic playable red card & wild card
    state["active_color"] = "red"
    state["discard_pile"].append({"cid": "top", "color": "red", "value": "5"})
    state["hands"][cur] = [
        {"cid": "my1", "color": "red", "value": "9"},
        {"cid": "my2", "color": "wild", "value": "wild"},
    ]

    # Shout ADDA when at 2 cards & play red 9 -> stays at 1 card safe!
    engine.handle_action(state, cur, "shout_adda", {}, cur == "p1", pmap)
    engine.handle_action(state, cur, "play_card", {"card_id": "my1"}, cur == "p1", pmap)
    assert len(state["hands"][cur]) == 1

    # Other player draws card -> back to cur
    engine.handle_action(state, other, "draw_card", {}, other == "p1", pmap)

    # Cur plays final wild card -> WINS!
    tr = engine.handle_action(state, cur, "play_card", {"card_id": "my2", "chosen_color": "blue"}, cur == "p1", pmap)
    assert tr.finished is True
    assert state["winner_id"] == cur


def test_charades_actor_only_secret_and_team_scoring():
    # Arrange — 4 players
    engine = CharadesEngine()
    plist, pmap = _make_players(4)
    state = engine.initialize(plist, {"turns_per_team": 1}, {}).state
    actor_id = state["turn_schedule"][0]["actor_id"]
    other_id = next(p.id for p in plist if p.id != actor_id)

    engine.handle_action(state, actor_id, "start_turn", {}, actor_id == "p1", pmap)
    assert engine.serialize_private_state(state, actor_id)["secret_card"] is not None
    assert engine.serialize_private_state(state, other_id)["secret_card"] is None

    engine.handle_action(state, actor_id, "mark_correct", {}, actor_id == "p1", pmap)
    engine.handle_action(state, actor_id, "end_turn", {}, actor_id == "p1", pmap)
    assert state["phase"] == "TURN_SUMMARY"
    assert sum(state["team_scores"].values()) == 1


def test_word_association_duplicate_rejected_and_knockout():
    # Arrange — 2 players, 1 life
    engine = WordAssociationEngine()
    plist, pmap = _make_players(2)
    state = engine.initialize(plist, {"lives": 1}, {}).state
    cur = state["alive_order"][state["turn_index"]]
    other = next(pid for pid in state["alive_order"] if pid != cur)

    engine.handle_action(state, cur, "submit_word", {"word": "Fuchka"}, cur == "p1", pmap)
    try:
        engine.handle_action(state, other, "submit_word", {"word": "fuchka"}, other == "p1", pmap)
        raise AssertionError("Expected WORD_ALREADY_USED")
    except GameError as exc:
        assert exc.code == "WORD_ALREADY_USED"

    tr = engine.handle_action(state, other, "pass_turn", {}, other == "p1", pmap)
    assert tr.finished is True
    assert state["winner_id"] == cur


def test_never_have_i_ever_and_gk_quiz_full_flows():
    # Never Have I Ever
    nhie = NeverHaveIEverEngine()
    plist, pmap = _make_players(3)
    s1 = nhie.initialize(plist, {"total_rounds": 3}, {}).state
    for idx in range(3):
        for p in plist:
            nhie.handle_action(s1, p.id, "cast_choice", {"choice": "have" if p.id == "p1" else "never"}, p.is_host, pmap)
        assert s1["phase"] == "CONFESS_REVEAL"
        tr = nhie.handle_action(s1, "p1", "next_round", {}, True, pmap)
        assert tr.finished is (idx == 2)

    # GK Quiz
    quiz = GkQuizEngine()
    s2 = quiz.initialize(plist, {"total_questions": 3}, {}).state
    for idx in range(3):
        correct_opt = s2["current_question"]["ans"]
        for p in plist:
            opt = correct_opt if p.id == "p1" else (correct_opt + 1) % 4
            quiz.handle_action(s2, p.id, "submit_answer", {"option_index": opt}, p.is_host, pmap)
        assert s2["phase"] == "QUESTION_REVEAL"
        tr2 = quiz.handle_action(s2, "p1", "next_question", {}, True, pmap)
        assert tr2.finished is (idx == 2)
    assert s2["scores"]["p1"] > s2["scores"]["p2"]
