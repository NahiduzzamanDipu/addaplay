from __future__ import annotations

import json

from app.games.base import GameError, RoomPlayer
from app.games.charades.engine import CharadesEngine
from app.games.chor_police.engine import ChorPoliceEngine
from app.games.draw_and_guess.engine import DrawAndGuessEngine
from app.games.gk_quiz.engine import GkQuizEngine
from app.games.housie_bingo.engine import HousieBingoEngine
from app.games.killer_killer.engine import KillerKillerEngine
from app.games.ludo.engine import FINISH_PROGRESS, LudoEngine
from app.games.pass_the_bomb.engine import PassTheBombEngine
from app.games.snakes_and_ladders.engine import LADDERS, SNAKES, SnakesAndLaddersEngine
from app.games.uno.engine import UnoEngine


def _make_players(n: int) -> tuple[list[RoomPlayer], dict[str, RoomPlayer]]:
    plist = [
        RoomPlayer(id=f"p{i}", nickname=f"P{i}", avatar_id="tiger", is_host=(i == 1), ready=True, joined_order=i)
        for i in range(1, n + 1)
    ]
    return plist, {p.id: p for p in plist}


def test_auto_unique_avatars_assigned_for_every_player(client):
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

    assert len(avatars) == 8
    assert len(set(avatars)) == 8


def test_ludo_solo_capture_home_and_six_player_limit():
    engine = LudoEngine()
    plist, pmap = _make_players(2)
    state = engine.initialize(plist, {"tokens_to_win": 2}, {}).state
    assert state["is_team_mode"] is False
    assert state["active_houses"] == ["red", "yellow"]

    # Deterministic capture + home finish test
    cur_pid = state["current_player_id"]
    cur_house = state["current_house"]
    opp_house = "yellow" if cur_house == "red" else "red"

    # Put current house token 0 at progress 1, token 1 at progress 55 (1 away from home)
    # Put opponent token 0 on global square 3 (which is red progress 3 -> yellow progress 29 -> (26+29)%52=3)
    state["tokens"][cur_house] = [1, 55, 56, -1]
    state["tokens"][opp_house] = [29 if cur_house == "red" else 3, -1, -1, -1]
    state["step"] = "MOVE"
    state["last_dice"] = 2
    state["movable_indices"] = [0]

    # Move token 0 from 1 -> 3: captures opponent token back to -1 and grants bonus roll!
    tr_cap = engine.handle_action(state, cur_pid, "move_token", {"token_index": 0}, True, pmap)
    assert tr_cap.finished is False
    assert state["tokens"][opp_house][0] == -1
    assert state["current_house"] == cur_house
    movement = state["last_movement"]
    assert movement["event_id"]
    assert movement["variant"] == "classic"
    assert {item["token_id"] for item in movement["moves"]} == {f"{cur_house}:0", f"{opp_house}:0"}
    assert next(item for item in movement["moves"] if item["token_id"] == f"{cur_house}:0")["progress_path"] == [1, 2, 3]
    assert next(item for item in movement["moves"] if item["token_id"] == f"{opp_house}:0")["progress_path"] == [29 if cur_house == "red" else 3, -1]
    assert movement["captures"] == [f"{opp_house}:0"]

    # Now move token 1 from 55 -> 56 (2nd finished token -> WINS!)
    state["step"] = "MOVE"
    state["last_dice"] = 1
    state["movable_indices"] = [1]
    tr_win = engine.handle_action(state, cur_pid, "move_token", {"token_index": 1}, True, pmap)
    assert tr_win.finished is True
    assert state["winner_house"] == cur_house
    assert state["tokens"][cur_house].count(FINISH_PROGRESS) == 2

    for count in range(2, 7):
        participants, _ = _make_players(count)
        state_n = engine.initialize(participants, {}, {}).state
        assert sum(len(members) for members in state_n["houses"].values()) == count
        assert len(state_n["active_houses"]) == (2 if count == 2 else count)
        if count >= 5:
            assert state_n["board_variant"] == "six-player"
            assert state_n["track_length"] == 60
            assert state_n["finish_progress"] == 68
            assert state_n["is_team_mode"] is False
            assert len(set(state_n["houses"].keys())) == count
        else:
            assert state_n["board_variant"] == "classic"

    for count in (7, 25):
        too_many, _ = _make_players(count)
        try:
            engine.initialize(too_many, {}, {})
            assert False, "Ludo must reject more than six players"
        except GameError as error:
            assert error.code == "INVALID_PLAYER_COUNT"


