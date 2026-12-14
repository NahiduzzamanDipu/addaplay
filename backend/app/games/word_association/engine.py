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

STARTER_WORDS = [
    ("Biryani", "বিরিয়ানি"),
    ("Cricket", "ক্রিকেট"),
    ("Rickshaw", "রিকশা"),
    ("Monsoon", "বর্ষাকাল"),
    ("Eid", "ঈদ"),
    ("Tea", "চা"),
    ("Cox's Bazar", "কক্সবাজার"),
    ("Wedding", "বিয়েবাড়ি"),
    ("School", "স্কুল"),
    ("Mango", "আম"),
    ("Guitar", "গিটার"),
    ("Dhaka", "ঢাকা"),
]


def _norm(text: str) -> str:
    return re.sub(r"[\s\-_'\".,!?]+", "", clean_text(text).lower())


def _new_token() -> str:
    return secrets.token_hex(6)


class WordAssociationEngine(BaseGameEngine):
    game_id = "word_association"
    meta = CATALOG_METADATA["word_association"]

    def default_settings(self) -> dict[str, Any]:
        return {
            "turn_seconds": 12,
            "lives": 2,
        }

    def validate_settings(self, settings: dict[str, Any], player_count: int) -> dict[str, Any]:
        base = {**self.default_settings(), **settings}
        return {
            "turn_seconds": max(6, min(30, int(base.get("turn_seconds", 12)))),
            "lives": max(1, min(3, int(base.get("lives", 2)))),
        }

    def initialize(
        self,
        players: list[RoomPlayer],
        settings: dict[str, Any],
        content: dict[str, Any],
    ) -> EngineTransition:
        validated = self.validate_settings(settings, len(players))
        order = [p.id for p in players]
        RNG.shuffle(order)
        st_en, st_bn = RNG.choice(STARTER_WORDS)

        state: dict[str, Any] = {
            "phase": "PLAYING",
            "settings": validated,
            "alive_order": order,
            "turn_index": 0,
            "lives": {pid: validated["lives"] for pid in order},
            "words_submitted": {pid: 0 for pid in order},
            "starter": {"word_en": st_en, "word_bn": st_bn},
            "current_word": f"{st_en} / {st_bn}",
            "used_normalized": [_norm(st_en), _norm(st_bn)],
            "chain": [
                {
                    "player_id": "system",
                    "nickname": "AddaPlay",
                    "word": f"{st_en} ({st_bn})",
                }
            ],
            "eliminated_ids": [],
            "winner_id": None,
            "timer_token": _new_token(),
        }
        return self._turn_transition(state)

    def handle_action(
        self,
        state: dict[str, Any],
        actor_id: str,
        action: str,
        data: dict[str, Any],
        is_host: bool,
        players: dict[str, RoomPlayer],
    ) -> EngineTransition:
        if state["phase"] != "PLAYING":
            raise GameError("GAME_OVER", "Match already finished.", "খেলা শেষ হয়ে গেছে।")

        current_id = state["alive_order"][state["turn_index"]]
        if actor_id != current_id and not (is_host and action == "skip_turn"):
            raise GameError("NOT_YOUR_TURN", "Wait for your turn!", "আপনার পালার অপেক্ষা করুন!")

        if action == "submit_word":
            word = clean_text(str(data.get("word", "")))[:36]
            norm = _norm(word)
            if len(norm) < 1:
                raise GameError("EMPTY_WORD", "Type a related word fast!", "দ্রুত একটি সম্পর্কিত শব্দ লিখুন!")
            if norm in state["used_normalized"]:
                raise GameError("WORD_ALREADY_USED", f"'{word}' was already used! Think of another!", f"'{word}' আগেই বলা হয়েছে! নতুন শব্দ ভাবো!")

            state["used_normalized"].append(norm)
            state["current_word"] = word
            state["words_submitted"][actor_id] = state["words_submitted"].get(actor_id, 0) + 1
            nick = players[actor_id].nickname if actor_id in players else "Player"
            state["chain"].append({"player_id": actor_id, "nickname": nick, "word": word})
            state["turn_index"] = (state["turn_index"] + 1) % len(state["alive_order"])
            return self._turn_transition(state)

        if action in ("pass_turn", "skip_turn"):
            return self._penalize_current(state, players, reason="passed")

        raise GameError("UNKNOWN_ACTION", f"Unsupported action '{action}'.", f"অজানা অ্যাকশন '{action}'।")

    def handle_timeout(
        self,
        state: dict[str, Any],
        expected_phase: str,
        timer_token: str,
        players: dict[str, RoomPlayer],
    ) -> EngineTransition:
        if state["phase"] != "PLAYING" or state.get("timer_token") != timer_token:
            return EngineTransition(state=state)
        return self._penalize_current(state, players, reason="timeout")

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
            if idx <= state["turn_index"]:
                state["turn_index"] = state["turn_index"] % len(state["alive_order"])
        return self._turn_transition(state)

    def serialize_public_state(
        self, state: dict[str, Any], players: dict[str, RoomPlayer]
    ) -> dict[str, Any]:
        return {
            "game_id": self.game_id,
            "phase": state["phase"],
            "alive_order": list(state["alive_order"]),
            "current_turn_player_id": state["alive_order"][state["turn_index"]] if state["alive_order"] else None,
            "lives": dict(state["lives"]),
            "current_word": state["current_word"],
            "chain": state["chain"][-12:],
            "chain_length": len(state["chain"]),
            "eliminated_ids": list(state["eliminated_ids"]),
            "settings": state["settings"],
        }

    def serialize_private_state(self, state: dict[str, Any], player_id: str) -> dict[str, Any]:
        cur = state["alive_order"][state["turn_index"]] if state["alive_order"] else None
        return {
            "is_my_turn": cur == player_id,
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
            words = state["words_submitted"].get(p.id, 0)
            pts = (100 if won else 20) + words * 15
            scores.append(
                {
                    "player_id": p.id,
                    "nickname": p.nickname,
                    "avatar_id": p.avatar_id,
                    "role": f"{words} words",
                    "is_winner": won,
                    "score": pts,
                    "round_points": pts,
                }
            )
        scores.sort(key=lambda x: (-x["score"], x["nickname"]))

        return MatchResultData(
            winner_summary_en=f"{w_name} survived a {len(state['chain'])}-word blitz!",
            winner_summary_bn=f"{len(state['chain'])} শব্দের ঝড়ে {w_name} চ্যাম্পিয়ন!",
            rounds_played=len(state["chain"]),
            player_scores=scores,
            result_payload={
                "funny_message_en": "Fastest brain in the room—zero hesitation!",
                "funny_message_bn": "ঘরের সবচেয়ে দ্রুত মস্তিষ্ক—একদম থামেইনি!",
            },
        )

    def _penalize_current(
        self, state: dict[str, Any], players: dict[str, RoomPlayer], reason: str
    ) -> EngineTransition:
        cur = state["alive_order"][state["turn_index"]]
        nick = players[cur].nickname if cur in players else "Player"
        state["lives"][cur] = max(0, state["lives"].get(cur, 1) - 1)
        events: list[EngineEvent] = []

        if state["lives"][cur] <= 0:
            state["alive_order"].remove(cur)
            state["eliminated_ids"].append(cur)
            events.append(
                EngineEvent(
                    kind="elimination",
                    text_en=f"BOOM! {nick} froze and is knocked out!",
                    text_bn=f"বুম! সময় শেষ—{nick} আউট হয়ে গেছে!",
                )
            )
            if len(state["alive_order"]) <= 1:
                state["phase"] = "FINISHED"
                state["winner_id"] = state["alive_order"][0] if state["alive_order"] else None
                return EngineTransition(state=state, events=events, clear_timer=True, finished=True)
            state["turn_index"] = state["turn_index"] % len(state["alive_order"])
        else:
            events.append(
                EngineEvent(
                    kind="life_lost",
                    text_en=f"{nick} lost a life! ({state['lives'][cur]} left)",
                    text_bn=f"{nick} একটি লাইফ হারিয়েছে! (বাকি {state['lives'][cur]})",
                )
            )
            state["turn_index"] = (state["turn_index"] + 1) % len(state["alive_order"])

        # Refresh starter word cleanly after a miss so chain never gets stuck
        st_en, st_bn = RNG.choice(STARTER_WORDS)
        state["current_word"] = f"{st_en} / {st_bn}"
        tr = self._turn_transition(state)
        tr.events = events
        return tr

    def _turn_transition(self, state: dict[str, Any]) -> EngineTransition:
        token = _new_token()
        state["timer_token"] = token
        return EngineTransition(
            state=state,
            next_timer=TimerSpec(
                phase="PLAYING",
                seconds=float(state["settings"]["turn_seconds"]),
                timer_token=token,
            ),
        )
