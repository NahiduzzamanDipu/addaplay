from __future__ import annotations

import secrets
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


def _new_token() -> str:
    return secrets.token_hex(6)


class ImposterWordEngine(BaseGameEngine):
    game_id = "imposter_word"
    meta = CATALOG_METADATA["imposter_word"]

    def default_settings(self) -> dict[str, Any]:
        return {
            "total_rounds": 3,
            "imposter_count": 1,
            "clue_seconds": 40,
            "vote_seconds": 35,
            "pack_id": "random",
            "difficulty": "mixed",
        }

    def validate_settings(self, settings: dict[str, Any], player_count: int) -> dict[str, Any]:
        base = {**self.default_settings(), **settings}
        max_imposters = 2 if player_count >= 5 else 1
        imposter_count = max(1, min(int(base.get("imposter_count", 1)), max_imposters))
        difficulty = str(base.get("difficulty", "mixed"))
        if difficulty not in ("mixed", "easy", "medium", "hard"):
            difficulty = "mixed"
        return {
            "total_rounds": max(1, min(7, int(base.get("total_rounds", 3)))),
            "imposter_count": imposter_count,
            "clue_seconds": max(15, min(120, int(base.get("clue_seconds", 40)))),
            "vote_seconds": max(15, min(120, int(base.get("vote_seconds", 35)))),
            "pack_id": str(base.get("pack_id", "random")),
            "difficulty": difficulty,
        }

    def initialize(
        self,
        players: list[RoomPlayer],
        settings: dict[str, Any],
        content: dict[str, Any],
    ) -> EngineTransition:
        word_pairs = list(content.get("word_pairs") or [])
        if not word_pairs:
            word_pairs = [
                {
                    "id": "fallback-fuchka",
                    "category_en": "Street Food",
                    "category_bn": "স্ট্রিট ফুড",
                    "common_word_en": "Fuchka",
                    "common_word_bn": "ফুচকা",
                    "spy_word_en": "Chotpoti",
                    "spy_word_bn": "চটপটি",
                    "difficulty": "easy",
                }
            ]
        RNG.shuffle(word_pairs)
        validated = self.validate_settings(settings, len(players))
        player_ids = [p.id for p in players]

        state: dict[str, Any] = {
            "phase": "WORD_AND_CLUE",
            "round_number": 0,
            "total_rounds": validated["total_rounds"],
            "settings": validated,
            "word_deck": word_pairs,
            "deck_index": 0,
            "active_player_ids": player_ids,
            "scores": {pid: 0 for pid in player_ids},
            "current_word_pair": None,
            "imposter_ids": [],
            "clues": {},  # player_id -> str
            "votes": {},  # voter_id -> target_id
            "round_history": [],
            "last_round_summary": None,
            "timer_token": _new_token(),
        }
        return self._setup_next_round(state, players)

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

        if action == "submit_clue":
            if phase != "WORD_AND_CLUE":
                raise GameError("WRONG_PHASE", "Clue submission is closed.", "ক্লু জমা দেওয়ার সময় শেষ।")
            if actor_id not in state["active_player_ids"]:
                raise GameError("NOT_ACTIVE", "You are not active in this round.", "আপনি এই রাউন্ডে নেই।")
            clue_text = clean_text(str(data.get("clue", "")))[:40]
            if not clue_text:
                raise GameError("EMPTY_CLUE", "Please type a short clue word.", "একটি ছোট্ট ক্লু লিখুন।")
            state["clues"][actor_id] = clue_text
            eligible = self._connected_active_ids(state, players)
            if eligible and all(pid in state["clues"] for pid in eligible):
                return self._enter_clue_board_vote(state)
            return EngineTransition(state=state)

        if action == "cast_vote":
            if phase != "CLUE_BOARD_VOTE":
                raise GameError("VOTING_CLOSED", "Voting is closed right now.", "ভোটগ্রহণ এখন বন্ধ আছে।")
            if actor_id not in state["active_player_ids"]:
                raise GameError("NOT_ACTIVE", "You cannot vote this round.", "আপনি এই রাউন্ডে ভোট দিতে পারবেন না।")
            if actor_id in state["votes"]:
                raise GameError("ALREADY_VOTED", "You already voted this round.", "আপনি ইতোমধ্যেই ভোট দিয়েছেন।")
            target_id = str(data.get("target_id", ""))
            if target_id == actor_id:
                raise GameError("CANNOT_VOTE_SELF", "You cannot vote for yourself.", "নিজেকে ভোট দেওয়া যাবে না।")
            if target_id not in state["active_player_ids"]:
                raise GameError("INVALID_VOTE_TARGET", "Invalid suspect selected.", "সঠিক সন্দেহভাজন নির্বাচন করুন।")
            state["votes"][actor_id] = target_id
            eligible = self._connected_active_ids(state, players)
            if eligible and all(pid in state["votes"] for pid in eligible):
                return self._resolve_round_votes(state, players)
            return EngineTransition(state=state)

        if action in ("advance_phase", "end_voting", "next_round"):
            if not is_host:
                raise GameError("HOST_ONLY", "Only host can advance phase.", "শুধুমাত্র হোস্ট ধাপ এগোতে পারবেন।", 403)
            if phase == "WORD_AND_CLUE":
                return self._enter_clue_board_vote(state)
            if phase == "CLUE_BOARD_VOTE":
                return self._resolve_round_votes(state, players)
            if phase == "ROUND_REVEAL":
                if state["round_number"] >= state["total_rounds"]:
                    state["phase"] = "FINISHED"
                    return EngineTransition(state=state, clear_timer=True, finished=True)
                return self._setup_next_round(state, players)
            raise GameError("WRONG_PHASE", "Cannot advance from this phase.", "এই ধাপ থেকে এগোনো যাবে না।")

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
        if expected_phase == "WORD_AND_CLUE":
            return self._enter_clue_board_vote(state)
        if expected_phase == "CLUE_BOARD_VOTE":
            return self._resolve_round_votes(state, players)
        if expected_phase == "ROUND_REVEAL":
            if state["round_number"] >= state["total_rounds"]:
                state["phase"] = "FINISHED"
                return EngineTransition(state=state, clear_timer=True, finished=True)
            return self._setup_next_round(state, players)
        return EngineTransition(state=state)

    def handle_player_leave(
        self,
        state: dict[str, Any],
        player_id: str,
        players: dict[str, RoomPlayer],
    ) -> EngineTransition:
        if state["phase"] == "FINISHED":
            return EngineTransition(state=state)
        if player_id in state["active_player_ids"]:
            state["active_player_ids"].remove(player_id)
        if len(state["active_player_ids"]) < 3:
            state["phase"] = "FINISHED"
            return EngineTransition(state=state, clear_timer=True, finished=True)
        eligible = self._connected_active_ids(state, players)
        if state["phase"] == "WORD_AND_CLUE" and eligible and all(pid in state["clues"] for pid in eligible):
            return self._enter_clue_board_vote(state)
        if state["phase"] == "CLUE_BOARD_VOTE" and eligible and all(pid in state["votes"] for pid in eligible):
            return self._resolve_round_votes(state, players)
        return EngineTransition(state=state)

    def serialize_public_state(
        self,
        state: dict[str, Any],
        players: dict[str, RoomPlayer],
    ) -> dict[str, Any]:
        """Never leaks imposter_ids, words, unrevealed clues, or unrevealed votes."""
        phase = state["phase"]
        wp = state["current_word_pair"]

        revealed_clues = []
        if phase in ("CLUE_BOARD_VOTE", "ROUND_REVEAL", "FINISHED"):
            for pid in state["active_player_ids"]:
                p = players.get(pid)
                revealed_clues.append(
                    {
                        "player_id": pid,
                        "nickname": p.nickname if p else "Player",
                        "avatar_id": p.avatar_id if p else "mango",
                        "clue": state["clues"].get(pid, "—"),
                    }
                )

        return {
            "game_id": self.game_id,
            "phase": phase,
            "round_number": state["round_number"],
            "total_rounds": state["total_rounds"],
            "imposter_count": len(state["imposter_ids"]),
            "category_en": wp["category_en"] if wp else "",
            "category_bn": wp["category_bn"] if wp else "",
            "active_player_ids": list(state["active_player_ids"]),
            "submitted_clue_ids": list(state["clues"].keys()),
            "revealed_clues": revealed_clues,
            "voted_ids": list(state["votes"].keys()),
            "scores": dict(state["scores"]),
            "last_round_summary": state["last_round_summary"] if phase in ("ROUND_REVEAL", "FINISHED") else None,
            "settings": state["settings"],
        }

    def serialize_private_state(
        self,
        state: dict[str, Any],
        player_id: str,
    ) -> dict[str, Any]:
        """Key Imposter Word twist: player receives ONLY their word—NO imposter role badge!"""
        wp = state["current_word_pair"]
        is_imposter = player_id in state["imposter_ids"]
        return {
            "word_en": (wp["spy_word_en"] if is_imposter else wp["common_word_en"]) if wp else "",
            "word_bn": (wp["spy_word_bn"] if is_imposter else wp["common_word_bn"]) if wp else "",
            "category_en": wp["category_en"] if wp else "",
            "category_bn": wp["category_bn"] if wp else "",
            "has_submitted_clue": player_id in state["clues"],
            "my_clue": state["clues"].get(player_id),
            "my_vote_target_id": state["votes"].get(player_id),
        }

    def build_results(
        self,
        state: dict[str, Any],
        players: dict[str, RoomPlayer],
    ) -> MatchResultData:
        scores = state["scores"]
        top_score = max(scores.values(), default=0)
        player_scores: list[dict[str, Any]] = []
        winners: list[str] = []

        for p in sorted(players.values(), key=lambda x: x.joined_order):
            pts = int(scores.get(p.id, 0))
            is_winner = pts == top_score and top_score > 0
            if is_winner:
                winners.append(p.nickname)
            player_scores.append(
                {
                    "player_id": p.id,
                    "nickname": p.nickname,
                    "avatar_id": p.avatar_id,
                    "role": None,
                    "is_winner": is_winner,
                    "score": pts,
                    "round_points": pts,
                }
            )
        player_scores.sort(key=lambda x: (-x["score"], x["nickname"]))
        winner_label = ", ".join(winners) if winners else (player_scores[0]["nickname"] if player_scores else "Everyone")

        return MatchResultData(
            winner_summary_en=f"{winner_label} wins Imposter Word!",
            winner_summary_bn=f"{winner_label} ইম্পোস্টার শব্দ জিতে নিয়েছে!",
            rounds_played=state["round_number"],
            player_scores=player_scores,
            result_payload={
                "funny_message_en": "Sharp clues, sneaky bluffs, and zero trust at the table!",
                "funny_message_bn": "দারুণ ক্লু, চতুর ধোঁকা আর জমে ওঠা আড্ডা!",
                "round_history": state["round_history"],
            },
        )

    # ── Internal Helpers ──────────────────────────────────────────────────

    def _connected_active_ids(self, state: dict[str, Any], players: dict[str, RoomPlayer]) -> list[str]:
        return [
            pid
            for pid in state["active_player_ids"]
            if pid in players and players[pid].connection_status != "disconnected"
        ]

    def _setup_next_round(
        self, state: dict[str, Any], players: dict[str, RoomPlayer]
    ) -> EngineTransition:
        state["round_number"] += 1
        deck = state["word_deck"]
        wp = deck[state["deck_index"] % len(deck)]
        state["deck_index"] += 1
        state["current_word_pair"] = wp

        active_ids = list(state["active_player_ids"])
        k = min(int(state["settings"]["imposter_count"]), max(1, len(active_ids) - 2))
        state["imposter_ids"] = RNG.sample(active_ids, k)
        state["clues"] = {}
        state["votes"] = {}
        state["last_round_summary"] = None
        state["phase"] = "WORD_AND_CLUE"
        token = _new_token()
        state["timer_token"] = token
        return EngineTransition(
            state=state,
            events=[
                EngineEvent(
                    kind="round_start",
                    text_en=f"Round {state['round_number']}/{state['total_rounds']}: Peek at your word and drop a 1-word clue!",
                    text_bn=f"রাউন্ড {state['round_number']}/{state['total_rounds']}: নিজের শব্দ দেখে এক শব্দের ক্লু জমা দাও!",
                )
            ],
            next_timer=TimerSpec(
                phase="WORD_AND_CLUE",
                seconds=float(state["settings"]["clue_seconds"]),
                timer_token=token,
            ),
        )

    def _enter_clue_board_vote(self, state: dict[str, Any]) -> EngineTransition:
        state["phase"] = "CLUE_BOARD_VOTE"
        state["votes"] = {}
        token = _new_token()
        state["timer_token"] = token
        return EngineTransition(
            state=state,
            events=[
                EngineEvent(
                    kind="clues_revealed",
                    text_en="Clues unlocked! Spot the odd word and vote!",
                    text_bn="সব ক্লু প্রকাশ হয়েছে! অমিল মানুষটিকে খুঁজে ভোট দাও!",
                )
            ],
            next_timer=TimerSpec(
                phase="CLUE_BOARD_VOTE",
                seconds=float(state["settings"]["vote_seconds"]),
                timer_token=token,
            ),
        )

    def _resolve_round_votes(
        self, state: dict[str, Any], players: dict[str, RoomPlayer]
    ) -> EngineTransition:
        active_ids = list(state["active_player_ids"])
        imposter_set = set(state["imposter_ids"])
        k = len(imposter_set)

        tally: dict[str, int] = {pid: 0 for pid in active_ids}
        for target_id in state["votes"].values():
            if target_id in tally:
                tally[target_id] += 1

        # Top-k caught rule: ties crossing the cutoff boundary are NOT caught (favors Imposter)
        positive_ranked = sorted(
            [(pid, cnt) for pid, cnt in tally.items() if cnt > 0],
            key=lambda item: -item[1],
        )
        caught_ids: set[str] = set()
        if len(positive_ranked) <= k:
            caught_ids = {pid for pid, _ in positive_ranked}
        else:
            cutoff_votes = positive_ranked[k - 1][1]
            next_votes = positive_ranked[k][1]
            if cutoff_votes == next_votes:
                # Boundary tie: only strictly above cutoff_votes are caught
                caught_ids = {pid for pid, cnt in positive_ranked if cnt > cutoff_votes}
            else:
                caught_ids = {pid for pid, _ in positive_ranked[:k]}

        caught_imposters = imposter_set & caught_ids
        any_imposter_caught = len(caught_imposters) > 0

        round_deltas: dict[str, int] = {pid: 0 for pid in active_ids}
        for pid in active_ids:
            if pid in imposter_set:
                if pid not in caught_ids:
                    round_deltas[pid] += 100
            else:
                vote_target = state["votes"].get(pid)
                if vote_target in imposter_set:
                    round_deltas[pid] += 50
                    if any_imposter_caught:
                        round_deltas[pid] += 50

        for pid, delta in round_deltas.items():
            state["scores"][pid] = state["scores"].get(pid, 0) + delta

        wp = state["current_word_pair"]
        summary = {
            "round_number": state["round_number"],
            "common_word_en": wp["common_word_en"],
            "common_word_bn": wp["common_word_bn"],
            "imposter_word_en": wp["spy_word_en"],
            "imposter_word_bn": wp["spy_word_bn"],
            "imposter_ids": list(state["imposter_ids"]),
            "imposter_names": [
                players[iid].nickname for iid in state["imposter_ids"] if iid in players
            ],
            "caught_ids": list(caught_ids),
            "caught_imposter_ids": list(caught_imposters),
            "tally": tally,
            "votes": dict(state["votes"]),
            "clues": dict(state["clues"]),
            "round_points": round_deltas,
        }
        state["last_round_summary"] = summary
        state["round_history"].append(summary)
        state["phase"] = "ROUND_REVEAL"
        token = _new_token()
        state["timer_token"] = token
        return EngineTransition(
            state=state,
            events=[
                EngineEvent(
                    kind="round_reveal",
                    text_en="Imposter revealed! Check the words and round points!",
                    text_bn="ইম্পোস্টার প্রকাশ হয়েছে! দুই শব্দ আর পয়েন্ট দেখে নাও!",
                )
            ],
            next_timer=TimerSpec(phase="ROUND_REVEAL", seconds=12.0, timer_token=token),
        )
