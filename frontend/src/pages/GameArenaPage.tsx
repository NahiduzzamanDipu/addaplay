import React, { Suspense, lazy } from 'react';
import { RoomLayout } from '../components/room/RoomLayout';
import { useRoomStore } from '../store/useRoomStore';

type ArenaComponent = React.ComponentType<any>;

const ARENAS: Record<string, React.LazyExoticComponent<ArenaComponent>> = {
  guess_the_spy: lazy(() => import('../components/games/guess-the-spy/GuessTheSpyArena').then((module) => ({ default: module.GuessTheSpyArena }))),
  ludo: lazy(() => import('../components/games/ludo/LudoArena').then((module) => ({ default: module.LudoArena }))),
  killer_killer: lazy(() => import('../components/games/killer-killer/KillerKillerArena').then((module) => ({ default: module.KillerKillerArena }))),
  chor_police: lazy(() => import('../components/games/chor-police/ChorPoliceArena').then((module) => ({ default: module.ChorPoliceArena }))),
  draw_and_guess: lazy(() => import('../components/games/draw-and-guess/DrawAndGuessArena').then((module) => ({ default: module.DrawAndGuessArena }))),
  snakes_and_ladders: lazy(() => import('../components/games/snakes-and-ladders/SnakesAndLaddersArena').then((module) => ({ default: module.SnakesAndLaddersArena }))),
  housie_bingo: lazy(() => import('../components/games/housie-bingo/HousieBingoArena').then((module) => ({ default: module.HousieBingoArena }))),
  pass_the_bomb: lazy(() => import('../components/games/pass-the-bomb/PassTheBombArena').then((module) => ({ default: module.PassTheBombArena }))),
  uno: lazy(() => import('../components/games/uno/UnoArena').then((module) => ({ default: module.UnoArena }))),
  charades: lazy(() => import('../components/games/charades/CharadesArena').then((module) => ({ default: module.CharadesArena }))),
  gk_quiz: lazy(() => import('../components/games/gk-quiz/GkQuizArena').then((module) => ({ default: module.GkQuizArena }))),
  truth_or_dare: lazy(() => import('../components/games/truth-or-dare/TruthOrDareArena').then((module) => ({ default: module.TruthOrDareArena }))),
  most_likely_to: lazy(() => import('../components/games/most-likely-to/MostLikelyToArena').then((module) => ({ default: module.MostLikelyToArena }))),
};

const GameArenaInner: React.FC = () => {
  const { room, players, you, gamePublic, gamePrivate, timer, sendGameAction, sendReaction } =
    useRoomStore();

  if (!room || !you || !gamePublic || !gamePrivate) {
    return (
      <div className="py-16 text-center">
        <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-amber-400 border-t-transparent" />
      </div>
    );
  }

  const Arena = ARENAS[room.selected_game];
  if (!Arena) return null;

  const shared = {
    publicState: gamePublic,
    privateState: gamePrivate,
    players,
    you,
    timer,
    sendAction: sendGameAction,
  };

  return (
    <Suspense fallback={<div className="py-16 text-center text-sm font-semibold text-[var(--text-secondary)]">Loading game…</div>}>
      <Arena {...shared} sendReaction={sendReaction} />
    </Suspense>
  );
};

export const GameArenaPage: React.FC = () => (
  <RoomLayout>
    <div className="game-night-frame">
      <GameArenaInner />
    </div>
  </RoomLayout>
);
