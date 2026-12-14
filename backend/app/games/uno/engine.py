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
COLORS = ("red", "blue", "green", "yellow")
PENALTIES = {
    "draw2": 2,
    "draw4": 4,
    "wild4": 4,
    "draw6": 6,
    "wild6": 6,
    "draw10": 10,
    "wild10": 10,
    "reverse_draw4": 4,
}
WILD_VALUES = {"wild", "wild4", "wild6", "wild10"}


def _new_token() -> str:
    return secrets.token_hex(6)


def _bounded_int(value: Any, fallback: int, low: int, high: int) -> int:
    try:
        if isinstance(value, bool):
            raise ValueError
        parsed = int(value)
    except (TypeError, ValueError, OverflowError):
        parsed = fallback
    return max(low, min(high, parsed))


def _setting_bool(value: Any, fallback: bool) -> bool:
    return value if isinstance(value, bool) else fallback


def _card(
    cid: int,
    color: str,
    value: str,
    generation: int,
) -> dict[str, Any]:
    amount = PENALTIES.get(value, 0)
    return {
        "cid": f"g{generation}_c{cid}",
        "color": color,
        "value": value,
        "type": "number" if value.isdigit() else "wild" if value in WILD_VALUES else "action",
        "symbol": {"skip": "⊘", "reverse": "⇄", "skip_everyone": "⏭", "discard_all": "ALL"}.get(value, f"+{amount}" if amount else value),
        "effect": value,
        "stacking_category": f"draw{amount}" if amount else None,
    }


def _build_deck(
    deck_copies: int = 1,
    generation: int = 1,
    mode: str = "classic",
) -> list[dict[str, Any]]:
    deck: list[dict[str, Any]] = []
    cid = 1
    for _ in range(max(1, deck_copies)):
        for color in COLORS:
            deck.append(_card(cid, color, "0", generation))
            cid += 1
            actions = ["skip", "reverse", "draw2"]
            if mode == "no_mercy":
                actions += ["discard_all", "draw4", "draw6", "draw10", "reverse_draw4", "skip_everyone"]
            for value in ("1", "2", "3", "4", "5", "6", "7", "8", "9", *actions):
                copies = 1 if value == "draw10" else 2
                for _ in range(copies):
                    deck.append(_card(cid, color, value, generation))
                    cid += 1
        wild_values = ["wild", "wild4"]
        if mode == "no_mercy":
            wild_values += ["wild6", "wild10"]
        for value in wild_values:
            for _ in range(4):
                deck.append(_card(cid, "wild", value, generation))
                cid += 1
    RNG.shuffle(deck)
    return deck


def _is_no_mercy(state: dict[str, Any]) -> bool:
    return state.get("settings", {}).get("game_mode") == "no_mercy"


def _can_stack(card: dict[str, Any], state: dict[str, Any]) -> bool:
    pending = state.get("pending_penalty") or {}
    amount = PENALTIES.get(str(card.get("value")), 0)
    if not pending or not amount or not state["settings"].get("stacking_enabled", False):
        return False
    mode = state["settings"].get("stacking_mode", "same_or_higher")
    if mode == "same_type":
        return card.get("stacking_category") == pending.get("stacking_category")
    return amount >= int(pending.get("last_amount", pending.get("amount", 0)))


def _card_playable(card: dict[str, Any], state: dict[str, Any]) -> bool:
    pending = state.get("pending_penalty")
    if pending:
        return _can_stack(card, state)
    top = state["discard_pile"][-1]
    if card["color"] == "wild":
        return True
    return card["color"] == state["active_color"] or card["value"] == top["value"]


