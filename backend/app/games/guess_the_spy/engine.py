from __future__ import annotations

import re
import secrets
import unicodedata
from typing import Any

from app.games.base import (
    BaseGameEngine,
    EngineEvent,
    EngineTransition,
    GameError,
    MatchResultData,
    RoomPlayer,
    TimerSpec,
)
from app.games.registry import CATALOG_METADATA
from app.schemas.packs import clean_text

RNG = secrets.SystemRandom()

ELIMINATION_QUIPS_SPY = [
    (
        "{name} was sweating harder than someone at a Dhaka traffic jam—CAUGHT THE SPY!",
        "ঢাকার জ্যামে আটকে পড়ার মতো ঘামছিল {name}—আসল স্পাই ধরা পড়েছে!",
    ),
    (
        "Mission failed! {name} couldn't fool the cousin detective squad!",
        "মিশন ফেইল! কাজিন গোয়েন্দাদের ফাঁকি দিতে পারল না {name}!",
    ),
    (
        "Busted! {name} gave the most suspicious hint of the night!",
        "ধরা খেয়েছে! রাতের সবচেয়ে সন্দেহজনক হিন্ট দিয়েছিল {name}!",
    ),
]

ELIMINATION_QUIPS_CIVILIAN = [
    (
        "Oh no! {name} was 100% innocent—now they're watching with cha in hand!",
        "ইশ! {name} একদম নির্দোষ ছিল—এখন চা হাতে খেলা দেখবে!",
    ),
    (
        "Plot twist! You just voted out innocent {name}. The real Spy is smiling!",
        "টুইস্ট! নির্দোষ {name}-কে বাদ দিলে! আসল স্পাই কিন্তু মুচকি হাসছে!",
    ),
    (
        "Classic cousin betrayal! {name} wasn't the Spy at all!",
        "কাজিনদের চিরাচরিত বিশ্বাসঘাতকতা! {name} মোটেও স্পাই ছিল না!",
    ),
]


def _normalize_guess(text: str) -> str:
    cleaned = unicodedata.normalize("NFKC", clean_text(text)).casefold()
    cleaned = re.sub(r"[^\w]+", "", cleaned, flags=re.UNICODE)
    return cleaned


def _bounded_int(value: Any, default: int, minimum: int, maximum: int) -> int:
    try:
        if isinstance(value, bool):
            raise ValueError
        parsed = int(value)
    except (TypeError, ValueError, OverflowError):
        parsed = default
    return max(minimum, min(maximum, parsed))


def _category_id(value: Any) -> str:
    text = str(value or "all").casefold().strip()
    return re.sub(r"[^a-z0-9]+", "-", text).strip("-")[:64] or "all"


def _new_token() -> str:
    return secrets.token_hex(6)


