from __future__ import annotations

import re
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

BOMB_CATEGORIES: list[dict[str, str]] = [
    {"mode": "bangladesh", "en": "District of Bangladesh", "bn": "বাংলাদেশের একটি জেলার নাম"},
    {"mode": "bangladesh", "en": "Bangladeshi Food or Street Snack", "bn": "বাংলাদেশি খাবার বা স্ট্রিট ফুড"},
    {"mode": "bangladesh", "en": "Bangladeshi Cricketer", "bn": "বাংলাদেশি ক্রিকেটারের নাম"},
    {"mode": "bangladesh", "en": "River or Tourist Spot in Bangladesh", "bn": "বাংলাদেশের নদী বা ঘোরার জায়গা"},
    {"mode": "bangladesh", "en": "Bangla Movie or Natok", "bn": "বাংলা সিনেমা বা নাটকের নাম"},
    {"mode": "bangladesh", "en": "Bangladeshi Sweet / Pitha", "bn": "দেশি মিষ্টি বা পিঠার নাম"},
    {"mode": "bangladesh", "en": "Thing at a Bangladeshi Wedding", "bn": "বিয়েবাড়ির কোনো জিনিস"},
    {"mode": "bangladesh", "en": "Eid Day Thing or Tradition", "bn": "ঈদের দিনের কোনো জিনিস"},
    {"mode": "fun", "en": "Name of a Fruit", "bn": "একটি ফলের নাম"},
    {"mode": "fun", "en": "Name of an Animal", "bn": "একটি প্রাণীর নাম"},
    {"mode": "fun", "en": "Name of a Country", "bn": "একটি দেশের নাম"},
    {"mode": "fun", "en": "Name of a Color", "bn": "একটি রঙের নাম"},
    {"mode": "fun", "en": "Sport or Outdoor Game", "bn": "একটি খেলার নাম"},
    {"mode": "fun", "en": "Thing in a Kitchen", "bn": "রান্নাঘরের একটি জিনিস"},
    {"mode": "fun", "en": "App or Tech Brand", "bn": "কোনো অ্যাপ বা টেক ব্র্যান্ড"},
    {"mode": "fun", "en": "Vehicle / Transport", "bn": "একটি যানবাহনের নাম"},
    {"mode": "fun", "en": "Profession / Job", "bn": "একটি পেশার নাম"},
    {"mode": "fun", "en": "School or College Subject", "bn": "স্কুল বা কলেজের বিষয়"},
    {"mode": "fun", "en": "Clothing or Fashion Item", "bn": "পোশাক বা ফ্যাশনের জিনিস"},
    {"mode": "fun", "en": "Song or Singer", "bn": "একটি গান বা গায়কের নাম"},
]


def _norm(text: str) -> str:
    return re.sub(r"[\s\-_'\".,!?]+", "", clean_text(text).lower())


def _new_token() -> str:
    return secrets.token_hex(6)