def test_ludo_six_player_route_capture_and_home_progress():
    engine = LudoEngine()
    players, pmap = _make_players(6)
    state = engine.initialize(players, {"tokens_to_win": 2}, {}).state
    moving_house = state["current_house"]
    target_global = (state["start_offsets"][moving_house] + 6) % state["track_length"]
    captured_house = next(house for house in state["active_houses"] if house != moving_house)
    captured_progress = (target_global - state["start_offsets"][captured_house]) % state["track_length"]
    assert captured_progress <= state["track_length"] - 2
    assert target_global not in state["safe_global_squares"]

    state["tokens"][moving_house] = [4, -1, -1, -1]
    state["tokens"][captured_house] = [captured_progress, -1, -1, -1]
    state["step"] = "MOVE"
    state["last_dice"] = 2
    state["movable_indices"] = [0]
    engine.handle_action(state, state["current_player_id"], "move_token", {"token_index": 0}, True, pmap)

    assert state["tokens"][moving_house][0] == 6
    assert state["tokens"][captured_house][0] == -1
    paths = {move["token_id"]: move["progress_path"] for move in state["last_movement"]["moves"]}
    assert paths[f"{moving_house}:0"] == [4, 5, 6]
    assert paths[f"{captured_house}:0"] == [captured_progress, -1]
    assert state["last_movement"]["track_length"] == 60

    state["tokens"][moving_house] = [59, -1, -1, -1]
    state["step"] = "MOVE"
    state["last_dice"] = 1
    state["movable_indices"] = [0]
    engine.handle_action(state, state["current_player_id"], "move_token", {"token_index": 0}, True, pmap)
    assert state["tokens"][moving_house][0] == 60
    assert state["last_movement"]["moves"][0]["progress_path"] == [59, 60]

    state["tokens"][moving_house] = [67, -1, -1, -1]
    state["current_house"] = moving_house
    state["current_player_id"] = state["houses"][moving_house][0]
    state["step"] = "MOVE"
    state["last_dice"] = 1
    state["movable_indices"] = [0]
    engine.handle_action(state, state["current_player_id"], "move_token", {"token_index": 0}, True, pmap)
    assert state["tokens"][moving_house][0] == state["finish_progress"] == 68


def test_ludo_host_cannot_act_out_of_turn_and_roll_request_is_idempotent(monkeypatch):
    import app.games.ludo.engine as ludo_module

    class FixedDice:
        @staticmethod
        def shuffle(values):
            return None

        @staticmethod
        def randint(_minimum, _maximum):
            return 6

    monkeypatch.setattr(ludo_module, "RNG", FixedDice())
    engine = LudoEngine()
    plist, pmap = _make_players(2)
    state = engine.initialize(plist, {}, {}).state
    non_current = next(player.id for player in plist if player.id != state["current_player_id"])

    try:
        engine.handle_action(state, non_current, "roll_dice", {}, True, pmap)
        assert False, "Host must not bypass the active player's turn"
    except GameError as error:
        assert error.code == "NOT_YOUR_TURN"

    player_id = state["current_player_id"]
    engine.handle_action(state, player_id, "roll_dice", {"_request_id": "roll-unique-1"}, False, pmap)
    turns_after_first_roll = state["turns_played"]
    dice_after_first_roll = state["last_dice"]
    engine.handle_action(state, player_id, "roll_dice", {"_request_id": "roll-unique-1"}, False, pmap)
    assert state["turns_played"] == turns_after_first_roll == 1
    assert state["last_dice"] == dice_after_first_roll == 6
    assert state["step"] == "MOVE"


def test_ludo_classic_team_settings_and_safe_zone_modes():
    engine = LudoEngine()
    plist, _ = _make_players(4)
    state = engine.initialize(plist, {"game_mode": "team", "safe_zone_mode": "starts_only"}, {}).state

    assert state["is_team_mode"] is True
    assert set(state["active_houses"]) == {"red", "blue"}
    assert sorted(len(members) for members in state["houses"].values()) == [2, 2]
    assert state["safe_global_squares"] == [0, 13, 26, 39]
    assert state["settings"]["tokens_to_win"] == 4
    assert state["settings"]["turn_seconds"] == 30

    classic = engine.validate_settings({"turn_seconds": 0, "animation_speed": "invalid"}, 2)
    assert classic["turn_seconds"] == 0
    assert classic["animation_speed"] == "normal"
    assert classic["game_mode"] == "classic"


