from __future__ import annotations

from app.games.charades.engine import CharadesEngine
from app.games.gk_quiz.engine import GkQuizEngine
from app.games.guess_the_spy.engine import GuessTheSpyEngine
from app.games.imposter_word.engine import ImposterWordEngine
from app.games.mafia.engine import MafiaEngine
from app.games.most_likely_to.engine import MostLikelyToEngine
from app.games.never_have_i_ever.engine import NeverHaveIEverEngine
from app.games.registry import GAME_REGISTRY
from app.games.truth_or_dare.engine import TruthOrDareEngine
from app.games.uno.engine import UnoEngine
from app.games.word_association.engine import WordAssociationEngine

_REGISTERED = False


def register_all_games() -> None:
    global _REGISTERED
    if _REGISTERED:
        return
    GAME_REGISTRY.register(GuessTheSpyEngine())
    GAME_REGISTRY.register(ImposterWordEngine())
    GAME_REGISTRY.register(TruthOrDareEngine())
    GAME_REGISTRY.register(MostLikelyToEngine())
    GAME_REGISTRY.register(MafiaEngine())
    GAME_REGISTRY.register(UnoEngine())
    GAME_REGISTRY.register(CharadesEngine())
    GAME_REGISTRY.register(WordAssociationEngine())
    GAME_REGISTRY.register(NeverHaveIEverEngine())
    GAME_REGISTRY.register(GkQuizEngine())
    _REGISTERED = True
