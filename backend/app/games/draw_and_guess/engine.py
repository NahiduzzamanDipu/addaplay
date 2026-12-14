from __future__ import annotations

import re
import secrets
import time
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

DRAW_WORD_BANK: list[dict[str, Any]] = [
    {"en": "Rickshaw", "bn": "রিকশা", "aliases": ["riksha", "ricksha"], "cat_en": "Dhaka", "cat_bn": "ঢাকা"},
    {"en": "Mango", "bn": "আম", "aliases": ["aam", "am"], "cat_en": "Fruit", "cat_bn": "ফল"},
    {"en": "Boat", "bn": "নৌকা", "aliases": ["nouka", "nawka"], "cat_en": "Nature", "cat_bn": "প্রকৃতি"},
    {"en": "Cricket Bat", "bn": "ক্রিকেট ব্যাট", "aliases": ["bat", "cricket"], "cat_en": "Sports", "cat_bn": "খেলা"},
    {"en": "Umbrella", "bn": "ছাতা", "aliases": ["chata", "chhata"], "cat_en": "Daily", "cat_bn": "প্রতিদিন"},
    {"en": "Kite", "bn": "ঘুড়ি", "aliases": ["ghuri", "guri"], "cat_en": "Festival", "cat_bn": "উৎসব"},
    {"en": "Fish", "bn": "মাছ", "aliases": ["mach", "ilish", "hilsa", "মাছ"], "cat_en": "Food", "cat_bn": "খাবার"},
    {"en": "Tea Cup", "bn": "চায়ের কাপ", "aliases": ["cha", "tea", "cup", "চা"], "cat_en": "Adda", "cat_bn": "আড্ডা"},
    {"en": "Sun", "bn": "সূর্য", "aliases": ["surjo", "shurjo"], "cat_en": "Sky", "cat_bn": "আকাশ"},
    {"en": "Moon", "bn": "চাঁদ", "aliases": ["chad", "chand"], "cat_en": "Sky", "cat_bn": "আকাশ"},
    {"en": "House", "bn": "বাড়ি", "aliases": ["bari", "ghor", "home", "ঘর"], "cat_en": "Place", "cat_bn": "জায়গা"},
    {"en": "Tree", "bn": "গাছ", "aliases": ["gach", "gachh"], "cat_en": "Nature", "cat_bn": "প্রকৃতি"},
    {"en": "Football", "bn": "ফুটবল", "aliases": ["ball", "soccer", "বল"], "cat_en": "Sports", "cat_bn": "খেলা"},
    {"en": "Bicycle", "bn": "সাইকেল", "aliases": ["cycle", "bike"], "cat_en": "Ride", "cat_bn": "যানবাহন"},
    {"en": "Ice Cream", "bn": "আইসক্রিম", "aliases": ["icecream"], "cat_en": "Food", "cat_bn": "খাবার"},
    {"en": "Pizza", "bn": "পিজ্জা", "aliases": ["piza"], "cat_en": "Food", "cat_bn": "খাবার"},
    {"en": "Butterfly", "bn": "প্রজাপতি", "aliases": ["projapoti"], "cat_en": "Nature", "cat_bn": "প্রকৃতি"},
    {"en": "Crown", "bn": "মুকুট", "aliases": ["mukut", "king"], "cat_en": "Royal", "cat_bn": "রাজকীয়"},
    {"en": "Rocket", "bn": "রকেট", "aliases": ["roket"], "cat_en": "Space", "cat_bn": "মহাকাশ"},
    {"en": "Cat", "bn": "বিড়াল", "aliases": ["biral", "bilai", "meow"], "cat_en": "Animal", "cat_bn": "প্রাণী"},
    {"en": "Flower", "bn": "ফুল", "aliases": ["ful", "phul", "rose", "shapla"], "cat_en": "Nature", "cat_bn": "প্রকৃতি"},
    {"en": "Book", "bn": "বই", "aliases": ["boi"], "cat_en": "School", "cat_bn": "স্কুল"},
    {"en": "Phone", "bn": "ফোন", "aliases": ["mobile", "মোবাইল"], "cat_en": "Tech", "cat_bn": "প্রযুক্তি"},
    {"en": "Cake", "bn": "কেক", "aliases": ["birthday cake"], "cat_en": "Party", "cat_bn": "পার্টি"},
    {"en": "Glasses", "bn": "চশমা", "aliases": ["choshma", "chosma", "sunglasses"], "cat_en": "Daily", "cat_bn": "প্রতিদিন"},
    {"en": "Guitar", "bn": "গিটার", "aliases": ["giter", "gitar"], "cat_en": "Music", "cat_bn": "সংগীত"},
    {"en": "Bridge", "bn": "সেতু", "aliases": ["setu", "padma bridge", "পদ্মা সেতু"], "cat_en": "Place", "cat_bn": "জায়গা"},
    {"en": "Star", "bn": "তারা", "aliases": ["tara"], "cat_en": "Sky", "cat_bn": "আকাশ"},
    {"en": "Bus", "bn": "বাস", "aliases": ["baas"], "cat_en": "Ride", "cat_bn": "যানবাহন"},
    {"en": "Hat", "bn": "টুপি", "aliases": ["tupi", "cap"], "cat_en": "Daily", "cat_bn": "প্রতিদিন"},
    {"en": "Banana", "bn": "কলা", "aliases": ["kola"], "cat_en": "Fruit", "cat_bn": "ফল"},
    {"en": "Clock", "bn": "ঘড়ি", "aliases": ["ghori", "watch"], "cat_en": "Daily", "cat_bn": "প্রতিদিন"},
]