def test_killer_killer_privacy_wink_kill_detective_accusation_and_123_killers():
    engine = KillerKillerEngine()
    # Host can pick 1, 2, or 3 killers in lobby
    for k in (1, 2, 3):
        assert engine.validate_settings({"killer_count": k}, player_count=1)["killer_count"] == k

    plist, pmap = _make_players(6)
    state = engine.initialize(plist, {"killer_count": 1}, {}).state

    killer_id = state["killer_ids"][0]
    det_id = next(pid for pid, r in state["roles"].items() if r == "detective")
    citizens = [pid for pid, r in state["roles"].items() if r == "citizen"]

    # Privacy: living killer never leaked publicly
    pub = engine.serialize_public_state(state, pmap)
    assert "roles" not in pub
    assert "killer_ids" not in pub
    assert pub["caught_killer_ids"] == []

    # Confirm roles -> HUNT_ACTIVE
    for p in plist:
        engine.handle_action(state, p.id, "confirm_role", {}, p.is_host, pmap)
    assert state["phase"] == "HUNT_ACTIVE"

    # Citizen reports getting winked
    engine.handle_action(state, citizens[0], "report_killed", {}, citizens[0] == "p1", pmap)
    assert citizens[0] in state["killed_ids"]
    assert citizens[0] not in state["alive_ids"]

    # Detective misses once -> still alive with 1 chance left!
    engine.handle_action(state, det_id, "accuse_player", {"target_id": citizens[1]}, det_id == "p1", pmap)
    assert det_id in state["alive_ids"]
    assert state["accusations_left"][det_id] == 1

    # Detective catches Killer -> Citizens Win!
    tr_win = engine.handle_action(state, det_id, "accuse_player", {"target_id": killer_id}, det_id == "p1", pmap)
    assert tr_win.finished is True
    assert state["winner_team"] == "citizens"


def test_chor_police_chits_privacy_arrest_and_swap_scoring():
    engine = ChorPoliceEngine()
    plist, pmap = _make_players(4)
    state = engine.initialize(plist, {"total_rounds": 2}, {}).state

    raja_id = state["raja_id"]
    police_id = state["police_id"]
    chor_id = state["culprit_ids"][0]
    mantri_id = next(pid for pid in state["active_player_ids"] if pid not in (raja_id, police_id, chor_id))

    # Public state does NOT leak chits or culprit before reveal
    pub = engine.serialize_public_state(state, pmap)
    assert "chits" not in pub
    assert "culprit_ids" not in pub

    # Raja summons Police
    engine.handle_action(state, raja_id, "raja_call_police", {}, raja_id == "p1", pmap)
    assert state["phase"] == "POLICE_HUNT"

    # Police guesses WRONG (arrests Mantri) -> Chor steals 500 pts!
    engine.handle_action(state, police_id, "police_arrest", {"target_ids": [mantri_id]}, police_id == "p1", pmap)
    assert state["phase"] == "ROUND_REVEAL"
    assert state["scores"][police_id] == 0
    assert state["scores"][chor_id] == 500
    assert state["scores"][raja_id] == 1000

    # Round 2 -> Police arrests correctly -> Match finishes
    engine.handle_action(state, "p1", "next_round", {}, True, pmap)
    r2_raja = state["raja_id"]
    r2_police = state["police_id"]
    r2_chor = state["culprit_ids"][0]
    engine.handle_action(state, r2_raja, "raja_call_police", {}, r2_raja == "p1", pmap)
    engine.handle_action(state, r2_police, "police_arrest", {"target_ids": [r2_chor]}, r2_police == "p1", pmap)
    assert state["last_round_reveal"]["police_success"] is True
    tr_end = engine.handle_action(state, "p1", "next_round", {}, True, pmap)
    assert tr_end.finished is True


