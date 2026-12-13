from __future__ import annotations

from app.games.guess_the_spy.engine import GuessTheSpyEngine
from app.games.imposter_word.engine import ImposterWordEngine
from app.games.most_likely_to.engine import MostLikelyToEngine
from app.games.registry import GAME_REGISTRY
from app.games.truth_or_dare.engine import TruthOrDareEngine

_REGISTERED = False


def register_all_games() -> None:
    global _REGISTERED
    if _REGISTERED:
        return
    GAME_REGISTRY.register(GuessTheSpyEngine())
    GAME_REGISTRY.register(ImposterWordEngine())
    GAME_REGISTRY.register(TruthOrDareEngine())
    GAME_REGISTRY.register(MostLikelyToEngine())
    _REGISTERED = True
