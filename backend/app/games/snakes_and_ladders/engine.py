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

LADDERS: dict[int, int] = {
    4: 25,
    13: 46,
    20: 38,
    33: 49,
    42: 63,
    50: 69,
    62: 81,
    74: 92,
}

SNAKES: dict[int, int] = {
    27: 5,
    40: 3,
    43: 18,
    54: 31,
    66: 45,
    76: 58,
    89: 53,
    99: 41,
}


def _new_token() -> str:
    return secrets.token_hex(6)


class SnakesAndLaddersEngine(BaseGameEngine):
    """Classic 1–100 Bangladeshi Shap-Ludu (সাপ-লুডু) supporting 2–25 players."""

    game_id = "snakes_and_ladders"
    meta = CATALOG_METADATA["snakes_and_ladders"]

    def default_settings(self) -> dict[str, Any]:
        return {
            "turn_seconds": 20,
        }

    def validate_settings(self, settings: dict[str, Any], player_count: int) -> dict[str, Any]:
        base = {**self.default_settings(), **settings}
        return {
            "turn_seconds": max(10, min(45, int(base.get("turn_seconds", 20)))),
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

        state: dict[str, Any] = {
            "phase": "PLAYING",
            "settings": validated,
            "turn_order": order,
            "turn_index": 0,
            "positions": {pid: 0 for pid in order},
            "last_dice": None,
            "last_move": None,  # {player_id, dice, from, to, event: ladder|snake|bounce|normal}
            "consecutive_sixes": 0,
            "turns_played": 0,
            "winner_id": None,
            "last_action_en": "Race to tile 100! Roll the dice to climb ladders and dodge snakes!",
            "last_action_bn": "১০০ ঘরে পৌঁছানোর দৌড়! মই বেয়ে ওঠো আর সাপের কামড় এড়িয়ে চলো!",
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
            raise GameError("GAME_OVER", "This match has already ended.", "খেলা শেষ হয়ে গেছে।")

        current_id = state["turn_order"][state["turn_index"]]
        if actor_id != current_id and not is_host:
            raise GameError("NOT_YOUR_TURN", "Wait for your turn to roll!", "আপনার পালার অপেক্ষা করুন!")

        if action == "roll_dice":
            return self._do_roll(state, current_id, players)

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
        cur = state["turn_order"][state["turn_index"]]
        return self._do_roll(state, cur, players)

    def handle_player_leave(
        self, state: dict[str, Any], player_id: str, players: dict[str, RoomPlayer]
    ) -> EngineTransition:
        if state["phase"] == "FINISHED":
            return EngineTransition(state=state)
        if player_id in state["turn_order"]:
            idx = state["turn_order"].index(player_id)
            state["turn_order"].remove(player_id)
            if len(state["turn_order"]) < 2:
                state["phase"] = "FINISHED"
                state["winner_id"] = state["turn_order"][0] if state["turn_order"] else None
                return EngineTransition(state=state, clear_timer=True, finished=True)
            if idx <= state["turn_index"]:
                state["turn_index"] = state["turn_index"] % len(state["turn_order"])
                state["consecutive_sixes"] = 0
        return self._turn_transition(state)

    def serialize_public_state(
        self, state: dict[str, Any], players: dict[str, RoomPlayer]
    ) -> dict[str, Any]:
        return {
            "game_id": self.game_id,
            "phase": state["phase"],
            "turn_order": list(state["turn_order"]),
            "current_turn_player_id": state["turn_order"][state["turn_index"]] if state["turn_order"] else None,
            "positions": dict(state["positions"]),
            "ladders": LADDERS,
            "snakes": SNAKES,
            "last_dice": state["last_dice"],
            "last_move": state["last_move"],
            "last_action_en": state["last_action_en"],
            "last_action_bn": state["last_action_bn"],
            "settings": state["settings"],
        }

    def serialize_private_state(self, state: dict[str, Any], player_id: str) -> dict[str, Any]:
        cur = state["turn_order"][state["turn_index"]] if state["turn_order"] else None
        return {
            "is_my_turn": cur == player_id and state["phase"] == "PLAYING",
            "my_position": state["positions"].get(player_id, 0),
        }

    def build_results(
        self, state: dict[str, Any], players: dict[str, RoomPlayer]
    ) -> MatchResultData:
        winner_id = state.get("winner_id")
        if winner_id is None and state["positions"]:
            winner_id = max(state["positions"].keys(), key=lambda pid: state["positions"][pid])
        w_name = players[winner_id].nickname if winner_id in players else "Champion"

        scores: list[dict[str, Any]] = []
        for p in sorted(players.values(), key=lambda x: x.joined_order):
            pos = int(state["positions"].get(p.id, 0))
            won = p.id == winner_id
            pts = 150 if won else max(10, pos)
            scores.append(
                {
                    "player_id": p.id,
                    "nickname": p.nickname,
                    "avatar_id": p.avatar_id,
                    "role": "Tile 100 🏆" if won else f"Tile {pos}",
                    "is_winner": won,
                    "score": pts,
                    "round_points": pts,
                }
            )
        scores.sort(key=lambda x: (-x["score"], x["nickname"]))

        return MatchResultData(
            winner_summary_en=f"{w_name} Reached Tile 100 and Won Snakes & Ladders! 🐍🪜",
            winner_summary_bn=f"{w_name} ১০০ ঘরে পৌঁছে সাপ-লুডু চ্যাম্পিয়ন! 🐍🪜",
            rounds_played=max(1, state["turns_played"]),
            player_scores=scores,
            result_payload={
                "funny_message_en": "Escaped tile 99's giant snake like a legend!",
                "funny_message_bn": "৯৯ ঘরের বড় সাপের মুখ থেকে বেঁচে দারুণ জয়!",
            },
        )

    # ── Helpers ───────────────────────────────────────────────────────────

    def _do_roll(
        self, state: dict[str, Any], pid: str, players: dict[str, RoomPlayer]
    ) -> EngineTransition:
        dice = RNG.randint(1, 6)
        state["last_dice"] = dice
        state["turns_played"] += 1
        nick = players[pid].nickname if pid in players else "Player"
        old_pos = int(state["positions"].get(pid, 0))
        target = old_pos + dice
        events: list[EngineEvent] = []

        if target > 100:
            new_pos = old_pos
            move_kind = "bounce"
            state["last_action_en"] = f"{nick} rolled {dice}—needs exact {100 - old_pos} to finish!"
            state["last_action_bn"] = f"{nick} তুলেছে {dice}—জিততে ঠিক {100 - old_pos} লাগবে!"
        else:
            new_pos = target
            move_kind = "normal"
            if new_pos in LADDERS:
                dest = LADDERS[new_pos]
                move_kind = "ladder"
                state["last_action_en"] = f"🪜 Lucky Ladder! {nick} climbed from {new_pos} → {dest}!"
                state["last_action_bn"] = f"🪜 বাহ! {nick} মই বেয়ে {new_pos} থেকে সোজা {dest}-এ!"
                events.append(EngineEvent(kind="ladder", text_en=state["last_action_en"], text_bn=state["last_action_bn"]))
                new_pos = dest
            elif new_pos in SNAKES:
                dest = SNAKES[new_pos]
                move_kind = "snake"
                state["last_action_en"] = f"🐍 Ouch! Snake bit {nick} from {new_pos} → {dest}!"
                state["last_action_bn"] = f"🐍 উফ! {nick}-কে সাপে কামড়েছে—{new_pos} থেকে {dest}-এ!"
                events.append(EngineEvent(kind="snake", text_en=state["last_action_en"], text_bn=state["last_action_bn"]))
                new_pos = dest
            else:
                state["last_action_en"] = f"{nick} rolled {dice} and moved to tile {new_pos}."
                state["last_action_bn"] = f"{nick} {dice} তুলে {new_pos} নম্বর ঘরে গেছে।"

        state["positions"][pid] = new_pos
        state["last_move"] = {
            "player_id": pid,
            "dice": dice,
            "from": old_pos,
            "to": new_pos,
            "kind": move_kind,
        }

        if new_pos == 100:
            state["phase"] = "FINISHED"
            state["winner_id"] = pid
            return EngineTransition(state=state, events=events, clear_timer=True, finished=True)

        if dice == 6 and state["consecutive_sixes"] < 2:
            state["consecutive_sixes"] += 1
            state["last_action_en"] += " Bonus roll! 🎲"
            state["last_action_bn"] += " বোনাস চাল! 🎲"
        else:
            state["consecutive_sixes"] = 0
            state["turn_index"] = (state["turn_index"] + 1) % len(state["turn_order"])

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