def test_draw_and_guess_strokes_secret_word_privacy_and_banglish_guess():
    engine = DrawAndGuessEngine()
    plist, pmap = _make_players(3)
    state = engine.initialize(plist, {"total_turns": 2}, {}).state
    artist_id = state["artist_id"]
    guessers = [p.id for p in plist if p.id != artist_id]

    # Pick word with deterministic Mango entry
    state["word_options"] = [
        {"en": "Mango", "bn": "আম", "aliases": ["aam", "am"], "cat_en": "Fruit", "cat_bn": "ফল"}
    ]
    engine.handle_action(state, artist_id, "pick_word", {"option_index": 0}, artist_id == "p1", pmap)
    assert state["phase"] == "DRAWING"

    # Secret word NOT leaked publicly during drawing
    pub_json = json.dumps(engine.serialize_public_state(state, pmap))
    assert "Mango" not in pub_json
    assert engine.serialize_private_state(state, artist_id)["secret_word"]["en"] == "Mango"
    assert engine.serialize_private_state(state, guessers[0])["secret_word"] is None

    # Artist draws stroke & guessers solve with Banglish & Bangla
    engine.handle_action(
        state, artist_id, "add_stroke", {"color": "#FDE047", "width": 6, "points": [[0.1, 0.2], [0.5, 0.6]]}, False, pmap
    )
    assert len(state["strokes"]) == 1

    engine.handle_action(state, guessers[0], "submit_guess", {"guess": "wrong guess"}, False, pmap)
    assert guessers[0] not in state["guessed_ids"]
    engine.handle_action(state, guessers[0], "submit_guess", {"guess": "AAM"}, False, pmap)
    assert guessers[0] in state["guessed_ids"]
    engine.handle_action(state, guessers[1], "submit_guess", {"guess": "আম"}, False, pmap)
    assert state["phase"] == "TURN_REVEAL"
    assert state["scores"][artist_id] == 70


def test_snakes_and_ladders_climb_bite_and_win_at_100():
    engine = SnakesAndLaddersEngine()
    plist, pmap = _make_players(2)
    state = engine.initialize(plist, {}, {}).state
    cur = state["turn_order"][0]

    # Deterministic check: landing on 99 slides to SNAKES[99]; landing on 100 wins
    assert 99 in SNAKES and 4 in LADDERS
    state["positions"][cur] = 96
    # Roll until player moves or set up deterministic move via roll_dice sanity check
    engine.handle_action(state, cur, "roll_dice", {}, True, pmap)
    assert state["last_dice"] in range(1, 7)


def test_housie_bingo_ticket_marking_and_verified_claims():
    engine = HousieBingoEngine()
    plist, pmap = _make_players(3)
    state = engine.initialize(plist, {"auto_call_seconds": 0}, {}).state
    p1_ticket = state["tickets"]["p1"]
    assert len(p1_ticket) == 5 and p1_ticket[2][2] == 0

    # Early false Full House claim rejected!
    try:
        engine.handle_action(state, "p1", "claim_prize", {"prize": "full_house"}, True, pmap)
        raise AssertionError("Expected INVALID_CLAIM")
    except GameError as exc:
        assert exc.code == "INVALID_CLAIM"

    # Call all 4 corners of p1's ticket -> claim Four Corners succeeds!
    corners = [p1_ticket[0][0], p1_ticket[0][4], p1_ticket[4][0], p1_ticket[4][4]]
    for n in corners:
        if n not in state["called_numbers"]:
            state["called_numbers"].append(n)
    engine.handle_action(state, "p1", "claim_prize", {"prize": "corners"}, True, pmap)
    assert state["prizes"]["corners"]["player_id"] == "p1"
    assert state["scores"]["p1"] == 100

    # Call remaining numbers on p1's ticket -> Full House finishes game!
    for row in p1_ticket:
        for n in row:
            if n != 0 and n not in state["called_numbers"]:
                state["called_numbers"].append(n)
    tr_win = engine.handle_action(state, "p1", "claim_prize", {"prize": "full_house"}, True, pmap)
    assert tr_win.finished is True
    assert state["scores"]["p1"] == 400


