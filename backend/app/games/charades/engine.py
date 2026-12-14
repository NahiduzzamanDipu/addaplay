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

CHARADES_DECK: list[dict[str, str]] = [
    {"cat_en": "Bangla Movie", "cat_bn": "বাংলা সিনেমা", "text_en": "Hawa (হাওয়া)", "text_bn": "হাওয়া"},
    {"cat_en": "Bangla Movie", "cat_bn": "বাংলা সিনেমা", "text_en": "Aynabaji (আয়নাবাজি)", "text_bn": "আয়নাবাজি"},
    {"cat_en": "Bangla Movie", "cat_bn": "বাংলা সিনেমা", "text_en": "Monpura (মনপুরা)", "text_bn": "মনপুরা"},
    {"cat_en": "Bangla Movie", "cat_bn": "বাংলা সিনেমা", "text_en": "Priyotoma (প্রিয়তমা)", "text_bn": "প্রিয়তমা"},
    {"cat_en": "Bangla Movie", "cat_bn": "বাংলা সিনেমা", "text_en": "Toofan (তুফান)", "text_bn": "তুফান"},
    {"cat_en": "Daily Dhaka", "cat_bn": "প্রতিদিনের ঢাকা", "text_en": "Bargaining with a Rickshaw Puller", "text_bn": "রিকশাওয়ালার সাথে ভাড়া দরদাম"},
    {"cat_en": "Daily Dhaka", "cat_bn": "প্রতিদিনের ঢাকা", "text_en": "Running to Catch a Bus in Rain", "text_bn": "বৃষ্টিতে দৌড়ে বাস ধরা"},
    {"cat_en": "Daily Dhaka", "cat_bn": "প্রতিদিনের ঢাকা", "text_en": "Sudden Load-shedding While Gaming", "text_bn": "গেম খেলার মাঝে কারেন্ট চলে যাওয়া"},
    {"cat_en": "Daily Dhaka", "cat_bn": "প্রতিদিনের ঢাকা", "text_en": "Dodging Aunties' Marriage Questions", "text_bn": "আন্টিদের বিয়ের প্রশ্ন এড়িয়ে পালানো"},
    {"cat_en": "Deshi Food", "cat_bn": "দেশি খাবার", "text_en": "Eating Extra Spicy Fuchka", "text_bn": "প্রচণ্ড ঝাল ফুচকা খাওয়া"},
    {"cat_en": "Deshi Food", "cat_bn": "দেশি খাবার", "text_en": "Peeling a Sticky Jackfruit", "text_bn": "হাতে তেল মেখে কাঁঠাল ভাঙা"},
    {"cat_en": "Deshi Food", "cat_bn": "দেশি খাবার", "text_en": "Picking Bones Out of Hilsa Fish", "text_bn": "ইলিশ মাছের কাঁটা বেছে খাওয়া"},
    {"cat_en": "Deshi Food", "cat_bn": "দেশি খাবার", "text_en": "Serving Kacchi Biryani at a Wedding", "text_bn": "বিয়েবাড়িতে কাচ্চি বিরিয়ানি পরিবেশন"},
    {"cat_en": "Eid & Wedding", "cat_bn": "ঈদ ও বিয়ে", "text_en": "Gaye Holud Dance Floor Entry", "text_bn": "গায়ে হলুদের স্টেজে নাচের এন্ট্রি"},
    {"cat_en": "Eid & Wedding", "cat_bn": "ঈদ ও বিয়ে", "text_en": "Hiding the Groom's Shoes", "text_bn": "বরের জুতা লুকিয়ে রাখা"},
    {"cat_en": "Eid & Wedding", "cat_bn": "ঈদ ও বিয়ে", "text_en": "Collecting Eid Salami from Uncles", "text_bn": "মামা-চাচাদের কাছ থেকে ঈদ সালামি নেওয়া"},
    {"cat_en": "Eid & Wedding", "cat_bn": "ঈদ ও বিয়ে", "text_en": "Wedding Gate Capture Negotiation", "text_bn": "বিয়ের গেট ধরে টাকা দরদাম"},
    {"cat_en": "Sports & Fun", "cat_bn": "খেলাধুলা", "text_en": "Last-Ball Sixer Celebration", "text_bn": "শেষ বলে ছক্কা মেরে উদযাপন"},
    {"cat_en": "Sports & Fun", "cat_bn": "খেলাধুলা", "text_en": "Ludo Six-Six-Six Excitement", "text_bn": "লুডুতে পরপর তিন ছক্কা ওঠার আনন্দ"},
    {"cat_en": "Sports & Fun", "cat_bn": "খেলাধুলা", "text_en": "Flying a Kite on a Rooftop", "text_bn": "ছাদে ঘুড়ি ওড়ানো (সাকরাইন)"},
    {"cat_en": "Campus Life", "cat_bn": "ক্যাম্পাস জীবন", "text_en": "Giving Proxy Attendance", "text_bn": "ক্লাসে বন্ধুর প্রক্সি দেওয়া"},
    {"cat_en": "Campus Life", "cat_bn": "ক্যাম্পাস জীবন", "text_en": "Panicking Before a Viva Exam", "text_bn": "ভাইভা পরীক্ষার আগে টেনশন"},
    {"cat_en": "Family Comedy", "cat_bn": "পারিবারিক মজা", "text_en": "Pretending to Study When Ammu Enters", "text_bn": "আম্মু ঢুকতেই পড়ার ভান করা"},
    {"cat_en": "Family Comedy", "cat_bn": "পারিবারিক মজা", "text_en": "Searching for Phone Charger at 1%", "text_bn": "১% চার্জে চার্জার খোঁজা"},
    {"cat_en": "Family Comedy", "cat_bn": "পারিবারিক মজা", "text_en": "Taking 100 Selfies on a Boat", "text_bn": "নৌকায় উঠে ১০০টা সেলফি তোলা"},
]


