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

NHIE_PROMPTS: list[dict[str, str]] = [
    {"mode": "family_friendly", "text_en": "Never have I ever pretended to be asleep when guests arrived at home.", "text_bn": "বাসায় মেহমান এলে আমি কখনো ঘুমানোর ভান করিনি।"},
    {"mode": "family_friendly", "text_en": "Never have I ever gone to a wedding purely for the Kacchi Biryani.", "text_bn": "শুধু কাচ্চি বিরিয়ানি খাওয়ার জন্য আমি কখনো কোনো বিয়েতে যাইনি।"},
    {"mode": "family_friendly", "text_en": "Never have I ever broken something at home and blamed a sibling or cousin.", "text_bn": "বাসায় কিছু ভেঙে আমি কখনো ভাই-বোন বা কাজিনের ঘাড়ে দোষ চাপাইনি।"},
    {"mode": "family_friendly", "text_en": "Never have I ever secretly eaten someone else's snacks from the fridge.", "text_bn": "ফ্রিজ থেকে লুকিয়ে অন্যের খাবার আমি কখনো খাইনি।"},
    {"mode": "family_friendly", "text_en": "Never have I ever said 'I'm on the way!' while still in bed.", "text_bn": "বিছানায় শুয়ে থেকেই আমি কখনো বলিনি 'এই তো রাস্তায় আছি!'"},
    {"mode": "family_friendly", "text_en": "Never have I ever hidden my exam result or report card at home.", "text_bn": "আমি কখনো পরীক্ষার রেজাল্ট বা রিপোর্ট কার্ড বাসায় লুকিয়ে রাখিনি।"},
    {"mode": "eid_gathering", "text_en": "Never have I ever counted my Eid Salami more than three times in one day.", "text_bn": "একই দিনে তিনবারের বেশি আমি কখনো ঈদের সালামি গুনিনি।"},
    {"mode": "eid_gathering", "text_en": "Never have I ever worn an old Panjabi or outfit and called it new.", "text_bn": "পুরনো পাঞ্জাবি বা জামা পরে আমি কখনো নতুন বলে চালাইনি।"},
    {"mode": "eid_gathering", "text_en": "Never have I ever dodged giving Salami to younger cousins.", "text_bn": "ছোট কাজিনদের সালামি দেওয়া থেকে আমি কখনো পালিয়ে বাঁচিনি।"},
    {"mode": "cousins_night", "text_en": "Never have I ever stalked a relative's or crush's Facebook profile by accident and liked an old photo.", "text_bn": "কারো পুরনো ফেসবুক ছবি দেখতে গিয়ে ভুল করে কখনো লাইক দিয়ে ফেলিনি।"},
    {"mode": "cousins_night", "text_en": "Never have I ever stayed up until 4 AM scrolling Reels before an early morning.", "text_bn": "সকালে কাজ থাকা সত্ত্বেও আমি কখনো ভোর ৪টা পর্যন্ত রিলস দেখিনি।"},
    {"mode": "cousins_night", "text_en": "Never have I ever laughed out loud during a totally serious family lecture.", "text_bn": "বড়দের সিরিয়াস বকুনির মাঝে আমি কখনো হাসি আটকাতে পারিনি—এমন হয়নি।"},
    {"mode": "cousins_night", "text_en": "Never have I ever left a friend on 'Seen' for three days straight.", "text_bn": "মেসেজ 'Seen' করে আমি কখনো তিন দিন রিপ্লাই না দিয়ে থাকিনি।"},
    {"mode": "university_friends", "text_en": "Never have I ever given proxy attendance for a friend in class.", "text_bn": "ক্লাসে বন্ধুর জন্য আমি কখনো প্রক্সি অ্যাটেনডেন্স দিইনি।"},
    {"mode": "university_friends", "text_en": "Never have I ever started studying for a final exam at 11 PM the night before.", "text_bn": "পরীক্ষার আগের রাত ১১টায় আমি কখনো প্রথম বই খুলে বসিনি।"},
    {"mode": "university_friends", "text_en": "Never have I ever vanished to the washroom right when the restaurant bill arrived.", "text_bn": "রেস্টুরেন্টের বিল আসার সময় আমি কখনো চুপচাপ ওয়াশরুমে যাইনি।"},
    {"mode": "cousins_night", "text_en": "Never have I ever canceled a Cox's Bazar plan at the last minute.", "text_bn": "শেষ মুহূর্তে কক্সবাজার ট্রিপ প্ল্যান আমি কখনো ক্যানসেল করিনি।"},
    {"mode": "family_friendly", "text_en": "Never have I ever argued with a rickshaw puller over 10 taka.", "text_bn": "১০ টাকা ভাড়ার জন্য আমি কখনো রিকশাওয়ালার সাথে তর্ক করিনি।"},
    {"mode": "family_friendly", "text_en": "Never have I ever eaten a third plate at a Bangladeshi daawat.", "text_bn": "দাওয়াতে গিয়ে আমি কখনো তৃতীয় প্লেট খাবার নিইনি।"},
    {"mode": "cousins_night", "text_en": "Never have I ever blamed 'bad Wi-Fi' to skip an online class or call.", "text_bn": "ক্লাস বা কল ফাঁকি দিতে আমি কখনো 'ওয়াই-ফাই সমস্যা'র অজুহাত দিইনি।"},
]