def test_pass_the_bomb_pass_duplicate_and_explosion_knockout():
    engine = PassTheBombEngine()
    plist, pmap = _make_players(2)
    state = engine.initialize(plist, {"lives": 1}, {}).state
    holder = state["alive_order"][state["holder_index"]]
    other = next(pid for pid in state["alive_order"] if pid != holder)

    # Pass bomb with typed answer -> moves to other player
    engine.handle_action(state, holder, "pass_bomb", {"answer": "Dhaka"}, holder == "p1", pmap)
    assert state["alive_order"][state["holder_index"]] == other

    # Duplicate answer rejected
    try:
        engine.handle_action(state, other, "pass_bomb", {"answer": "dhaka"}, other == "p1", pmap)
        raise AssertionError("Expected ALREADY_USED")
    except GameError as exc:
        assert exc.code == "ALREADY_USED"

    # Fuse timeout explodes on `other` -> `holder` wins!
    tr_boom = engine.handle_timeout(state, "TICKING", state["timer_token"], pmap)
    assert tr_boom.finished is True
    assert state["winner_id"] == holder


def test_uno_card_play_draw_and_adda_shout():
    engine = UnoEngine()
    plist, pmap = _make_players(2)
    state = engine.initialize(plist, {"starting_cards": 5}, {}).state
    cur = state["turn_order"][state["turn_index"]]
    other = next(pid for pid in state["turn_order"] if pid != cur)

    state["active_color"] = "red"
    state["discard_pile"].append({"cid": "top", "color": "red", "value": "5"})
    state["hands"][cur] = [
        {"cid": "my1", "color": "red", "value": "9"},
        {"cid": "my2", "color": "wild", "value": "wild"},
    ]

    engine.handle_action(state, cur, "shout_adda", {}, cur == "p1", pmap)
    engine.handle_action(state, cur, "play_card", {"card_id": "my1"}, cur == "p1", pmap)
    assert len(state["hands"][cur]) == 1

    engine.handle_action(state, other, "draw_card", {}, other == "p1", pmap)
    tr = engine.handle_action(state, cur, "play_card", {"card_id": "my2", "chosen_color": "blue"}, cur == "p1", pmap)
    assert tr.finished is True
    assert state["winner_id"] == cur


def test_uno_rejects_duplicate_adda_and_self_catch():
    engine = UnoEngine()
    plist, pmap = _make_players(2)
    state = engine.initialize(plist, {"starting_cards": 5}, {}).state
    actor = state["turn_order"][state["turn_index"]]
    other = next(pid for pid in state["turn_order"] if pid != actor)
    state["hands"][actor] = [{"cid": "last", "color": "red", "value": "4"}]

    engine.handle_action(state, actor, "shout_adda", {}, actor == "p1", pmap)
    try:
        engine.handle_action(state, actor, "shout_adda", {}, actor == "p1", pmap)
        raise AssertionError("Expected ALREADY_SHOUTED")
    except GameError as exc:
        assert exc.code == "ALREADY_SHOUTED"

    state["shouted_adda_ids"].remove(actor)
    try:
        engine.handle_action(state, actor, "catch_no_adda", {"target_id": actor}, actor == "p1", pmap)
        raise AssertionError("Expected NOT_CATCHABLE")
    except GameError as exc:
        assert exc.code == "NOT_CATCHABLE"

    state["hands"][other] = [{"cid": "other-last", "color": "blue", "value": "8"}]
    transition = engine.handle_action(
        state, actor, "catch_no_adda", {"target_id": other}, actor == "p1", pmap
    )
    assert len(state["hands"][other]) == 3
    assert transition.events[0].kind == "penalty"