def _new_token() -> str:
    return secrets.token_hex(6)


class CharadesEngine(BaseGameEngine):
    game_id = "charades"
    meta = CATALOG_METADATA["charades"]

    def default_settings(self) -> dict[str, Any]:
        return {
            "round_seconds": 60,
            "turns_per_team": 2,
        }

    def validate_settings(self, settings: dict[str, Any], player_count: int) -> dict[str, Any]:
        base = {**self.default_settings(), **settings}
        return {
            "round_seconds": max(30, min(120, int(base.get("round_seconds", 60)))),
            "turns_per_team": max(1, min(5, int(base.get("turns_per_team", 2)))),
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

        teams = {
            "tiger": shuffled[0::2],
            "eagle": shuffled[1::2],
        }
        deck = list(CHARADES_DECK)
        RNG.shuffle(deck)

        total_turns = validated["turns_per_team"] * 2
        turn_schedule: list[dict[str, str]] = []
        t_idx = {"tiger": 0, "eagle": 0}
        for i in range(total_turns):
            team_key = "tiger" if i % 2 == 0 else "eagle"
            roster = teams[team_key]
            actor = roster[t_idx[team_key] % len(roster)]
            t_idx[team_key] += 1
            turn_schedule.append({"team": team_key, "actor_id": actor})

        state: dict[str, Any] = {
            "phase": "ACTOR_READY",
            "settings": validated,
            "teams": teams,
            "team_scores": {"tiger": 0, "eagle": 0},
            "actor_scores": {pid: 0 for pid in pids},
            "turn_schedule": turn_schedule,
            "turn_index": 0,
            "deck": deck,
            "deck_index": 0,
            "current_card": None,
            "turn_guessed": [],
            "passes_left": 3,
            "timer_token": _new_token(),
        }
        return EngineTransition(state=state, clear_timer=True)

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
        cur = state["turn_schedule"][state["turn_index"]]
        active_actor = cur["actor_id"]

        if action == "start_turn":
            if phase != "ACTOR_READY":
                raise GameError("WRONG_PHASE", "Turn already started.", "পালা শুরু হয়ে গেছে।")
            if actor_id != active_actor and not is_host:
                raise GameError("NOT_YOUR_TURN", "Only the actor or host can start the timer.", "শুধুমাত্র অভিনয়কারী বা হোস্ট শুরু করতে পারবেন।")
            state["phase"] = "ACTING"
            state["turn_guessed"] = []
            state["passes_left"] = 3
            state["current_card"] = self._draw_card(state)
            token = _new_token()
            state["timer_token"] = token
            return EngineTransition(
                state=state,
                next_timer=TimerSpec(
                    phase="ACTING",
                    seconds=float(state["settings"]["round_seconds"]),
                    timer_token=token,
                ),
            )

        if action == "mark_correct":
            if phase != "ACTING":
                raise GameError("WRONG_PHASE", "Acting timer is not active.", "অভিনয় এখন চলছে না।")
            if actor_id != active_actor and not is_host:
                raise GameError("NOT_YOUR_TURN", "Only the actor or host can score!", "শুধুমাত্র অভিনয়কারী বা হোস্ট স্কোর দিতে পারবেন!")
            team_key = cur["team"]
            state["team_scores"][team_key] += 1
            state["actor_scores"][active_actor] = state["actor_scores"].get(active_actor, 0) + 1
            if state["current_card"]:
                state["turn_guessed"].append(state["current_card"])
            state["current_card"] = self._draw_card(state)
            return EngineTransition(
                state=state,
                events=[
                    EngineEvent(
                        kind="charades_point",
                        text_en="Correct! +1 point! Next card up!",
                        text_bn="সঠিক উত্তর! +১ পয়েন্ট! পরের কার্ড এসেছে!",
                    )
                ],
            )

        if action == "pass_card":
            if phase != "ACTING":
                raise GameError("WRONG_PHASE", "Acting timer is not active.", "অভিনয় এখন চলছে না।")
            if actor_id != active_actor and not is_host:
                raise GameError("NOT_YOUR_TURN", "Only the actor or host can pass!", "শুধুমাত্র অভিনয়কারী বা হোস্ট পাস করতে পারবেন!")
            if state["passes_left"] <= 0:
                raise GameError("NO_PASSES_LEFT", "No passes left this turn!", "এই পালায় আর পাস বাকি নেই!")
            state["passes_left"] -= 1
            state["current_card"] = self._draw_card(state)
            return EngineTransition(state=state)

        if action in ("end_turn", "next_turn", "advance_phase"):
            if not is_host and actor_id != active_actor:
                raise GameError("HOST_ONLY", "Only the host or actor can advance.", "হোস্ট বা অভিনয়কারী এগোতে পারবেন।", 403)
            if phase == "ACTING":
                return self._finish_turn(state)
            if phase == "TURN_SUMMARY":
                state["turn_index"] += 1
                if state["turn_index"] >= len(state["turn_schedule"]):
                    state["phase"] = "FINISHED"
                    return EngineTransition(state=state, clear_timer=True, finished=True)
                state["phase"] = "ACTOR_READY"
                state["current_card"] = None
                return EngineTransition(state=state, clear_timer=True)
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
        if expected_phase == "ACTING":
            return self._finish_turn(state)
        return EngineTransition(state=state)

    def handle_player_leave(
        self, state: dict[str, Any], player_id: str, players: dict[str, RoomPlayer]
    ) -> EngineTransition:
        if state["phase"] == "FINISHED":
            return EngineTransition(state=state)
        cur = state["turn_schedule"][state["turn_index"]]
        if cur["actor_id"] == player_id and state["phase"] == "ACTING":
            return self._finish_turn(state)
        return EngineTransition(state=state)

    def serialize_public_state(
        self, state: dict[str, Any], players: dict[str, RoomPlayer]
    ) -> dict[str, Any]:
        cur = (
            state["turn_schedule"][state["turn_index"]]
            if state["turn_index"] < len(state["turn_schedule"])
            else state["turn_schedule"][-1]
        )
        return {
            "game_id": self.game_id,
            "phase": state["phase"],
            "turn_number": state["turn_index"] + 1,
            "total_turns": len(state["turn_schedule"]),
            "active_team": cur["team"],
            "active_actor_id": cur["actor_id"],
            "teams": state["teams"],
            "team_scores": state["team_scores"],
            "turn_guessed": state["turn_guessed"],
            "passes_left": state["passes_left"],
            "settings": state["settings"],
        }

    def serialize_private_state(self, state: dict[str, Any], player_id: str) -> dict[str, Any]:
        cur = (
            state["turn_schedule"][state["turn_index"]]
            if state["turn_index"] < len(state["turn_schedule"])
            else state["turn_schedule"][-1]
        )
        is_actor = cur["actor_id"] == player_id
        my_team = "tiger" if player_id in state["teams"]["tiger"] else "eagle"
        return {
            "my_team": my_team,
            "is_actor": is_actor,
            "secret_card": state["current_card"] if (is_actor and state["phase"] == "ACTING") else None,
        }

    def build_results(
        self, state: dict[str, Any], players: dict[str, RoomPlayer]
    ) -> MatchResultData:
        ts = state["team_scores"]
        if ts["tiger"] > ts["eagle"]:
            winner_team = "tiger"
            en = f"Team Tiger Wins Charades ({ts['tiger']} - {ts['eagle']})! 🐯"
            bn = f"টিম বাঘ অভিনয় খেলা জিতে নিয়েছে ({ts['tiger']} - {ts['eagle']})! 🐯"
        elif ts["eagle"] > ts["tiger"]:
            winner_team = "eagle"
            en = f"Team Eagle Wins Charades ({ts['eagle']} - {ts['tiger']})! 🦅"
            bn = f"টিম ঈগল অভিনয় খেলা জিতে নিয়েছে ({ts['eagle']} - {ts['tiger']})! 🦅"
        else:
            winner_team = "tie"
            en = f"It's an Epic Tie ({ts['tiger']} - {ts['eagle']})!"
            bn = f"দারুণ ড্র হয়েছে ({ts['tiger']} - {ts['eagle']})!"

        scores: list[dict[str, Any]] = []
        for p in sorted(players.values(), key=lambda x: x.joined_order):
            tkey = "tiger" if p.id in state["teams"]["tiger"] else "eagle"
            won = winner_team == "tie" or tkey == winner_team
            pts = (100 if won else 40) + state["actor_scores"].get(p.id, 0) * 15
            scores.append(
                {
                    "player_id": p.id,
                    "nickname": p.nickname,
                    "avatar_id": p.avatar_id,
                    "role": "Team Tiger 🐯" if tkey == "tiger" else "Team Eagle 🦅",
                    "is_winner": won,
                    "score": pts,
                    "round_points": pts,
                }
            )
        scores.sort(key=lambda x: (-x["score"], x["nickname"]))

        return MatchResultData(
            winner_summary_en=en,
            winner_summary_bn=bn,
            rounds_played=len(state["turn_schedule"]),
            player_scores=scores,
            result_payload={
                "team_scores": ts,
                "funny_message_en": "Oscar-worthy silent acting right in the living room!",
                "funny_message_bn": "ঘরের মধ্যেই অস্কার পাওয়ার মতো অভিনয় হলো!",
            },
        )

    def _draw_card(self, state: dict[str, Any]) -> dict[str, str]:
        deck = state["deck"]
        card = deck[state["deck_index"] % len(deck)]
        state["deck_index"] += 1
        return card

    def _finish_turn(self, state: dict[str, Any]) -> EngineTransition:
        state["phase"] = "TURN_SUMMARY"
        state["current_card"] = None
        return EngineTransition(
            state=state,
            events=[
                EngineEvent(
                    kind="turn_end",
                    text_en=f"Time's up! {len(state['turn_guessed'])} guessed!",
                    text_bn=f"সময় শেষ! {len(state['turn_guessed'])}টি সঠিক হয়েছে!",
                )
            ],
            clear_timer=True,
        )
