from __future__ import annotations

import json

from app.games.base import GameError, RoomPlayer
from app.games.imposter_word.engine import ImposterWordEngine
from app.games.most_likely_to.engine import MostLikelyToEngine
from app.games.truth_or_dare.engine import TruthOrDareEngine


def _make_players(count: int) -> tuple[list[RoomPlayer], dict[str, RoomPlayer]]:
    plist = [
        RoomPlayer(
            id=f"p{i}",
            nickname=f"Friend{i}",
            avatar_id="mango",
            is_host=(i == 1),
            ready=True,
            joined_order=i,
        )
        for i in range(1, count + 1)
    ]
    return plist, {p.id: p for p in plist}


def test_imposter_word_hidden_role_and_multi_imposter_scoring():
    # Arrange — 5 players, 2 imposters (p4, p5), 1 round
    engine = ImposterWordEngine()
    plist, pmap = _make_players(5)
    content = {
        "word_pairs": [
            {
                "id": "wp1",
                "category_en": "Food",
                "category_bn": "খাবার",
                "common_word_en": "Fuchka",
                "common_word_bn": "ফুচকা",
                "spy_word_en": "Chotpoti",
                "spy_word_bn": "চটপটি",
                "difficulty": "easy",
            }
        ]
    }
    state = engine.initialize(plist, {"total_rounds": 1, "imposter_count": 2}, content).state
    state["imposter_ids"] = ["p4", "p5"]

    # Assert — Imposter does NOT get any is_imposter / role hint!
    p4_priv = engine.serialize_private_state(state, "p4")
    p1_priv = engine.serialize_private_state(state, "p1")
    assert "is_imposter" not in p4_priv
    assert "role" not in p4_priv
    assert p4_priv["word_en"] == "Chotpoti"
    assert p1_priv["word_en"] == "Fuchka"

    # Clues stay hidden until all submit
    engine.handle_action(state, "p1", "submit_clue", {"clue": "Crispy"}, True, pmap)
    pub_mid = engine.serialize_public_state(state, pmap)
    assert "Crispy" not in json.dumps(pub_mid)
    for pid, clue in (("p2", "Tamarind"), ("p3", "Street"), ("p4", "Warm"), ("p5", "Bowl")):
        engine.handle_action(state, pid, "submit_clue", {"clue": clue}, False, pmap)

    assert state["phase"] == "CLUE_BOARD_VOTE"
    pub_vote = engine.serialize_public_state(state, pmap)
    assert len(pub_vote["revealed_clues"]) == 5

    # Voting: p1,p2 vote p4 (2 votes); p3 votes p5 (1 vote); p4 votes p1 (1 vote); p5 votes p4 (1 vote -> p4 has 3)
    # Tally: p4=3, p5=1, p1=1 -> cutoff at k=2 ties between p5(1) and p1(1), so ONLY p4 is caught (p5 survives)!
    engine.handle_action(state, "p1", "cast_vote", {"target_id": "p4"}, True, pmap)
    engine.handle_action(state, "p2", "cast_vote", {"target_id": "p4"}, False, pmap)
    engine.handle_action(state, "p3", "cast_vote", {"target_id": "p5"}, False, pmap)
    engine.handle_action(state, "p4", "cast_vote", {"target_id": "p1"}, False, pmap)
    engine.handle_action(state, "p5", "cast_vote", {"target_id": "p4"}, False, pmap)

    assert state["phase"] == "ROUND_REVEAL"
    summary = state["last_round_summary"]
    assert summary["caught_ids"] == ["p4"]
    assert summary["round_points"]["p4"] == 0     # Caught imposter
    assert summary["round_points"]["p5"] == 100   # Undetected imposter (tie favored imposter; voting p4 gives 0 detective pts!)
    assert summary["round_points"]["p1"] == 100   # Civilian voted imposter + catch bonus
    assert summary["round_points"]["p3"] == 100   # Civilian voted imposter p5 + catch bonus

    # Next round finishes match
    tr_end = engine.handle_action(state, "p1", "next_round", {}, True, pmap)
    assert tr_end.finished is True