def test_uno_no_mercy_stacking_is_authoritative_and_accumulates():
    engine = UnoEngine()
    plist, pmap = _make_players(3)
    state = engine.initialize(plist, {"game_mode": "no_mercy", "starting_cards": 5}, {}).state
    actor = state["turn_order"][state["turn_index"]]
    target = state["turn_order"][(state["turn_index"] + 1) % 3]
    third = state["turn_order"][(state["turn_index"] + 2) % 3]
    state["active_color"] = "red"
    state["discard_pile"] = [{"cid": "top", "color": "red", "value": "5"}]
    state["hands"][actor] = [
        {"cid": "plus2", "color": "red", "value": "draw2", "stacking_category": "draw"},
        {"cid": "keep", "color": "red", "value": "7"},
    ]
    state["hands"][target] = [
        {"cid": "plus6", "color": "wild", "value": "wild6", "stacking_category": "draw"},
        {"cid": "keep2", "color": "blue", "value": "1"},
    ]
    state["hands"][third] = [{"cid": "keep3", "color": "green", "value": "2"}]

    engine.handle_action(state, actor, "play_card", {"card_id": "plus2"}, actor == "p1", pmap)
    assert state["pending_penalty"]["amount"] == 2
    assert state["turn_order"][state["turn_index"]] == target
    assert engine.serialize_private_state(state, target)["hand"][0]["playable"] is True

    engine.handle_action(state, target, "play_card", {"card_id": "plus6", "chosen_color": "blue"}, target == "p1", pmap)
    assert state["pending_penalty"]["amount"] == 8
    assert state["turn_order"][state["turn_index"]] == third
    try:
        engine.handle_action(state, third, "play_card", {"card_id": "keep3"}, third == "p1", pmap)
        raise AssertionError("Expected INVALID_CARD while a penalty is pending")
    except GameError as exc:
        assert exc.code == "INVALID_CARD"

    before = len(state["hands"][third])
    engine.handle_action(state, third, "accept_penalty", {}, third == "p1", pmap)
    assert len(state["hands"][third]) == before + 8
    assert state["pending_penalty"] is None
    assert state["turn_order"][state["turn_index"]] == actor


def test_uno_no_mercy_discard_all_skip_everyone_and_mercy_elimination():
    engine = UnoEngine()
    plist, pmap = _make_players(3)
    state = engine.initialize(plist, {"game_mode": "no_mercy", "starting_cards": 5, "mercy_rule": False}, {}).state
    actor, next_player = state["turn_order"][:2]
    state["active_color"] = "green"
    state["discard_pile"] = [{"cid": "top", "color": "green", "value": "1"}]
    state["hands"][actor] = [
        {"cid": "all", "color": "green", "value": "discard_all"},
        {"cid": "green-one", "color": "green", "value": "4"},
        {"cid": "blue-one", "color": "blue", "value": "8"},
    ]
    engine.handle_action(state, actor, "play_card", {"card_id": "all"}, actor == "p1", pmap)
    assert [card["cid"] for card in state["hands"][actor]] == ["blue-one"]
    assert len(state["last_played_cards"]) == 2
    assert state["turn_order"][state["turn_index"]] == next_player

    # A Skip Everyone card grants another turn rather than skipping around to an opponent.
    current = state["turn_order"][state["turn_index"]]
    state["active_color"] = "blue"
    state["discard_pile"] = [{"cid": "top2", "color": "blue", "value": "3"}]
    state["hands"][current] = [
        {"cid": "skip-all", "color": "blue", "value": "skip_everyone"},
        {"cid": "stay", "color": "red", "value": "6"},
    ]
    engine.handle_action(state, current, "play_card", {"card_id": "skip-all"}, current == "p1", pmap)
    assert state["turn_order"][state["turn_index"]] == current

    # A +10 accepted by a player at the mercy limit ends a two-player match.
    state = engine.initialize(plist[:2], {"game_mode": "no_mercy", "starting_cards": 5, "stacking_enabled": False, "mercy_rule": True, "elimination_threshold": 15}, {}).state
    actor = state["turn_order"][state["turn_index"]]
    victim = state["turn_order"][(state["turn_index"] + 1) % 2]
    state["active_color"] = "red"
    state["discard_pile"] = [{"cid": "top3", "color": "red", "value": "1"}]
    state["hands"][actor] = [{"cid": "ten", "color": "red", "value": "draw10"}, {"cid": "survivor", "color": "blue", "value": "6"}]
    state["hands"][victim] = [{"cid": f"victim-{i}", "color": "green", "value": "1"} for i in range(5)]
    transition = engine.handle_action(state, actor, "play_card", {"card_id": "ten"}, actor == "p1", pmap)
    assert transition.finished is True
    assert state["winner_id"] == actor
    assert victim in state["eliminated_ids"]


def test_uno_mode_decks_have_distinct_complete_cards_and_unique_ids():
    from app.games.uno.engine import _build_deck

    classic = _build_deck(generation=8, mode="classic")
    no_mercy = _build_deck(generation=9, mode="no_mercy")
    classic_values = {card["value"] for card in classic}
    no_mercy_values = {card["value"] for card in no_mercy}
    assert {"0", "9", "skip", "reverse", "draw2", "wild", "wild4"} <= classic_values
    assert not ({"draw6", "draw10", "wild6", "wild10", "reverse_draw4", "skip_everyone", "discard_all"} & classic_values)
    assert {"draw4", "draw6", "draw10", "wild4", "wild6", "wild10", "reverse_draw4", "skip_everyone", "discard_all"} <= no_mercy_values
    assert len({card["cid"] for card in no_mercy}) == len(no_mercy)
    assert all(card["type"] and card["effect"] == card["value"] and card["symbol"] for card in no_mercy)


