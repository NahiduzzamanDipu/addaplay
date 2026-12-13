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

RNG = secrets.SystemRandom()


def _new_token() -> str:
    return secrets.token_hex(6)


class MostLikelyToEngine(BaseGameEngine):
    game_id = "most_likely_to"
    meta = CATALOG_METADATA["most_likely_to"]

    def default_settings(self) -> dict[str, Any]:
        return {
            "cultural_mode": "all",
            "pack_id": "random",
            "total_rounds": 8,
            "vote_seconds": 25,
            "allow_self_vote": True,
            "show_voters": True,
        }

    def validate_settings(self, settings: dict[str, Any], player_count: int) -> dict[str, Any]:
        base = {**self.default_settings(), **settings}
        mode = str(base.get("cultural_mode", "all"))
        if mode not in (
            "all",
            "family_friendly",
            "eid_gathering",
            "wedding_holud",
            "cousins_night",
            "university_friends",
            "general_bd",
        ):
            mode = "all"
        return {
            "cultural_mode": mode,
            "pack_id": str(base.get("pack_id", "random")),
            "total_rounds": max(3, min(15, int(base.get("total_rounds", 8)))),
            "vote_seconds": max(10, min(90, int(base.get("vote_seconds", 25)))),
            "allow_self_vote": bool(base.get("allow_self_vote", True)),
            "show_voters": bool(base.get("show_voters", True)),
        }

    def initialize(
        self,
        players: list[RoomPlayer],
        settings: dict[str, Any],
        content: dict[str, Any],
    ) -> EngineTransition:
        validated = self.validate_settings(settings, len(players))
        questions = list(content.get("questions") or [])
        if not questions:
            questions = [
                {
                    "id": "fallback-q1",
                    "text_en": "Who is always the latest to arrive?",
                    "text_bn": "কে সবচেয়ে বেশি দেরি করে?",
                    "intensity": "mild",
                    "cultural_mode": "family_friendly",
                }
            ]
        RNG.shuffle(questions)

        player_ids = [p.id for p in players]
        total_rounds = min(validated["total_rounds"], max(validated["total_rounds"], len(questions)))
        state: dict[str, Any] = {
            "phase": "QUESTION_VOTING",
            "settings": validated,
            "round_number": 0,
            "total_rounds": validated["total_rounds"],
            "question_deck": questions,
            "player_ids": player_ids,
            "current_question": None,
            "votes": {},  # voter_id -> target_id
            "scores": {pid: 0 for pid in player_ids},
            "titles_won": {pid: [] for pid in player_ids},
            "last_reveal": None,
            "round_history": [],
            "timer_token": _new_token(),
        }
        return self._start_next_question(state)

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

        if action == "cast_vote":
            if phase != "QUESTION_VOTING":
                raise GameError("VOTING_CLOSED", "Voting is closed for this question.", "এই প্রশ্নের ভোট শেষ হয়ে গেছে।")
            if actor_id not in state["player_ids"]:
                raise GameError("NOT_ACTIVE", "You are not active in this match.", "আপনি এই ম্যাচে নেই।")
            if actor_id in state["votes"]:
                raise GameError("ALREADY_VOTED", "You already voted on this question.", "আপনি ইতোমধ্যেই ভোট দিয়েছেন।")
            target_id = str(data.get("target_id", ""))
            if target_id not in state["player_ids"]:
                raise GameError("INVALID_VOTE_TARGET", "Selected player is not in the room.", "সঠিক খেলোয়াড় নির্বাচন করুন।")
            if target_id == actor_id and not state["settings"].get("allow_self_vote", True):
                raise GameError("CANNOT_VOTE_SELF", "Self-voting is disabled for this game.", "নিজেকে ভোট দেওয়া বন্ধ আছে।")
            state["votes"][actor_id] = target_id
            eligible = self._connected_player_ids(state, players)
            if eligible and all(pid in state["votes"] for pid in eligible):
                return self._reveal_question_votes(state, players)
            return EngineTransition(state=state)

        if action in ("end_voting", "next_round", "advance_phase"):
            if not is_host:
                raise GameError("HOST_ONLY", "Only the host can advance.", "শুধুমাত্র হোস্ট এগোতে পারবেন।", 403)
            if phase == "QUESTION_VOTING":
                return self._reveal_question_votes(state, players)
            if phase == "SUPERLATIVE_REVEAL":
                if state["round_number"] >= state["total_rounds"]:
                    state["phase"] = "FINISHED"
                    return EngineTransition(state=state, clear_timer=True, finished=True)
                return self._start_next_question(state)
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
        if expected_phase == "QUESTION_VOTING":
            return self._reveal_question_votes(state, players)
        if expected_phase == "SUPERLATIVE_REVEAL":
            if state["round_number"] >= state["total_rounds"]:
                state["phase"] = "FINISHED"
                return EngineTransition(state=state, clear_timer=True, finished=True)
            return self._start_next_question(state)
        return EngineTransition(state=state)

    def handle_player_leave(
        self,
        state: dict[str, Any],
        player_id: str,
        players: dict[str, RoomPlayer],
    ) -> EngineTransition:
        if state["phase"] == "FINISHED":
            return EngineTransition(state=state)
        if player_id in state["player_ids"]:
            state["player_ids"].remove(player_id)
        if len(state["player_ids"]) < 2:
            state["phase"] = "FINISHED"
            return EngineTransition(state=state, clear_timer=True, finished=True)
        eligible = self._connected_player_ids(state, players)
        if state["phase"] == "QUESTION_VOTING" and eligible and all(pid in state["votes"] for pid in eligible):
            return self._reveal_question_votes(state, players)
        return EngineTransition(state=state)

    def serialize_public_state(
        self,
        state: dict[str, Any],
        players: dict[str, RoomPlayer],
    ) -> dict[str, Any]:
        phase = state["phase"]
        return {
            "game_id": self.game_id,
            "phase": phase,
            "round_number": state["round_number"],
            "total_rounds": state["total_rounds"],
            "current_question": state["current_question"],
            "candidate_ids": list(state["player_ids"]),
            "voted_ids": list(state["votes"].keys()),
            "last_reveal": state["last_reveal"] if phase in ("SUPERLATIVE_REVEAL", "FINISHED") else None,
            "scores": dict(state["scores"]),
            "settings": state["settings"],
        }

    def serialize_private_state(
        self,
        state: dict[str, Any],
        player_id: str,
    ) -> dict[str, Any]:
        return {
            "has_voted": player_id in state["votes"],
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
            titles = state["titles_won"].get(p.id, [])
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
                    "titles_won": titles,
                }
            )
        player_scores.sort(key=lambda x: (-x["score"], -len(x["titles_won"]), x["nickname"]))
        champ = ", ".join(winners) if winners else (player_scores[0]["nickname"] if player_scores else "Everyone")

        return MatchResultData(
            winner_summary_en=f"{champ} sweeps the Adda Awards Night!",
            winner_summary_bn=f"{champ} আড্ডা অ্যাওয়ার্ড নাইটের সেরা চ্যাম্পিয়ন!",
            rounds_played=state["round_number"],
            player_scores=player_scores,
            result_payload={
                "funny_message_en": "No feelings hurt—okay, maybe a little roasting among cousins!",
                "funny_message_bn": "কেউ রাগ কোরো না—কাজিনদের আড্ডায় একটু-আধটু রোস্টিং তো চলবেই!",
                "round_history": state["round_history"],
            },
        )

    # ── Internal Helpers ──────────────────────────────────────────────────

    def _connected_player_ids(self, state: dict[str, Any], players: dict[str, RoomPlayer]) -> list[str]:
        return [
            pid
            for pid in state["player_ids"]
            if pid in players and players[pid].connection_status != "disconnected"
        ]

    def _start_next_question(self, state: dict[str, Any]) -> EngineTransition:
        deck = state["question_deck"]
        q = deck[state["round_number"] % len(deck)]
        state["round_number"] += 1
        state["current_question"] = q
        state["votes"] = {}
        state["last_reveal"] = None
        state["phase"] = "QUESTION_VOTING"
        token = _new_token()
        state["timer_token"] = token
        return EngineTransition(
            state=state,
            next_timer=TimerSpec(
                phase="QUESTION_VOTING",
                seconds=float(state["settings"]["vote_seconds"]),
                timer_token=token,
            ),
        )

    def _reveal_question_votes(
        self, state: dict[str, Any], players: dict[str, RoomPlayer]
    ) -> EngineTransition:
        tally: dict[str, int] = {pid: 0 for pid in state["player_ids"]}
        voters_by_target: dict[str, list[str]] = {pid: [] for pid in state["player_ids"]}
        for voter_id, target_id in state["votes"].items():
            if target_id in tally:
                tally[target_id] += 1
                voters_by_target[target_id].append(voter_id)

        total_votes = sum(tally.values())
        max_votes = max(tally.values(), default=0)
        winner_ids = [pid for pid, cnt in tally.items() if cnt == max_votes and max_votes > 0]

        q = state["current_question"]
        for wid in winner_ids:
            state["titles_won"].setdefault(wid, []).append(
                {"text_en": q["text_en"], "text_bn": q["text_bn"]}
            )
            state["scores"][wid] = state["scores"].get(wid, 0) + 40

        for voter_id, target_id in state["votes"].items():
            if target_id in winner_ids:
                state["scores"][voter_id] = state["scores"].get(voter_id, 0) + 25

        breakdown = []
        for pid in state["player_ids"]:
            p = players.get(pid)
            cnt = tally[pid]
            pct = round((cnt / total_votes) * 100) if total_votes > 0 else 0
            breakdown.append(
                {
                    "player_id": pid,
                    "nickname": p.nickname if p else "Player",
                    "avatar_id": p.avatar_id if p else "star",
                    "votes": cnt,
                    "percentage": pct,
                    "is_winner": pid in winner_ids,
                    "voter_nicknames": (
                        [players[vid].nickname for vid in voters_by_target[pid] if vid in players]
                        if state["settings"].get("show_voters", True)
                        else []
                    ),
                }
            )
        breakdown.sort(key=lambda x: (-x["votes"], x["nickname"]))

        reveal = {
            "round_number": state["round_number"],
            "question": q,
            "total_votes": total_votes,
            "winner_ids": winner_ids,
            "winner_names": [players[wid].nickname for wid in winner_ids if wid in players],
            "breakdown": breakdown,
        }
        state["last_reveal"] = reveal
        state["round_history"].append(reveal)
        state["phase"] = "SUPERLATIVE_REVEAL"
        token = _new_token()
        state["timer_token"] = token
        return EngineTransition(
            state=state,
            events=[
                EngineEvent(
                    kind="superlative_crown",
                    text_en=f"Spotlight winner: {', '.join(reveal['winner_names']) or 'No votes'}!",
                    text_bn=f"এই রাউন্ডের সেরা: {', '.join(reveal['winner_names']) or 'কোনো ভোট পড়েনি'}!",
                )
            ],
            next_timer=TimerSpec(phase="SUPERLATIVE_REVEAL", seconds=10.0, timer_token=token),
        )