class UnoEngine(BaseGameEngine):
    game_id = "uno"
    meta = CATALOG_METADATA["uno"]

    def default_settings(self) -> dict[str, Any]:
        return {
            "game_mode": "classic",
            "starting_cards": 7,
            "turn_seconds": 30,
            "stacking_enabled": True,
            "stacking_mode": "same_or_higher",
            "mercy_rule": True,
            "elimination_threshold": 25,
            "sound_enabled": True,
            "animation_intensity": "full",
        }

    def validate_settings(self, settings: dict[str, Any], player_count: int) -> dict[str, Any]:
        base = {**self.default_settings(), **settings}
        mode = "no_mercy" if str(base.get("game_mode", "classic")).lower() == "no_mercy" else "classic"
        stacking_mode = str(base.get("stacking_mode", "same_or_higher"))
        if stacking_mode not in {"same_or_higher", "same_type"}:
            stacking_mode = "same_or_higher"
        intensity = str(base.get("animation_intensity", "full"))
        if intensity not in {"reduced", "full"}:
            intensity = "full"
        return {
            "game_mode": mode,
            "starting_cards": _bounded_int(base.get("starting_cards"), 7, 5, 9),
            "turn_seconds": _bounded_int(base.get("turn_seconds"), 30, 15, 60),
            "stacking_enabled": _setting_bool(base.get("stacking_enabled"), True) if mode == "no_mercy" else False,
            "stacking_mode": stacking_mode,
            "mercy_rule": _setting_bool(base.get("mercy_rule"), True) if mode == "no_mercy" else False,
            "elimination_threshold": _bounded_int(base.get("elimination_threshold"), 25, 15, 50),
            "sound_enabled": _setting_bool(base.get("sound_enabled"), True),
            "animation_intensity": intensity,
        }

    def initialize(
        self,
        players: list[RoomPlayer],
        settings: dict[str, Any],
        content: dict[str, Any],
    ) -> EngineTransition:
        validated = self.validate_settings(settings, len(players))
        n_cards = validated["starting_cards"]
        deck = _build_deck(
            deck_copies=max(1, (len(players) * n_cards + 40 + 107) // 108),
            generation=1,
            mode=validated["game_mode"],
        )
        order = [p.id for p in players]
        RNG.shuffle(order)
        hands = {pid: [deck.pop() for _ in range(n_cards)] for pid in order}
        first_idx = next((i for i, c in enumerate(deck) if c["color"] != "wild"), 0)
        first_card = deck.pop(first_idx)
        state: dict[str, Any] = {
            "phase": "PLAYING",
            "settings": validated,
            "turn_order": order,
            "eliminated_ids": [],
            "turn_index": 0,
            "direction": 1,
            "deck_generation": 1,
            "draw_pile": deck,
            "discard_pile": [first_card],
            "active_color": first_card["color"],
            "hands": hands,
            "shouted_adda_ids": [],
            "pending_penalty": None,
            "turns_played": 0,
            "winner_id": None,
            "last_played_cards": [],
            "last_action_en": "Cards dealt! Match the color or number!",
            "last_action_bn": "কার্ড বিলি হয়ে গেছে! রং বা নম্বর মিলিয়ে কার্ড ফেলো!",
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
        if actor_id not in state["turn_order"]:
            raise GameError("PLAYER_ELIMINATED", "You are no longer in this match.", "আপনি আর এই ম্যাচে নেই।")

        if action == "shout_adda":
            hand = state["hands"].get(actor_id, [])
            if len(hand) > 2:
                raise GameError("TOO_MANY_CARDS", "You can shout ADDA! when down to 1–2 cards.", "১–২টি কার্ড থাকলে 'আড্ডা!' বলা যাবে।")
            if actor_id in state["shouted_adda_ids"]:
                raise GameError("ALREADY_SHOUTED", "You already called ADDA!", "আপনি ইতিমধ্যে 'আড্ডা!' বলেছেন।")
            state["shouted_adda_ids"].append(actor_id)
            nick = players[actor_id].nickname if actor_id in players else "Player"
            return EngineTransition(state=state, events=[EngineEvent("adda_shout", f"{nick} shouted ADDA!! 🔥", f"{nick} চিৎকার করে বলল — আড্ডা!! 🔥")])

        if action == "catch_no_adda":
            if _is_no_mercy(state):
                raise GameError("RULE_UNAVAILABLE", "ADDA catches are part of Classic mode only.", "ADDA ক্যাচ শুধু Classic মোডে আছে।")
            target_id = str(data.get("target_id", ""))
            hand = state["hands"].get(target_id, [])
            if target_id != actor_id and target_id in state["turn_order"] and len(hand) == 1 and target_id not in state["shouted_adda_ids"]:
                self._draw_cards(state, target_id, 2)
                nick = players[target_id].nickname if target_id in players else "Player"
                state["last_action_en"] = f"Caught! {nick} forgot to shout ADDA! (+2 cards)"
                state["last_action_bn"] = f"ধরা পড়েছে! {nick} 'আড্ডা!' বলতে ভুলে গেছে (+২ কার্ড)"
                return EngineTransition(state=state, events=[EngineEvent("penalty", state["last_action_en"], state["last_action_bn"])])
            raise GameError("NOT_CATCHABLE", "That player is safe!", "ওই খেলোয়াড় নিরাপদ আছে!")

        current_id = state["turn_order"][state["turn_index"]]
        if actor_id != current_id:
            raise GameError("NOT_YOUR_TURN", "Wait for your turn!", "আপনার পালার অপেক্ষা করুন!")
        nick = players[actor_id].nickname if actor_id in players else "Player"
        if action == "draw_card":
            if state.get("pending_penalty"):
                raise GameError("PENALTY_PENDING", "Stack a legal penalty card or accept the penalty.", "বৈধ পেনাল্টি কার্ড দিন অথবা পেনাল্টি নিন।")
            state["last_played_cards"] = []
            self._draw_cards(state, actor_id, 1)
            self._clear_shout_if_needed(state, actor_id)
            state["turns_played"] += 1
            if self._apply_elimination(state, actor_id, players):
                return self._finish_if_single(state, players)
            state["last_action_en"] = f"{nick} drew a card."
            state["last_action_bn"] = f"{nick} একটি কার্ড তুলল।"
            self._step_turn(state, 1)
            return self._turn_transition(state)

        if action == "accept_penalty":
            pending = state.get("pending_penalty")
            if not pending:
                raise GameError("NO_PENALTY", "There is no draw penalty to accept.", "নেওয়ার মতো কোনো পেনাল্টি নেই।")
            state["last_played_cards"] = []
            amount = int(pending["amount"])
            self._draw_cards(state, actor_id, amount)
            state["pending_penalty"] = None
            self._clear_shout_if_needed(state, actor_id)
            state["turns_played"] += 1
            if self._apply_elimination(state, actor_id, players):
                return self._finish_if_single(state, players)
            state["last_action_en"] = f"{nick} drew {amount} penalty cards."
            state["last_action_bn"] = f"{nick} পেনাল্টি হিসেবে {amount}টি কার্ড তুলেছে।"
            self._step_turn(state, 1)
            return self._turn_transition(state)

        if action != "play_card":
            raise GameError("UNKNOWN_ACTION", f"Unsupported action '{action}'.", f"অজানা অ্যাকশন '{action}'।")

        card_id = str(data.get("card_id", ""))
        hand = state["hands"].get(actor_id, [])
        card = next((candidate for candidate in hand if candidate["cid"] == card_id), None)
        if card is None:
            raise GameError("CARD_NOT_IN_HAND", "Card not found in your hand.", "এই কার্ডটি আপনার হাতে নেই।")
        if not _card_playable(card, state):
            raise GameError("INVALID_CARD", "That card cannot be played now.", "এই মুহূর্তে কার্ডটি খেলা যাবে না।")

        chosen_color = str(data.get("chosen_color", "")).lower()
        if card["color"] == "wild":
            if chosen_color not in COLORS:
                raise GameError("CHOOSE_COLOR", "Pick a color for your Wild card!", "ওয়াইল্ড কার্ডের জন্য একটি রং বাছুন।")
            new_color = chosen_color
        else:
            if chosen_color:
                raise GameError("INVALID_COLOR", "Only Wild cards can choose a color.", "শুধু ওয়াইল্ড কার্ডে রং বেছে নেওয়া যায়।")
            new_color = card["color"]

        state["last_played_cards"] = []
        was_stacking = bool(state.get("pending_penalty"))
        if was_stacking:
            if int(state["pending_penalty"]["amount"]) + PENALTIES[card["value"]] > 1000:
                raise GameError("STACK_LIMIT", "That stack is at its safe limit.", "স্ট্যাকটি সর্বোচ্চ নিরাপদ সীমায় পৌঁছেছে।")
            state["pending_penalty"]["amount"] += PENALTIES[card["value"]]
            state["pending_penalty"]["last_amount"] = PENALTIES[card["value"]]
            state["pending_penalty"]["stacking_category"] = card.get("stacking_category", f"draw{PENALTIES[card['value']]}")
        elif card["value"] in PENALTIES and _is_no_mercy(state) and state["settings"]["stacking_enabled"]:
            state["pending_penalty"] = {
                "amount": PENALTIES[card["value"]],
                "last_amount": PENALTIES[card["value"]],
                "stacking_category": card.get("stacking_category", f"draw{PENALTIES[card['value']]}"),
            }

        hand.remove(card)
        played_cards = [card]
        if card["value"] == "discard_all" and card["color"] != "wild":
            same_color = [c for c in hand if c["color"] == card["color"]]
            for extra in same_color:
                hand.remove(extra)
            played_cards.extend(same_color)
        state["discard_pile"].extend(played_cards)
        state["last_played_cards"] = played_cards
        state["active_color"] = new_color
        state["turns_played"] += 1

        if len(hand) == 0:
            state["phase"] = "FINISHED"
            state["winner_id"] = actor_id
            return EngineTransition(state=state, clear_timer=True, finished=True)
        self._clear_shout_if_needed(state, actor_id)

        value = card["value"]
        if was_stacking:
            if value == "reverse_draw4":
                state["direction"] *= -1
            state["last_action_en"] = f"{nick} stacked +{PENALTIES[value]}! Penalty is now +{state['pending_penalty']['amount']}."
            state["last_action_bn"] = f"{nick} পেনাল্টি স্ট্যাক করেছে! এখন মোট +{state['pending_penalty']['amount']}।"
            if len(state["turn_order"]) <= 1:
                return self._finish_if_single(state, players)
            self._step_turn(state, 1)
            return self._turn_transition(state)

        if value == "reverse":
            state["direction"] *= -1
            if len(state["turn_order"]) == 2:
                state["last_action_en"] = f"{nick} reversed the turn and plays again! 🔄"
                state["last_action_bn"] = f"{nick} দিক ঘুরিয়ে আবার চাল পাচ্ছে! 🔄"
                self._step_turn(state, 2)
            else:
                state["last_action_en"] = f"{nick} reversed the turn order! 🔄"
                state["last_action_bn"] = f"{nick} খেলার দিক ঘুরিয়ে দিয়েছে! 🔄"
                self._step_turn(state, 1)
        elif value == "reverse_draw4":
            state["direction"] *= -1
            target = self._next_player(state, 1)
            eliminated = self._penalty_or_draw(state, target, 4, value, players)
            state["last_action_en"] = f"{nick} reversed direction and sent +4 to {self._name(players, target)}!"
            state["last_action_bn"] = f"{nick} দিক বদলে {self._name(players, target)}-কে +৪ দিয়েছে!"
            self._step_turn(state, 1 if eliminated else 2 if not state.get("pending_penalty") else 1)
            if len(state["turn_order"]) <= 1:
                return self._finish_if_single(state, players)
        elif value == "skip":
            target = self._next_player(state, 1)
            state["last_action_en"] = f"{nick} skipped {self._name(players, target)}! ⏭️"
            state["last_action_bn"] = f"{nick} {self._name(players, target)}-এর পালা স্কিপ করেছে! ⏭️"
            self._step_turn(state, 2)
        elif value == "skip_everyone":
            state["last_action_en"] = f"{nick} skipped everyone and gets another turn! ⏭️"
            state["last_action_bn"] = f"{nick} সবাইকে স্কিপ করে আবার চাল পাচ্ছে! ⏭️"
        elif value in PENALTIES:
            amount = PENALTIES[value]
            target = self._next_player(state, 1)
            if _is_no_mercy(state) and state["settings"]["stacking_enabled"]:
                state["last_action_en"] = f"{nick} played +{amount}. Stack it or take +{amount}!"
                state["last_action_bn"] = f"{nick} +{amount} দিয়েছে। স্ট্যাক করুন অথবা +{amount} নিন!"
                self._step_turn(state, 1)
            else:
                eliminated = self._penalty_or_draw(state, target, amount, value, players)
                state["last_action_en"] = f"{nick} hit {self._name(players, target)} with +{amount}! 💥"
                state["last_action_bn"] = f"{nick} {self._name(players, target)}-কে +{amount} দিয়েছে! 💥"
                self._step_turn(state, 1 if eliminated else 2)
                if len(state["turn_order"]) <= 1:
                    return self._finish_if_single(state, players)
        elif value == "discard_all":
            state["last_action_en"] = f"{nick} discarded all {new_color} cards!"
            state["last_action_bn"] = f"{nick} সব {new_color} কার্ড ফেলে দিয়েছে!"
            self._step_turn(state, 1)
        elif value == "wild":
            state["last_action_en"] = f"{nick} switched color to {new_color.upper()}! 🎨"
            state["last_action_bn"] = f"{nick} রং বদলে দিয়েছে! 🎨"
            self._step_turn(state, 1)
        else:
            state["last_action_en"] = f"{nick} played {new_color.upper()} {value}."
            state["last_action_bn"] = f"{nick} {value} কার্ড খেলেছে।"
            self._step_turn(state, 1)
        return self._turn_transition(state)

    def handle_timeout(
        self,
        state: dict[str, Any],
        expected_phase: str,
        timer_token: str,
        players: dict[str, RoomPlayer],
    ) -> EngineTransition:
        if state["phase"] != "PLAYING" or state.get("timer_token") != timer_token:
            return EngineTransition(state=state)
        current = state["turn_order"][state["turn_index"]]
        pending = state.get("pending_penalty")
        amount = int(pending["amount"]) if pending else 1
        self._draw_cards(state, current, amount)
        state["pending_penalty"] = None
        self._clear_shout_if_needed(state, current)
        eliminated = self._apply_elimination(state, current, players)
        if len(state["turn_order"]) <= 1:
            return self._finish_if_single(state, players)
        nick = players[current].nickname if current in players else "Player"
        state["last_action_en"] = f"{nick} timed out and drew {amount} card(s)."
        state["last_action_bn"] = f"সময় শেষ! {nick} {amount}টি কার্ড তুলেছে।"
        if not eliminated:
            self._step_turn(state, 1)
        return self._turn_transition(state)

    def handle_player_leave(
        self, state: dict[str, Any], player_id: str, players: dict[str, RoomPlayer]
    ) -> EngineTransition:
        if state["phase"] == "FINISHED" or player_id not in state["turn_order"]:
            return EngineTransition(state=state)
        old_order = list(state["turn_order"])
        old_index = state["turn_index"]
        current_id = old_order[old_index]
        state["turn_order"].remove(player_id)
        state["eliminated_ids"] = list(dict.fromkeys([*state.get("eliminated_ids", []), player_id]))
        if len(state["turn_order"]) <= 1:
            return self._finish_if_single(state, players)
        if current_id == player_id:
            if state["direction"] < 0:
                state["turn_index"] = (idx - 1) % len(state["turn_order"])
            else:
                state["turn_index"] = idx % len(state["turn_order"])
            state["pending_penalty"] = None
        else:
            state["turn_index"] = state["turn_order"].index(current_id)
        return self._turn_transition(state)

    def serialize_public_state(
        self, state: dict[str, Any], players: dict[str, RoomPlayer]
    ) -> dict[str, Any]:
        public_cards = lambda cards: [{k: c[k] for k in ("cid", "color", "value", "type", "symbol", "effect")} for c in cards]
        return {
            "game_id": self.game_id,
            "phase": state["phase"],
            "turn_order": list(state["turn_order"]),
            "eliminated_ids": list(state.get("eliminated_ids", [])),
            "current_turn_player_id": state["turn_order"][state["turn_index"]] if state["turn_order"] else None,
            "direction": state["direction"],
            "top_card": public_cards([state["discard_pile"][-1]])[0],
            "last_played_cards": public_cards(state.get("last_played_cards", [])),
            "active_color": state["active_color"],
            "draw_pile_count": len(state["draw_pile"]),
            "discard_pile_count": len(state["discard_pile"]),
            "hand_counts": {pid: len(cards) for pid, cards in state["hands"].items()},
            "shouted_adda_ids": list(state["shouted_adda_ids"]),
            "pending_penalty": state.get("pending_penalty"),
            "last_action_en": state["last_action_en"],
            "last_action_bn": state["last_action_bn"],
            "settings": state["settings"],
        }

    def serialize_private_state(self, state: dict[str, Any], player_id: str) -> dict[str, Any]:
        hand = state["hands"].get(player_id, [])
        return {
            "hand": [{**card, "playable": player_id in state["turn_order"] and state["turn_order"][state["turn_index"]] == player_id and _card_playable(card, state)} for card in hand],
            "is_my_turn": bool(state["turn_order"] and state["turn_order"][state["turn_index"]] == player_id),
            "has_shouted_adda": player_id in state["shouted_adda_ids"],
            "is_eliminated": player_id in state.get("eliminated_ids", []),
            "pending_penalty": state.get("pending_penalty") if state.get("turn_order") and state["turn_order"][state["turn_index"]] == player_id else None,
        }

    def build_results(self, state: dict[str, Any], players: dict[str, RoomPlayer]) -> MatchResultData:
        winner_id = state.get("winner_id")
        if winner_id is None and state["turn_order"]:
            winner_id = state["turn_order"][0]
        winner_name = players[winner_id].nickname if winner_id in players else "Champion"
        scores: list[dict[str, Any]] = []
        for player in sorted(players.values(), key=lambda p: p.joined_order):
            cards_left = len(state["hands"].get(player.id, []))
            won = player.id == winner_id
            points = 150 if won else max(10, 90 - cards_left * 10)
            scores.append({"player_id": player.id, "nickname": player.nickname, "avatar_id": player.avatar_id, "role": f"{cards_left} cards" if not won else "Winner", "is_winner": won, "score": points, "round_points": points})
        scores.sort(key=lambda row: (-row["score"], row["nickname"]))
        return MatchResultData(
            winner_summary_en=f"{winner_name} won RangCard!",
            winner_summary_bn=f"{winner_name} রংকার্ড চ্যাম্পিয়ন!",
            rounds_played=max(1, state["turns_played"]),
            player_scores=scores,
            result_payload={"game_mode": state["settings"]["game_mode"], "funny_message_en": "Friendships tested by the draw pile—time for a rematch!", "funny_message_bn": "+কার্ডের ঝড় সামলে দারুণ জয়—আরেক রাউন্ড নাকি?"},
        )

    def _name(self, players: dict[str, RoomPlayer], pid: str) -> str:
        return players[pid].nickname if pid in players else "Player"

    def _next_player(self, state: dict[str, Any], steps: int) -> str:
        return state["turn_order"][(state["turn_index"] + state["direction"] * steps) % len(state["turn_order"])]

    def _clear_shout_if_needed(self, state: dict[str, Any], player_id: str) -> None:
        if len(state["hands"].get(player_id, [])) > 1 and player_id in state["shouted_adda_ids"]:
            state["shouted_adda_ids"].remove(player_id)

    def _penalty_or_draw(self, state: dict[str, Any], target: str, amount: int, value: str, players: dict[str, RoomPlayer]) -> bool:
        if _is_no_mercy(state) and state["settings"]["stacking_enabled"]:
            state["pending_penalty"] = {"amount": amount, "last_amount": amount, "stacking_category": f"draw{amount}"}
            return False
        self._draw_cards(state, target, amount)
        return self._apply_elimination(state, target, players)

    def _apply_elimination(self, state: dict[str, Any], player_id: str, players: dict[str, RoomPlayer]) -> bool:
        if not _is_no_mercy(state) or not state["settings"]["mercy_rule"]:
            return False
        if len(state["hands"].get(player_id, [])) < state["settings"]["elimination_threshold"]:
            return False
        if player_id in state["turn_order"]:
            idx = state["turn_order"].index(player_id)
            state["turn_order"].remove(player_id)
            if idx == state["turn_index"]:
                if state["direction"] < 0:
                    state["turn_index"] = (idx - 1) % max(1, len(state["turn_order"]))
                else:
                    state["turn_index"] = idx % max(1, len(state["turn_order"]))
            elif idx < state["turn_index"]:
                state["turn_index"] -= 1
            state["turn_index"] %= max(1, len(state["turn_order"]))
        state["eliminated_ids"] = list(dict.fromkeys([*state.get("eliminated_ids", []), player_id]))
        nick = self._name(players, player_id)
        state["last_action_en"] = f"{nick} reached the mercy limit and was eliminated!"
        state["last_action_bn"] = f"{nick} মার্সি সীমায় পৌঁছে বাদ পড়েছে!"
        return True

    def _finish_if_single(self, state: dict[str, Any], players: dict[str, RoomPlayer]) -> EngineTransition:
        if len(state["turn_order"]) <= 1:
            state["phase"] = "FINISHED"
            state["winner_id"] = state["turn_order"][0] if state["turn_order"] else None
            return EngineTransition(state=state, clear_timer=True, finished=True, events=[EngineEvent("elimination", state["last_action_en"], state["last_action_bn"])])
        return self._turn_transition(state)

    def _draw_cards(self, state: dict[str, Any], player_id: str, count: int) -> list[dict[str, Any]]:
        drawn: list[dict[str, Any]] = []
        for _ in range(max(0, min(1000, int(count)))):
            if not state["draw_pile"]:
                if len(state["discard_pile"]) > 1:
                    top = state["discard_pile"][-1]
                    recycled = state["discard_pile"][:-1]
                    RNG.shuffle(recycled)
                    state["draw_pile"] = recycled
                    state["discard_pile"] = [top]
                else:
                    generation = int(state.get("deck_generation", 1)) + 1
                    state["deck_generation"] = generation
                    state["draw_pile"] = _build_deck(generation=generation, mode=state["settings"]["game_mode"])
            card = state["draw_pile"].pop()
            state["hands"].setdefault(player_id, []).append(card)
            drawn.append(card)
        return drawn

    def _step_turn(self, state: dict[str, Any], steps: int) -> None:
        count = len(state["turn_order"])
        if count:
            state["turn_index"] = (state["turn_index"] + state["direction"] * steps) % count

    def _turn_transition(self, state: dict[str, Any]) -> EngineTransition:
        token = _new_token()
        state["timer_token"] = token
        return EngineTransition(state=state, next_timer=TimerSpec(phase="PLAYING", seconds=float(state["settings"]["turn_seconds"]), timer_token=token))
