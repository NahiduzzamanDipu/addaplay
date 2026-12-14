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

CHIT_META: dict[str, dict[str, Any]] = {
    "raja": {"en": "Raja", "bn": "রাজা", "emoji": "👑", "points": 1000, "culprit": False},
    "mantri": {"en": "Mantri", "bn": "মন্ত্রী", "emoji": "📜", "points": 800, "culprit": False},
    "babu": {"en": "Babu", "bn": "বাবু", "emoji": "🎩", "points": 700, "culprit": False},
    "kazi": {"en": "Kazi", "bn": "কাজী", "emoji": "⚖️", "points": 600, "culprit": False},
    "police": {"en": "Police", "bn": "পুলিশ", "emoji": "👮", "points": 500, "culprit": False},
    "sipahi": {"en": "Sipahi", "bn": "সিপাহী", "emoji": "🛡️", "points": 400, "culprit": False},
    "praja": {"en": "Praja", "bn": "প্রজা", "emoji": "🏡", "points": 300, "culprit": False},
    "chor": {"en": "Chor", "bn": "চোর", "emoji": "🦹", "points": 0, "culprit": True},
    "dakat": {"en": "Dakat", "bn": "ডাকাত", "emoji": "🏴‍☠️", "points": 0, "culprit": True},
    "pocketmar": {"en": "Pocketmar", "bn": "পকেটমার", "emoji": "🕶️", "points": 0, "culprit": True},
}


def _new_token() -> str:
    return secrets.token_hex(6)


def _build_chits_for_count(n: int) -> list[str]:
    """Scale classic Raja-Mantri-Chor-Police cleanly from 4 to 25 players."""
    chits = ["raja", "mantri", "police", "chor"]
    if n >= 8:
        chits.append("dakat")
    if n >= 15:
        chits.append("pocketmar")
    extras_cycle = ["babu", "kazi", "sipahi", "praja"]
    idx = 0
    while len(chits) < n:
        chits.append(extras_cycle[idx % len(extras_cycle)])
        idx += 1
    RNG.shuffle(chits)
    return chits


