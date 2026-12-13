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


class TruthOrDareEngine(BaseGameEngine):
    game_id = "truth_or_dare"
    meta = CATALOG_METADATA["truth_or_dare"]

    def default_settings(self) -> dict[str, Any]:
        return {
            "cultural_mode": "family_friendly",
            "pack_id": "random",
            "intensity": "all",
            "rounds_per_player": 2,
            "selection_mode": "spin_wheel",
            "dare_timer_seconds": 45,
        }

    def validate_settings(self, settings: dict[str, Any], player_count: int) -> dict[str, Any]:
        base = {**self.default_settings(), **settings}
        mode = str(base.get("cultural_mode", "family_friendly"))
        if mode not in (
            "all",
            "family_friendly",
            "eid_gathering",
            "wedding_holud",
            "cousins_night",
            "university_friends",
            "general_bd",
        ):
            mode = "family_friendly"
        intensity = str(base.get("intensity", "all"))
        if intensity not in ("all", "mild", "fun", "bold"):
            intensity = "all"
        sel_mode = str(base.get("selection_mode", "spin_wheel"))
        if sel_mode not in ("spin_wheel", "sequential"):
            sel_mode = "spin_wheel"
        return {
            "cultural_mode": mode,
            "pack_id": str(base.get("pack_id", "random")),
            "intensity": intensity,
            "rounds_per_player": max(1, min(5, int(base.get("rounds_per_player", 2)))),
            "selection_mode": sel_mode,
            "dare_timer_seconds": max(0, min(120, int(base.get("dare_timer_seconds", 45)))),
        }

    def initialize(
        self,
        players: list[RoomPlayer],
        settings: dict[str, Any],
        content: dict[str, Any],
    ) -> EngineTransition:
        validated = self.validate_settings(settings, len(players))
        truths = list(content.get("truths") or [])
        dares = list(content.get("dares") or [])
        if not truths:
            truths = [
                {
                    "id": "fallback-t1",
                    "text_en": "What is the funniest childhood excuse you ever gave?",
                    "text_bn": "ছোটবেলায় দেওয়া সবচেয়ে মজার অজুহাত কী ছিল?",
                    "intensity": "mild",
                    "cultural_mode": "family_friendly",
                }
            ]
        if not dares:
            dares = [
                {
                    "id": "fallback-d1",
                    "text_en": "Give a 15-second cricket commentary on the room!",
                    "text_bn": "ঘরের সবাইকে নিয়ে ১৫ সেকেন্ড ক্রিকেট কমেন্ট্রি দাও!",
                    "intensity": "mild",
                    "cultural_mode": "family_friendly",
                }
            ]
        RNG.shuffle(truths)
        RNG.shuffle(dares)

        player_ids = [p.id for p in players]
        turn_queue: list[str] = []
        for _ in range(validated["rounds_per_player"]):
            batch = list(player_ids)
            if validated["selection_mode"] == "spin_wheel":
                RNG.shuffle(batch)
            turn_queue.extend(batch)

        state: dict[str, Any] = {
            "phase": "SPIN_PLAYER",
            "settings": validated,
            "player_ids": player_ids,
            "turn_queue": turn_queue,
            "turn_index": 0,
            "total_turns": len(turn_queue),
            "truth_deck": truths,
            "dare_deck": dares,
            "truth_idx": 0,
            "dare_idx": 0,
            "active_player_id": turn_queue[0],
            "spin_angle": RNG.randint(720, 1440),
            "selected_mode": None,  # truth | dare
            "was_mystery": False,
            "current_prompt": None,
            "swaps_used": {},  # player_id -> bool
            "ratings": {},  # rater_id -> nailed | epic | chicken
            "scores": {pid: 0 for pid in player_ids},
            "stats": {
                pid: {"completed": 0, "epic": 0, "chickens": 0, "truths": 0, "dares": 0}
                for pid in player_ids
            },
            "history": [],
            "timer_token": _new_token(),
        }
        return self._enter_spin_phase(state)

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
        active_id = state["active_player_id"]

        if action == "confirm_spin":
            if phase != "SPIN_PLAYER":
                raise GameError("WRONG_PHASE", "Wheel is not spinning right now.", "এখন চাকা ঘোরানোর ধাপ নয়।")
            if actor_id != active_id and not is_host:
                raise GameError("NOT_YOUR_TURN", "Waiting for the selected player or host.", "নির্বাচিত খেলোয়াড় বা হোস্ট শুরু করবেন।")
            return self._enter_choose_mode(state)

        if action == "choose_mode":
            if phase != "CHOOSE_MODE":
                raise GameError("WRONG_PHASE", "Not choosing Truth or Dare right now.", "এখন ট্রুথ বা ডেয়ার বেছে নেওয়ার ধাপ নয়।")
            if actor_id != active_id and not is_host:
                raise GameError("NOT_YOUR_TURN", "Only the spotlight player can choose!", "শুধুমাত্র স্পটলাইট খেলোয়াড় বেছে নিতে পারবে!")
            choice = str(data.get("choice", "")).lower()
            if choice not in ("truth", "dare", "mystery"):
                raise GameError("INVALID_CHOICE", "Choose Truth, Dare, or Mystery.", "ট্রুথ, ডেয়ার অথবা মিস্ট্রি বেছে নিন।")
            was_mystery = choice == "mystery"
            actual = RNG.choice(["truth", "dare"]) if was_mystery else choice
            state["selected_mode"] = actual
            state["was_mystery"] = was_mystery
            state["current_prompt"] = self._draw_prompt(state, actual)
            state["phase"] = "CHALLENGE_ACTIVE"
            dare_sec = int(state["settings"].get("dare_timer_seconds", 45))
            token = _new_token()
            state["timer_token"] = token
            next_timer = (
                TimerSpec(phase="CHALLENGE_ACTIVE", seconds=float(dare_sec), timer_token=token)
                if dare_sec > 0
                else None
            )
            return EngineTransition(
                state=state,
                events=[
                    EngineEvent(
                        kind="challenge_drawn",
                        text_en=f"Spotlight picks {actual.upper()}!",
                        text_bn="স্পটলাইট বেছে নিয়েছে ট্রুথ!" if actual == "truth" else "স্পটলাইট বেছে নিয়েছে ডেয়ার!",
                    )
                ],
                next_timer=next_timer,
                clear_timer=next_timer is None,
            )

        if action == "swap_prompt":
            if phase != "CHALLENGE_ACTIVE":
                raise GameError("WRONG_PHASE", "No active prompt to swap.", "পাল্টানোর মতো কোনো কার্ড নেই।")
            if actor_id != active_id and not is_host:
                raise GameError("NOT_YOUR_TURN", "Only the active player can use Swap Card.", "শুধুমাত্র সক্রিয় খেলোয়াড় কার্ড পাল্টাতে পারবে।")
            if state["swaps_used"].get(active_id, False):
                raise GameError("SWAP_ALREADY_USED", "You already used your 1-per-game Swap Card!", "আপনি আপনার একমাত্র কার্ড পাল্টানোর সুযোগ ব্যবহার করে ফেলেছেন!")
            state["swaps_used"][active_id] = True
            state["current_prompt"] = self._draw_prompt(state, state["selected_mode"] or "truth")
            return EngineTransition(
                state=state,
                events=[
                    EngineEvent(
                        kind="prompt_swapped",
                        text_en="Swap Card used! Fresh prompt drawn!",
                        text_bn="কার্ড পাল্টানো হয়েছে! নতুন চ্যালেঞ্জ এসেছে!",
                    )
                ],
            )

        if action == "complete_challenge":
            if phase != "CHALLENGE_ACTIVE":
                raise GameError("WRONG_PHASE", "No challenge is active.", "কোনো চ্যালেঞ্জ চলছে না।")
            if actor_id != active_id and not is_host:
                raise GameError("NOT_YOUR_TURN", "Only the active player or host can mark done.", "খেলোয়াড় অথবা হোস্ট সম্পন্ন ঘোষণা করতে পারবেন।")
            return self._enter_group_verdict(state)

        if action == "skip_challenge":
            if phase != "CHALLENGE_ACTIVE":
                raise GameError("WRONG_PHASE", "No challenge to skip.", "স্কিপ করার মতো কোনো চ্যালেঞ্জ নেই।")
            if actor_id != active_id and not is_host:
                raise GameError("NOT_YOUR_TURN", "Only the active player or host can skip.", "খেলোয়াড় অথবা হোস্ট স্কিপ করতে পারবেন।")
            return self._finalize_turn(state, players, verdict="chicken", skipped=True)

        if action == "rate_performance":
            if phase != "GROUP_VERDICT":
                raise GameError("WRONG_PHASE", "Voting on performance is closed.", "রেটিং দেওয়ার সময় শেষ।")
            if actor_id == active_id:
                raise GameError("CANNOT_RATE_SELF", "Let the group rate your performance!", "অন্যদের আপনার পারফরম্যান্স রেট করতে দিন!")
            rating = str(data.get("rating", "")).lower()
            if rating not in ("nailed", "epic", "chicken"):
                raise GameError("INVALID_RATING", "Invalid rating option.", "সঠিক রেটিং নির্বাচন করুন।")
            state["ratings"][actor_id] = rating
            eligible_raters = [
                pid
                for pid in state["player_ids"]
                if pid != active_id
                and pid in players
                and players[pid].connection_status != "disconnected"
            ]
            if eligible_raters and all(pid in state["ratings"] for pid in eligible_raters):
                return self._resolve_verdict(state, players)
            return EngineTransition(state=state)

        if action in ("finish_verdict", "advance_phase", "next_turn"):
            if not is_host:
                raise GameError("HOST_ONLY", "Only the host can advance.", "শুধুমাত্র হোস্ট এটি করতে পারবেন।", 403)
            if phase == "SPIN_PLAYER":
                return self._enter_choose_mode(state)
            if phase == "CHALLENGE_ACTIVE":
                return self._enter_group_verdict(state)
            if phase == "GROUP_VERDICT":
                return self._resolve_verdict(state, players)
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
        if expected_phase == "SPIN_PLAYER":
            return self._enter_choose_mode(state)
        if expected_phase == "CHALLENGE_ACTIVE":
            return self._enter_group_verdict(state)
        if expected_phase == "GROUP_VERDICT":
            return self._resolve_verdict(state, players)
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
        if state["active_player_id"] == player_id:
            return self._advance_turn(state, players)
        return EngineTransition(state=state)

    def serialize_public_state(
        self,
        state: dict[str, Any],
        players: dict[str, RoomPlayer],
    ) -> dict[str, Any]:
        active_id = state["active_player_id"]
        return {
            "game_id": self.game_id,
            "phase": state["phase"],
            "turn_number": state["turn_index"] + 1,
            "total_turns": state["total_turns"],
            "active_player_id": active_id,
            "spin_angle": state["spin_angle"],
            "selected_mode": state["selected_mode"],
            "was_mystery": state["was_mystery"],
            "current_prompt": state["current_prompt"],
            "active_can_swap": not state["swaps_used"].get(active_id, False),
            "rated_ids": list(state["ratings"].keys()),
            "scores": dict(state["scores"]),
            "stats": state["stats"],
            "recent_history": state["history"][-5:],
            "settings": state["settings"],
        }

    def serialize_private_state(
        self,
        state: dict[str, Any],
        player_id: str,
    ) -> dict[str, Any]:
        return {
            "is_my_turn": state["active_player_id"] == player_id,
            "swap_available": not state["swaps_used"].get(player_id, False),
            "my_rating": state["ratings"].get(player_id),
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
            st = state["stats"].get(p.id, {})
            player_scores.append(
                {
                    "player_id": p.id,
                    "nickname": p.nickname,
                    "avatar_id": p.avatar_id,
                    "role": None,
                    "is_winner": is_winner,
                    "score": pts,
                    "round_points": pts,
                    "stats": st,
                }
            )
        player_scores.sort(key=lambda x: (-x["score"], x["nickname"]))
        champ = ", ".join(winners) if winners else (player_scores[0]["nickname"] if player_scores else "Everyone")

        # Fun superlative awards
        chicken_leader = max(
            player_scores,
            key=lambda x: x.get("stats", {}).get("chickens", 0),
            default=None,
        )
        epic_leader = max(
            player_scores,
            key=lambda x: x.get("stats", {}).get("epic", 0),
            default=None,
        )

        return MatchResultData(
            winner_summary_en=f"{champ} is the Bravest Star of the Adda!",
            winner_summary_bn=f"{champ} আজকের আড্ডার সবচেয়ে সাহসী তারকা!",
            rounds_played=len(state["history"]) or 1,
            player_scores=player_scores,
            result_payload={
                "funny_message_en": "Secrets spilled, hilarious dares survived—legendary adda energy!",
                "funny_message_bn": "গোপন কথা ফাঁস আর দুর্দান্ত ডেয়ার—জমে ক্ষীর আড্ডা!",
                "awards": {
                    "bravest": champ,
                    "epic_star": epic_leader["nickname"] if epic_leader and epic_leader.get("stats", {}).get("epic", 0) > 0 else champ,
                    "chicken_crown": chicken_leader["nickname"] if chicken_leader and chicken_leader.get("stats", {}).get("chickens", 0) > 0 else None,
                },
                "history": state["history"],
            },
        )

    # ── Internal Helpers ──────────────────────────────────────────────────

    def _enter_spin_phase(self, state: dict[str, Any]) -> EngineTransition:
        state["phase"] = "SPIN_PLAYER"
        state["selected_mode"] = None
        state["was_mystery"] = False
        state["current_prompt"] = None
        state["ratings"] = {}
        state["spin_angle"] = RNG.randint(720, 1440)
        token = _new_token()
        state["timer_token"] = token
        return EngineTransition(
            state=state,
            next_timer=TimerSpec(phase="SPIN_PLAYER", seconds=4.0, timer_token=token),
        )

    def _enter_choose_mode(self, state: dict[str, Any]) -> EngineTransition:
        state["phase"] = "CHOOSE_MODE"
        state["timer_token"] = _new_token()
        return EngineTransition(state=state, clear_timer=True)

    def _draw_prompt(self, state: dict[str, Any], mode: str) -> dict[str, Any]:
        if mode == "dare":
            deck = state["dare_deck"]
            item = deck[state["dare_idx"] % len(deck)]
            state["dare_idx"] += 1
            return item
        deck = state["truth_deck"]
        item = deck[state["truth_idx"] % len(deck)]
        state["truth_idx"] += 1
        return item

    def _enter_group_verdict(self, state: dict[str, Any]) -> EngineTransition:
        state["phase"] = "GROUP_VERDICT"
        state["ratings"] = {}
        token = _new_token()
        state["timer_token"] = token
        return EngineTransition(
            state=state,
            events=[
                EngineEvent(
                    kind="verdict_open",
                    text_en="Time to rate! Did they Nail It, make it Epic, or Chicken Out?",
                    text_bn="রেটিং দাও! দারুণ করেছে, দুর্দান্ত নাকি ভয় পেয়েছে?",
                )
            ],
            next_timer=TimerSpec(phase="GROUP_VERDICT", seconds=20.0, timer_token=token),
        )

    def _resolve_verdict(
        self, state: dict[str, Any], players: dict[str, RoomPlayer]
    ) -> EngineTransition:
        counts = {"epic": 0, "nailed": 0, "chicken": 0}
        for val in state["ratings"].values():
            if val in counts:
                counts[val] += 1
        if sum(counts.values()) == 0:
            verdict = "nailed"
        elif counts["chicken"] > counts["epic"] + counts["nailed"]:
            verdict = "chicken"
        elif counts["epic"] >= counts["nailed"] and counts["epic"] > 0:
            verdict = "epic"
        else:
            verdict = "nailed"
        return self._finalize_turn(state, players, verdict=verdict, skipped=False)

    def _finalize_turn(
        self,
        state: dict[str, Any],
        players: dict[str, RoomPlayer],
        verdict: str,
        skipped: bool,
    ) -> EngineTransition:
        pid = state["active_player_id"]
        mode = state["selected_mode"] or "truth"
        points = 120 if verdict == "epic" else (80 if verdict == "nailed" else 0)
        if state.get("was_mystery") and points > 0:
            points += 20  # Mystery bonus!
        state["scores"][pid] = state["scores"].get(pid, 0) + points
        st = state["stats"].setdefault(
            pid, {"completed": 0, "epic": 0, "chickens": 0, "truths": 0, "dares": 0}
        )
        if verdict == "chicken":
            st["chickens"] += 1
        else:
            st["completed"] += 1
            if verdict == "epic":
                st["epic"] += 1
            if mode == "truth":
                st["truths"] += 1
            else:
                st["dares"] += 1

        player = players.get(pid)
        state["history"].append(
            {
                "turn_number": state["turn_index"] + 1,
                "player_id": pid,
                "nickname": player.nickname if player else "Player",
                "mode": mode,
                "prompt": state["current_prompt"],
                "verdict": verdict,
                "skipped": skipped,
                "points": points,
            }
        )
        return self._advance_turn(state, players)

    def _advance_turn(
        self, state: dict[str, Any], players: dict[str, RoomPlayer]
    ) -> EngineTransition:
        state["turn_index"] += 1
        while (
            state["turn_index"] < len(state["turn_queue"])
            and state["turn_queue"][state["turn_index"]] not in state["player_ids"]
        ):
            state["turn_index"] += 1

        if state["turn_index"] >= len(state["turn_queue"]):
            state["phase"] = "FINISHED"
            return EngineTransition(state=state, clear_timer=True, finished=True)

        state["active_player_id"] = state["turn_queue"][state["turn_index"]]
        return self._enter_spin_phase(state)
