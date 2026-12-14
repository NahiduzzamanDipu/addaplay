from __future__ import annotations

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

RNG = secrets.SystemRandom()

QUIZ_BANK: list[dict[str, Any]] = [
    {
        "cat": "bangladesh",
        "q_en": "Which river is the longest river flowing through Bangladesh?",
        "q_bn": "বাংলাদেশের ওপর দিয়ে প্রবাহিত দীর্ঘতম নদী কোনটি?",
        "opts_en": ["Padma", "Meghna", "Jamuna", "Surma"],
        "opts_bn": ["পদ্মা", "মেঘনা", "যমুনা", "সুরমা"],
        "ans": 1,
    },
    {
        "cat": "bangladesh",
        "q_en": "What is the length of the main Padma Bridge?",
        "q_bn": "মূল পদ্মা সেতুর দৈর্ঘ্য কত কিলোমিটার?",
        "opts_en": ["4.8 km", "6.15 km", "7.5 km", "5.2 km"],
        "opts_bn": ["৪.৮ কিমি", "৬.১৫ কিমি", "৭.৫ কিমি", "৫.২ কিমি"],
        "ans": 1,
    },
    {
        "cat": "bangladesh",
        "q_en": "Which district of Bangladesh is most famous for Mishti Doi?",
        "q_bn": "মিষ্টি দইয়ের জন্য বাংলাদেশের কোন জেলা সবচেয়ে বিখ্যাত?",
        "opts_en": ["Comilla", "Bogura", "Rajshahi", "Sylhet"],
        "opts_bn": ["কুমিল্লা", "বগুড়া", "রাজশাহী", "সিলেট"],
        "ans": 1,
    },
    {
        "cat": "bangladesh",
        "q_en": "What is the national fruit of Bangladesh?",
        "q_bn": "বাংলাদেশের জাতীয় ফল কোনটি?",
        "opts_en": ["Mango", "Litchi", "Jackfruit", "Guava"],
        "opts_bn": ["আম", "লিচু", "কাঁঠাল", "পেয়ারা"],
        "ans": 2,
    },
    {
        "cat": "bangladesh",
        "q_en": "Which UNESCO World Heritage mangrove forest lies in southern Bangladesh?",
        "q_bn": "বাংলাদেশের দক্ষিণে অবস্থিত ইউনেস্কো বিশ্ব ঐতিহ্য ম্যানগ্রোভ বন কোনটি?",
        "opts_en": ["Lawachara", "Ratargul", "Sundarbans", "Bhawal"],
        "opts_bn": ["লাউয়াছড়া", "রাতারগুল", "সুন্দরবন", "ভাওয়াল"],
        "ans": 2,
    },
    {
        "cat": "cricket",
        "q_en": "In which year did Bangladesh play its inaugural Test cricket match?",
        "q_bn": "বাংলাদেশ কত সালে তাদের প্রথম টেস্ট ক্রিকেট ম্যাচ খেলে?",
        "opts_en": ["1997", "1999", "2000", "2003"],
        "opts_bn": ["১৯৯৭", "১৯৯৯", "২০০০", "২০০৩"],
        "ans": 2,
    },
    {
        "cat": "cricket",
        "q_en": "Who scored Bangladesh's first-ever Test century?",
        "q_bn": "বাংলাদেশের হয়ে প্রথম টেস্ট সেঞ্চুরি কে করেন?",
        "opts_en": ["Habibul Bashar", "Aminul Islam Bulbul", "Mohammad Ashraful", "Tamim Iqbal"],
        "opts_bn": ["হাবিবুল বাশার", "আমিনুল ইসলাম বুলবুল", "মোহাম্মদ আশরাফুল", "তামিম ইকবাল"],
        "ans": 1,
    },
    {
        "cat": "cricket",
        "q_en": "Which Bangladeshi cricketer won the ICC U-19 World Cup as captain in 2020?",
        "q_bn": "২০২০ সালে অনূর্ধ্ব-১৯ ক্রিকেট বিশ্বকাপ জয়ী বাংলাদেশ দলের অধিনায়ক কে ছিলেন?",
        "opts_en": ["Akbar Ali", "Towhid Hridoy", "Shoriful Islam", "Tanzid Hasan"],
        "opts_bn": ["আকবর আলী", "তাওহীদ হৃদয়", "শরিফুল ইসলাম", "তানজিদ হাসান"],
        "ans": 0,
    },
    {
        "cat": "culture",
        "q_en": "Comilla is famously known across Bangladesh for which sweet?",
        "q_bn": "কুমিল্লা কোন মিষ্টির জন্য দেশজুড়ে বিখ্যাত?",
        "opts_en": ["Chomchom", "Rasmalai", "Kachagolla", "Balish Mishti"],
        "opts_bn": ["চমচম", "রসমালাই", "কাঁচাগোল্লা", "বালিশ মিষ্টি"],
        "ans": 1,
    },
    {
        "cat": "culture",
        "q_en": "Which traditional winter festival celebrates kite flying in Old Dhaka?",
        "q_bn": "পুরান ঢাকার ঐতিহ্যবাহী ঘুড়ি ওড়ানোর উৎসবের নাম কী?",
        "opts_en": ["Nabanna", "Shakrain", "Pahela Falgun", "Poush Mela"],
        "opts_bn": ["নবান্ন", "সাকরাইন", "পহেলা ফাল্গুন", "পৌষ মেলা"],
        "ans": 1,
    },
    {
        "cat": "culture",
        "q_en": "Which Bangladeshi city is nicknamed the 'City of Tea Gardens'?",
        "q_bn": "বাংলাদেশের কোন শহরকে 'চা বাগানের শহর' বলা হয়?",
        "opts_en": ["Chattogram", "Sylhet", "Rangpur", "Khulna"],
        "opts_bn": ["চট্টগ্রাম", "সিলেট", "রংপুর", "খুলনা"],
        "ans": 1,
    },
    {
        "cat": "culture",
        "q_en": "Who wrote the national anthem of Bangladesh, 'Amar Shonar Bangla'?",
        "q_bn": "বাংলাদেশের জাতীয় সংগীত 'আমার সোনার বাংলা'-এর রচয়িতা কে?",
        "opts_en": ["Kazi Nazrul Islam", "Rabindranath Tagore", "Jibanananda Das", "Lalon Shah"],
        "opts_bn": ["কাজী নজরুল ইসলাম", "রবীন্দ্রনাথ ঠাকুর", "জীবনানন্দ দাশ", "লালন শাহ"],
        "ans": 1,
    },
    {
        "cat": "world",
        "q_en": "Which planet in our solar system is known as the Red Planet?",
        "q_bn": "সৌরজগতের কোন গ্রহকে লাল গ্রহ বলা হয়?",
        "opts_en": ["Venus", "Mars", "Jupiter", "Saturn"],
        "opts_bn": ["শুক্র", "মঙ্গল", "বৃহস্পতি", "শনি"],
        "ans": 1,
    },
    {
        "cat": "world",
        "q_en": "Which country has the world's longest natural unbroken sea beach?",
        "q_bn": "বিশ্বের দীর্ঘতম অবিচ্ছিন্ন প্রাকৃতিক সমুদ্রসৈকত কোন দেশে?",
        "opts_en": ["Australia", "Brazil", "Bangladesh", "Indonesia"],
        "opts_bn": ["অস্ট্রেলিয়া", "ব্রাজিল", "বাংলাদেশ", "ইন্দোনেশিয়া"],
        "ans": 2,
    },
    {
        "cat": "world",
        "q_en": "What is the capital city of Japan?",
        "q_bn": "জাপানের রাজধানীর নাম কী?",
        "opts_en": ["Kyoto", "Osaka", "Tokyo", "Seoul"],
        "opts_bn": ["কিয়োতো", "ওসাকা", "টোকিও", "সিউল"],
        "ans": 2,
    },
    {
        "cat": "world",
        "q_en": "How many players are on a standard football (soccer) team on the pitch?",
        "q_bn": "ফুটবল খেলায় প্রতিটি দলের মাঠে কতজন খেলোয়াড় থাকে?",
        "opts_en": ["9", "10", "11", "12"],
        "opts_bn": ["৯ জন", "১০ জন", "১১ জন", "১২ জন"],
        "ans": 2,
    },
    {
        "cat": "bangladesh",
        "q_en": "On which date is International Mother Language Day observed globally?",
        "q_bn": "আন্তর্জাতিক মাতৃভাষা দিবস কোন তারিখে পালিত হয়?",
        "opts_en": ["16 December", "26 March", "21 February", "14 April"],
        "opts_bn": ["১৬ ডিসেম্বর", "২৬ মার্চ", "২১ ফেব্রুয়ারি", "১৪ এপ্রিল"],
        "ans": 2,
    },
    {
        "cat": "culture",
        "q_en": "Which famous Dhaka university landmark is known for its iconic red architecture?",
        "q_bn": "লাল ইটের ঐতিহ্যবাহী স্থাপত্যের জন্য ঢাকা বিশ্ববিদ্যালয়ের কোন ভবনটি বিখ্যাত?",
        "opts_en": ["Curzon Hall", "Aparajeyo Bangla", "TSC", "Shilpakala"],
        "opts_bn": ["কার্জন হল", "অপরাজেয় বাংলা", "টিএসসি", "শিল্পকলা"],
        "ans": 0,
    },
]