def _norm(text: str) -> str:
    return re.sub(r"[\s\-_'\".,!?]+", "", clean_text(text).lower())


def _new_token() -> str:
    return secrets.token_hex(6)


def _matches_word(guess: str, word_entry: dict[str, Any]) -> bool:
    ng = _norm(guess)
    if not ng:
        return False
    accepted = {_norm(word_entry["en"]), _norm(word_entry["bn"])}
    for alias in word_entry.get("aliases") or []:
        accepted.add(_norm(str(alias)))
    accepted.discard("")
    return ng in accepted


class DrawAndGuessEngine(BaseGameEngine):
    """Real-time synced canvas drawing & guessing (Skribbl-style) for 2–25 players."""

    game_id = "draw_and_guess"
    meta = CATALOG_METADATA["draw_and_guess"]

    def default_settings(self) -> dict[str, Any]:
        return {
            "total_turns": 6,
            "draw_seconds": 60,
        }

    def validate_settings(self, settings: dict[str, Any], player_count: int) -> dict[str, Any]:
        base = {**self.default_settings(), **settings}
        return {
            "total_turns": max(2, min(15, int(base.get("total_turns", 6)))),
            "draw_seconds": max(30, min(120, int(base.get("draw_seconds", 60)))),
        }

    def initialize(
        self,
        players: list[RoomPlayer],
        settings: dict[str, Any],
        content: dict[str, Any],
    ) -> EngineTransition:
        validated = self.validate_settings(settings, len(players))
        pids = [p.id for p in players]
        order = list(pids)
        RNG.shuffle(order)

        deck = list(DRAW_WORD_BANK)
        RNG.shuffle(deck)

        state: dict[str, Any] = {
            "phase": "WORD_PICK",
            "settings": validated,
            "player_ids": pids,
            "artist_order": order,
            "turn_index": 0,
            "total_turns": validated["total_turns"],
            "word_deck": deck,
            "deck_cursor": 0,
            "artist_id": order[0],
            "word_options": [],
            "current_word": None,
            "draw_started_at": 0.0,
            "strokes": [],  # [{color, width, points: [[x, y], ...]}]
            "guesses": [],  # [{player_id, nickname, text, correct}]
            "guessed_ids": [],
            "scores": {pid: 0 for pid in pids},
            "last_turn_points": {},
            "timer_token": _new_token(),
        }
        return self._enter_word_pick(state)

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
        artist_id = state["artist_id"]

        if action == "pick_word":
            if phase != "WORD_PICK":
                raise GameError("WRONG_PHASE", "Word has already been chosen.", "শব্দ ইতোমধ্যেই বেছে নেওয়া হয়েছে।")
            if actor_id != artist_id and not is_host:
                raise GameError("ONLY_ARTIST", "Only the active artist can choose the word.", "শুধুমাত্র আঁকিয়ে শব্দ বেছে নিতে পারবে।")
            idx = int(data.get("option_index", 0))
            options = state["word_options"]
            if not (0 <= idx < len(options)):
                idx = 0
            return self._start_drawing(state, options[idx], players)

        if action == "add_stroke":
            if phase != "DRAWING":
                raise GameError("WRONG_PHASE", "Drawing canvas is closed.", "এখন আঁকার সময় নয়।")
            if actor_id != artist_id:
                raise GameError("ONLY_ARTIST", "Only the Artist can draw on the canvas!", "শুধুমাত্র আঁকিয়ে ক্যানভাসে আঁকতে পারবে!")
            if len(state["strokes"]) >= 160:
                return EngineTransition(state=state)
            raw_pts = data.get("points")
            if not isinstance(raw_pts, list) or len(raw_pts) < 1:
                return EngineTransition(state=state)
            clean_pts: list[list[float]] = []
            for pt in raw_pts[:120]:
                if isinstance(pt, (list, tuple)) and len(pt) == 2:
                    x = round(max(0.0, min(1.0, float(pt[0]))), 4)
                    y = round(max(0.0, min(1.0, float(pt[1]))), 4)
                    clean_pts.append([x, y])
            if not clean_pts:
                return EngineTransition(state=state)
            color = str(data.get("color", "#FFFFFF"))[:20]
            if not re.match(r"^#[0-9A-Fa-f]{3,6}$", color):
                color = "#FFFFFF"
            width = max(2, min(20, int(data.get("width", 5))))
            state["strokes"].append({"color": color, "width": width, "points": clean_pts})
            return EngineTransition(state=state)

        if action == "undo_stroke":
            if phase != "DRAWING" or actor_id != artist_id:
                raise GameError("ONLY_ARTIST", "Only the Artist can undo.", "শুধুমাত্র আঁকিয়ে আনডু করতে পারবে।")
            if state["strokes"]:
                state["strokes"].pop()
            return EngineTransition(state=state)

        if action == "clear_canvas":
            if phase != "DRAWING" or actor_id != artist_id:
                raise GameError("ONLY_ARTIST", "Only the Artist can clear the board.", "শুধুমাত্র আঁকিয়ে বোর্ড মুছতে পারবে।")
            state["strokes"] = []
            return EngineTransition(state=state)

        if action == "submit_guess":
            if phase != "DRAWING":
                raise GameError("WRONG_PHASE", "Guessing is closed right now.", "অনুমান করার সময় এখন বন্ধ।")
            if actor_id == artist_id:
                raise GameError("ARTIST_CANNOT_GUESS", "The Artist cannot guess their own word!", "আঁকিয়ে নিজে উত্তর দিতে পারবে না!")
            if actor_id in state["guessed_ids"]:
                raise GameError("ALREADY_GUESSED", "You already guessed it right!", "আপনি ইতোমধ্যেই সঠিক উত্তর দিয়েছেন!")
            guess = clean_text(str(data.get("guess", "")))[:50]
            if not guess:
                raise GameError("EMPTY_GUESS", "Type a guess first!", "আগে একটি উত্তর লিখুন!")

            nick = players[actor_id].nickname if actor_id in players else "Player"
            word = state["current_word"]
            if word and _matches_word(guess, word):
                state["guessed_ids"].append(actor_id)
                elapsed = max(0.0, time.monotonic() - float(state["draw_started_at"]))
                max_sec = float(state["settings"]["draw_seconds"])
                speed_ratio = max(0.0, 1.0 - (elapsed / max_sec))
                pts = 80 + int(round(speed_ratio * 90))
                state["scores"][actor_id] = state["scores"].get(actor_id, 0) + pts
                state["scores"][artist_id] = state["scores"].get(artist_id, 0) + 35
                state["last_turn_points"][actor_id] = pts
                state["last_turn_points"][artist_id] = state["last_turn_points"].get(artist_id, 0) + 35
                state["guesses"].append(
                    {"player_id": actor_id, "nickname": nick, "text": "", "correct": True}
                )
                ev = EngineEvent(
                    kind="correct_guess",
                    text_en=f"🎉 {nick} guessed the word! (+{pts})",
                    text_bn=f"🎉 {nick} সঠিক উত্তর ধরে ফেলেছে! (+{pts})",
                )
                eligible_guessers = [
                    pid
                    for pid in state["player_ids"]
                    if pid != artist_id
                    and pid in players
                    and players[pid].connection_status != "disconnected"
                ]
                if eligible_guessers and all(pid in state["guessed_ids"] for pid in eligible_guessers):
                    tr = self._enter_turn_reveal(state)
                    tr.events.insert(0, ev)
                    return tr
                return EngineTransition(state=state, events=[ev])

            state["guesses"].append(
                {"player_id": actor_id, "nickname": nick, "text": guess, "correct": False}
            )
            return EngineTransition(state=state)

        if action in ("advance_phase", "next_turn"):
            if not is_host and actor_id != artist_id:
                raise GameError("HOST_ONLY", "Only the host can advance.", "শুধুমাত্র হোস্ট এগোতে পারবেন।", 403)
            if phase == "WORD_PICK" and state["word_options"]:
                return self._start_drawing(state, state["word_options"][0], players)
            if phase == "DRAWING":
                return self._enter_turn_reveal(state)
            if phase == "TURN_REVEAL":
                return self._next_turn_or_finish(state)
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
        if expected_phase == "WORD_PICK" and state["word_options"]:
            return self._start_drawing(state, state["word_options"][0], players)
        if expected_phase == "DRAWING":
            return self._enter_turn_reveal(state)
        if expected_phase == "TURN_REVEAL":
            return self._next_turn_or_finish(state)
        return EngineTransition(state=state)

    def handle_player_leave(
        self, state: dict[str, Any], player_id: str, players: dict[str, RoomPlayer]
    ) -> EngineTransition:
        if state["phase"] == "FINISHED":
            return EngineTransition(state=state)
        if player_id in state["player_ids"]:
            state["player_ids"].remove(player_id)
        if player_id in state["artist_order"]:
            state["artist_order"].remove(player_id)
        if len(state["player_ids"]) < 2:
            state["phase"] = "FINISHED"
            return EngineTransition(state=state, clear_timer=True, finished=True)
        if state["artist_id"] == player_id and state["phase"] in ("WORD_PICK", "DRAWING"):
            return self._enter_turn_reveal(state)
        return EngineTransition(state=state)

    def serialize_public_state(
        self, state: dict[str, Any], players: dict[str, RoomPlayer]
    ) -> dict[str, Any]:
        """NEVER leaks the secret drawing word during WORD_PICK or DRAWING!"""
        phase = state["phase"]
        word = state["current_word"]
        revealed_word = word if phase in ("TURN_REVEAL", "FINISHED") else None
        word_hint = (
            {
                "cat_en": word["cat_en"],
                "cat_bn": word["cat_bn"],
                "letter_count": len(word["en"].replace(" ", "")),
            }
            if word
            else None
        )
        return {
            "game_id": self.game_id,
            "phase": phase,
            "turn_number": state["turn_index"] + 1,
            "total_turns": state["total_turns"],
            "artist_id": state["artist_id"],
            "word_hint": word_hint,
            "revealed_word": revealed_word,
            "strokes": state["strokes"],
            "guesses": state["guesses"][-18:],
            "guessed_ids": list(state["guessed_ids"]),
            "scores": dict(state["scores"]),
            "last_turn_points": dict(state["last_turn_points"]) if phase == "TURN_REVEAL" else {},
            "settings": state["settings"],
        }

    def serialize_private_state(self, state: dict[str, Any], player_id: str) -> dict[str, Any]:
        is_artist = state["artist_id"] == player_id
        return {
            "is_artist": is_artist,
            "word_options": state["word_options"] if (is_artist and state["phase"] == "WORD_PICK") else [],
            "secret_word": state["current_word"] if is_artist else None,
            "has_guessed": player_id in state["guessed_ids"],
        }

    def build_results(
        self, state: dict[str, Any], players: dict[str, RoomPlayer]
    ) -> MatchResultData:
        scores_map = state["scores"]
        top = max(scores_map.values(), default=0)
        winners: list[str] = []
        rows: list[dict[str, Any]] = []
        for p in sorted(players.values(), key=lambda x: x.joined_order):
            pts = int(scores_map.get(p.id, 0))
            won = pts == top and top > 0
            if won:
                winners.append(p.nickname)
            rows.append(
                {
                    "player_id": p.id,
                    "nickname": p.nickname,
                    "avatar_id": p.avatar_id,
                    "role": "Master Artist 🎨" if won else f"{pts} pts",
                    "is_winner": won,
                    "score": pts,
                    "round_points": pts,
                }
            )
        rows.sort(key=lambda x: (-x["score"], x["nickname"]))
        champ = ", ".join(winners) if winners else (rows[0]["nickname"] if rows else "Everyone")

        return MatchResultData(
            winner_summary_en=f"{champ} Wins Draw & Guess! 🎨",
            winner_summary_bn=f"{champ} ছবি এঁকে বলো চ্যাম্পিয়ন! 🎨",
            rounds_played=state["turn_index"] + 1,
            player_scores=rows,
            result_payload={
                "funny_message_en": "Picasso-level sketches and lightning-fast guesses!",
                "funny_message_bn": "দারুণ সব আঁকা আর বিদ্যুতের গতিতে সঠিক অনুমান!",
            },
        )

    # ── Helpers ───────────────────────────────────────────────────────────

    def _draw_word_options(self, state: dict[str, Any]) -> list[dict[str, Any]]:
        deck = state["word_deck"]
        opts: list[dict[str, Any]] = []
        for _ in range(3):
            opts.append(deck[state["deck_cursor"] % len(deck)])
            state["deck_cursor"] += 1
        return opts

    def _enter_word_pick(self, state: dict[str, Any]) -> EngineTransition:
        order = state["artist_order"]
        state["artist_id"] = order[state["turn_index"] % len(order)]
        state["word_options"] = self._draw_word_options(state)
        state["current_word"] = None
        state["strokes"] = []
        state["guesses"] = []
        state["guessed_ids"] = []
        state["last_turn_points"] = {}
        state["phase"] = "WORD_PICK"
        token = _new_token()
        state["timer_token"] = token
        return EngineTransition(
            state=state,
            next_timer=TimerSpec(phase="WORD_PICK", seconds=12.0, timer_token=token),
        )

    def _start_drawing(
        self,
        state: dict[str, Any],
        chosen: dict[str, Any],
        players: dict[str, RoomPlayer],
    ) -> EngineTransition:
        state["current_word"] = chosen
        state["word_options"] = []
        state["phase"] = "DRAWING"
        state["draw_started_at"] = time.monotonic()
        token = _new_token()
        state["timer_token"] = token
        artist_nick = players[state["artist_id"]].nickname if state["artist_id"] in players else "Artist"
        return EngineTransition(
            state=state,
            events=[
                EngineEvent(
                    kind="drawing_started",
                    text_en=f"🎨 {artist_nick} is drawing! Type your guess fast!",
                    text_bn=f"🎨 {artist_nick} ছবি আঁকছে! দ্রুত উত্তর লিখে ফেলো!",
                )
            ],
            next_timer=TimerSpec(
                phase="DRAWING",
                seconds=float(state["settings"]["draw_seconds"]),
                timer_token=token,
            ),
        )

    def _enter_turn_reveal(self, state: dict[str, Any]) -> EngineTransition:
        state["phase"] = "TURN_REVEAL"
        token = _new_token()
        state["timer_token"] = token
        w = state["current_word"] or {"en": "?", "bn": "?"}
        return EngineTransition(
            state=state,
            events=[
                EngineEvent(
                    kind="word_revealed",
                    text_en=f"The word was: {w['en']} ({w['bn']})!",
                    text_bn=f"আসল শব্দটি ছিল: {w['bn']} ({w['en']})!",
                )
            ],
            next_timer=TimerSpec(phase="TURN_REVEAL", seconds=7.0, timer_token=token),
        )

    def _next_turn_or_finish(self, state: dict[str, Any]) -> EngineTransition:
        state["turn_index"] += 1
        if state["turn_index"] >= state["total_turns"] or not state["artist_order"]:
            state["phase"] = "FINISHED"
            return EngineTransition(state=state, clear_timer=True, finished=True)
        return self._enter_word_pick(state)
