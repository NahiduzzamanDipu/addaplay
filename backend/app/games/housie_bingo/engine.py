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


def _generate_bingo_ticket() -> list[list[int]]:
    """Generate a standard 5x5 B-I-N-G-O ticket (1–75) with 0 = FREE center."""
    cols: list[list[int]] = []
    for c in range(5):
        lo = c * 15 + 1
        hi = lo + 14
        col_nums = RNG.sample(range(lo, hi + 1), 5)
        cols.append(col_nums)
    grid = [[cols[c][r] for c in range(5)] for r in range(5)]
    grid[2][2] = 0  # FREE star
    return grid


def _has_corners(grid: list[list[int]], called: set[int]) -> bool:
    corners = [grid[0][0], grid[0][4], grid[4][0], grid[4][4]]
    return all(n == 0 or n in called for n in corners)


def _has_line(grid: list[list[int]], called: set[int]) -> bool:
    for r in range(5):
        if all(grid[r][c] == 0 or grid[r][c] in called for c in range(5)):
            return True
    for c in range(5):
        if all(grid[r][c] == 0 or grid[r][c] in called for r in range(5)):
            return True
    if all(grid[i][i] == 0 or grid[i][i] in called for i in range(5)):
        return True
    if all(grid[i][4 - i] == 0 or grid[i][4 - i] in called for i in range(5)):
        return True
    return False


def _has_full_house(grid: list[list[int]], called: set[int]) -> bool:
    return all(n == 0 or n in called for row in grid for n in row)