class GuessTheSpyEngine(BaseGameEngine):
    game_id = "guess_the_spy"
    meta = CATALOG_METADATA["guess_the_spy"]

    def default_settings(self) -> dict[str, Any]:
        return {
            "spy_count": 1,
            "difficulty": "mixed",
            "pack_id": "random",
            "category_id": "all",
            "turn_timer_seconds": 30,
            "discussion_seconds": 60,
            "voting_seconds": 45,
            "max_voting_rounds": 8,
            "max_tie_break_revotes": 1,
            "allow_elimination": True,
            "allow_vote_change": False,
            "allow_host_skip_turn": True,
            "turn_order_mode": "random",
            "allow_spy_last_guess": True,
            "tie_break_rule": "revote_then_host",
            "spy_win_threshold": 2,
        }

    def validate_settings(self, settings: dict[str, Any], player_count: int) -> dict[str, Any]:
        base = {**self.default_settings(), **settings}
        spy_count = _bounded_int(base.get("spy_count"), 1, 1, 3)
        difficulty = str(base.get("difficulty", "mixed"))
        if difficulty not in ("mixed", "easy", "medium", "hard"):
            difficulty = "mixed"
        tie_break = str(base.get("tie_break_rule", "revote_then_host"))
        if tie_break not in ("revote_then_host", "revote_then_no_elimination"):
            tie_break = "revote_then_host"
        turn_timer = _bounded_int(base.get("turn_timer_seconds"), 30, 0, 120)
        discussion_sec = _bounded_int(base.get("discussion_seconds"), 60, 15, 300)
        voting_sec = _bounded_int(base.get("voting_seconds"), 45, 15, 180)
        max_rounds = _bounded_int(base.get("max_voting_rounds"), 8, 1, 20)
        tie_revotes = _bounded_int(base.get("max_tie_break_revotes"), 1, 0, 3)
        threshold = _bounded_int(base.get("spy_win_threshold"), 2, 2, 3)
        turn_order = str(base.get("turn_order_mode", "random"))
        if turn_order not in ("random", "join_order"):
            turn_order = "random"

        return {
            "spy_count": spy_count,
            "difficulty": difficulty,
            "pack_id": str(base.get("pack_id", "random"))[:80],
            "category_id": _category_id(base.get("category_id", "all")),
            "turn_timer_seconds": turn_timer,
            "discussion_seconds": discussion_sec,
            "voting_seconds": voting_sec,
            "max_voting_rounds": max_rounds,
            "max_tie_break_revotes": tie_revotes,
            "allow_elimination": base.get("allow_elimination") is not False,
            "allow_vote_change": base.get("allow_vote_change") is True,
            "allow_host_skip_turn": base.get("allow_host_skip_turn") is not False,
            "turn_order_mode": turn_order,
            "allow_spy_last_guess": base.get("allow_spy_last_guess") is not False,
            "tie_break_rule": tie_break,
            "spy_win_threshold": threshold,
        }

    def validate_start(self, players: list[RoomPlayer], settings: dict[str, Any]) -> None:
        super().validate_start(players, settings)
        validated = self.validate_settings(settings, len(players))
        spy_count = validated["spy_count"]
        min_needed = max(self.meta.min_players, spy_count * 2 + 1)
        if len(players) < min_needed:
            raise GameError(
                "NOT_ENOUGH_PLAYERS",
                f"At least {min_needed} players are required for {spy_count} spies.",
                f"{spy_count} জন স্পাই নিয়ে খেলতে কমপক্ষে {min_needed} জন খেলোয়াড় প্রয়োজন।",
            )

    def initialize(
        self,
        players: list[RoomPlayer],
        settings: dict[str, Any],
        content: dict[str, Any],
    ) -> EngineTransition:
        word_pairs = content.get("word_pairs") or []
        if not word_pairs:
            raise GameError(
                "NO_WORD_PAIRS",
                "This word pack has no pairs for the selected category and difficulty.",
                "নির্বাচিত ক্যাটাগরি ও কঠিনতার জন্য এই প্যাকে কোনো শব্দ-জোড়া নেই।",
            )

        chosen_pair = RNG.choice(word_pairs)
        validated = self.validate_settings(settings, len(players))
        player_ids = [p.id for p in players]
        max_safe_spies = max(1, (len(players) - 1) // 2)
        spy_ids = RNG.sample(player_ids, min(validated["spy_count"], max_safe_spies))
        turn_order = list(player_ids)
        if validated["turn_order_mode"] == "random":
            RNG.shuffle(turn_order)

        state: dict[str, Any] = {
            "phase": "SECRET_REVEAL",
            "round_number": 1,
            "settings": validated,
            "word_pair": chosen_pair,
            "spy_ids": spy_ids,
            "alive_ids": list(player_ids),
            "eliminated_ids": [],
            "eliminated_records": [],
            "confirmed_word_ids": [],
            "turn_order": turn_order,
            "current_turn_index": 0,
            "hints": [],
            "ready_to_vote_ids": [],
            "votes": {},
            "vote_candidates": [],
            "tied_ids": [],
            "is_revote": False,
            "tie_break_count": 0,
            "voting_history": [],
            "last_elimination": None,
            "spy_last_guess_player_id": None,
            "spy_last_guess_text": None,
            "winner_team": None,
            "win_reason": None,
            "timer_token": _new_token(),
        }
        return EngineTransition(
            state=state,
            events=[
                EngineEvent(
                    kind="phase_change",
                    text_en="Secret dossiers distributed! Peek privately at your word.",
                    text_bn="গোপন শব্দ পাঠানো হয়েছে! চুপচাপ নিজের কার্ড দেখে নাও।",
                )
            ],
            clear_timer=True,
        )

    def handle_action(
        self,
        state: dict[str, Any],
        actor_id: str,
        action: str,
        data: dict[str, Any],
        is_host: bool,
        players: dict[str, RoomPlayer],
    ) -> EngineTransition:
        phase = state["phase"]

        if action == "confirm_word":
            if phase != "SECRET_REVEAL":
                raise GameError("WRONG_PHASE", "Word reveal phase is already over.", "শব্দ দেখার ধাপ শেষ হয়ে গেছে।")
            if actor_id not in state["alive_ids"]:
                raise GameError("NOT_ACTIVE_PLAYER", "Only active players can confirm.", "শুধুমাত্র সক্রিয় খেলোয়াড় নিশ্চিত করতে পারবে।")
            if actor_id not in state["confirmed_word_ids"]:
                state["confirmed_word_ids"].append(actor_id)
            eligible = self._connected_alive_ids(state, players)
            if eligible and all(pid in state["confirmed_word_ids"] for pid in eligible):
                return self._enter_hint_round(state, players)
            return EngineTransition(state=state)

        if action == "submit_hint":
            if phase != "HINT_ROUND":
                raise GameError("WRONG_PHASE", "Not currently in the Hint Round.", "এখন হিন্ট দেওয়ার ধাপ নয়।")
            current_pid = self._current_turn_player_id(state)
            if actor_id not in state["alive_ids"]:
                raise GameError("ELIMINATED_CANNOT_ACT", "Eliminated players are spectators.", "বাদ পড়া খেলোয়াড়রা দর্শক হিসেবে দেখবে।")
            if actor_id != current_pid:
                raise GameError("NOT_YOUR_TURN", "Wait for your turn to give a hint.", "হিন্ট দেওয়ার জন্য আপনার পালার অপেক্ষা করুন।")
            raw_text = clean_text(str(data.get("text", "")))[:60]
            target_pid = current_pid or actor_id
            nick = players[target_pid].nickname if target_pid in players else "Player"
            state["hints"].append(
                {
                    "round_number": state["round_number"],
                    "player_id": target_pid,
                    "nickname": nick,
                    "text": raw_text,
                    "verbal": len(raw_text) == 0,
                    "skipped": False,
                }
            )
            return self._advance_hint_turn(state, players)

        if action == "skip_turn":
            self._require_host(is_host)
            if phase != "HINT_ROUND":
                raise GameError("WRONG_PHASE", "No active hint turn to skip.", "স্কিপ করার মতো কোনো হিন্ট টার্ন চলছে না।")
            if not state["settings"].get("allow_host_skip_turn", True):
                raise GameError("SKIP_DISABLED", "The host cannot skip player turns in this game.", "এই খেলায় হোস্ট খেলোয়াড়ের পালা স্কিপ করতে পারবেন না।")
            current_pid = self._current_turn_player_id(state)
            if current_pid:
                nick = players[current_pid].nickname if current_pid in players else "Player"
                state["hints"].append(
                    {
                        "round_number": state["round_number"],
                        "player_id": current_pid,
                        "nickname": nick,
                        "text": "",
                        "verbal": False,
                        "skipped": True,
                    }
                )
            return self._advance_hint_turn(state, players)

        if action == "reorder_turn":
            self._require_host(is_host)
            if phase != "HINT_ROUND":
                raise GameError("WRONG_PHASE", "Can only reorder turns during Hint Round.", "শুধুমাত্র হিন্ট রাউন্ডে পালা পরিবর্তন করা যাবে।")
            target_id = str(data.get("next_player_id", ""))
            idx = state["current_turn_index"]
            remaining = state["turn_order"][idx:]
            if target_id not in remaining:
                raise GameError("INVALID_PLAYER", "Selected player has already taken their turn.", "এই খেলোয়াড়ের পালা ইতোমধ্যেই হয়ে গেছে।")
            remaining.remove(target_id)
            state["turn_order"] = state["turn_order"][:idx] + [target_id] + remaining
            return self._start_current_turn_timer(state)

        if action == "ready_to_vote":
            if phase != "DISCUSSION":
                raise GameError("WRONG_PHASE", "Discussion phase is not active.", "এখন আলোচনার ধাপ চলছে না।")
            if actor_id not in state["alive_ids"]:
                raise GameError("ELIMINATED_CANNOT_ACT", "Eliminated players are spectators.", "বাদ পড়া খেলোয়াড়রা দর্শক হিসেবে দেখবে।")
            if actor_id not in state["ready_to_vote_ids"]:
                state["ready_to_vote_ids"].append(actor_id)
            eligible = self._connected_alive_ids(state, players)
            if eligible and all(pid in state["ready_to_vote_ids"] for pid in eligible):
                return self._enter_voting(state, candidates=list(state["alive_ids"]), is_revote=False)
            return EngineTransition(state=state)

        if action == "start_voting":
            self._require_host(is_host)
            if phase not in ("HINT_ROUND", "DISCUSSION", "TIE_DISCUSSION"):
                raise GameError("WRONG_PHASE", "Cannot start voting from this phase.", "এই ধাপ থেকে ভোট শুরু করা যাবে না।")
            if phase == "HINT_ROUND" and not state["settings"].get("allow_host_skip_turn", True):
                raise GameError("SKIP_DISABLED", "Finish the hint turns before starting the vote.", "ভোটের আগে সব হিন্ট টার্ন শেষ করুন।")
            if phase == "TIE_DISCUSSION":
                return self._enter_voting(state, candidates=list(state["tied_ids"]), is_revote=True)
            return self._enter_voting(state, candidates=list(state["alive_ids"]), is_revote=False)

        if action == "cast_vote":
            if phase not in ("VOTING", "REVOTE"):
                raise GameError(
                    "VOTING_CLOSED",
                    "Voting is closed right now.",
                    "ভোটগ্রহণ এখন বন্ধ আছে।",
                )
            if actor_id not in state["alive_ids"]:
                raise GameError(
                    "ELIMINATED_CANNOT_VOTE",
                    "Eliminated players cannot vote.",
                    "বাদ পড়া খেলোয়াড়রা ভোট দিতে পারবে না।",
                )
            if actor_id in state["votes"] and not state["settings"].get("allow_vote_change", False):
                raise GameError(
                    "ALREADY_VOTED",
                    "You have already cast your vote this round.",
                    "আপনি এই রাউন্ডে ইতোমধ্যেই ভোট দিয়েছেন।",
                )
            target_id = str(data.get("target_id", ""))
            if target_id == actor_id:
                raise GameError(
                    "CANNOT_VOTE_SELF",
                    "You cannot vote for yourself.",
                    "আপনি নিজেকে ভোট দিতে পারবেন না।",
                )
            if target_id not in state["vote_candidates"]:
                raise GameError(
                    "INVALID_VOTE_TARGET",
                    "Selected player is not an eligible vote target.",
                    "নির্বাচিত খেলোয়াড়কে ভোট দেওয়া যাবে না।",
                )
            state["votes"][actor_id] = target_id
            eligible_voters = self._eligible_voters(state, players)
            if eligible_voters and all(pid in state["votes"] for pid in eligible_voters):
                return self._resolve_votes(state, players)
            return EngineTransition(state=state)

        if action == "end_voting":
            self._require_host(is_host)
            if phase not in ("VOTING", "REVOTE"):
                raise GameError("WRONG_PHASE", "No active voting round.", "কোনো ভোটগ্রহণ চলছে না।")
            return self._resolve_votes(state, players)

        if action == "host_tie_decide":
            self._require_host(is_host)
            if phase != "HOST_TIE_DECISION":
                raise GameError("WRONG_PHASE", "Not waiting for a host tie decision.", "এখন টাই-ব্রেক সিদ্ধান্তের ধাপ নয়।")
            decision = str(data.get("decision", ""))
            if not state["settings"].get("allow_elimination", True) and decision != "no_elimination":
                raise GameError("ELIMINATION_DISABLED", "Elimination is disabled for this game.", "এই খেলায় খেলোয়াড় বাদ দেওয়ার নিয়ম বন্ধ আছে।")
            if decision == "no_elimination":
                state["last_elimination"] = {
                    "no_elimination": True,
                    "round_number": state["round_number"],
                    "reason": "host_spared_tie",
                }
                return self._start_next_round(state, players)
            target_id = str(data.get("target_id", ""))
            if target_id not in state["tied_ids"]:
                raise GameError("INVALID_TIE_TARGET", "Choose one of the tied suspects.", "টাই হওয়া সন্দেহভাজনদের একজনকে বেছে নিন।")
            return self._eliminate_player(state, target_id, players, decided_by_host=True)

        if action == "submit_spy_guess":
            if phase != "SPY_LAST_GUESS":
                raise GameError("WRONG_PHASE", "Spy last guess window is closed.", "স্পাইয়ের শেষ অনুমানের সময় শেষ হয়ে গেছে।")
            if actor_id != state["spy_last_guess_player_id"]:
                raise GameError("NOT_EXPOSED_SPY", "Only the exposed Spy can submit the final word guess.", "শুধুমাত্র ধরা পড়া স্পাই চূড়ান্ত অনুমান জমা দিতে পারবে।")
            guess_text = clean_text(str(data.get("guess", "")))[:80]
            if not guess_text:
                raise GameError("EMPTY_GUESS", "Enter your word guess first.", "অনুমানের শব্দটি লিখুন।")
            state["spy_last_guess_text"] = guess_text
            if self._is_exact_word_match(guess_text, state["word_pair"]):
                return self._finish_game(state, winner_team="spy", win_reason="spy_guessed_word")
            return self._continue_after_spy_guess(state, players)

        if action in ("advance_phase", "next_round"):
            self._require_host(is_host)
            if phase == "SECRET_REVEAL":
                pending = [pid for pid in self._connected_alive_ids(state, players) if pid not in state["confirmed_word_ids"]]
                if pending and not state["settings"].get("allow_host_skip_turn", True):
                    raise GameError("REVEAL_PENDING", "Wait for every player to reveal their word.", "সবাই নিজের শব্দ দেখে নিশ্চিত করা পর্যন্ত অপেক্ষা করুন।")
                return self._enter_hint_round(state, players)
            if phase == "HINT_ROUND":
                current_pid = self._current_turn_player_id(state)
                if current_pid and not state["settings"].get("allow_host_skip_turn", True):
                    raise GameError("HINTS_PENDING", "Finish the remaining hint turns first.", "বাকি হিন্ট টার্নগুলো আগে শেষ করুন।")
                return self._enter_discussion(state)
            if phase == "DISCUSSION":
                return self._enter_voting(state, candidates=list(state["alive_ids"]), is_revote=False)
            if phase == "TIE_DISCUSSION":
                return self._enter_voting(state, candidates=list(state["tied_ids"]), is_revote=True)
            if phase == "ELIMINATION_REVEAL":
                return self._start_next_round(state, players)
            raise GameError("CANNOT_ADVANCE", "Cannot advance from this phase.", "এই ধাপ থেকে এগোনো যাবে না।")

        raise GameError("UNKNOWN_ACTION", f"Unsupported action '{action}'.", f"অজানা অ্যাকশন '{action}'।")

    def handle_timeout(
        self,
        state: dict[str, Any],
        expected_phase: str,
        timer_token: str,
        players: dict[str, RoomPlayer],
    ) -> EngineTransition:
        if state["phase"] != expected_phase or state.get("timer_token") != timer_token:
            return EngineTransition(state=state)

        if expected_phase == "HINT_ROUND":
            current_pid = self._current_turn_player_id(state)
            if current_pid:
                nick = players[current_pid].nickname if current_pid in players else "Player"
                state["hints"].append(
                    {
                        "round_number": state["round_number"],
                        "player_id": current_pid,
                        "nickname": nick,
                        "text": "",
                        "verbal": False,
                        "skipped": True,
                    }
                )
            return self._advance_hint_turn(state, players)

        if expected_phase == "DISCUSSION":
            return self._enter_voting(state, candidates=list(state["alive_ids"]), is_revote=False)

        if expected_phase == "TIE_DISCUSSION":
            return self._enter_voting(state, candidates=list(state["tied_ids"]), is_revote=True)

        if expected_phase in ("VOTING", "REVOTE"):
            return self._resolve_votes(state, players)

        if expected_phase == "ELIMINATION_REVEAL":
            return self._start_next_round(state, players)

        if expected_phase == "SPY_LAST_GUESS":
            return self._continue_after_spy_guess(state, players)

        return EngineTransition(state=state)

    def handle_player_leave(
        self,
        state: dict[str, Any],
        player_id: str,
        players: dict[str, RoomPlayer],
    ) -> EngineTransition:
        phase = state["phase"]
        if phase == "FINISHED":
            return EngineTransition(state=state)

        if player_id in state["alive_ids"]:
            state["alive_ids"].remove(player_id)
            if player_id not in state["eliminated_ids"]:
                state["eliminated_ids"].append(player_id)

        # Check win conditions immediately
        win_check = self._check_win_conditions(state)
        if win_check is not None:
            return win_check

        if phase == "SECRET_REVEAL":
            eligible = self._connected_alive_ids(state, players)
            if eligible and all(pid in state["confirmed_word_ids"] for pid in eligible):
                return self._enter_hint_round(state, players)
        elif phase == "HINT_ROUND":
            current_pid = self._current_turn_player_id(state)
            if current_pid == player_id or current_pid not in state["alive_ids"]:
                return self._advance_hint_turn(state, players)
        elif phase in ("VOTING", "REVOTE"):
            if player_id in state["vote_candidates"]:
                state["vote_candidates"].remove(player_id)
            state["votes"] = {
                voter: target
                for voter, target in state["votes"].items()
                if voter != player_id and target != player_id
            }
            eligible = self._eligible_voters(state, players)
            if eligible and all(pid in state["votes"] for pid in eligible):
                return self._resolve_votes(state, players)
        elif phase == "SPY_LAST_GUESS" and state["spy_last_guess_player_id"] == player_id:
            return self._continue_after_spy_guess(state, players)

        return EngineTransition(state=state)

    def serialize_public_state(
        self,
        state: dict[str, Any],
        players: dict[str, RoomPlayer],
    ) -> dict[str, Any]:
        """Strictly public state—NEVER exposes spy_ids, secret words, or unrevealed votes."""
        phase = state["phase"]
        current_turn_id = self._current_turn_player_id(state) if phase == "HINT_ROUND" else None
        eligible_voters = self._eligible_voters(state, players) if phase in ("VOTING", "REVOTE") else []

        # Word text and assignments stay private until the match is finished.
        revealed_word_pair = None
        if phase == "FINISHED":
            revealed_word_pair = {
                "category_en": state["word_pair"]["category_en"],
                "category_bn": state["word_pair"]["category_bn"],
                "common_word_en": state["word_pair"]["common_word_en"],
                "common_word_bn": state["word_pair"]["common_word_bn"],
                "spy_word_en": state["word_pair"]["spy_word_en"],
                "spy_word_bn": state["word_pair"]["spy_word_bn"],
            }

        return {
            "game_id": self.game_id,
            "phase": phase,
            "round_number": state["round_number"],
            "category_en": state["word_pair"]["category_en"],
            "category_bn": state["word_pair"]["category_bn"],
            "spy_count_total": len(state["spy_ids"]),
            "alive_ids": list(state["alive_ids"]),
            "eliminated_ids": list(state["eliminated_ids"]),
            "eliminated_records": list(state["eliminated_records"]),
            "confirmed_word_ids": list(state["confirmed_word_ids"]),
            "turn_order": [pid for pid in state["turn_order"] if pid in state["alive_ids"]],
            "current_turn_player_id": current_turn_id,
            "hints": list(state["hints"]),
            "ready_to_vote_ids": list(state["ready_to_vote_ids"]),
            "vote_candidates": list(state["vote_candidates"]),
            "voted_ids": list(state["votes"].keys()),
            "eligible_voter_count": len(eligible_voters),
            "tied_ids": list(state["tied_ids"]),
            "is_revote": state["is_revote"],
            "voting_history": list(state["voting_history"]),
            "last_elimination": state["last_elimination"],
            "spy_last_guess_player_id": state["spy_last_guess_player_id"],
            "spy_guess_pending": phase == "SPY_LAST_GUESS",
            "revealed_word_pair": revealed_word_pair,
            "winner_team": state["winner_team"],
            "win_reason": state["win_reason"],
            "settings": state["settings"],
        }

    def serialize_private_state(
        self,
        state: dict[str, Any],
        player_id: str,
    ) -> dict[str, Any]:
        is_spy = player_id in state["spy_ids"]
        wp = state["word_pair"]
        return {
            "role": "spy" if is_spy else "civilian",
            "is_spy": is_spy,
            "spy_briefing": is_spy,
            "word_en": wp["spy_word_en"] if is_spy else wp["common_word_en"],
            "word_bn": wp["spy_word_bn"] if is_spy else wp["common_word_bn"],
            "category_en": wp["category_en"],
            "category_bn": wp["category_bn"],
            "is_alive": player_id in state["alive_ids"],
            "has_confirmed_word": player_id in state["confirmed_word_ids"],
            "my_vote_target_id": state["votes"].get(player_id),
            "can_submit_spy_guess": (
                state["phase"] == "SPY_LAST_GUESS" and state["spy_last_guess_player_id"] == player_id
            ),
            "can_change_vote": state["settings"].get("allow_vote_change", False)
            and player_id in state["votes"]
            and state["phase"] in ("VOTING", "REVOTE"),
        }

    def build_results(
        self,
        state: dict[str, Any],
        players: dict[str, RoomPlayer],
    ) -> MatchResultData:
        winner_team = state.get("winner_team") or "civilians"
        win_reason = state.get("win_reason") or "ended_early"
        spy_ids = set(state["spy_ids"])
        wp = state["word_pair"]

        # Calculate accurate spy votes across voting history
        correct_votes: dict[str, int] = {}
        for round_log in state["voting_history"]:
            for voter_id, target_id in round_log.get("votes", {}).items():
                if voter_id not in spy_ids and target_id in spy_ids:
                    correct_votes[voter_id] = correct_votes.get(voter_id, 0) + 1

        player_scores: list[dict[str, Any]] = []
        for p in sorted(players.values(), key=lambda x: x.joined_order):
            is_spy = p.id in spy_ids
            is_winner = (is_spy and winner_team == "spy") or (not is_spy and winner_team == "civilians")
            points = 0
            if is_winner:
                points += 100
            if not is_spy:
                points += correct_votes.get(p.id, 0) * 25
            if is_spy and win_reason == "spy_guessed_word":
                points += 50
            player_scores.append(
                {
                    "player_id": p.id,
                    "nickname": p.nickname,
                    "avatar_id": p.avatar_id,
                    "role": "spy" if is_spy else "civilian",
                    "is_winner": is_winner,
                    "score": points,
                    "round_points": points,
                    "survived": p.id in state["alive_ids"],
                }
            )
        player_scores.sort(key=lambda x: (-x["score"], x["nickname"]))

        spy_names = [players[sid].nickname for sid in state["spy_ids"] if sid in players]
        spy_label = ", ".join(spy_names) if spy_names else "The Spy"

        if winner_team == "spy":
            if win_reason == "spy_guessed_word":
                summary_en = f"Spy Steals Victory! {spy_label} guessed '{wp['common_word_en']}'!"
                summary_bn = f"স্পাই বাজিমাত করেছে! {spy_label} আসল শব্দ '{wp['common_word_bn']}' ধরে ফেলেছে!"
                funny_en = "Peak Bangladeshi Sherlock energy—exposed and STILL stole the win!"
                funny_bn = "ধরা পড়েও শেষ মুহূর্তে ম্যাচ ছিনিয়ে নিল—অসাধারণ গোয়েন্দাগিরি!"
            elif win_reason == "vote_majority":
                summary_en = f"Spy Wins! The hidden team survived the vote-only rounds."
                summary_bn = f"স্পাই জয়ী! ভোট-নির্ভর রাউন্ডগুলোতে গোপন দল টিকে গেছে।"
                funny_en = "The clues were close, but the Spy kept the room guessing."
                funny_bn = "ইঙ্গিত কাছাকাছি ছিল, কিন্তু স্পাই সবাইকে দ্বিধায় রেখেছে।"
            else:
                summary_en = f"Spy Wins! {spy_label} fooled the entire adda!"
                summary_bn = f"স্পাই জয়ী! {spy_label} পুরো আড্ডাকে বোকা বানিয়ে দিয়েছে!"
                funny_en = "Everyone was pointing fingers at the wrong cousin while the Spy chilled!"
                funny_bn = "সবাই ভুল কাজিনকে সন্দেহ করল, আর আসল স্পাই আরামে জিতে গেল!"
        else:
            summary_en = f"Civilians Win! {spy_label} has been exposed!"
            summary_bn = f"সাধারণ খেলোয়াড়রা জয়ী! স্পাই {spy_label} ধরা পড়েছে!"
            funny_en = "Nothing escapes this family's gossip radar—case closed!"
            funny_bn = "এই পরিবারের গোয়েন্দা চোখ ফাঁকি দেওয়া অসম্ভব—কেস ক্লোজড!"

        return MatchResultData(
            winner_summary_en=summary_en,
            winner_summary_bn=summary_bn,
            rounds_played=state["round_number"],
            player_scores=player_scores,
            result_payload={
                "winner_team": winner_team,
                "win_reason": win_reason,
                "funny_message_en": funny_en,
                "funny_message_bn": funny_bn,
                "spy_ids": list(state["spy_ids"]),
                "spy_names": spy_names,
                "common_word_en": wp["common_word_en"],
                "common_word_bn": wp["common_word_bn"],
                "spy_word_en": wp["spy_word_en"],
                "spy_word_bn": wp["spy_word_bn"],
                "category_en": wp["category_en"],
                "category_bn": wp["category_bn"],
                "spy_last_guess_text": state["spy_last_guess_text"],
                "voting_history": state["voting_history"],
                "hints": state["hints"],
            },
        )

    # ── Internal Helpers ──────────────────────────────────────────────────

    def _require_host(self, is_host: bool) -> None:
        if not is_host:
            raise GameError("HOST_ONLY", "Only the host can do that.", "শুধুমাত্র হোস্ট এটি করতে পারবেন।", 403)

    def _connected_alive_ids(self, state: dict[str, Any], players: dict[str, RoomPlayer]) -> list[str]:
        return [
            pid
            for pid in state["alive_ids"]
            if pid in players and players[pid].connection_status != "disconnected"
        ]

    def _eligible_voters(self, state: dict[str, Any], players: dict[str, RoomPlayer]) -> list[str]:
        candidates = set(state["vote_candidates"])
        return [
            pid
            for pid in self._connected_alive_ids(state, players)
            if len(candidates - {pid}) > 0
        ]

    def _current_turn_player_id(self, state: dict[str, Any]) -> str | None:
        idx = state["current_turn_index"]
        order = state["turn_order"]
        while idx < len(order) and order[idx] not in state["alive_ids"]:
            idx += 1
        state["current_turn_index"] = idx
        return order[idx] if idx < len(order) else None

    def _enter_hint_round(
        self, state: dict[str, Any], players: dict[str, RoomPlayer]
    ) -> EngineTransition:
        alive_order = [pid for pid in state["turn_order"] if pid in state["alive_ids"]]
        if not alive_order:
            alive_order = list(state["alive_ids"])
        if state["settings"].get("turn_order_mode", "random") == "random":
            RNG.shuffle(alive_order)
        state["turn_order"] = alive_order
        state["current_turn_index"] = 0
        state["phase"] = "HINT_ROUND"
        state["ready_to_vote_ids"] = []
        return self._start_current_turn_timer(state)

    def _start_current_turn_timer(self, state: dict[str, Any]) -> EngineTransition:
        turn_sec = int(state["settings"].get("turn_timer_seconds", 30))
        token = _new_token()
        state["timer_token"] = token
        if turn_sec > 0:
            return EngineTransition(
                state=state,
                next_timer=TimerSpec(phase="HINT_ROUND", seconds=float(turn_sec), timer_token=token),
            )
        return EngineTransition(state=state, clear_timer=True)

    def _advance_hint_turn(
        self, state: dict[str, Any], players: dict[str, RoomPlayer]
    ) -> EngineTransition:
        state["current_turn_index"] += 1
        next_pid = self._current_turn_player_id(state)
        if next_pid is None:
            return self._enter_discussion(state)
        return self._start_current_turn_timer(state)

    def _enter_discussion(self, state: dict[str, Any]) -> EngineTransition:
        state["phase"] = "DISCUSSION"
        state["ready_to_vote_ids"] = []
        disc_sec = float(state["settings"].get("discussion_seconds", 60))
        token = _new_token()
        state["timer_token"] = token
        return EngineTransition(
            state=state,
            events=[
                EngineEvent(
                    kind="phase_change",
                    text_en="Hint round complete! Discuss who sounds suspicious.",
                    text_bn="হিন্ট রাউন্ড শেষ! কাকে সন্দেহ হচ্ছে আলোচনা করো।",
                )
            ],
            next_timer=TimerSpec(phase="DISCUSSION", seconds=disc_sec, timer_token=token),
        )

    def _enter_voting(
        self, state: dict[str, Any], candidates: list[str], is_revote: bool
    ) -> EngineTransition:
        state["phase"] = "REVOTE" if is_revote else "VOTING"
        state["votes"] = {}
        state["vote_candidates"] = list(candidates)
        state["is_revote"] = is_revote
        vote_sec = float(state["settings"].get("voting_seconds", 45))
        token = _new_token()
        state["timer_token"] = token
        return EngineTransition(
            state=state,
            events=[
                EngineEvent(
                    kind="phase_change",
                    text_en="Revote! Pick among the tied suspects." if is_revote else "Voting is open! Tap the suspected Spy.",
                    text_bn="পুনরায় ভোট! টাই হওয়া সন্দেহভাজনদের একজনকে ভোট দাও।" if is_revote else "ভোট শুরু! যাকে স্পাই মনে হয় তাকে ভোট দাও।",
                )
            ],
            next_timer=TimerSpec(phase=state["phase"], seconds=vote_sec, timer_token=token),
        )

    def _resolve_votes(
        self, state: dict[str, Any], players: dict[str, RoomPlayer]
    ) -> EngineTransition:
        tally: dict[str, int] = {cid: 0 for cid in state["vote_candidates"]}
        for target_id in state["votes"].values():
            if target_id in tally:
                tally[target_id] += 1

        max_votes = max(tally.values(), default=0)
        top_targets = [cid for cid, cnt in tally.items() if cnt == max_votes and max_votes > 0]

        round_log = {
            "round_number": state["round_number"],
            "is_revote": state["is_revote"],
            "votes": dict(state["votes"]),
            "tally": tally,
            "outcome": "no_votes",
        }

        if not top_targets:
            round_log["outcome"] = "no_elimination"
            state["voting_history"].append(round_log)
            state["last_elimination"] = {
                "no_elimination": True,
                "round_number": state["round_number"],
                "tally": tally,
                "votes": dict(state["votes"]),
            }
            return self._start_next_round(state, players)

        if len(top_targets) > 1:
            round_log["outcome"] = "tie"
            round_log["tied_ids"] = top_targets
            state["voting_history"].append(round_log)
            state["tied_ids"] = top_targets

            can_revote = state["tie_break_count"] < state["settings"].get("max_tie_break_revotes", 1)
            if can_revote:
                state["tie_break_count"] += 1
                state["phase"] = "TIE_DISCUSSION"
                token = _new_token()
                state["timer_token"] = token
                return EngineTransition(
                    state=state,
                    events=[
                        EngineEvent(
                            kind="tie",
                            text_en="It's a tie! Quick defense before the revote.",
                            text_bn="ভোট টাই হয়েছে! পুনরায় ভোটের আগে ছোট্ট আলোচনা।",
                        )
                    ],
                    next_timer=TimerSpec(phase="TIE_DISCUSSION", seconds=20.0, timer_token=token),
                )

            # Persistent tie after revote
            if state["settings"].get("tie_break_rule") == "revote_then_host":
                if not state["settings"].get("allow_elimination", True):
                    state["last_elimination"] = {
                        "no_elimination": True,
                        "round_number": state["round_number"],
                        "tally": tally,
                        "votes": dict(state["votes"]),
                    }
                    return self._start_next_round(state, players)
                state["phase"] = "HOST_TIE_DECISION"
                state["timer_token"] = _new_token()
                return EngineTransition(
                    state=state,
                    events=[
                        EngineEvent(
                            kind="tie_host_decision",
                            text_en="Still tied after revote! Host decides the tie-breaker.",
                            text_bn="পুনরায় ভোটেও টাই! হোস্ট এখন চূড়ান্ত সিদ্ধান্ত নেবেন।",
                        )
                    ],
                    clear_timer=True,
                )

            state["last_elimination"] = {
                "no_elimination": True,
                "round_number": state["round_number"],
                "tally": tally,
                "votes": dict(state["votes"]),
            }
            return self._start_next_round(state, players)

        eliminated_id = top_targets[0]
        round_log["outcome"] = "eliminated"
        round_log["eliminated_id"] = eliminated_id
        if not state["settings"].get("allow_elimination", True):
            round_log["outcome"] = "vote_only"
            round_log.pop("eliminated_id", None)
            state["voting_history"].append(round_log)
            state["last_elimination"] = {
                "no_elimination": True,
                "round_number": state["round_number"],
                "tally": tally,
                "votes": dict(state["votes"]),
            }
            return self._enter_elimination_reveal(state, "No one is eliminated this round.", "এই রাউন্ডে কাউকে বাদ দেওয়া হয়নি।")
        state["voting_history"].append(round_log)
        return self._eliminate_player(state, eliminated_id, players, tally=tally, votes=dict(state["votes"]))

    def _eliminate_player(
        self,
        state: dict[str, Any],
        target_id: str,
        players: dict[str, RoomPlayer],
        tally: dict[str, int] | None = None,
        votes: dict[str, str] | None = None,
        decided_by_host: bool = False,
    ) -> EngineTransition:
        if target_id in state["alive_ids"]:
            state["alive_ids"].remove(target_id)
        if target_id not in state["eliminated_ids"]:
            state["eliminated_ids"].append(target_id)

        was_spy = target_id in state["spy_ids"]
        player = players.get(target_id)
        nick = player.nickname if player else "Player"
        avatar = player.avatar_id if player else "tiger"

        quip_en_tpl, quip_bn_tpl = RNG.choice(
            ELIMINATION_QUIPS_SPY if was_spy else ELIMINATION_QUIPS_CIVILIAN
        )
        record = {
            "player_id": target_id,
            "nickname": nick,
            "avatar_id": avatar,
            "was_spy": was_spy,
            "round_number": state["round_number"],
            "votes_received": (tally or {}).get(target_id, 0),
            "decided_by_host": decided_by_host,
            "quip_en": quip_en_tpl.format(name=nick),
            "quip_bn": quip_bn_tpl.format(name=nick),
            "tally": tally or {},
            "votes": votes or {},
            "no_elimination": False,
        }
        state["eliminated_records"].append(record)
        state["last_elimination"] = record

        # Each caught Spy gets one private, server-checked final guess.
        alive_spies = [sid for sid in state["spy_ids"] if sid in state["alive_ids"]]
        if was_spy and state["settings"].get("allow_spy_last_guess", True):
            state["phase"] = "SPY_LAST_GUESS"
            state["spy_last_guess_player_id"] = target_id
            token = _new_token()
            state["timer_token"] = token
            return EngineTransition(
                state=state,
                events=[
                    EngineEvent(
                        kind="spy_caught_last_guess",
                        text_en=f"{nick} was a Spy. They have 30 seconds for one private final guess.",
                        text_bn=f"{nick} স্পাই ছিল। গোপনে শেষ অনুমানের জন্য ৩০ সেকেন্ড সময় আছে।",
                    )
                ],
                next_timer=TimerSpec(phase="SPY_LAST_GUESS", seconds=30.0, timer_token=token),
            )

        if not alive_spies:
            return self._finish_game(state, winner_team="civilians", win_reason="spies_eliminated")

        # Check Spy survival win threshold
        win_check = self._check_win_conditions(state)
        if win_check is not None:
            return win_check

        return self._enter_elimination_reveal(state, record["quip_en"], record["quip_bn"])

    def _enter_elimination_reveal(self, state: dict[str, Any], text_en: str, text_bn: str) -> EngineTransition:
        state["phase"] = "ELIMINATION_REVEAL"
        state["spy_last_guess_player_id"] = None
        token = _new_token()
        state["timer_token"] = token
        return EngineTransition(
            state=state,
            events=[EngineEvent(kind="elimination", text_en=text_en, text_bn=text_bn)],
            next_timer=TimerSpec(phase="ELIMINATION_REVEAL", seconds=10.0, timer_token=token),
        )

    def _continue_after_spy_guess(
        self, state: dict[str, Any], players: dict[str, RoomPlayer]
    ) -> EngineTransition:
        state["spy_last_guess_player_id"] = None
        alive_spies = [pid for pid in state["spy_ids"] if pid in state["alive_ids"]]
        if not alive_spies:
            return self._finish_game(state, winner_team="civilians", win_reason="spies_eliminated")
        return self._enter_elimination_reveal(
            state,
            "The Spy missed. The remaining players continue the investigation.",
            "স্পাই অনুমান করতে পারেনি। বাকি খেলোয়াড়রা তদন্ত চালিয়ে যাবে।",
        )

    def _check_win_conditions(self, state: dict[str, Any]) -> EngineTransition | None:
        alive_spies = [pid for pid in state["alive_ids"] if pid in state["spy_ids"]]
        alive_civs = [pid for pid in state["alive_ids"] if pid not in state["spy_ids"]]
        threshold = int(state["settings"].get("spy_win_threshold", 2))

        if not alive_spies:
            return self._finish_game(state, winner_team="civilians", win_reason="spies_eliminated")
        if len(alive_spies) >= len(alive_civs) or len(state["alive_ids"]) <= threshold:
            return self._finish_game(state, winner_team="spy", win_reason="spy_survived")
        return None

    def _start_next_round(
        self, state: dict[str, Any], players: dict[str, RoomPlayer]
    ) -> EngineTransition:
        if state["round_number"] >= state["settings"].get("max_voting_rounds", 8):
            if state["settings"].get("allow_elimination", True):
                winner = "spy" if any(pid in state["alive_ids"] for pid in state["spy_ids"]) else "civilians"
                reason = "spy_survived" if winner == "spy" else "spies_eliminated"
            else:
                spy_ids = set(state["spy_ids"])
                civilian_correct = sum(
                    1
                    for round_log in state["voting_history"]
                    for voter, target in round_log.get("votes", {}).items()
                    if voter not in spy_ids and target in spy_ids
                )
                civilian_missed = sum(
                    1
                    for round_log in state["voting_history"]
                    for voter, target in round_log.get("votes", {}).items()
                    if voter not in spy_ids and target not in spy_ids
                )
                winner = "civilians" if civilian_correct > civilian_missed else "spy"
                reason = "vote_majority"
            return self._finish_game(state, winner_team=winner, win_reason=reason)
        state["round_number"] += 1
        state["votes"] = {}
        state["tied_ids"] = []
        state["is_revote"] = False
        state["tie_break_count"] = 0
        return self._enter_hint_round(state, players)

    def _finish_game(
        self, state: dict[str, Any], winner_team: str, win_reason: str
    ) -> EngineTransition:
        state["phase"] = "FINISHED"
        state["winner_team"] = winner_team
        state["win_reason"] = win_reason
        return EngineTransition(state=state, clear_timer=True, finished=True)

    def _is_exact_word_match(self, guess: str, word_pair: dict[str, Any]) -> bool:
        norm_guess = _normalize_guess(guess)
        if not norm_guess:
            return False
        accepted = {
            _normalize_guess(word_pair["common_word_en"]),
            _normalize_guess(word_pair["common_word_bn"]),
        }
        for alias in word_pair.get("common_aliases") or []:
            accepted.add(_normalize_guess(str(alias)))
        accepted.discard("")
        return norm_guess in accepted