def _new_token() -> str:
    return secrets.token_hex(6)


class GkQuizEngine(BaseGameEngine):
    game_id = "gk_quiz"
    meta = CATALOG_METADATA["gk_quiz"]

    def default_settings(self) -> dict[str, Any]:
        return {
            "total_questions": 8,
            "question_seconds": 20,
            "category": "all",
        }

    def validate_settings(self, settings: dict[str, Any], player_count: int) -> dict[str, Any]:
        base = {**self.default_settings(), **settings}
        return {
            "total_questions": max(3, min(15, int(base.get("total_questions", 8)))),
            "question_seconds": max(10, min(45, int(base.get("question_seconds", 20)))),
            "category": str(base.get("category", "all")),
        }

    def initialize(
        self,
        players: list[RoomPlayer],
        settings: dict[str, Any],
        content: dict[str, Any],
    ) -> EngineTransition:
        validated = self.validate_settings(settings, len(players))
        cat = validated["category"]
        pool = [q for q in QUIZ_BANK if cat == "all" or q["cat"] == cat]
        if len(pool) < validated["total_questions"]:
            pool = list(QUIZ_BANK)
        RNG.shuffle(pool)

        pids = [p.id for p in players]
        state: dict[str, Any] = {
            "phase": "QUESTION_ACTIVE",
            "settings": validated,
            "question_index": 0,
            "total_questions": min(validated["total_questions"], len(pool)),
            "deck": pool,
            "player_ids": pids,
            "current_question": None,
            "question_started_at": 0.0,
            "answers": {},  # pid -> {opt, elapsed}
            "scores": {pid: 0 for pid in pids},
            "streaks": {pid: 0 for pid in pids},
            "correct_counts": {pid: 0 for pid in pids},
            "last_reveal": None,
            "timer_token": _new_token(),
        }
        return self._start_next_question(state)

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

        if action == "submit_answer":
            if phase != "QUESTION_ACTIVE":
                raise GameError("WRONG_PHASE", "Answer window closed.", "উত্তর দেওয়ার সময় শেষ।")
            if actor_id in state["answers"]:
                raise GameError("ALREADY_ANSWERED", "Answer already locked in!", "আপনার উত্তর ইতোমধ্যেই জমা হয়েছে!")
            opt = int(data.get("option_index", -1))
            if opt not in (0, 1, 2, 3):
                raise GameError("INVALID_OPTION", "Pick one of the 4 choices.", "৪টি অপশনের একটি বেছে নিন।")
            elapsed = max(0.0, time.monotonic() - float(state["question_started_at"]))
            state["answers"][actor_id] = {"opt": opt, "elapsed": elapsed}
            eligible = [
                pid for pid in state["player_ids"]
                if pid in players and players[pid].connection_status != "disconnected"
            ]
            if eligible and all(pid in state["answers"] for pid in eligible):
                return self._reveal_question(state, players)
            return EngineTransition(state=state)

        if action in ("end_question", "next_question", "advance_phase"):
            if not is_host:
                raise GameError("HOST_ONLY", "Only the host can advance.", "শুধুমাত্র হোস্ট এগোতে পারবেন।", 403)
            if phase == "QUESTION_ACTIVE":
                return self._reveal_question(state, players)
            if phase == "QUESTION_REVEAL":
                if state["question_index"] >= state["total_questions"]:
                    state["phase"] = "FINISHED"
                    return EngineTransition(state=state, clear_timer=True, finished=True)
                return self._start_next_question(state)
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
        if expected_phase == "QUESTION_ACTIVE":
            return self._reveal_question(state, players)
        if expected_phase == "QUESTION_REVEAL":
            if state["question_index"] >= state["total_questions"]:
                state["phase"] = "FINISHED"
                return EngineTransition(state=state, clear_timer=True, finished=True)
            return self._start_next_question(state)
        return EngineTransition(state=state)

    def handle_player_leave(
        self, state: dict[str, Any], player_id: str, players: dict[str, RoomPlayer]
    ) -> EngineTransition:
        if state["phase"] == "FINISHED":
            return EngineTransition(state=state)
        if player_id in state["player_ids"]:
            state["player_ids"].remove(player_id)
        return EngineTransition(state=state)

    def serialize_public_state(
        self, state: dict[str, Any], players: dict[str, RoomPlayer]
    ) -> dict[str, Any]:
        q = state["current_question"]
        safe_q = (
            {
                "cat": q["cat"],
                "q_en": q["q_en"],
                "q_bn": q["q_bn"],
                "opts_en": q["opts_en"],
                "opts_bn": q["opts_bn"],
            }
            if q
            else None
        )
        return {
            "game_id": self.game_id,
            "phase": state["phase"],
            "question_number": state["question_index"],
            "total_questions": state["total_questions"],
            "current_question": safe_q,
            "answered_ids": list(state["answers"].keys()),
            "player_count": len(state["player_ids"]),
            "scores": dict(state["scores"]),
            "streaks": dict(state["streaks"]),
            "last_reveal": state["last_reveal"] if state["phase"] in ("QUESTION_REVEAL", "FINISHED") else None,
            "settings": state["settings"],
        }

    def serialize_private_state(self, state: dict[str, Any], player_id: str) -> dict[str, Any]:
        ans = state["answers"].get(player_id)
        return {
            "my_option": ans["opt"] if ans else None,
            "my_streak": state["streaks"].get(player_id, 0),
        }

    def build_results(
        self, state: dict[str, Any], players: dict[str, RoomPlayer]
    ) -> MatchResultData:
        top_score = max(state["scores"].values(), default=0)
        winners: list[str] = []
        scores: list[dict[str, Any]] = []
        for p in sorted(players.values(), key=lambda x: x.joined_order):
            pts = int(state["scores"].get(p.id, 0))
            won = pts == top_score and top_score > 0
            if won:
                winners.append(p.nickname)
            cc = state["correct_counts"].get(p.id, 0)
            scores.append(
                {
                    "player_id": p.id,
                    "nickname": p.nickname,
                    "avatar_id": p.avatar_id,
                    "role": f"{cc}/{state['total_questions']} correct",
                    "is_winner": won,
                    "score": pts,
                    "round_points": pts,
                }
            )
        scores.sort(key=lambda x: (-x["score"], x["nickname"]))
        champ = ", ".join(winners) if winners else (scores[0]["nickname"] if scores else "Everyone")

        return MatchResultData(
            winner_summary_en=f"{champ} is the AddaPlay Quiz Champion! 🧠",
            winner_summary_bn=f"{champ} আড্ডা কুইজ চ্যাম্পিয়ন! 🧠",
            rounds_played=state["question_index"],
            player_scores=scores,
            result_payload={
                "funny_message_en": "Lightning fingers and encyclopedic Bangladeshi brainpower!",
                "funny_message_bn": "বিদ্যুৎ গতির উত্তর আর দারুণ সাধারণ জ্ঞান!",
            },
        )

    def _start_next_question(self, state: dict[str, Any]) -> EngineTransition:
        q = state["deck"][state["question_index"] % len(state["deck"])]
        state["question_index"] += 1
        state["current_question"] = q
        state["question_started_at"] = time.monotonic()
        state["answers"] = {}
        state["last_reveal"] = None
        state["phase"] = "QUESTION_ACTIVE"
        token = _new_token()
        state["timer_token"] = token
        return EngineTransition(
            state=state,
            next_timer=TimerSpec(
                phase="QUESTION_ACTIVE",
                seconds=float(state["settings"]["question_seconds"]),
                timer_token=token,
            ),
        )

    def _reveal_question(
        self, state: dict[str, Any], players: dict[str, RoomPlayer]
    ) -> EngineTransition:
        q = state["current_question"]
        correct_opt = int(q["ans"])
        max_sec = float(state["settings"]["question_seconds"])
        dist = [0, 0, 0, 0]
        round_points: dict[str, int] = {}

        for pid in state["player_ids"]:
            ans = state["answers"].get(pid)
            if ans:
                opt = int(ans["opt"])
                if 0 <= opt < 4:
                    dist[opt] += 1
                if opt == correct_opt:
                    ratio = max(0.0, 1.0 - (float(ans["elapsed"]) / max_sec))
                    speed_bonus = int(round(ratio * 400))
                    streak = state["streaks"].get(pid, 0) + 1
                    state["streaks"][pid] = streak
                    state["correct_counts"][pid] = state["correct_counts"].get(pid, 0) + 1
                    earned = 500 + speed_bonus + min(300, (streak - 1) * 100)
                    state["scores"][pid] = state["scores"].get(pid, 0) + earned
                    round_points[pid] = earned
                else:
                    state["streaks"][pid] = 0
                    round_points[pid] = 0
            else:
                state["streaks"][pid] = 0
                round_points[pid] = 0

        state["last_reveal"] = {
            "correct_index": correct_opt,
            "correct_en": q["opts_en"][correct_opt],
            "correct_bn": q["opts_bn"][correct_opt],
            "distribution": dist,
            "round_points": round_points,
        }
        state["phase"] = "QUESTION_REVEAL"
        token = _new_token()
        state["timer_token"] = token
        return EngineTransition(
            state=state,
            events=[
                EngineEvent(
                    kind="quiz_reveal",
                    text_en=f"Correct Answer: {q['opts_en'][correct_opt]}!",
                    text_bn=f"সঠিক উত্তর: {q['opts_bn'][correct_opt]}!",
                )
            ],
            next_timer=TimerSpec(phase="QUESTION_REVEAL", seconds=8.0, timer_token=token),
        )