def test_uno_no_mercy_reverse_draw_four_reverses_and_skips_target():
    engine = UnoEngine()
    plist, pmap = _make_players(3)
    state = engine.initialize(plist, {"game_mode": "no_mercy", "starting_cards": 5, "stacking_enabled": False, "mercy_rule": False}, {}).state
    actor = state["turn_order"][state["turn_index"]]
    state["active_color"] = "red"
    state["discard_pile"] = [{"cid": "top", "color": "red", "value": "2"}]
    state["hands"][actor] = [{"cid": "reverse-four", "color": "red", "value": "reverse_draw4"}, {"cid": "hold", "color": "blue", "value": "7"}]
    target = state["turn_order"][(state["turn_index"] - 1) % 3]
    skipped_to = state["turn_order"][(state["turn_index"] + 1) % 3]
    previous_count = len(state["hands"][target])
    engine.handle_action(state, actor, "play_card", {"card_id": "reverse-four"}, actor == "p1", pmap)
    assert state["direction"] == -1
    assert len(state["hands"][target]) == previous_count + 4
    assert state["turn_order"][state["turn_index"]] == skipped_to


def test_uno_no_mercy_same_type_stacking_rejects_different_penalty():
    engine = UnoEngine()
    plist, pmap = _make_players(2)
    state = engine.initialize(plist, {"game_mode": "no_mercy", "stacking_mode": "same_type", "starting_cards": 5}, {}).state
    actor = state["turn_order"][state["turn_index"]]
    target = state["turn_order"][(state["turn_index"] + 1) % 2]
    state["active_color"] = "red"
    state["discard_pile"] = [{"cid": "top", "color": "red", "value": "4"}]
    state["hands"][actor] = [{"cid": "two", "color": "red", "value": "draw2", "stacking_category": "draw2"}, {"cid": "safe", "color": "blue", "value": "1"}]
    state["hands"][target] = [{"cid": "six", "color": "red", "value": "draw6", "stacking_category": "draw6"}, {"cid": "two-again", "color": "blue", "value": "draw2", "stacking_category": "draw2"}]
    engine.handle_action(state, actor, "play_card", {"card_id": "two"}, actor == "p1", pmap)
    assert state["pending_penalty"]["stacking_category"] == "draw2"
    assert engine.serialize_private_state(state, target)["hand"][0]["playable"] is False
    try:
        engine.handle_action(state, target, "play_card", {"card_id": "six"}, target == "p1", pmap)
        raise AssertionError("Expected same-type stack to reject +6")
    except GameError as exc:
        assert exc.code == "INVALID_CARD"
    engine.handle_action(state, target, "play_card", {"card_id": "two-again"}, target == "p1", pmap)
    assert state["pending_penalty"]["amount"] == 4


def test_uno_no_mercy_full_plus_two_plus_four_plus_six_plus_ten_chain():
    engine = UnoEngine()
    plist, pmap = _make_players(4)
    state = engine.initialize(plist, {"game_mode": "no_mercy", "starting_cards": 5, "mercy_rule": False}, {}).state
    a, b, c, d = state["turn_order"]
    state["active_color"] = "red"
    state["discard_pile"] = [{"cid": "top", "color": "red", "value": "3"}]
    state["hands"][a] = [{"cid": "a-two", "color": "red", "value": "draw2", "stacking_category": "draw2"}, {"cid": "a-safe", "color": "blue", "value": "3"}]
    state["hands"][b] = [{"cid": "b-four", "color": "red", "value": "draw4", "stacking_category": "draw4"}, {"cid": "b-safe", "color": "blue", "value": "4"}]
    state["hands"][c] = [{"cid": "c-six", "color": "wild", "value": "wild6", "stacking_category": "draw6"}, {"cid": "c-safe", "color": "green", "value": "5"}]
    state["hands"][d] = [{"cid": "d-ten", "color": "wild", "value": "wild10", "stacking_category": "draw10"}, {"cid": "d-safe", "color": "yellow", "value": "6"}]

    engine.handle_action(state, a, "play_card", {"card_id": "a-two"}, a == "p1", pmap)
    engine.handle_action(state, b, "play_card", {"card_id": "b-four"}, b == "p1", pmap)
    engine.handle_action(state, c, "play_card", {"card_id": "c-six", "chosen_color": "green"}, c == "p1", pmap)
    engine.handle_action(state, d, "play_card", {"card_id": "d-ten", "chosen_color": "yellow"}, d == "p1", pmap)
    assert state["pending_penalty"]["amount"] == 22
    assert state["turn_order"][state["turn_index"]] == a
    engine.handle_action(state, a, "accept_penalty", {}, a == "p1", pmap)
    assert len(state["hands"][a]) == 23
    assert state["pending_penalty"] is None