def test_truth_or_dare_spin_swap_verdict_and_awards():
    # Arrange
    engine = TruthOrDareEngine()
    plist, pmap = _make_players(3)
    content = {
        "truths": [
            {"id": "t1", "text_en": "Truth 1?", "text_bn": "সত্য ১?", "intensity": "mild", "cultural_mode": "family_friendly"},
            {"id": "t2", "text_en": "Truth 2?", "text_bn": "সত্য ২?", "intensity": "mild", "cultural_mode": "family_friendly"},
        ],
        "dares": [
            {"id": "d1", "text_en": "Dare 1!", "text_bn": "ডেয়ার ১!", "intensity": "mild", "cultural_mode": "family_friendly"},
            {"id": "d2", "text_en": "Dare 2!", "text_bn": "ডেয়ার ২!", "intensity": "mild", "cultural_mode": "family_friendly"},
        ],
    }
    state = engine.initialize(
        plist,
        {"rounds_per_player": 1, "selection_mode": "sequential"},
        content,
    ).state
    assert state["phase"] == "SPIN_PLAYER"
    active = state["active_player_id"]

    # Confirm spin -> CHOOSE_MODE -> choose Dare -> swap once -> second swap rejected!
    engine.handle_action(state, active, "confirm_spin", {}, active == "p1", pmap)
    assert state["phase"] == "CHOOSE_MODE"
    engine.handle_action(state, active, "choose_mode", {"choice": "dare"}, active == "p1", pmap)
    assert state["phase"] == "CHALLENGE_ACTIVE"
    first_prompt_id = state["current_prompt"]["id"]

    engine.handle_action(state, active, "swap_prompt", {}, active == "p1", pmap)
    assert state["current_prompt"]["id"] != first_prompt_id

    try:
        engine.handle_action(state, active, "swap_prompt", {}, active == "p1", pmap)
        raise AssertionError("Expected SWAP_ALREADY_USED")
    except GameError as exc:
        assert exc.code == "SWAP_ALREADY_USED"

    # Complete challenge -> GROUP_VERDICT -> ratings award 120 epic points
    engine.handle_action(state, active, "complete_challenge", {}, active == "p1", pmap)
    assert state["phase"] == "GROUP_VERDICT"
    others = [p.id for p in plist if p.id != active]
    for rater in others:
        engine.handle_action(state, rater, "rate_performance", {"rating": "epic"}, rater == "p1", pmap)

    assert state["scores"][active] == 120
    assert state["turn_index"] == 1

    # Complete remaining 2 turns via skip -> finishes game
    for _ in range(2):
        curr = state["active_player_id"]
        engine.handle_action(state, curr, "confirm_spin", {}, curr == "p1", pmap)
        engine.handle_action(state, curr, "choose_mode", {"choice": "truth"}, curr == "p1", pmap)
        tr = engine.handle_action(state, curr, "skip_challenge", {}, curr == "p1", pmap)
    assert tr.finished is True
    results = engine.build_results(state, pmap)
    assert results.player_scores[0]["player_id"] == active


def test_most_likely_to_voting_self_vote_toggle_and_awards():
    # Arrange
    engine = MostLikelyToEngine()
    plist, pmap = _make_players(3)
    content = {
        "questions": [
            {"id": "q1", "text_en": "Who is latest?", "text_bn": "কে সবচেয়ে বেশি দেরি করে?", "intensity": "mild", "cultural_mode": "family_friendly"},
            {"id": "q2", "text_en": "Who eats most?", "text_bn": "কে সবচেয়ে বেশি খাবার খায়?", "intensity": "mild", "cultural_mode": "family_friendly"},
            {"id": "q3", "text_en": "Who makes drama?", "text_bn": "কে সবচেয়ে বেশি নাটক করে?", "intensity": "mild", "cultural_mode": "family_friendly"},
        ]
    }
    state = engine.initialize(
        plist,
        {"total_rounds": 3, "allow_self_vote": False},
        content,
    ).state

    # Self-vote disabled -> rejected
    try:
        engine.handle_action(state, "p1", "cast_vote", {"target_id": "p1"}, True, pmap)
        raise AssertionError("Expected CANNOT_VOTE_SELF")
    except GameError as exc:
        assert exc.code == "CANNOT_VOTE_SELF"

    # Play all 3 rounds
    for round_idx in range(3):
        engine.handle_action(state, "p1", "cast_vote", {"target_id": "p2"}, True, pmap)
        engine.handle_action(state, "p2", "cast_vote", {"target_id": "p3"}, False, pmap)
        engine.handle_action(state, "p3", "cast_vote", {"target_id": "p2"}, False, pmap)
        assert state["phase"] == "SUPERLATIVE_REVEAL"
        assert state["last_reveal"]["winner_ids"] == ["p2"]
        tr = engine.handle_action(state, "p1", "next_round", {}, True, pmap)
        if round_idx < 2:
            assert tr.finished is False
        else:
            assert tr.finished is True

    results = engine.build_results(state, pmap)
    p2_entry = next(s for s in results.player_scores if s["player_id"] == "p2")
    assert len(p2_entry["titles_won"]) == 3