class PassTheBombEngine(BaseGameEngine):
    """Hidden-fuse hot potato bomb game (বোমা পাস) supporting 2–25 players."""

    game_id = "pass_the_bomb"
    meta = CATALOG_METADATA["pass_the_bomb"]

    def default_settings(self) -> dict[str, Any]:
        return {
            "lives": 2,
            "category_mode": "all",
        }

    def validate_settings(self, settings: dict[str, Any], player_count: int) -> dict[str, Any]:
        base = {**self.default_settings(), **settings}
        mode = str(base.get("category_mode", "all"))
        if mode not in ("all", "bangladesh", "fun"):
            mode = "all"
        return {
            "lives": max(1, min(3, int(base.get("lives", 2)))),
            "category_mode": mode,
        }

    def initialize(
        self,
        players: list[RoomPlayer],
        settings: dict[str, Any],
        content: dict[str, Any],
    ) -> EngineTransition:
        validated = self.validate_settings(settings, len(players))
        mode = validated["category_mode"]
        pool = [c for c in BOMB_CATEGORIES if mode == "all" or c["mode"] == mode]
        if not pool:
            pool = list(BOMB_CATEGORIES)
        RNG.shuffle(pool)

        order = [p.id for p in players]
        RNG.shuffle(order)

        state: dict[str, Any] = {
            "phase": "TICKING",
            "settings": validated,
            "round_number": 0,
            "category_deck": pool,
            "current_category": None,
            "alive_order": order,
            "holder_index": 0,
            "lives": {pid: validated["lives"] for pid in order},
            "passes_made": {pid: 0 for pid in order},
            "used_answers": [],
            "round_answers": [],
            "eliminated_ids": [],
            "last_explosion": None,
            "winner_id": None,
            "timer_token": _new_token(),
        }
        return self._start_bomb_round(state)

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

        if action == "pass_bomb":
            if phase != "TICKING":
                raise GameError("BOMB_NOT_ACTIVE", "Wait for the next bomb round!", "পরের রাউন্ড শুরু হওয়া পর্যন্ত অপেক্ষা করুন!")
            holder_id = state["alive_order"][state["holder_index"]]
            if actor_id != holder_id and not is_host:
                raise GameError("NOT_BOMB_HOLDER", "You aren't holding the bomb right now!", "বোমা এখন আপনার হাতে নেই!")

            verbal = bool(data.get("verbal", False))
            answer = clean_text(str(data.get("answer", "")))[:40]
            if not verbal:
                norm = _norm(answer)
                if not norm:
                    raise GameError("EMPTY_ANSWER", "Type a quick answer or tap Verbal Pass!", "একটি উত্তর লিখুন অথবা মুখে বলে পাস করুন!")
                if norm in state["used_answers"]:
                    raise GameError(
                        "ALREADY_USED",
                        f"'{answer}' was already said! Think fast!",
                        f"'{answer}' আগেই বলা হয়েছে! দ্রুত আরেকটি ভাবো!",
                    )
                state["used_answers"].append(norm)

            nick = players[holder_id].nickname if holder_id in players else "Player"
            state["passes_made"][holder_id] = state["passes_made"].get(holder_id, 0) + 1
            state["round_answers"].append(
                {
                    "player_id": holder_id,
                    "nickname": nick,
                    "text": answer if answer else ("Spoke aloud 🗣️" if verbal else "Passed!"),
                }
            )
            # Hurl bomb to next alive player while keeping the EXACT SAME secret fuse ticking!
            state["holder_index"] = (state["holder_index"] + 1) % len(state["alive_order"])
            return EngineTransition(state=state)

        if action in ("next_round", "advance_phase"):
            if not is_host:
                raise GameError("HOST_ONLY", "Only the host can start the next fuse.", "শুধুমাত্র হোস্ট পরের রাউন্ড শুরু করতে পারবেন।", 403)
            if phase == "EXPLODED":
                return self._start_bomb_round(state)
            if phase == "TICKING":
                return self._explode_current(state, players)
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
        if expected_phase == "TICKING":
            return self._explode_current(state, players)
        if expected_phase == "EXPLODED":
            return self._start_bomb_round(state)
        return EngineTransition(state=state)

    def handle_player_leave(
        self, state: dict[str, Any], player_id: str, players: dict[str, RoomPlayer]
    ) -> EngineTransition:
        if state["phase"] == "FINISHED":
            return EngineTransition(state=state)
        if player_id in state["alive_order"]:
            idx = state["alive_order"].index(player_id)
            state["alive_order"].remove(player_id)
            state["lives"][player_id] = 0
            if player_id not in state["eliminated_ids"]:
                state["eliminated_ids"].append(player_id)
            if len(state["alive_order"]) <= 1:
                state["phase"] = "FINISHED"
                state["winner_id"] = state["alive_order"][0] if state["alive_order"] else None
                return EngineTransition(state=state, clear_timer=True, finished=True)
            if idx <= state["holder_index"]:
                state["holder_index"] = state["holder_index"] % len(state["alive_order"])
        return EngineTransition(state=state)

    def serialize_public_state(
        self, state: dict[str, Any], players: dict[str, RoomPlayer]
    ) -> dict[str, Any]:
        holder_id = state["alive_order"][state["holder_index"]] if state["alive_order"] else None
        return {
            "game_id": self.game_id,
            "phase": state["phase"],
            "round_number": state["round_number"],
            "current_category": state["current_category"],
            "alive_order": list(state["alive_order"]),
            "holder_id": holder_id,
            "lives": dict(state["lives"]),
            "eliminated_ids": list(state["eliminated_ids"]),
            "round_answers": state["round_answers"][-10:],
            "last_explosion": state["last_explosion"],
            "settings": state["settings"],
        }

    def serialize_private_state(self, state: dict[str, Any], player_id: str) -> dict[str, Any]:
        holder_id = state["alive_order"][state["holder_index"]] if state["alive_order"] else None
        return {
            "holding_bomb": holder_id == player_id and state["phase"] == "TICKING",
            "my_lives": state["lives"].get(player_id, 0),
        }

    def build_results(
        self, state: dict[str, Any], players: dict[str, RoomPlayer]
    ) -> MatchResultData:
        winner_id = state.get("winner_id")
        if not winner_id and state["alive_order"]:
            winner_id = state["alive_order"][0]
        w_name = players[winner_id].nickname if winner_id in players else "Champion"

        scores: list[dict[str, Any]] = []
        for p in sorted(players.values(), key=lambda x: x.joined_order):
            won = p.id == winner_id
            passes = state["passes_made"].get(p.id, 0)
            pts = (120 if won else 20) + passes * 15
            scores.append(
                {
                    "player_id": p.id,
                    "nickname": p.nickname,
                    "avatar_id": p.avatar_id,
                    "role": f"Survivor ({passes} passes)" if won else f"{passes} passes",
                    "is_winner": won,
                    "score": pts,
                    "round_points": pts,
                }
            )
        scores.sort(key=lambda x: (-x["score"], x["nickname"]))

        return MatchResultData(
            winner_summary_en=f"{w_name} Survived Pass the Bomb! 💣🏆",
            winner_summary_bn=f"বোমা পাস খেলায় {w_name} চ্যাম্পিয়ন! 💣🏆",
            rounds_played=max(1, state["round_number"]),
            player_scores=scores,
            result_payload={
                "funny_message_en": "Nerves of steel while the secret fuse burned down!",
                "funny_message_bn": "বোমা হাতে নিয়েও একদম ভয় পায়নি—দারুণ রিফ্লেক্স!",
            },
        )

    # ── Helpers ───────────────────────────────────────────────────────────

    def _start_bomb_round(self, state: dict[str, Any]) -> EngineTransition:
        state["round_number"] += 1
        deck = state["category_deck"]
        state["current_category"] = deck[(state["round_number"] - 1) % len(deck)]
        state["used_answers"] = []
        state["round_answers"] = []
        state["last_explosion"] = None
        state["phase"] = "TICKING"
        state["holder_index"] = RNG.randrange(len(state["alive_order"]))

        secret_fuse = round(RNG.uniform(10.0, 22.0), 1)
        token = _new_token()
        state["timer_token"] = token
        return EngineTransition(
            state=state,
            events=[
                EngineEvent(
                    kind="bomb_lit",
                    text_en=f"💣 Fuse lit! Category: {state['current_category']['en']}",
                    text_bn=f"💣 বোমা চালু! বিষয়: {state['current_category']['bn']}",
                )
            ],
            next_timer=TimerSpec(phase="TICKING", seconds=secret_fuse, timer_token=token),
        )

    def _explode_current(
        self, state: dict[str, Any], players: dict[str, RoomPlayer]
    ) -> EngineTransition:
        victim_id = state["alive_order"][state["holder_index"]]
        nick = players[victim_id].nickname if victim_id in players else "Player"
        state["lives"][victim_id] = max(0, state["lives"].get(victim_id, 1) - 1)
        eliminated = state["lives"][victim_id] <= 0

        if eliminated:
            state["alive_order"].remove(victim_id)
            state["eliminated_ids"].append(victim_id)
            ev = EngineEvent(
                kind="bomb_boom",
                text_en=f"💥 BOOM!! The bomb exploded on {nick}—KNOCKED OUT!",
                text_bn=f"💥 ধুম!! {nick}-এর হাতে বোমা ফেটেছে—আউট!",
            )
        else:
            ev = EngineEvent(
                kind="bomb_boom",
                text_en=f"💥 BOOM!! {nick} lost a life ({state['lives'][victim_id]} left)!",
                text_bn=f"💥 ধুম!! {nick} একটি লাইফ হারিয়েছে (বাকি {state['lives'][victim_id]})!",
            )

        state["last_explosion"] = {
            "victim_id": victim_id,
            "nickname": nick,
            "eliminated": eliminated,
            "lives_left": state["lives"][victim_id],
        }

        if len(state["alive_order"]) <= 1:
            state["phase"] = "FINISHED"
            state["winner_id"] = state["alive_order"][0] if state["alive_order"] else None
            return EngineTransition(state=state, events=[ev], clear_timer=True, finished=True)

        state["holder_index"] = state["holder_index"] % len(state["alive_order"])
        state["phase"] = "EXPLODED"
        token = _new_token()
        state["timer_token"] = token
        return EngineTransition(
            state=state,
            events=[ev],
            next_timer=TimerSpec(phase="EXPLODED", seconds=6.0, timer_token=token),
        )
