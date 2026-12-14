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


def _new_token() -> str:
    return secrets.token_hex(6)


def _build_deck(deck_copies: int = 1, generation: int = 1) -> list[dict[str, str]]:
    deck: list[dict[str, str]] = []
    cid = 1
    for _ in range(max(1, deck_copies)):
        for color in COLORS:
            deck.append({"cid": f"g{generation}_c{cid}", "color": color, "value": "0"})
            cid += 1
            for val in ("1", "2", "3", "4", "5", "6", "7", "8", "9", "skip", "reverse", "draw2"):
                for _ in range(2):
                    deck.append({"cid": f"g{generation}_c{cid}", "color": color, "value": val})
                    cid += 1
        for _ in range(4):
            deck.append({"cid": f"g{generation}_c{cid}", "color": "wild", "value": "wild"})
            cid += 1
            deck.append({"cid": f"g{generation}_c{cid}", "color": "wild", "value": "wild4"})
            cid += 1
    RNG.shuffle(deck)
    return deck


def _card_playable(card: dict[str, str], top: dict[str, str], active_color: str) -> bool:
    if card["color"] == "wild":
        return True
    return card["color"] == active_color or card["value"] == top["value"]


class UnoEngine(BaseGameEngine):
    game_id = "uno"
    meta = CATALOG_METADATA["uno"]

    def default_settings(self) -> dict[str, Any]:
        return {
            "starting_cards": 7,
            "turn_seconds": 30,
        }

    def validate_settings(self, settings: dict[str, Any], player_count: int) -> dict[str, Any]:
        base = {**self.default_settings(), **settings}
        return {
            "starting_cards": max(5, min(9, int(base.get("starting_cards", 7)))),
            "turn_seconds": max(15, min(60, int(base.get("turn_seconds", 30)))),
        }

    def initialize(
        self,
        players: list[RoomPlayer],
        settings: dict[str, Any],
        content: dict[str, Any],
    ) -> EngineTransition:
        validated = self.validate_settings(settings, len(players))
        n_cards = validated["starting_cards"]
        needed_cards = len(players) * n_cards + 40
        deck_copies = max(1, (needed_cards + 107) // 108)
        deck = _build_deck(deck_copies=deck_copies, generation=1)
        order = [p.id for p in players]
        RNG.shuffle(order)

        hands: dict[str, list[dict[str, str]]] = {}
        for pid in order:
            hands[pid] = [deck.pop() for _ in range(n_cards)]

        # Pick first non-wild card for discard pile
        first_idx = next((i for i, c in enumerate(deck) if c["color"] != "wild"), 0)
        first_card = deck.pop(first_idx)

        state: dict[str, Any] = {
            "phase": "PLAYING",
            "settings": validated,
            "turn_order": order,
            "turn_index": 0,
            "direction": 1,
            "deck_generation": 1,
            "draw_pile": deck,
            "discard_pile": [first_card],
            "active_color": first_card["color"] if first_card["color"] != "wild" else RNG.choice(COLORS),
            "hands": hands,
            "shouted_adda_ids": [],
            "turns_played": 0,
            "winner_id": None,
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

        if action == "shout_adda":
            hand = state["hands"].get(actor_id, [])
            if len(hand) > 2:
                raise GameError("TOO_MANY_CARDS", "You can shout ADDA! when down to 1–2 cards.", "১–২টি কার্ড থাকলে 'আড্ডা!' বলা যাবে।")
            if actor_id in state["shouted_adda_ids"]:
                raise GameError("ALREADY_SHOUTED", "You already called ADDA!", "আপনি ইতিমধ্যে 'আড্ডা!' বলেছেন।")
            state["shouted_adda_ids"].append(actor_id)
            nick = players[actor_id].nickname if actor_id in players else "Player"
            return EngineTransition(
                state=state,
                events=[
                    EngineEvent(
                        kind="adda_shout",
                        text_en=f"{nick} shouted ADDA!! 🔥",
                        text_bn=f"{nick} চিৎকার করে বলল — আড্ডা!! 🔥",
                    )
                ],
            )

        if action == "catch_no_adda":
            target_id = str(data.get("target_id", ""))
            hand = state["hands"].get(target_id, [])
            if target_id != actor_id and len(hand) == 1 and target_id not in state["shouted_adda_ids"]:
                self._draw_cards(state, target_id, 2)
                nick = players[target_id].nickname if target_id in players else "Player"
                state["last_action_en"] = f"Caught! {nick} forgot to shout ADDA! (+2 cards)"
                state["last_action_bn"] = f"ধরা পড়েছে! {nick} 'আড্ডা!' বলতে ভুলে গেছে (+২ কার্ড)"
                return EngineTransition(
                    state=state,
                    events=[
                        EngineEvent(
                            kind="penalty",
                            text_en=state["last_action_en"],
                            text_bn=state["last_action_bn"],
                        )
                    ],
                )
            raise GameError("NOT_CATCHABLE", "That player is safe!", "ওই খেলোয়াড় নিরাপদ আছে!")

        current_id = state["turn_order"][state["turn_index"]]
        if actor_id != current_id:
            raise GameError("NOT_YOUR_TURN", "Wait for your turn!", "আপনার পালার অপেক্ষা করুন!")

        nick = players[actor_id].nickname if actor_id in players else "Player"

        if action == "draw_card":
            drawn = self._draw_cards(state, actor_id, 1)
            if actor_id in state["shouted_adda_ids"] and len(state["hands"][actor_id]) > 1:
                state["shouted_adda_ids"].remove(actor_id)
            state["turns_played"] += 1
            state["last_action_en"] = f"{nick} drew a card."
            state["last_action_bn"] = f"{nick} একটি কার্ড তুলল।"
            if drawn and _card_playable(drawn[0], state["discard_pile"][-1], state["active_color"]):
                # Keep turn briefly? Even cleaner & snappier: advance turn immediately so rounds stay ultra-fast!
                pass
            self._step_turn(state, 1)
            return self._turn_transition(state)

        if action == "play_card":
            card_id = str(data.get("card_id", ""))
            hand = state["hands"][actor_id]
            card = next((c for c in hand if c["cid"] == card_id), None)
            if card is None:
                raise GameError("CARD_NOT_IN_HAND", "Card not found in your hand.", "এই কার্ডটি আপনার হাতে নেই।")
            top = state["discard_pile"][-1]
            if not _card_playable(card, top, state["active_color"]):
                raise GameError("INVALID_CARD", "Match the active color or number!", "রং অথবা সংখ্যা মিলিয়ে কার্ড ফেলুন!")

            chosen_color = str(data.get("chosen_color", "")).lower()
            if card["color"] == "wild":
                if chosen_color not in COLORS:
                    raise GameError("CHOOSE_COLOR", "Pick a color for your Wild card!", "ওয়াইল্ড কার্ডের জন্য একটি রং বাছুন!")
                new_color = chosen_color
            else:
                new_color = card["color"]

            hand.remove(card)
            state["discard_pile"].append(card)
            state["active_color"] = new_color
            state["turns_played"] += 1

            if len(hand) == 0:
                state["phase"] = "FINISHED"
                state["winner_id"] = actor_id
                return EngineTransition(state=state, clear_timer=True, finished=True)

            if len(hand) > 1 and actor_id in state["shouted_adda_ids"]:
                state["shouted_adda_ids"].remove(actor_id)

            val = card["value"]
            n_players = len(state["turn_order"])
            if val == "reverse":
                if n_players == 2:
                    state["last_action_en"] = f"{nick} played Reverse (Skip)!"
                    state["last_action_bn"] = f"{nick} রিভার্স খেলেছে (স্কিপ)!"
                    self._step_turn(state, 2)
                else:
                    state["direction"] *= -1
                    state["last_action_en"] = f"{nick} reversed the turn order! 🔄"
                    state["last_action_bn"] = f"{nick} খেলার দিক ঘুরিয়ে দিয়েছে! 🔄"
                    self._step_turn(state, 1)
            elif val == "skip":
                skipped_idx = (state["turn_index"] + state["direction"]) % n_players
                skipped_nick = players.get(state["turn_order"][skipped_idx])
                sn = skipped_nick.nickname if skipped_nick else "Player"
                state["last_action_en"] = f"{nick} skipped {sn}! ⏭️"
                state["last_action_bn"] = f"{nick} {sn}-এর পালা স্কিপ করে দিয়েছে! ⏭️"
                self._step_turn(state, 2)
            elif val == "draw2":
                victim_idx = (state["turn_index"] + state["direction"]) % n_players
                victim_id = state["turn_order"][victim_idx]
                self._draw_cards(state, victim_id, 2)
                vn = players[victim_id].nickname if victim_id in players else "Player"
                state["last_action_en"] = f"{nick} hit {vn} with +2 cards! 💥"
                state["last_action_bn"] = f"{nick} {vn}-কে +২ কার্ড দিয়েছে! 💥"
                self._step_turn(state, 2)
            elif val == "wild4":
                victim_idx = (state["turn_index"] + state["direction"]) % n_players
                victim_id = state["turn_order"][victim_idx]
                self._draw_cards(state, victim_id, 4)
                vn = players[victim_id].nickname if victim_id in players else "Player"
                state["last_action_en"] = f"{nick} dropped WILD +4 on {vn} ({new_color.upper()})! 🔥"
                state["last_action_bn"] = f"{nick} {vn}-কে ওয়াইল্ড +৪ দিয়েছে! 🔥"
                self._step_turn(state, 2)
            elif val == "wild":
                state["last_action_en"] = f"{nick} switched color to {new_color.upper()}! 🎨"
                state["last_action_bn"] = f"{nick} রং বদলে দিয়েছে! 🎨"
                self._step_turn(state, 1)
            else:
                state["last_action_en"] = f"{nick} played {new_color.upper()} {val}."
                state["last_action_bn"] = f"{nick} {val} কার্ড খেলেছে।"
                self._step_turn(state, 1)

            return self._turn_transition(state)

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
        self._draw_cards(state, cur, 1)
        nick = players[cur].nickname if cur in players else "Player"
        state["last_action_en"] = f"{nick} timed out and drew 1 card."
        state["last_action_bn"] = f"সময় শেষ! {nick} ১টি কার্ড তুলেছে।"
        self._step_turn(state, 1)
        return self._turn_transition(state)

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
        return self._turn_transition(state)

    def serialize_public_state(
        self, state: dict[str, Any], players: dict[str, RoomPlayer]
    ) -> dict[str, Any]:
        return {
            "game_id": self.game_id,
            "phase": state["phase"],
            "turn_order": list(state["turn_order"]),
            "current_turn_player_id": state["turn_order"][state["turn_index"]] if state["turn_order"] else None,
            "direction": state["direction"],
            "top_card": state["discard_pile"][-1],
            "active_color": state["active_color"],
            "draw_pile_count": len(state["draw_pile"]),
            "hand_counts": {pid: len(cards) for pid, cards in state["hands"].items()},
            "shouted_adda_ids": list(state["shouted_adda_ids"]),
            "last_action_en": state["last_action_en"],
            "last_action_bn": state["last_action_bn"],
            "settings": state["settings"],
        }

    def serialize_private_state(self, state: dict[str, Any], player_id: str) -> dict[str, Any]:
        hand = state["hands"].get(player_id, [])
        top = state["discard_pile"][-1]
        active_color = state["active_color"]
        return {
            "hand": [
                {**c, "playable": _card_playable(c, top, active_color)}
                for c in hand
            ],
            "is_my_turn": bool(
                state["turn_order"] and state["turn_order"][state["turn_index"]] == player_id
            ),
            "has_shouted_adda": player_id in state["shouted_adda_ids"],
        }

    def build_results(
        self, state: dict[str, Any], players: dict[str, RoomPlayer]
    ) -> MatchResultData:
        winner_id = state.get("winner_id")
        if winner_id is None and state["hands"]:
            winner_id = min(state["hands"].keys(), key=lambda pid: len(state["hands"][pid]))
        winner_name = players[winner_id].nickname if winner_id in players else "Champion"

        scores: list[dict[str, Any]] = []
        for p in sorted(players.values(), key=lambda x: x.joined_order):
            cards_left = len(state["hands"].get(p.id, []))
            won = p.id == winner_id
            pts = 150 if won else max(10, 90 - cards_left * 10)
            scores.append(
                {
                    "player_id": p.id,
                    "nickname": p.nickname,
                    "avatar_id": p.avatar_id,
                    "role": f"{cards_left} cards" if not won else "Winner",
                    "is_winner": won,
                    "score": pts,
                    "round_points": pts,
                }
            )
        scores.sort(key=lambda x: (-x["score"], x["nickname"]))

        return MatchResultData(
            winner_summary_en=f"{winner_name} shouted ADDA and cleared their hand!",
            winner_summary_bn=f"{winner_name} সব কার্ড শেষ করে রংকার্ড চ্যাম্পিয়ন!",
            rounds_played=max(1, state["turns_played"]),
            player_scores=scores,
            result_payload={
                "funny_message_en": "Friendships tested by +4 cards—time for a rematch!",
                "funny_message_bn": "+৪ কার্ডের ঝড় সামলে দারুণ জয়—আরেক রাউন্ড নাকি?",
            },
        )

    def _draw_cards(self, state: dict[str, Any], player_id: str, count: int) -> list[dict[str, str]]:
        drawn: list[dict[str, str]] = []
        for _ in range(count):
            if not state["draw_pile"]:
                if len(state["discard_pile"]) <= 1:
                    next_gen = int(state.get("deck_generation", 1)) + 1
                    state["deck_generation"] = next_gen
                    state["draw_pile"] = _build_deck(deck_copies=1, generation=next_gen)
                else:
                    top = state["discard_pile"][-1]
                    recycled = state["discard_pile"][:-1]
                    RNG.shuffle(recycled)
                    state["draw_pile"] = recycled
                    state["discard_pile"] = [top]
            card = state["draw_pile"].pop()
            state["hands"].setdefault(player_id, []).append(card)
            drawn.append(card)
        return drawn

    def _step_turn(self, state: dict[str, Any], steps: int) -> None:
        n = len(state["turn_order"])
        state["turn_index"] = (state["turn_index"] + state["direction"] * steps) % n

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
