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


class MafiaEngine(BaseGameEngine):
    game_id = "mafia"
    meta = CATALOG_METADATA["mafia"]

    def default_settings(self) -> dict[str, Any]:
        return {
            "mafia_count": 1,
            "night_seconds": 35,
            "day_seconds": 60,
            "voting_seconds": 45,
        }

    def validate_settings(self, settings: dict[str, Any], player_count: int) -> dict[str, Any]:
        base = {**self.default_settings(), **settings}
        max_mafia = max(1, (max(5, player_count) - 2) // 3)
        default_mafia = 2 if player_count >= 7 else 1
        req_mafia = int(base.get("mafia_count", default_mafia))
        return {
            "mafia_count": max(1, min(req_mafia, max_mafia)),
            "night_seconds": max(15, min(90, int(base.get("night_seconds", 35)))),
            "day_seconds": max(20, min(180, int(base.get("day_seconds", 60)))),
            "voting_seconds": max(15, min(120, int(base.get("voting_seconds", 45)))),
        }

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

        mafia_count = validated["mafia_count"]
        roles: dict[str, str] = {}
        for idx, pid in enumerate(shuffled):
            if idx < mafia_count:
                roles[pid] = "mafia"
            elif idx == mafia_count:
                roles[pid] = "doctor"
            elif idx == mafia_count + 1:
                roles[pid] = "detective"
            else:
                roles[pid] = "villager"

        state: dict[str, Any] = {
            "phase": "ROLE_REVEAL",
            "day_number": 1,
            "settings": validated,
            "roles": roles,
            "alive_ids": list(pids),
            "eliminated_ids": [],
            "confirmed_ids": [],
            "night_mafia_votes": {},
            "night_doctor_target": None,
            "night_detective_target": None,
            "detective_results": [],  # [{day, target_id, nickname, is_mafia}]
            "last_night_summary": None,
            "day_votes": {},
            "last_day_elimination": None,
            "winner_team": None,
            "timer_token": _new_token(),
        }
        return EngineTransition(
            state=state,
            events=[
                EngineEvent(
                    kind="phase_change",
                    text_en="Secret roles dealt! Peek privately before night falls.",
                    text_bn="গোপন রোল দেওয়া হয়েছে! রাত নামার আগে চুপচাপ নিজের রোল দেখে নাও।",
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
                raise GameError("WRONG_PHASE", "Role reveal has ended.", "রোল দেখার ধাপ শেষ।")
            if actor_id not in state["confirmed_ids"]:
                state["confirmed_ids"].append(actor_id)
            eligible = self._connected_alive(state, players)
            if eligible and all(pid in state["confirmed_ids"] for pid in eligible):
                return self._enter_night(state)
            return EngineTransition(state=state)

        if action == "night_action":
            if phase != "NIGHT":
                raise GameError("WRONG_PHASE", "Night actions are closed.", "রাতের অ্যাকশন এখন বন্ধ।")
            if actor_id not in state["alive_ids"]:
                raise GameError("ELIMINATED", "Eliminated players cannot act.", "বাদ পড়া খেলোয়াড়রা অ্যাকশন দিতে পারবে না।")
            role = state["roles"].get(actor_id)
            target_id = str(data.get("target_id", ""))
            if target_id not in state["alive_ids"]:
                raise GameError("INVALID_TARGET", "Choose a living player.", "জীবিত একজন খেলোয়াড় নির্বাচন করুন।")

            if role == "mafia":
                if state["roles"].get(target_id) == "mafia":
                    raise GameError("INVALID_TARGET", "Mafia cannot target another Mafia.", "মাফিয়া অন্য মাফিয়াকে টার্গেট করতে পারবে না।")
                state["night_mafia_votes"][actor_id] = target_id
            elif role == "doctor":
                state["night_doctor_target"] = target_id
            elif role == "detective":
                if target_id == actor_id:
                    raise GameError("INVALID_TARGET", "Pick another player to investigate.", "অন্য কাউকে তদন্ত করুন।")
                if state["night_detective_target"] is not None:
                    raise GameError("ALREADY_ACTED", "You already investigated someone tonight.", "আপনি আজ রাতে ইতোমধ্যেই তদন্ত করেছেন।")
                state["night_detective_target"] = target_id
                target_nick = players[target_id].nickname if target_id in players else "Player"
                state["detective_results"].append(
                    {
                        "day": state["day_number"],
                        "target_id": target_id,
                        "nickname": target_nick,
                        "is_mafia": state["roles"].get(target_id) == "mafia",
                    }
                )
            else:
                raise GameError("VILLAGER_SLEEPS", "Villagers sleep during the night!", "গ্রামবাসীরা রাতে ঘুমায়!")

            if self._all_night_roles_acted(state, players):
                return self._resolve_night(state, players)
            return EngineTransition(state=state)

        if action == "cast_vote":
            if phase != "DAY_VOTE":
                raise GameError("VOTING_CLOSED", "Day voting is closed.", "দিনের ভোট বন্ধ আছে।")
            if actor_id not in state["alive_ids"]:
                raise GameError("ELIMINATED_CANNOT_VOTE", "Eliminated players cannot vote.", "বাদ পড়া খেলোয়াড়রা ভোট দিতে পারবে না।")
            if actor_id in state["day_votes"]:
                raise GameError("ALREADY_VOTED", "You already voted today.", "আপনি আজ ইতোমধ্যেই ভোট দিয়েছেন।")
            target_id = str(data.get("target_id", ""))
            if target_id == actor_id:
                raise GameError("CANNOT_VOTE_SELF", "Cannot vote for yourself.", "নিজেকে ভোট দেওয়া যাবে না।")
            if target_id not in state["alive_ids"]:
                raise GameError("INVALID_VOTE_TARGET", "Select a living suspect.", "সঠিক সন্দেহভাজন নির্বাচন করুন।")
            state["day_votes"][actor_id] = target_id
            eligible = self._connected_alive(state, players)
            if eligible and all(pid in state["day_votes"] for pid in eligible):
                return self._resolve_day_vote(state, players)
            return EngineTransition(state=state)

        if action in ("advance_phase", "start_voting", "end_voting", "next_night"):
            if not is_host:
                raise GameError("HOST_ONLY", "Only the host can advance phases.", "শুধুমাত্র হোস্ট ধাপ এগোতে পারবেন।", 403)
            if phase == "ROLE_REVEAL":
                return self._enter_night(state)
            if phase == "NIGHT":
                return self._resolve_night(state, players)
            if phase == "DAY_ANNOUNCE":
                return self._enter_day_vote(state)
            if phase == "DAY_VOTE":
                return self._resolve_day_vote(state, players)
            if phase == "DAY_RESULT":
                state["day_number"] += 1
                return self._enter_night(state)
            raise GameError("WRONG_PHASE", "Cannot advance from here.", "এই ধাপ থেকে এগোনো যাবে না।")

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
        if expected_phase == "NIGHT":
            return self._resolve_night(state, players)
        if expected_phase == "DAY_ANNOUNCE":
            return self._enter_day_vote(state)
        if expected_phase == "DAY_VOTE":
            return self._resolve_day_vote(state, players)
        if expected_phase == "DAY_RESULT":
            state["day_number"] += 1
            return self._enter_night(state)
        return EngineTransition(state=state)

    def handle_player_leave(
        self,
        state: dict[str, Any],
        player_id: str,
        players: dict[str, RoomPlayer],
    ) -> EngineTransition:
        if state["phase"] == "FINISHED":
            return EngineTransition(state=state)
        if player_id in state["alive_ids"]:
            state["alive_ids"].remove(player_id)
            if player_id not in state["eliminated_ids"]:
                state["eliminated_ids"].append(player_id)
        win = self._check_winner(state)
        if win is not None:
            return win
        if state["phase"] == "NIGHT" and self._all_night_roles_acted(state, players):
            return self._resolve_night(state, players)
        if state["phase"] == "DAY_VOTE":
            eligible = self._connected_alive(state, players)
            if eligible and all(pid in state["day_votes"] for pid in eligible):
                return self._resolve_day_vote(state, players)
        return EngineTransition(state=state)

    def serialize_public_state(
        self, state: dict[str, Any], players: dict[str, RoomPlayer]
    ) -> dict[str, Any]:
        return {
            "game_id": self.game_id,
            "phase": state["phase"],
            "day_number": state["day_number"],
            "alive_ids": list(state["alive_ids"]),
            "eliminated_ids": list(state["eliminated_ids"]),
            "confirmed_ids": list(state["confirmed_ids"]),
            "last_night_summary": state["last_night_summary"],
            "voted_ids": list(state["day_votes"].keys()),
            "last_day_elimination": state["last_day_elimination"],
            "winner_team": state["winner_team"],
            "settings": state["settings"],
        }

    def serialize_private_state(self, state: dict[str, Any], player_id: str) -> dict[str, Any]:
        role = state["roles"].get(player_id, "villager")
        mafia_peers = (
            [pid for pid, r in state["roles"].items() if r == "mafia" and pid != player_id]
            if role == "mafia"
            else []
        )
        my_night_target = None
        if role == "mafia":
            my_night_target = state["night_mafia_votes"].get(player_id)
        elif role == "doctor":
            my_night_target = state["night_doctor_target"]
        elif role == "detective":
            my_night_target = state["night_detective_target"]

        return {
            "role": role,
            "is_alive": player_id in state["alive_ids"],
            "has_confirmed": player_id in state["confirmed_ids"],
            "mafia_teammate_ids": mafia_peers,
            "my_night_target": my_night_target,
            "detective_results": state["detective_results"] if role == "detective" else [],
            "my_day_vote": state["day_votes"].get(player_id),
        }

    def build_results(
        self, state: dict[str, Any], players: dict[str, RoomPlayer]
    ) -> MatchResultData:
        winner = state.get("winner_team") or "villagers"
        scores: list[dict[str, Any]] = []
        for p in sorted(players.values(), key=lambda x: x.joined_order):
            role = state["roles"].get(p.id, "villager")
            won = (winner == "mafia" and role == "mafia") or (
                winner == "villagers" and role != "mafia"
            )
            pts = 120 if (won and p.id in state["alive_ids"]) else (80 if won else 20)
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

        if winner == "mafia":
            en = "The Mafia Syndicate Took Over the Adda!"
            bn = "মাফিয়ারা পুরো আড্ডা দখল করে নিয়েছে!"
            fun_en = "Trust no cousin after midnight—the Mafia played everyone!"
            fun_bn = "রাতের আঁধারে সবাইকে বোকা বানিয়ে মাফিয়ারা জিতে গেল!"
        else:
            en = "The Village Uncovered Every Mafia Member!"
            bn = "গ্রামবাসীরা সব মাফিয়াকে ধরে ফেলেছে!"
            fun_en = "Detective instincts + Doctor saves = total village victory!"
            fun_bn = "গোয়েন্দার বুদ্ধি আর ডাক্তারের সেভ—গ্রামবাসীর দারুণ জয়!"

        return MatchResultData(
            winner_summary_en=en,
            winner_summary_bn=bn,
            rounds_played=state["day_number"],
            player_scores=scores,
            result_payload={
                "winner_team": winner,
                "funny_message_en": fun_en,
                "funny_message_bn": fun_bn,
                "roles": state["roles"],
            },
        )

    def _connected_alive(self, state: dict[str, Any], players: dict[str, RoomPlayer]) -> list[str]:
        return [
            pid
            for pid in state["alive_ids"]
            if pid in players and players[pid].connection_status != "disconnected"
        ]

    def _all_night_roles_acted(self, state: dict[str, Any], players: dict[str, RoomPlayer]) -> bool:
        alive = self._connected_alive(state, players)
        alive_mafia = [pid for pid in alive if state["roles"].get(pid) == "mafia"]
        alive_doc = [pid for pid in alive if state["roles"].get(pid) == "doctor"]
        alive_det = [pid for pid in alive if state["roles"].get(pid) == "detective"]
        mafia_done = all(pid in state["night_mafia_votes"] for pid in alive_mafia)
        doc_done = (not alive_doc) or (state["night_doctor_target"] is not None)
        det_done = (not alive_det) or (state["night_detective_target"] is not None)
        return mafia_done and doc_done and det_done

    def _enter_night(self, state: dict[str, Any]) -> EngineTransition:
        state["phase"] = "NIGHT"
        state["night_mafia_votes"] = {}
        state["night_doctor_target"] = None
        state["night_detective_target"] = None
        state["last_day_elimination"] = None
        token = _new_token()
        state["timer_token"] = token
        return EngineTransition(
            state=state,
            events=[
                EngineEvent(
                    kind="night_fall",
                    text_en=f"Night {state['day_number']} falls! Special roles act privately.",
                    text_bn=f"রাত {state['day_number']} নেমেছে! মাফিয়া, ডাক্তার ও গোয়েন্দা গোপনে সিদ্ধান্ত নাও।",
                )
            ],
            next_timer=TimerSpec(
                phase="NIGHT",
                seconds=float(state["settings"]["night_seconds"]),
                timer_token=token,
            ),
        )

    def _resolve_night(
        self, state: dict[str, Any], players: dict[str, RoomPlayer]
    ) -> EngineTransition:
        mafia_votes = list(state["night_mafia_votes"].values())
        chosen_target = None
        if mafia_votes:
            counts: dict[str, int] = {}
            for tid in mafia_votes:
                counts[tid] = counts.get(tid, 0) + 1
            max_c = max(counts.values())
            top = [tid for tid, c in counts.items() if c == max_c]
            chosen_target = RNG.choice(top)

        saved = chosen_target is not None and chosen_target == state["night_doctor_target"]
        eliminated_id = None
        if chosen_target and not saved and chosen_target in state["alive_ids"]:
            state["alive_ids"].remove(chosen_target)
            state["eliminated_ids"].append(chosen_target)
            eliminated_id = chosen_target

        if eliminated_id:
            nick = players[eliminated_id].nickname if eliminated_id in players else "Player"
            summary = {
                "saved": False,
                "eliminated_id": eliminated_id,
                "nickname": nick,
                "text_en": f"Morning breaks! {nick} was eliminated by the Mafia overnight!",
                "text_bn": f"সকাল হলো! রাতের আঁধারে মাফিয়ারা {nick}-কে সরিয়ে দিয়েছে!",
            }
        elif saved:
            summary = {
                "saved": True,
                "eliminated_id": None,
                "nickname": None,
                "text_en": "Miracle morning! The Doctor saved the Mafia's target—everyone survived!",
                "text_bn": "অসাধারণ! ডাক্তার মাফিয়ার টার্গেটকে বাঁচিয়ে দিয়েছে—সবাই নিরাপদ!",
            }
        else:
            summary = {
                "saved": False,
                "eliminated_id": None,
                "nickname": None,
                "text_en": "Quiet night in Dhaka—nobody was eliminated!",
                "text_bn": "শান্ত রাত—কেউ বাদ পড়েনি!",
            }

        state["last_night_summary"] = summary
        win = self._check_winner(state)
        if win is not None:
            return win

        state["phase"] = "DAY_ANNOUNCE"
        token = _new_token()
        state["timer_token"] = token
        return EngineTransition(
            state=state,
            events=[EngineEvent(kind="morning", text_en=summary["text_en"], text_bn=summary["text_bn"])],
            next_timer=TimerSpec(
                phase="DAY_ANNOUNCE",
                seconds=float(state["settings"]["day_seconds"]),
                timer_token=token,
            ),
        )

    def _enter_day_vote(self, state: dict[str, Any]) -> EngineTransition:
        state["phase"] = "DAY_VOTE"
        state["day_votes"] = {}
        token = _new_token()
        state["timer_token"] = token
        return EngineTransition(
            state=state,
            next_timer=TimerSpec(
                phase="DAY_VOTE",
                seconds=float(state["settings"]["voting_seconds"]),
                timer_token=token,
            ),
        )

    def _resolve_day_vote(
        self, state: dict[str, Any], players: dict[str, RoomPlayer]
    ) -> EngineTransition:
        tally: dict[str, int] = {pid: 0 for pid in state["alive_ids"]}
        for tid in state["day_votes"].values():
            if tid in tally:
                tally[tid] += 1
        max_v = max(tally.values(), default=0)
        top = [pid for pid, c in tally.items() if c == max_v and max_v > 0]

        if len(top) == 1:
            elim = top[0]
            state["alive_ids"].remove(elim)
            state["eliminated_ids"].append(elim)
            role = state["roles"].get(elim, "villager")
            nick = players[elim].nickname if elim in players else "Player"
            state["last_day_elimination"] = {
                "eliminated_id": elim,
                "nickname": nick,
                "role": role,
                "tally": tally,
                "tie": False,
            }
        else:
            state["last_day_elimination"] = {
                "eliminated_id": None,
                "nickname": None,
                "role": None,
                "tally": tally,
                "tie": True,
            }

        win = self._check_winner(state)
        if win is not None:
            return win

        state["phase"] = "DAY_RESULT"
        token = _new_token()
        state["timer_token"] = token
        return EngineTransition(
            state=state,
            next_timer=TimerSpec(phase="DAY_RESULT", seconds=9.0, timer_token=token),
        )

    def _check_winner(self, state: dict[str, Any]) -> EngineTransition | None:
        alive_mafia = [pid for pid in state["alive_ids"] if state["roles"].get(pid) == "mafia"]
        alive_town = [pid for pid in state["alive_ids"] if state["roles"].get(pid) != "mafia"]
        if not alive_mafia:
            state["phase"] = "FINISHED"
            state["winner_team"] = "villagers"
            return EngineTransition(state=state, clear_timer=True, finished=True)
        if len(alive_mafia) >= len(alive_town):
            state["phase"] = "FINISHED"
            state["winner_team"] = "mafia"
            return EngineTransition(state=state, clear_timer=True, finished=True)
        return None