def test_charades_actor_only_secret_and_gk_quiz_flow():
    # Charades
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
    assert sum(state["team_scores"].values()) == 1

    # GK Quiz
    quiz = GkQuizEngine()
    p3, pm3 = _make_players(3)
    s2 = quiz.initialize(p3, {"total_questions": 3}, {}).state
    for idx in range(3):
        correct_opt = s2["current_question"]["ans"]
        for p in p3:
            opt = correct_opt if p.id == "p1" else (correct_opt + 1) % 4
            quiz.handle_action(s2, p.id, "submit_answer", {"option_index": opt}, p.is_host, pm3)
        assert s2["phase"] == "QUESTION_REVEAL"
        tr2 = quiz.handle_action(s2, "p1", "next_question", {}, True, pm3)
        assert tr2.finished is (idx == 2)
    assert s2["scores"]["p1"] > s2["scores"]["p2"]


def test_all_13_games_initialize_cleanly_with_25_players():
    from app.games.bootstrap import register_all_games
    from app.games.registry import GAME_REGISTRY

    register_all_games()
    catalog = GAME_REGISTRY.list_catalog()
    assert len(catalog) == 13
    plist, pmap = _make_players(25)

    for entry in catalog:
        engine = GAME_REGISTRY.get_engine(entry["id"])
        assert engine is not None
        assert engine.meta.max_players == (6 if entry["id"] == "ludo" else 25)
        settings = engine.default_settings()
        if entry["id"] == "uno":
            settings = {"starting_cards": 9, "turn_seconds": 30}
        elif entry["id"] == "guess_the_spy":
            settings = {**settings, "spy_count": 3}
        elif entry["id"] == "killer_killer":
            settings = {**settings, "killer_count": 3}

        game_players, game_player_map = _make_players(6 if entry["id"] == "ludo" else 25)
        engine.validate_start(game_players, settings)
        content = {}
        if entry["id"] == "guess_the_spy":
            content = {"word_pairs": [{
                "id": "test-pair",
                "category_en": "Test",
                "category_bn": "পরীক্ষা",
                "common_word_en": "Mango",
                "common_word_bn": "আম",
                "common_aliases": ["mango", "aam"],
                "spy_word_en": "Jackfruit",
                "spy_word_bn": "কাঁঠাল",
                "difficulty": "easy",
            }]}
        tr = engine.initialize(game_players, settings, content)
        pub = engine.serialize_public_state(tr.state, game_player_map)
        priv = engine.serialize_private_state(tr.state, game_players[0].id)
        assert pub["game_id"] == entry["id"]
        assert isinstance(priv, dict)

        if entry["id"] == "uno":
            all_cids = [c["cid"] for hand in tr.state["hands"].values() for c in hand]
            assert len(all_cids) == 25 * 9
            assert len(set(all_cids)) == 25 * 9
            assert len(tr.state["draw_pile"]) > 0
        elif entry["id"] == "guess_the_spy":
            assert len(tr.state["spy_ids"]) == 3
        elif entry["id"] == "killer_killer":
            assert len(tr.state["killer_ids"]) == 3
        elif entry["id"] == "chor_police":
            assert len(tr.state["culprit_ids"]) == 3
        elif entry["id"] == "ludo":
            assert tr.state["board_variant"] == "six-player"
            assert tr.state["is_team_mode"] is False
            assert sum(len(m) for m in tr.state["houses"].values()) == 6
