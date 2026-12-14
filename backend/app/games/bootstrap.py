from __future__ import annotations

from app.games.charades.engine import CharadesEngine
from app.games.chor_police.engine import ChorPoliceEngine
from app.games.draw_and_guess.engine import DrawAndGuessEngine
from app.games.gk_quiz.engine import GkQuizEngine
from app.games.guess_the_spy.engine import GuessTheSpyEngine
from app.games.housie_bingo.engine import HousieBingoEngine
from app.games.killer_killer.engine import KillerKillerEngine
from app.games.ludo.engine import LudoEngine
from app.games.most_likely_to.engine import MostLikelyToEngine
from app.games.pass_the_bomb.engine import PassTheBombEngine
from app.games.registry import GAME_REGISTRY
from app.games.snakes_and_ladders.engine import SnakesAndLaddersEngine
from app.games.truth_or_dare.engine import TruthOrDareEngine
from app.games.uno.engine import UnoEngine

_REGISTERED = False


def register_all_games() -> None:
    global _REGISTERED
    if _REGISTERED:
        return
    GAME_REGISTRY.register(GuessTheSpyEngine())
    GAME_REGISTRY.register(LudoEngine())
    GAME_REGISTRY.register(KillerKillerEngine())
    GAME_REGISTRY.register(ChorPoliceEngine())
    GAME_REGISTRY.register(DrawAndGuessEngine())
    GAME_REGISTRY.register(SnakesAndLaddersEngine())
    GAME_REGISTRY.register(HousieBingoEngine())
    GAME_REGISTRY.register(PassTheBombEngine())
    GAME_REGISTRY.register(UnoEngine())
    GAME_REGISTRY.register(CharadesEngine())
    GAME_REGISTRY.register(GkQuizEngine())
    GAME_REGISTRY.register(TruthOrDareEngine())
    GAME_REGISTRY.register(MostLikelyToEngine())
    _REGISTERED = True