def _new_token() -> str:
    return secrets.token_hex(6)


class NeverHaveIEverEngine(BaseGameEngine):
    game_id = "never_have_i_ever"
    meta = CATALOG_METADATA["never_have_i_ever"]

    def default_settings(self) -> dict[str, Any]:
        return {
            "total_rounds": 8,
            "vote_seconds": 20,
            "cultural_mode": "all",
        }

    def validate_settings(self, settings: dict[str, Any], player_count: int) -> dict[str, Any]:
        base = {**self.default_settings(), **settings}
        return {
            "total_rounds": max(3, min(15, int(base.get("total_rounds", 8)))),
            "vote_seconds": max(10, min(60, int(base.get("vote_seconds", 20)))),
            "cultural_mode": str(base.get("cultural_mode", "all")),
        }

    def initialize(
        self,
        players: list[RoomPlayer],
        settings: dict[str, Any],
        content: dict[str, Any],
    ) -> EngineTransition:
        validated = self.validate_settings(settings, len(players))
        mode = validated["cultural_mode"]
        pool = [p for p in NHIE_PROMPTS if mode == "all" or p["mode"] == mode]
        if len(pool) < 5:
            pool = list(NHIE_PROMPTS)
        RNG.shuffle(pool)

        pids = [p.id for p in players]
        state: dict[str, Any] = {
            "phase": "CONFESS_PROMPT",
            "settings": validated,
            "round_number": 0,
            "total_rounds": validated["total_rounds"],
            "deck": pool,
            "player_ids": pids,
            "current_prompt": None,
            "choices": {},  # pid -> "have" | "never"
            "have_counts": {pid: 0 for pid in pids},
            "last_reveal": None,
            "timer_token": _new_token(),
        }
        return self._next_prompt(state)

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

        if action == "cast_choice":
            if phase != "CONFESS_PROMPT":
                raise GameError("WRONG_PHASE", "Voting is closed for this statement.", "এই বিবৃতির উত্তর জমা নেওয়া শেষ।")
            if actor_id in state["choices"]:
                raise GameError("ALREADY_VOTED", "You already answered!", "আপনি ইতোমধ্যেই উত্তর দিয়েছেন!")
            choice = str(data.get("choice", "")).lower()
            if choice not in ("have", "never"):
                raise GameError("INVALID_CHOICE", "Choose 'I Have' or 'Never'.", "'করেছি' অথবা 'কখনো না' বেছে নিন।")
            state["choices"][actor_id] = choice
            eligible = [
                pid for pid in state["player_ids"]
                if pid in players and players[pid].connection_status != "disconnected"
            ]
            if eligible and all(pid in state["choices"] for pid in eligible):
                return self._reveal(state, players)
            return EngineTransition(state=state)

        if action in ("end_voting", "next_round", "advance_phase"):
            if not is_host:
                raise GameError("HOST_ONLY", "Only host can advance.", "শুধুমাত্র হোস্ট এগোতে পারবেন।", 403)
            if phase == "CONFESS_PROMPT":
                return self._reveal(state, players)
            if phase == "CONFESS_REVEAL":
                if state["round_number"] >= state["total_rounds"]:
                    state["phase"] = "FINISHED"
                    return EngineTransition(state=state, clear_timer=True, finished=True)
                return self._next_prompt(state)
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
        if expected_phase == "CONFESS_PROMPT":
            return self._reveal(state, players)
        if expected_phase == "CONFESS_REVEAL":
            if state["round_number"] >= state["total_rounds"]:
                state["phase"] = "FINISHED"
                return EngineTransition(state=state, clear_timer=True, finished=True)
            return self._next_prompt(state)
        return EngineTransition(state=state)

    def handle_player_leave(
        self, state: dict[str, Any], player_id: str, players: dict[str, RoomPlayer]
    ) -> EngineTransition:
        if state["phase"] == "FINISHED":
            return EngineTransition(state=state)
        if player_id in state["player_ids"]:
            state["player_ids"].remove(player_id)
        if len(state["player_ids"]) < 2:
            state["phase"] = "FINISHED"
            return EngineTransition(state=state, clear_timer=True, finished=True)
        return EngineTransition(state=state)

    def serialize_public_state(
        self, state: dict[str, Any], players: dict[str, RoomPlayer]
    ) -> dict[str, Any]:
        return {
            "game_id": self.game_id,
            "phase": state["phase"],
            "round_number": state["round_number"],
            "total_rounds": state["total_rounds"],
            "current_prompt": state["current_prompt"],
            "answered_ids": list(state["choices"].keys()),
            "player_count": len(state["player_ids"]),
            "last_reveal": state["last_reveal"] if state["phase"] in ("CONFESS_REVEAL", "FINISHED") else None,
            "have_counts": dict(state["have_counts"]),
            "settings": state["settings"],
        }

    def serialize_private_state(self, state: dict[str, Any], player_id: str) -> dict[str, Any]:
        return {
            "my_choice": state["choices"].get(player_id),
            "my_have_count": state["have_counts"].get(player_id, 0),
        }

    def build_results(
        self, state: dict[str, Any], players: dict[str, RoomPlayer]
    ) -> MatchResultData:
        counts = state["have_counts"]
        max_have = max(counts.values(), default=0)
        min_have = min(counts.values(), default=0)
        wild_names: list[str] = []
        saint_names: list[str] = []
        scores: list[dict[str, Any]] = []

        for p in sorted(players.values(), key=lambda x: x.joined_order):
            hc = counts.get(p.id, 0)
            is_wild = hc == max_have and max_have > 0
            is_saint = hc == min_have
            if is_wild:
                wild_names.append(p.nickname)
            if is_saint:
                saint_names.append(p.nickname)
            pts = hc * 20 + 50
            scores.append(
                {
                    "player_id": p.id,
                    "nickname": p.nickname,
                    "avatar_id": p.avatar_id,
                    "role": "Wild Storyteller 🔥" if is_wild else ("Innocent Saint 😇" if is_saint else f"{hc} confessions"),
                    "is_winner": is_wild,
                    "score": pts,
                    "round_points": pts,
                }
            )
        scores.sort(key=lambda x: (-x["score"], x["nickname"]))
        wild_label = ", ".join(wild_names) if wild_names else "Everyone"
        saint_label = ", ".join(saint_names) if saint_names else "Nobody"

        return MatchResultData(
            winner_summary_en=f"Wildest Stories: {wild_label} · Most Innocent: {saint_label}!",
            winner_summary_bn=f"সবচেয়ে দুষ্টু গল্প: {wild_label} · সবচেয়ে ভদ্র: {saint_label}!",
            rounds_played=state["round_number"],
            player_scores=scores,
            result_payload={
                "funny_message_en": "Secrets are officially out—story time starts now!",
                "funny_message_bn": "সব গোপন কথা ফাঁস হয়ে গেছে—এখন বিস্তারিত গল্প শোনো!",
            },
        )

    def _next_prompt(self, state: dict[str, Any]) -> EngineTransition:
        prompt = state["deck"][state["round_number"] % len(state["deck"])]
        state["round_number"] += 1
        state["current_prompt"] = prompt
        state["choices"] = {}
        state["last_reveal"] = None
        state["phase"] = "CONFESS_PROMPT"
        token = _new_token()
        state["timer_token"] = token
        return EngineTransition(
            state=state,
            next_timer=TimerSpec(
                phase="CONFESS_PROMPT",
                seconds=float(state["settings"]["vote_seconds"]),
                timer_token=token,
            ),
        )

    def _reveal(
        self, state: dict[str, Any], players: dict[str, RoomPlayer]
    ) -> EngineTransition:
        have_players = []
        never_players = []
        for pid, choice in state["choices"].items():
            p = players.get(pid)
            entry = {
                "player_id": pid,
                "nickname": p.nickname if p else "Player",
                "avatar_id": p.avatar_id if p else "mango",
            }
            if choice == "have":
                state["have_counts"][pid] = state["have_counts"].get(pid, 0) + 1
                have_players.append(entry)
            else:
                never_players.append(entry)

        total = len(have_players) + len(never_players)
        have_pct = round((len(have_players) / total) * 100) if total else 0
        state["last_reveal"] = {
            "have_players": have_players,
            "never_players": never_players,
            "have_pct": have_pct,
            "never_pct": 100 - have_pct if total else 0,
        }
        state["phase"] = "CONFESS_REVEAL"
        token = _new_token()
        state["timer_token"] = token
        return EngineTransition(
            state=state,
            events=[
                EngineEvent(
                    kind="confess_reveal",
                    text_en=f"{len(have_players)} confessed 'I Have!'",
                    text_bn=f"{len(have_players)} জন স্বীকার করেছে 'করেছি!'",
                )
            ],
            next_timer=TimerSpec(phase="CONFESS_REVEAL", seconds=10.0, timer_token=token),
        )