class HousieBingoEngine(BaseGameEngine):
    """Multiplayer Housie / Bingo (হাউজি / বিঙ্গো) with unique 5x5 tickets for 2–25 players."""

    game_id = "housie_bingo"
    meta = CATALOG_METADATA["housie_bingo"]

    def default_settings(self) -> dict[str, Any]:
        return {
            "auto_call_seconds": 6,  # 0 = manual host call
        }

    def validate_settings(self, settings: dict[str, Any], player_count: int) -> dict[str, Any]:
        base = {**self.default_settings(), **settings}
        sec = int(base.get("auto_call_seconds", 6))
        if sec not in (0, 4, 6, 8, 10):
            sec = max(0, min(15, sec))
        return {"auto_call_seconds": sec}

    def initialize(
        self,
        players: list[RoomPlayer],
        settings: dict[str, Any],
        content: dict[str, Any],
    ) -> EngineTransition:
        validated = self.validate_settings(settings, len(players))
        pids = [p.id for p in players]
        tickets = {pid: _generate_bingo_ticket() for pid in pids}
        marked = {pid: [0] for pid in pids}  # 0 (FREE) pre-marked
        deck = list(range(1, 76))
        RNG.shuffle(deck)

        state: dict[str, Any] = {
            "phase": "CALLING",
            "settings": validated,
            "player_ids": pids,
            "tickets": tickets,
            "marked": marked,
            "call_deck": deck,
            "called_numbers": [],
            "current_number": None,
            "prizes": {
                "corners": None,     # {player_id, nickname}
                "line": None,        # {player_id, nickname}
                "full_house": None,  # {player_id, nickname}
            },
            "scores": {pid: 0 for pid in pids},
            "timer_token": _new_token(),
        }
        return self._call_next_number(state)

    def handle_action(
        self,
        state: dict[str, Any],
        actor_id: str,
        action: str,
        data: dict[str, Any],
        is_host: bool,
        players: dict[str, RoomPlayer],
    ) -> EngineTransition:
        if state["phase"] != "CALLING":
            raise GameError("GAME_OVER", "This Bingo match has ended.", "হাউজি খেলা শেষ হয়ে গেছে।")

        if action == "call_next":
            if not is_host:
                raise GameError("HOST_ONLY", "Only the Host can call the next number.", "শুধুমাত্র হোস্ট পরের নম্বর ডাকতে পারবেন।", 403)
            return self._call_next_number(state)

        if action == "mark_cell":
            num = int(data.get("number", -1))
            if num <= 0:
                return EngineTransition(state=state)
            if num not in state["called_numbers"]:
                raise GameError("NOT_CALLED", f"Number {num} has not been called yet!", f"{num} নম্বরটি এখনো ডাকা হয়নি!")
            ticket = state["tickets"].get(actor_id, [])
            on_ticket = any(num in row for row in ticket)
            if not on_ticket:
                raise GameError("NOT_ON_TICKET", "That number is not on your ticket.", "এই নম্বরটি আপনার টিকিটে নেই।")
            marks = state["marked"].setdefault(actor_id, [0])
            if num not in marks:
                marks.append(num)
            return EngineTransition(state=state)

        if action == "claim_prize":
            prize = str(data.get("prize", ""))
            if prize not in ("corners", "line", "full_house"):
                raise GameError("INVALID_PRIZE", "Unknown Bingo prize claim.", "অজানা পুরস্কার।")
            if state["prizes"].get(prize) is not None:
                raise GameError("ALREADY_CLAIMED", "Someone already claimed that prize!", "এই পুরস্কারটি ইতোমধ্যেই অন্য কেউ জিতে নিয়েছে!")

            ticket = state["tickets"].get(actor_id)
            if not ticket:
                raise GameError("NO_TICKET", "Ticket not found.", "টিকিট পাওয়া যায়নি।")

            called_set = set(state["called_numbers"])
            valid = (
                _has_corners(ticket, called_set)
                if prize == "corners"
                else _has_line(ticket, called_set)
                if prize == "line"
                else _has_full_house(ticket, called_set)
            )
            if not valid:
                raise GameError(
                    "INVALID_CLAIM",
                    "Not complete yet! Wait until all required numbers are called.",
                    "এখনো সম্পূর্ণ হয়নি! সব দরকারি নম্বর ডাকা হওয়া পর্যন্ত অপেক্ষা করুন।",
                )

            nick = players[actor_id].nickname if actor_id in players else "Player"
            pts_map = {"corners": 100, "line": 150, "full_house": 300}
            label_map = {
                "corners": ("Four Corners", "চার কোণা"),
                "line": ("Full Line", "এক লাইন"),
                "full_house": ("FULL HOUSE / BINGO!", "ফুল হাউস / বিঙ্গো!"),
            }
            state["prizes"][prize] = {"player_id": actor_id, "nickname": nick}
            state["scores"][actor_id] = state["scores"].get(actor_id, 0) + pts_map[prize]
            l_en, l_bn = label_map[prize]
            ev = EngineEvent(
                kind="bingo_prize",
                text_en=f"🎉 BINGO! {nick} won {l_en} (+{pts_map[prize]} pts)!",
                text_bn=f"🎉 বিঙ্গো! {nick} জিতে নিল {l_bn} (+{pts_map[prize]} পয়েন্ট)!",
            )

            if prize == "full_house":
                state["phase"] = "FINISHED"
                return EngineTransition(state=state, events=[ev], clear_timer=True, finished=True)
            return EngineTransition(state=state, events=[ev])

        raise GameError("UNKNOWN_ACTION", f"Unsupported action '{action}'.", f"অজানা অ্যাকশন '{action}'।")

    def handle_timeout(
        self,
        state: dict[str, Any],
        expected_phase: str,
        timer_token: str,
        players: dict[str, RoomPlayer],
    ) -> EngineTransition:
        if state["phase"] != "CALLING" or state.get("timer_token") != timer_token:
            return EngineTransition(state=state)
        return self._call_next_number(state)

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
            "current_number": state["current_number"],
            "called_numbers": list(state["called_numbers"]),
            "remaining_count": len(state["call_deck"]),
            "prizes": dict(state["prizes"]),
            "scores": dict(state["scores"]),
            "settings": state["settings"],
        }

    def serialize_private_state(self, state: dict[str, Any], player_id: str) -> dict[str, Any]:
        ticket = state["tickets"].get(player_id, [])
        called_set = set(state["called_numbers"])
        return {
            "ticket": ticket,
            "marked": list(state["marked"].get(player_id, [0])),
            "can_claim_corners": state["prizes"]["corners"] is None and bool(ticket) and _has_corners(ticket, called_set),
            "can_claim_line": state["prizes"]["line"] is None and bool(ticket) and _has_line(ticket, called_set),
            "can_claim_full_house": state["prizes"]["full_house"] is None and bool(ticket) and _has_full_house(ticket, called_set),
        }

    def build_results(
        self, state: dict[str, Any], players: dict[str, RoomPlayer]
    ) -> MatchResultData:
        fh = state["prizes"].get("full_house")
        top = max(state["scores"].values(), default=0)
        winners: list[str] = []
        rows: list[dict[str, Any]] = []
        for p in sorted(players.values(), key=lambda x: x.joined_order):
            pts = int(state["scores"].get(p.id, 0))
            won = (fh is not None and fh["player_id"] == p.id) or (fh is None and pts == top and top > 0)
            if won:
                winners.append(p.nickname)
            rows.append(
                {
                    "player_id": p.id,
                    "nickname": p.nickname,
                    "avatar_id": p.avatar_id,
                    "role": "FULL HOUSE 🏆" if (fh and fh["player_id"] == p.id) else f"{pts} pts",
                    "is_winner": won,
                    "score": pts,
                    "round_points": pts,
                }
            )
        rows.sort(key=lambda x: (-x["score"], x["nickname"]))
        champ = ", ".join(winners) if winners else (rows[0]["nickname"] if rows else "Everyone")

        return MatchResultData(
            winner_summary_en=f"BINGO!! {champ} Wins Housie / Bingo! 🎟️",
            winner_summary_bn=f"বিঙ্গো!! {champ} হাউজি / বিঙ্গো জিতে নিয়েছে! 🎟️",
            rounds_played=len(state["called_numbers"]),
            player_scores=rows,
            result_payload={
                "prizes": state["prizes"],
                "funny_message_en": "Lightning fingers on the ticket—Eid Housie champion!",
                "funny_message_bn": "টিকিটে বিদ্যুতের গতিতে দাগ—ঈদের আসল হাউজি চ্যাম্পিয়ন!",
            },
        )

    # ── Helpers ───────────────────────────────────────────────────────────

    def _call_next_number(self, state: dict[str, Any]) -> EngineTransition:
        if not state["call_deck"]:
            state["phase"] = "FINISHED"
            return EngineTransition(state=state, clear_timer=True, finished=True)
        num = state["call_deck"].pop()
        state["current_number"] = num
        state["called_numbers"].append(num)
        auto_sec = int(state["settings"].get("auto_call_seconds", 6))
        token = _new_token()
        state["timer_token"] = token
        next_timer = (
            TimerSpec(phase="CALLING", seconds=float(auto_sec), timer_token=token)
            if auto_sec > 0
            else None
        )
        return EngineTransition(
            state=state,
            next_timer=next_timer,
            clear_timer=next_timer is None,
        )