class ChorPoliceEngine(BaseGameEngine):
    """Bangladeshi classic Raja Mantri Chor Police (রাজা মন্ত্রী চোর পুলিশ) for 4–25 players."""

    game_id = "chor_police"
    meta = CATALOG_METADATA["chor_police"]

    def default_settings(self) -> dict[str, Any]:
        return {
            "total_rounds": 5,
            "guess_seconds": 45,
        }

    def validate_settings(self, settings: dict[str, Any], player_count: int) -> dict[str, Any]:
        base = {**self.default_settings(), **settings}
        return {
            "total_rounds": max(2, min(10, int(base.get("total_rounds", 5)))),
            "guess_seconds": max(20, min(90, int(base.get("guess_seconds", 45)))),
        }

    def initialize(
        self,
        players: list[RoomPlayer],
        settings: dict[str, Any],
        content: dict[str, Any],
    ) -> EngineTransition:
        validated = self.validate_settings(settings, len(players))
        pids = [p.id for p in players]
        state: dict[str, Any] = {
            "phase": "CHIT_PEEK",
            "settings": validated,
            "round_number": 0,
            "total_rounds": validated["total_rounds"],
            "active_player_ids": pids,
            "scores": {pid: 0 for pid in pids},
            "chits": {},  # pid -> chit_key
            "raja_id": None,
            "police_id": None,
            "culprit_ids": [],
            "last_round_reveal": None,
            "timer_token": _new_token(),
        }
        return self._deal_next_round(state)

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

        if action == "raja_call_police":
            if phase != "CHIT_PEEK":
                raise GameError("WRONG_PHASE", "Police has already been summoned.", "পুলিশকে ইতোমধ্যেই ডাকা হয়েছে।")
            if actor_id != state["raja_id"] and not is_host:
                raise GameError("ONLY_RAJA", "Only the Raja or Host can call out the Police!", "শুধুমাত্র রাজা অথবা হোস্ট পুলিশকে ডাকতে পারবেন!")
            return self._enter_police_hunt(state, players)

        if action == "police_arrest":
            if phase != "POLICE_HUNT":
                raise GameError("WRONG_PHASE", "Not currently in Police arrest phase.", "এখন পুলিশের ধরার ধাপ নয়।")
            if actor_id != state["police_id"] and not is_host:
                raise GameError("ONLY_POLICE", "Only the Police can make the arrest!", "শুধুমাত্র পুলিশ চোর ধরতে পারবে!")
            raw_targets = data.get("target_ids")
            if isinstance(raw_targets, list):
                selected = [str(t) for t in raw_targets]
            else:
                single = str(data.get("target_id", ""))
                selected = [single] if single else []

            # Deduplicate while preserving order
            unique_selected = list(dict.fromkeys(selected))
            needed = len(state["culprit_ids"])
            valid_pool = {
                pid
                for pid in state["active_player_ids"]
                if pid not in (state["raja_id"], state["police_id"])
            }
            if len(unique_selected) != needed or not all(t in valid_pool for t in unique_selected):
                raise GameError(
                    "INVALID_ARREST",
                    f"Select exactly {needed} hidden suspect(s).",
                    f"ঠিক {needed} জন লুকানো সন্দেহভাজন নির্বাচন করুন।",
                )
            return self._resolve_arrest(state, unique_selected, players)

        if action in ("advance_phase", "next_round"):
            if not is_host:
                raise GameError("HOST_ONLY", "Only the host can advance.", "শুধুমাত্র হোস্ট এগোতে পারবেন।", 403)
            if phase == "CHIT_PEEK":
                return self._enter_police_hunt(state, players)
            if phase == "POLICE_HUNT":
                return self._resolve_arrest(state, [], players)
            if phase == "ROUND_REVEAL":
                if state["round_number"] >= state["total_rounds"]:
                    state["phase"] = "FINISHED"
                    return EngineTransition(state=state, clear_timer=True, finished=True)
                return self._deal_next_round(state)
            raise GameError("WRONG_PHASE", "Cannot advance here.", "এখান থেকে এগোনো যাবে না।")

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
        if expected_phase == "CHIT_PEEK":
            return self._enter_police_hunt(state, players)
        if expected_phase == "POLICE_HUNT":
            return self._resolve_arrest(state, [], players)
        if expected_phase == "ROUND_REVEAL":
            if state["round_number"] >= state["total_rounds"]:
                state["phase"] = "FINISHED"
                return EngineTransition(state=state, clear_timer=True, finished=True)
            return self._deal_next_round(state)
        return EngineTransition(state=state)

    def handle_player_leave(
        self, state: dict[str, Any], player_id: str, players: dict[str, RoomPlayer]
    ) -> EngineTransition:
        if state["phase"] == "FINISHED":
            return EngineTransition(state=state)
        if player_id in state["active_player_ids"]:
            state["active_player_ids"].remove(player_id)
        if len(state["active_player_ids"]) < 4:
            state["phase"] = "FINISHED"
            return EngineTransition(state=state, clear_timer=True, finished=True)
        if state["phase"] == "POLICE_HUNT" and player_id == state["police_id"]:
            return self._resolve_arrest(state, [], players)
        return EngineTransition(state=state)

    def serialize_public_state(
        self, state: dict[str, Any], players: dict[str, RoomPlayer]
    ) -> dict[str, Any]:
        """NEVER leaks hidden chits (Chor/Mantri/etc.) before ROUND_REVEAL!"""
        phase = state["phase"]
        return {
            "game_id": self.game_id,
            "phase": phase,
            "round_number": state["round_number"],
            "total_rounds": state["total_rounds"],
            "active_player_ids": list(state["active_player_ids"]),
            "raja_id": state["raja_id"] if phase in ("POLICE_HUNT", "ROUND_REVEAL", "FINISHED") else None,
            "police_id": state["police_id"] if phase in ("POLICE_HUNT", "ROUND_REVEAL", "FINISHED") else None,
            "culprit_count": len(state["culprit_ids"]),
            "scores": dict(state["scores"]),
            "last_round_reveal": state["last_round_reveal"] if phase in ("ROUND_REVEAL", "FINISHED") else None,
            "settings": state["settings"],
        }

    def serialize_private_state(self, state: dict[str, Any], player_id: str) -> dict[str, Any]:
        key = state["chits"].get(player_id, "praja")
        meta = CHIT_META[key]
        return {
            "chit_key": key,
            "chit_en": meta["en"],
            "chit_bn": meta["bn"],
            "chit_emoji": meta["emoji"],
            "chit_points": meta["points"],
            "is_raja": player_id == state["raja_id"],
            "is_police": player_id == state["police_id"],
            "is_culprit": meta["culprit"],
        }

    def build_results(
        self, state: dict[str, Any], players: dict[str, RoomPlayer]
    ) -> MatchResultData:
        scores_map = state["scores"]
        top = max(scores_map.values(), default=0)
        winners: list[str] = []
        rows: list[dict[str, Any]] = []
        for p in sorted(players.values(), key=lambda x: x.joined_order):
            pts = int(scores_map.get(p.id, 0))
            won = pts == top and top > 0
            if won:
                winners.append(p.nickname)
            rows.append(
                {
                    "player_id": p.id,
                    "nickname": p.nickname,
                    "avatar_id": p.avatar_id,
                    "role": "Maharaja 👑" if won else f"{pts} pts",
                    "is_winner": won,
                    "score": pts,
                    "round_points": pts,
                }
            )
        rows.sort(key=lambda x: (-x["score"], x["nickname"]))
        champ = ", ".join(winners) if winners else (rows[0]["nickname"] if rows else "Everyone")

        return MatchResultData(
            winner_summary_en=f"{champ} is Crowned Maharaja of the Adda! 👑",
            winner_summary_bn=f"{champ} আজকের আড্ডার মহারাজা! 👑",
            rounds_played=state["round_number"],
            player_scores=rows,
            result_payload={
                "funny_message_en": "Paper chits may be digital now, but the poker faces are timeless!",
                "funny_message_bn": "চিরকুট ডিজিটাল হলেও চোর ধরার উত্তেজনা এখনো সেই ছোটবেলার মতোই!",
            },
        )

    # ── Helpers ───────────────────────────────────────────────────────────

    def _deal_next_round(self, state: dict[str, Any]) -> EngineTransition:
        state["round_number"] += 1
        active = list(state["active_player_ids"])
        deck = _build_chits_for_count(len(active))
        chits = {pid: deck[i] for i, pid in enumerate(active)}
        state["chits"] = chits
        state["raja_id"] = next(pid for pid, k in chits.items() if k == "raja")
        state["police_id"] = next(pid for pid, k in chits.items() if k == "police")
        state["culprit_ids"] = [pid for pid, k in chits.items() if CHIT_META[k]["culprit"]]
        state["last_round_reveal"] = None
        state["phase"] = "CHIT_PEEK"
        token = _new_token()
        state["timer_token"] = token
        return EngineTransition(
            state=state,
            events=[
                EngineEvent(
                    kind="chits_dealt",
                    text_en=f"Round {state['round_number']}/{state['total_rounds']}: Folded chits dealt! Open yours secretly!",
                    text_bn=f"রাউন্ড {state['round_number']}/{state['total_rounds']}: চিরকুট বিলি হয়েছে! চুপচাপ নিজেরটা খোলো!",
                )
            ],
            next_timer=TimerSpec(phase="CHIT_PEEK", seconds=15.0, timer_token=token),
        )

    def _enter_police_hunt(
        self, state: dict[str, Any], players: dict[str, RoomPlayer]
    ) -> EngineTransition:
        state["phase"] = "POLICE_HUNT"
        token = _new_token()
        state["timer_token"] = token
        raja_nick = players[state["raja_id"]].nickname if state["raja_id"] in players else "Raja"
        pol_nick = players[state["police_id"]].nickname if state["police_id"] in players else "Police"
        return EngineTransition(
            state=state,
            events=[
                EngineEvent(
                    kind="police_summoned",
                    text_en=f"👑 {raja_nick} is RAJA! 👮 {pol_nick} is POLICE—catch the Chor!",
                    text_bn=f"👑 {raja_nick} হলো রাজা! 👮 পুলিশ {pol_nick}—এবার চোর ধরো!",
                )
            ],
            next_timer=TimerSpec(
                phase="POLICE_HUNT",
                seconds=float(state["settings"]["guess_seconds"]),
                timer_token=token,
            ),
        )

    def _resolve_arrest(
        self,
        state: dict[str, Any],
        selected_ids: list[str],
        players: dict[str, RoomPlayer],
    ) -> EngineTransition:
        culprits = set(state["culprit_ids"])
        picked = set(selected_ids)
        caught = culprits & picked
        police_success = len(caught) == len(culprits) and len(culprits) > 0

        round_points: dict[str, int] = {}
        police_id = state["police_id"]
        for pid in state["active_player_ids"]:
            key = state["chits"].get(pid, "praja")
            base_pts = int(CHIT_META[key]["points"])
            if pid == police_id:
                if police_success:
                    round_points[pid] = 500 + (len(culprits) - 1) * 150
                elif caught:
                    round_points[pid] = 250
                else:
                    round_points[pid] = 0
            elif pid in culprits:
                if pid in caught:
                    round_points[pid] = 0
                else:
                    round_points[pid] = 500  # Escaped culprit steals Police's 500!
            else:
                round_points[pid] = base_pts

        for pid, delta in round_points.items():
            state["scores"][pid] = state["scores"].get(pid, 0) + delta

        reveal_rows = []
        for pid in state["active_player_ids"]:
            key = state["chits"].get(pid, "praja")
            m = CHIT_META[key]
            p = players.get(pid)
            reveal_rows.append(
                {
                    "player_id": pid,
                    "nickname": p.nickname if p else "Player",
                    "avatar_id": p.avatar_id if p else "crown",
                    "chit_key": key,
                    "chit_en": m["en"],
                    "chit_bn": m["bn"],
                    "chit_emoji": m["emoji"],
                    "is_culprit": m["culprit"],
                    "was_arrested": pid in picked,
                    "round_points": round_points.get(pid, 0),
                }
            )

        state["last_round_reveal"] = {
            "round_number": state["round_number"],
            "police_success": police_success,
            "caught_count": len(caught),
            "culprit_count": len(culprits),
            "rows": reveal_rows,
        }
        state["phase"] = "ROUND_REVEAL"
        token = _new_token()
        state["timer_token"] = token
        return EngineTransition(
            state=state,
            events=[
                EngineEvent(
                    kind="chits_revealed",
                    text_en="🚨 Police nailed the arrest! Chits revealed!" if police_success else "😱 The Chor escaped and stole 500 points!",
                    text_bn="🚨 পুলিশ দারুণভাবে চোর ধরে ফেলেছে!" if police_success else "😱 চোর পালিয়ে গেছে এবং পুলিশের ৫০০ পয়েন্ট ছিনিয়ে নিয়েছে!",
                )
            ],
            next_timer=TimerSpec(phase="ROUND_REVEAL", seconds=11.0, timer_token=token),
        )
