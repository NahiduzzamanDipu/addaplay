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

HOUSE_ORDER = ("red", "green", "yellow", "blue")
START_OFFSET = {"red": 0, "green": 13, "yellow": 26, "blue": 39}
SAFE_GLOBAL_SQUARES = frozenset({0, 8, 13, 21, 26, 34, 39, 47})
SAFE_START_SQUARES = frozenset(START_OFFSET.values())
HOUSE_LABELS = {
    "red": ("Red House", "লাল দল"),
    "green": ("Green House", "সবুজ দল"),
    "yellow": ("Yellow House", "হলুদ দল"),
    "blue": ("Blue House", "নীল দল"),
}
FINISH_PROGRESS = 56


def _new_token() -> str:
    return secrets.token_hex(6)


def _global_square(color: str, progress: int) -> int | None:
    if 0 <= progress <= 50:
        return (START_OFFSET[color] + progress) % 52
    return None


def _movable_tokens(tokens: list[int], dice: int) -> list[int]:
    movable: list[int] = []
    for idx, prog in enumerate(tokens):
        if prog == -1 and dice == 6:
            movable.append(idx)
        elif 0 <= prog < FINISH_PROGRESS and prog + dice <= FINISH_PROGRESS:
            movable.append(idx)
    return movable


class LudoEngine(BaseGameEngine):
    game_id = "ludo"
    meta = CATALOG_METADATA["ludo"]

    def default_settings(self) -> dict[str, Any]:
        return {
            "game_mode": "classic",
            "tokens_to_win": 4,
            "turn_seconds": 30,
            "extra_turn_on_six": True,
            "extra_turn_on_capture": True,
            "extra_turn_on_home": True,
            "three_sixes_penalty": True,
            "safe_zone_mode": "classic",
            "animation_speed": "normal",
        }

    def validate_settings(self, settings: dict[str, Any], player_count: int) -> dict[str, Any]:
        base = {**self.default_settings(), **settings}
        try:
            tokens_to_win = int(base.get("tokens_to_win", 4))
        except (TypeError, ValueError):
            tokens_to_win = 4
        if tokens_to_win not in (2, 4):
            tokens_to_win = 4
        try:
            turn_seconds = int(base.get("turn_seconds", 30))
        except (TypeError, ValueError):
            turn_seconds = 30
        if turn_seconds != 0:
            turn_seconds = max(15, min(60, turn_seconds))
        requested_mode = str(base.get("game_mode", "classic"))
        game_mode = "party" if player_count > 4 else (
            "team" if requested_mode == "team" and player_count == 4 else "classic"
        )
        safe_zone_mode = str(base.get("safe_zone_mode", "classic"))
        if safe_zone_mode not in ("classic", "starts_only"):
            safe_zone_mode = "classic"
        animation_speed = str(base.get("animation_speed", "normal"))
        if animation_speed not in ("fast", "normal", "relaxed"):
            animation_speed = "normal"
        return {
            "game_mode": game_mode,
            "tokens_to_win": tokens_to_win,
            "turn_seconds": turn_seconds,
            "extra_turn_on_six": bool(base.get("extra_turn_on_six", True)),
            "extra_turn_on_capture": bool(base.get("extra_turn_on_capture", True)),
            "extra_turn_on_home": bool(base.get("extra_turn_on_home", True)),
            "three_sixes_penalty": bool(base.get("three_sixes_penalty", True)),
            "safe_zone_mode": safe_zone_mode,
            "animation_speed": animation_speed,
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

        if len(shuffled) == 2:
            active_houses = ["red", "yellow"]
        elif len(shuffled) == 3:
            active_houses = ["red", "green", "yellow"]
        elif validated["game_mode"] == "team":
            # Four players form two shared-token teams: Red and Blue.
            active_houses = ["red", "blue"]
        else:
            active_houses = list(HOUSE_ORDER)

        houses: dict[str, list[str]] = {c: [] for c in active_houses}
        player_house: dict[str, str] = {}
        for idx, pid in enumerate(shuffled):
            color = active_houses[idx // 2] if validated["game_mode"] == "team" else active_houses[idx % len(active_houses)]
            houses[color].append(pid)
            player_house[pid] = color

        tokens: dict[str, list[int]] = {c: [-1, -1, -1, -1] for c in active_houses}
        member_cursor: dict[str, int] = {c: 0 for c in active_houses}
        house_scores: dict[str, int] = {c: 0 for c in active_houses}
        captures_by_player: dict[str, int] = {pid: 0 for pid in pids}

        first_house = active_houses[0]
        first_player = houses[first_house][0]

        state: dict[str, Any] = {
            "phase": "PLAYING",
            "step": "ROLL",  # ROLL | MOVE
            "settings": validated,
            "is_team_mode": validated["game_mode"] in ("team", "party"),
            "active_houses": active_houses,
            "houses": houses,
            "player_house": player_house,
            "member_cursor": member_cursor,
            "turn_house_index": 0,
            "current_house": first_house,
            "current_player_id": first_player,
            "tokens": tokens,
            "safe_global_squares": sorted(
                SAFE_GLOBAL_SQUARES
                if validated["safe_zone_mode"] == "classic"
                else SAFE_START_SQUARES
            ),
            "recent_action_ids": [],
            "last_dice": None,
            "movable_indices": [],
            "consecutive_sixes": 0,
            "turns_played": 0,
            "house_scores": house_scores,
            "captures_by_player": captures_by_player,
            "winner_house": None,
            "last_action_en": "Ludo board ready! Roll a 6 to launch your first token!",
            "last_action_bn": "লুডু বোর্ড তৈরি! ছক্কা মেরে প্রথম গুটি ঘর থেকে বের করো!",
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
            raise GameError("GAME_OVER", "This Ludo match has already finished.", "লুডু খেলা শেষ হয়ে গেছে।")

        cur_pid = state["current_player_id"]
        if actor_id != cur_pid:
            raise GameError("NOT_YOUR_TURN", "Wait for your turn to roll!", "আপনার পালার অপেক্ষা করুন!")

        request_id = str(data.get("_request_id", "")).strip()[:100]
        if request_id and any(
            entry.get("player_id") == actor_id and entry.get("request_id") == request_id
            for entry in state.get("recent_action_ids", [])
        ):
            return EngineTransition(state=state)

        acting_id = cur_pid
        house = state["current_house"]
        nick = players[acting_id].nickname if acting_id in players else "Player"

        if action == "roll_dice":
            if state["step"] != "ROLL":
                raise GameError("MUST_MOVE", "Choose a token to move first!", "আগে একটি গুটি চালান!")
            transition = self._do_roll(state, acting_id, house, nick, players)
            self._remember_action_id(state, actor_id, request_id)
            return transition

        if action == "move_token":
            if state["step"] != "MOVE":
                raise GameError("MUST_ROLL", "Roll the dice first!", "আগে ছক্কা চালুন!")
            raw_token_index = data.get("token_index", -1)
            try:
                token_index = int(raw_token_index)
            except (TypeError, ValueError):
                token_index = -1
            if isinstance(raw_token_index, bool):
                token_index = -1
            if token_index not in state["movable_indices"]:
                raise GameError("INVALID_TOKEN", "Select one of the highlighted movable tokens.", "হাইলাইট করা গুটিগুলোর একটি বেছে নিন।")
            transition = self._apply_token_move(state, acting_id, house, nick, token_index, players)
            self._remember_action_id(state, actor_id, request_id)
            return transition

        raise GameError("UNKNOWN_ACTION", f"Unsupported action '{action}'.", f"অজানা অ্যাকশন '{action}'।")

    @staticmethod
    def _remember_action_id(state: dict[str, Any], player_id: str, request_id: str) -> None:
        if not request_id:
            return
        recent = state.setdefault("recent_action_ids", [])
        recent.append({"player_id": player_id, "request_id": request_id})
        del recent[:-128]

    def handle_timeout(
        self,
        state: dict[str, Any],
        expected_phase: str,
        timer_token: str,
        players: dict[str, RoomPlayer],
    ) -> EngineTransition:
        if state["phase"] != "PLAYING" or state.get("timer_token") != timer_token:
            return EngineTransition(state=state)
        acting_id = state["current_player_id"]
        house = state["current_house"]
        nick = players[acting_id].nickname if acting_id in players else "Player"
        if state["step"] == "MOVE" and state["movable_indices"]:
            best = max(state["movable_indices"], key=lambda idx: state["tokens"][house][idx])
            return self._apply_token_move(state, acting_id, house, nick, best, players)
        # Timed out on roll -> auto-roll & move or pass so game never stalls
        tr = self._do_roll(state, acting_id, house, nick, players)
        if state["phase"] == "PLAYING" and state["step"] == "MOVE" and state["movable_indices"]:
            best = max(state["movable_indices"], key=lambda idx: state["tokens"][house][idx])
            return self._apply_token_move(state, acting_id, house, nick, best, players)
        return tr

    def handle_player_leave(
        self, state: dict[str, Any], player_id: str, players: dict[str, RoomPlayer]
    ) -> EngineTransition:
        if state["phase"] == "FINISHED":
            return EngineTransition(state=state)
        house = state["player_house"].get(player_id)
        if house and player_id in state["houses"].get(house, []):
            current_player_leaving = state["current_player_id"] == player_id
            current_house = state["current_house"]
            old_house_index = state["active_houses"].index(house) if house in state["active_houses"] else 0
            state["houses"][house].remove(player_id)
            if not state["houses"][house]:
                if house in state["active_houses"]:
                    state["active_houses"].remove(house)
            if len(state["active_houses"]) <= 1:
                state["phase"] = "FINISHED"
                state["winner_house"] = state["active_houses"][0] if state["active_houses"] else house
                return EngineTransition(state=state, clear_timer=True, finished=True)
            if current_player_leaving:
                state["turn_house_index"] = (
                    state["active_houses"].index(house)
                    if state["houses"].get(house)
                    else old_house_index % len(state["active_houses"])
                )
                self._sync_current_turn(state, advance_house=False)
                return self._turn_transition(state)
            if current_house in state["active_houses"]:
                state["turn_house_index"] = state["active_houses"].index(current_house)
        return EngineTransition(state=state)

    def serialize_public_state(
        self, state: dict[str, Any], players: dict[str, RoomPlayer]
    ) -> dict[str, Any]:
        finished_counts = {
            c: sum(1 for prog in toks if prog == FINISH_PROGRESS)
            for c, toks in state["tokens"].items()
        }
        return {
            "game_id": self.game_id,
            "phase": state["phase"],
            "step": state["step"],
            "is_team_mode": state["is_team_mode"],
            "active_houses": list(state["active_houses"]),
            "houses": {c: list(mems) for c, mems in state["houses"].items()},
            "current_house": state["current_house"],
            "current_player_id": state["current_player_id"],
            "tokens": {c: list(toks) for c, toks in state["tokens"].items()},
            "safe_global_squares": list(state["safe_global_squares"]),
            "finished_counts": finished_counts,
            "tokens_to_win": state["settings"]["tokens_to_win"],
            "last_dice": state["last_dice"],
            "movable_indices": list(state["movable_indices"]),
            "house_scores": dict(state["house_scores"]),
            "last_action_en": state["last_action_en"],
            "last_action_bn": state["last_action_bn"],
            "settings": state["settings"],
        }

    def serialize_private_state(self, state: dict[str, Any], player_id: str) -> dict[str, Any]:
        return {
            "my_house": state["player_house"].get(player_id),
            "is_my_turn": state["current_player_id"] == player_id and state["phase"] == "PLAYING",
            "can_roll": (
                state["current_player_id"] == player_id
                and state["phase"] == "PLAYING"
                and state["step"] == "ROLL"
            ),
            "can_move": (
                state["current_player_id"] == player_id
                and state["phase"] == "PLAYING"
                and state["step"] == "MOVE"
            ),
        }

    def build_results(
        self, state: dict[str, Any], players: dict[str, RoomPlayer]
    ) -> MatchResultData:
        winner_house = state.get("winner_house")
        if winner_house is None and state["tokens"]:
            winner_house = max(
                state["tokens"].keys(),
                key=lambda c: (
                    sum(1 for p in state["tokens"][c] if p == FINISH_PROGRESS),
                    sum(max(0, p) for p in state["tokens"][c]),
                ),
            )
        w_en, w_bn = HOUSE_LABELS.get(winner_house or "red", ("Red House", "লাল দল"))

        scores: list[dict[str, Any]] = []
        for p in sorted(players.values(), key=lambda x: x.joined_order):
            h = state["player_house"].get(p.id, "red")
            won = h == winner_house
            h_en, h_bn = HOUSE_LABELS.get(h, ("Red House", "লাল দল"))
            finished = sum(1 for prog in state["tokens"].get(h, []) if prog == FINISH_PROGRESS)
            caps = state["captures_by_player"].get(p.id, 0)
            pts = (150 if won else 40) + finished * 25 + caps * 30
            scores.append(
                {
                    "player_id": p.id,
                    "nickname": p.nickname,
                    "avatar_id": p.avatar_id,
                    "role": f"{h_en} ({finished} home)",
                    "is_winner": won,
                    "score": pts,
                    "round_points": pts,
                }
            )
        scores.sort(key=lambda x: (-x["score"], x["nickname"]))

        return MatchResultData(
            winner_summary_en=f"{w_en} Wins Ludo Adda! 🎲👑",
            winner_summary_bn=f"{w_bn} লুডু আড্ডা চ্যাম্পিয়ন! 🎲👑",
            rounds_played=max(1, state["turns_played"]),
            player_scores=scores,
            result_payload={
                "winner_house": winner_house,
                "funny_message_en": "Lucky sixes, brutal captures, and royal Ludo glory!",
                "funny_message_bn": "পরপর ছক্কা আর দুর্দান্ত গুটি কাটা—জমে ক্ষীর লুডু আড্ডা!",
            },
        )

    # ── Helpers ───────────────────────────────────────────────────────────

    def _do_roll(
        self,
        state: dict[str, Any],
        acting_id: str,
        house: str,
        nick: str,
        players: dict[str, RoomPlayer],
    ) -> EngineTransition:
        dice = RNG.randint(1, 6)
        state["last_dice"] = dice
        state["turns_played"] += 1

        if dice == 6:
            state["consecutive_sixes"] = min(3, state["consecutive_sixes"] + 1)
            if state["settings"]["three_sixes_penalty"] and state["consecutive_sixes"] >= 3:
                state["consecutive_sixes"] = 0
                state["movable_indices"] = []
                state["last_action_en"] = f"Whoa! {nick} rolled three 6s in a row—turn forfeited! 😅"
                state["last_action_bn"] = f"ওরে বাবা! {nick} পরপর তিনটা ৬ মেরেছে—চাল বাতিল! 😅"
                self._sync_current_turn(state, advance_house=True)
                return self._turn_transition(state)
        else:
            state["consecutive_sixes"] = 0

        movable = _movable_tokens(state["tokens"][house], dice)
        if not movable:
            state["movable_indices"] = []
            state["last_action_en"] = f"{nick} rolled {dice}—no legal move available."
            state["last_action_bn"] = f"{nick} তুলেছে {dice}—কোনো গুটি চালানো যাচ্ছে না।"
            if dice == 6 and state["settings"]["extra_turn_on_six"]:
                return self._turn_transition(state)
            self._sync_current_turn(state, advance_house=True)
            return self._turn_transition(state)

        state["step"] = "MOVE"
        state["movable_indices"] = movable
        state["last_action_en"] = f"{nick} rolled a {dice}! Pick a glowing token to move."
        state["last_action_bn"] = f"{nick} তুলেছে {dice}! উজ্জ্বল গুটিগুলোর একটি বেছে নাও।"
        return self._turn_transition(state)

    def _apply_token_move(
        self,
        state: dict[str, Any],
        acting_id: str,
        house: str,
        nick: str,
        token_index: int,
        players: dict[str, RoomPlayer],
    ) -> EngineTransition:
        dice = int(state["last_dice"] or 1)
        cur_prog = state["tokens"][house][token_index]
        new_prog = 0 if cur_prog == -1 else cur_prog + dice
        state["tokens"][house][token_index] = new_prog
        state["step"] = "ROLL"
        state["movable_indices"] = []

        events: list[EngineEvent] = []
        captured_any = False
        reached_home = new_prog == FINISH_PROGRESS

        # Capture check on shared outer track
        g_sq = _global_square(house, new_prog)
        safe_squares = set(state["safe_global_squares"])
        if g_sq is not None and g_sq not in safe_squares:
            for other_house, other_tokens in state["tokens"].items():
                if other_house == house:
                    continue
                for oi, o_prog in enumerate(other_tokens):
                    if _global_square(other_house, o_prog) == g_sq:
                        other_tokens[oi] = -1
                        captured_any = True
                        state["house_scores"][house] = state["house_scores"].get(house, 0) + 30
                        state["captures_by_player"][acting_id] = (
                            state["captures_by_player"].get(acting_id, 0) + 1
                        )
                        oh_en, oh_bn = HOUSE_LABELS[other_house]
                        events.append(
                            EngineEvent(
                                kind="ludo_capture",
                                text_en=f"💥 BOOM! {nick} cut a {oh_en} token! Bonus roll!",
                                text_bn=f"💥 বুম! {nick} {oh_bn}-এর গুটি কেটে দিয়েছে! বোনাস চাল!",
                            )
                        )

        if reached_home:
            state["house_scores"][house] = state["house_scores"].get(house, 0) + 50
            events.append(
                EngineEvent(
                    kind="ludo_home",
                    text_en=f"🏠 {nick} guided a token HOME!",
                    text_bn=f"🏠 দারুণ! {nick} একটি গুটি বাড়ি পৌঁছে দিয়েছে!",
                )
            )

        # Check victory
        finished_count = sum(1 for p in state["tokens"][house] if p == FINISH_PROGRESS)
        if finished_count >= int(state["settings"]["tokens_to_win"]):
            state["phase"] = "FINISHED"
            state["winner_house"] = house
            return EngineTransition(state=state, events=events, clear_timer=True, finished=True)

        bonus_roll = (
            (dice == 6 and state["settings"]["extra_turn_on_six"])
            or (captured_any and state["settings"]["extra_turn_on_capture"])
            or (reached_home and state["settings"]["extra_turn_on_home"])
        )
        if bonus_roll:
            if cur_prog == -1:
                state["last_action_en"] = f"{nick} rolled 6 & launched a token! Roll again! 🎲"
                state["last_action_bn"] = f"{nick} ৬ মেরে নতুন গুটি বের করেছে! আবার চালো! 🎲"
            elif captured_any and state["settings"]["extra_turn_on_capture"]:
                state["last_action_en"] = f"💥 {nick} captured a rival token! Bonus roll!"
                state["last_action_bn"] = f"💥 {nick} বিপক্ষের গুটি কেটে দিয়েছে! বোনাস চাল!"
            elif reached_home and state["settings"]["extra_turn_on_home"]:
                state["last_action_en"] = f"🏠 Token reached Home! {nick} gets a bonus roll!"
                state["last_action_bn"] = f"🏠 গুটি বাড়ি পৌঁছেছে! {nick} পেল বোনাস চাল!"
            else:
                state["last_action_en"] = f"{nick} rolled 6 & moved! Bonus roll! 🎲"
                state["last_action_bn"] = f"{nick} ৬ মেরে চাল দিয়েছে! বোনাস চাল! 🎲"
        else:
            state["last_action_en"] = f"{nick} rolled {dice} and moved."
            state["last_action_bn"] = f"{nick} {dice} তুলে গুটি চালিয়েছে।"
            self._sync_current_turn(state, advance_house=True)

        tr = self._turn_transition(state)
        tr.events = events
        return tr

    def _sync_current_turn(self, state: dict[str, Any], advance_house: bool) -> None:
        houses_list = state["active_houses"]
        if not houses_list:
            return
        if advance_house:
            # Advance member cursor for the house that just finished its turn
            prev_house = state["current_house"]
            prev_mems = state["houses"].get(prev_house, [])
            if prev_mems:
                state["member_cursor"][prev_house] = (
                    state["member_cursor"].get(prev_house, 0) + 1
                ) % len(prev_mems)
            state["turn_house_index"] = (state["turn_house_index"] + 1) % len(houses_list)
            state["consecutive_sixes"] = 0

        next_house = houses_list[state["turn_house_index"] % len(houses_list)]
        mems = state["houses"][next_house]
        cursor = state["member_cursor"].get(next_house, 0) % len(mems)
        state["current_house"] = next_house
        state["current_player_id"] = mems[cursor]
        state["step"] = "ROLL"
        state["movable_indices"] = []

    def _turn_transition(self, state: dict[str, Any]) -> EngineTransition:
        token = _new_token()
        state["timer_token"] = token
        turn_seconds = int(state["settings"]["turn_seconds"])
        if turn_seconds <= 0:
            return EngineTransition(state=state, clear_timer=True)
        return EngineTransition(
            state=state,
            next_timer=TimerSpec(
                phase="PLAYING",
                seconds=float(turn_seconds),
                timer_token=token,
            ),
        )
