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


class KillerKillerEngine(BaseGameEngine):
    """Real-room Wink Murder (চোখ মারা কিলার) supporting 4–25 players and 1/2/3 Killers."""

    game_id = "killer_killer"
    meta = CATALOG_METADATA["killer_killer"]

    def default_settings(self) -> dict[str, Any]:
        return {
            "killer_count": 1,
            "round_seconds": 180,
        }

    def validate_settings(self, settings: dict[str, Any], player_count: int) -> dict[str, Any]:
        base = {**self.default_settings(), **settings}
        killer_count = max(1, min(3, int(base.get("killer_count", 1))))
        return {
            "killer_count": killer_count,
            "round_seconds": max(60, min(420, int(base.get("round_seconds", 180)))),
        }

    def validate_start(self, players: list[RoomPlayer], settings: dict[str, Any]) -> None:
        super().validate_start(players, settings)
        validated = self.validate_settings(settings, len(players))
        kc = validated["killer_count"]
        min_needed = max(self.meta.min_players, kc * 2 + 2)
        if len(players) < min_needed:
            raise GameError(
                "NOT_ENOUGH_PLAYERS",
                f"At least {min_needed} players are required for {kc} Killers.",
                f"{kc} জন কিলার নিয়ে খেলতে কমপক্ষে {min_needed} জন খেলোয়াড় প্রয়োজন।",
            )

    def initialize(
        self,
        players: list[RoomPlayer],
        settings: dict[str, Any],
        content: dict[str, Any],
    ) -> EngineTransition:
        validated = self.validate_settings(settings, len(players))
        pids = [p.id for p in players]
        shuffled = list(pids)
        RNG.shuffle(shuffled)

        max_safe = max(1, (len(pids) - 2) // 2)
        k_count = min(validated["killer_count"], max_safe)
        killer_ids = shuffled[:k_count]
        detective_id = shuffled[k_count] if len(shuffled) >= k_count + 2 else None

        roles: dict[str, str] = {}
        accusations_left: dict[str, int] = {}
        for pid in pids:
            if pid in killer_ids:
                roles[pid] = "killer"
                accusations_left[pid] = 0
            elif pid == detective_id:
                roles[pid] = "detective"
                accusations_left[pid] = 2
            else:
                roles[pid] = "citizen"
                accusations_left[pid] = 1

        state: dict[str, Any] = {
            "phase": "ROLE_REVEAL",
            "settings": validated,
            "roles": roles,
            "killer_ids": killer_ids,
            "alive_ids": list(pids),
            "killed_ids": [],  # winked victims
            "caught_killer_ids": [],
            "false_accuser_ids": [],
            "confirmed_ids": [],
            "accusations_left": accusations_left,
            "killer_catches": {pid: 0 for pid in pids},
            "log": [],
            "winner_team": None,
            "win_reason": None,
            "timer_token": _new_token(),
        }
        return EngineTransition(
            state=state,
            events=[
                EngineEvent(
                    kind="phase_change",
                    text_en="Secret roles dealt! Peek privately before making eye contact!",
                    text_bn="গোপন রোল পাঠানো হয়েছে! চোখ মেলানোর আগে চুপচাপ নিজের রোল দেখো!",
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

        if action == "confirm_role":
            if phase != "ROLE_REVEAL":
                raise GameError("WRONG_PHASE", "Role reveal already ended.", "রোল দেখার ধাপ শেষ।")
            if actor_id not in state["confirmed_ids"]:
                state["confirmed_ids"].append(actor_id)
            eligible = self._connected_alive(state, players)
            if eligible and all(pid in state["confirmed_ids"] for pid in eligible):
                return self._start_hunt(state)
            return EngineTransition(state=state)

        if action == "advance_phase":
            if not is_host:
                raise GameError("HOST_ONLY", "Only the host can start the hunt.", "শুধুমাত্র হোস্ট খেলা এগোতে পারবেন।", 403)
            if phase == "ROLE_REVEAL":
                return self._start_hunt(state)
            raise GameError("WRONG_PHASE", "Cannot advance from this phase.", "এই ধাপ থেকে এগোনো যাবে না।")

        if phase != "HUNT_ACTIVE":
            raise GameError("WRONG_PHASE", "The live hunt is not active right now.", "এখন কিলার হান্ট চলছে না।")

        if action == "report_killed":
            if actor_id not in state["alive_ids"]:
                raise GameError("ALREADY_OUT", "You are already eliminated.", "আপনি ইতোমধ্যেই বাদ পড়েছেন।")
            if state["roles"].get(actor_id) == "killer":
                raise GameError("KILLER_CANNOT_DIE", "You are the Killer—don't eliminate yourself!", "আপনিই তো কিলার! নিজেকে আউট করবেন না!")
            state["alive_ids"].remove(actor_id)
            state["killed_ids"].append(actor_id)
            nick = players[actor_id].nickname if actor_id in players else "Player"
            entry = {
                "kind": "wink_kill",
                "player_id": actor_id,
                "text_en": f"💀 {nick} got winked at and fell!",
                "text_bn": f"💀 {nick}-কে চোখ মেরে আউট করা হয়েছে!",
            }
            state["log"].append(entry)
            win = self._check_winner(state)
            if win is not None:
                win.events = [EngineEvent(kind="wink_kill", text_en=entry["text_en"], text_bn=entry["text_bn"])]
                return win
            return EngineTransition(
                state=state,
                events=[EngineEvent(kind="wink_kill", text_en=entry["text_en"], text_bn=entry["text_bn"])],
            )

        if action == "accuse_player":
            if actor_id not in state["alive_ids"]:
                raise GameError("ELIMINATED", "Eliminated players cannot accuse.", "বাদ পড়া খেলোয়াড়রা অভিযোগ করতে পারবে না।")
            if state["roles"].get(actor_id) == "killer":
                raise GameError("KILLER_CANNOT_ACCUSE", "Killers eliminate with winks, not accusations!", "কিলাররা চোখ মেরে আউট করবে, অভিযোগ নয়!")
            if state["accusations_left"].get(actor_id, 0) <= 0:
                raise GameError("NO_CHANCES", "You have no accusation chances left.", "আপনার অভিযোগ করার সুযোগ শেষ।")
            target_id = str(data.get("target_id", ""))
            if target_id == actor_id or target_id not in state["alive_ids"]:
                raise GameError("INVALID_TARGET", "Pick another living player to accuse.", "অন্য একজন জীবিত খেলোয়াড় নির্বাচন করুন।")

            accuser_nick = players[actor_id].nickname if actor_id in players else "Player"
            target_nick = players[target_id].nickname if target_id in players else "Player"
            state["accusations_left"][actor_id] = max(0, state["accusations_left"].get(actor_id, 1) - 1)

            if state["roles"].get(target_id) == "killer":
                state["alive_ids"].remove(target_id)
                state["caught_killer_ids"].append(target_id)
                state["killer_catches"][actor_id] = state["killer_catches"].get(actor_id, 0) + 1
                entry = {
                    "kind": "killer_caught",
                    "player_id": target_id,
                    "text_en": f"🚨 BUSTED! {accuser_nick} caught Killer {target_nick} red-handed!",
                    "text_bn": f"🚨 ধরা পড়েছে! {accuser_nick} আসল কিলার {target_nick}-কে হাতেনাতে ধরে ফেলেছে!",
                }
            else:
                if state["accusations_left"][actor_id] <= 0:
                    state["alive_ids"].remove(actor_id)
                    state["false_accuser_ids"].append(actor_id)
                    entry = {
                        "kind": "false_accusation",
                        "player_id": actor_id,
                        "text_en": f"❌ Wrong guess! {target_nick} is innocent—{accuser_nick} is out!",
                        "text_bn": f"❌ ভুল অনুমান! {target_nick} নির্দোষ—তাই {accuser_nick} নিজেই আউট!",
                    }
                else:
                    entry = {
                        "kind": "detective_miss",
                        "player_id": actor_id,
                        "text_en": f"⚠️ {accuser_nick} accused innocent {target_nick}—1 detective chance left!",
                        "text_bn": f"⚠️ {accuser_nick}-এর অনুমান ভুল ({target_nick} নির্দোষ)—আর ১টি সুযোগ বাকি!",
                    }

            state["log"].append(entry)
            win = self._check_winner(state)
            if win is not None:
                win.events = [EngineEvent(kind=entry["kind"], text_en=entry["text_en"], text_bn=entry["text_bn"])]
                return win
            return EngineTransition(
                state=state,
                events=[EngineEvent(kind=entry["kind"], text_en=entry["text_en"], text_bn=entry["text_bn"])],
            )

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
        if expected_phase == "HUNT_ACTIVE":
            state["phase"] = "FINISHED"
            state["winner_team"] = "killers"
            state["win_reason"] = "timer_survived"
            return EngineTransition(state=state, clear_timer=True, finished=True)
        return EngineTransition(state=state)

    def handle_player_leave(
        self, state: dict[str, Any], player_id: str, players: dict[str, RoomPlayer]
    ) -> EngineTransition:
        if state["phase"] == "FINISHED":
            return EngineTransition(state=state)
        if player_id in state["alive_ids"]:
            state["alive_ids"].remove(player_id)
        win = self._check_winner(state)
        if win is not None:
            return win
        if state["phase"] == "ROLE_REVEAL":
            eligible = self._connected_alive(state, players)
            if eligible and all(pid in state["confirmed_ids"] for pid in eligible):
                return self._start_hunt(state)
        return EngineTransition(state=state)

    def serialize_public_state(
        self, state: dict[str, Any], players: dict[str, RoomPlayer]
    ) -> dict[str, Any]:
        """NEVER leaks living Killer identities!"""
        return {
            "game_id": self.game_id,
            "phase": state["phase"],
            "killer_count_total": len(state["killer_ids"]),
            "caught_killer_ids": list(state["caught_killer_ids"]),
            "alive_ids": list(state["alive_ids"]),
            "killed_ids": list(state["killed_ids"]),
            "false_accuser_ids": list(state["false_accuser_ids"]),
            "confirmed_ids": list(state["confirmed_ids"]),
            "log": state["log"][-10:],
            "winner_team": state["winner_team"],
            "settings": state["settings"],
        }

    def serialize_private_state(self, state: dict[str, Any], player_id: str) -> dict[str, Any]:
        role = state["roles"].get(player_id, "citizen")
        fellow_killers = (
            [kid for kid in state["killer_ids"] if kid != player_id] if role == "killer" else []
        )
        return {
            "role": role,
            "is_alive": player_id in state["alive_ids"],
            "has_confirmed": player_id in state["confirmed_ids"],
            "accusations_left": state["accusations_left"].get(player_id, 0),
            "fellow_killer_ids": fellow_killers,
        }

    def build_results(
        self, state: dict[str, Any], players: dict[str, RoomPlayer]
    ) -> MatchResultData:
        winner = state.get("winner_team") or "citizens"
        killer_names = [players[kid].nickname for kid in state["killer_ids"] if kid in players]
        k_label = ", ".join(killer_names) if killer_names else "The Killer"
        kills = len(state["killed_ids"])

        scores: list[dict[str, Any]] = []
        for p in sorted(players.values(), key=lambda x: x.joined_order):
            role = state["roles"].get(p.id, "citizen")
            is_killer = role == "killer"
            won = (winner == "killers" and is_killer) or (winner == "citizens" and not is_killer)
            pts = (110 if won else 20) + state["killer_catches"].get(p.id, 0) * 100
            if is_killer:
                pts += kills * 20
            scores.append(
                {
                    "player_id": p.id,
                    "nickname": p.nickname,
                    "avatar_id": p.avatar_id,
                    "role": role,
                    "is_winner": won,
                    "score": pts,
                    "round_points": pts,
                }
            )
        scores.sort(key=lambda x: (-x["score"], x["nickname"]))

        if winner == "killers":
            en = f"Killers Win! {k_label} winked their way to victory! 😉🔪"
            bn = f"কিলার জয়ী! {k_label} চোখ মেরে সবাইকে কুপোকাত করেছে! 😉🔪"
            fun_en = f"{kills} victims fell before anyone noticed the sneaky winks!"
            fun_bn = f"কেউ বুঝে ওঠার আগেই {kills} জন চোখ মারায় আউট!"
        else:
            en = f"Citizens Win! Killer {k_label} caught red-handed! 🚨"
            bn = f"সাধারণরা জয়ী! কিলার {k_label} হাতেনাতে ধরা পড়েছে! 🚨"
            fun_en = "Eagle eyes across the living room—not a single wink escaped!"
            fun_bn = "ঈগলের মতো চোখ সবার—কিলারের একটা ইশারাও লুকিয়ে থাকতে পারেনি!"

        return MatchResultData(
            winner_summary_en=en,
            winner_summary_bn=bn,
            rounds_played=max(1, len(state["log"])),
            player_scores=scores,
            result_payload={
                "winner_team": winner,
                "killer_names": killer_names,
                "kills_count": kills,
                "funny_message_en": fun_en,
                "funny_message_bn": fun_bn,
            },
        )

    # ── Helpers ───────────────────────────────────────────────────────────

    def _connected_alive(self, state: dict[str, Any], players: dict[str, RoomPlayer]) -> list[str]:
        return [
            pid
            for pid in state["alive_ids"]
            if pid in players and players[pid].connection_status != "disconnected"
        ]

    def _start_hunt(self, state: dict[str, Any]) -> EngineTransition:
        state["phase"] = "HUNT_ACTIVE"
        token = _new_token()
        state["timer_token"] = token
        return EngineTransition(
            state=state,
            events=[
                EngineEvent(
                    kind="hunt_started",
                    text_en="Eyes up! Look around the room—the Killer is winking!",
                    text_bn="সবাই সবার দিকে তাকাও! কিলার এখন চোখ মারা শুরু করেছে!",
                )
            ],
            next_timer=TimerSpec(
                phase="HUNT_ACTIVE",
                seconds=float(state["settings"]["round_seconds"]),
                timer_token=token,
            ),
        )

    def _check_winner(self, state: dict[str, Any]) -> EngineTransition | None:
        alive_killers = [pid for pid in state["alive_ids"] if state["roles"].get(pid) == "killer"]
        alive_others = [pid for pid in state["alive_ids"] if state["roles"].get(pid) != "killer"]

        if not alive_killers:
            state["phase"] = "FINISHED"
            state["winner_team"] = "citizens"
            state["win_reason"] = "killers_caught"
            return EngineTransition(state=state, clear_timer=True, finished=True)
        if len(alive_others) <= len(alive_killers):
            state["phase"] = "FINISHED"
            state["winner_team"] = "killers"
            state["win_reason"] = "citizens_wiped"
            return EngineTransition(state=state, clear_timer=True, finished=True)
        return None
