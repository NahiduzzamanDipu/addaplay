import React from 'react';
import { RoomLayout } from '../components/room/RoomLayout';
import { GuessTheSpyArena } from '../components/games/guess-the-spy/GuessTheSpyArena';
import { LudoArena } from '../components/games/ludo/LudoArena';
import { KillerKillerArena } from '../components/games/killer-killer/KillerKillerArena';
import { ChorPoliceArena } from '../components/games/chor-police/ChorPoliceArena';
import { DrawAndGuessArena } from '../components/games/draw-and-guess/DrawAndGuessArena';
import { SnakesAndLaddersArena } from '../components/games/snakes-and-ladders/SnakesAndLaddersArena';
import { HousieBingoArena } from '../components/games/housie-bingo/HousieBingoArena';
import { PassTheBombArena } from '../components/games/pass-the-bomb/PassTheBombArena';
import { UnoArena } from '../components/games/uno/UnoArena';
import { CharadesArena } from '../components/games/charades/CharadesArena';
import { GkQuizArena } from '../components/games/gk-quiz/GkQuizArena';
import { TruthOrDareArena } from '../components/games/truth-or-dare/TruthOrDareArena';
import { MostLikelyToArena } from '../components/games/most-likely-to/MostLikelyToArena';
import { useRoomStore } from '../store/useRoomStore';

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

  const shared = {
    publicState: gamePublic,
    privateState: gamePrivate,
    players,
    you,
    timer,
    sendAction: sendGameAction,
  };

  switch (room.selected_game) {
    case 'guess_the_spy':
      return <GuessTheSpyArena {...shared} />;
    case 'ludo':
      return <LudoArena {...shared} />;
    case 'killer_killer':
      return <KillerKillerArena {...shared} />;
    case 'chor_police':
      return <ChorPoliceArena {...shared} />;
    case 'draw_and_guess':
      return <DrawAndGuessArena {...shared} />;
    case 'snakes_and_ladders':
      return <SnakesAndLaddersArena {...shared} />;
    case 'housie_bingo':
      return <HousieBingoArena {...shared} />;
    case 'pass_the_bomb':
      return <PassTheBombArena {...shared} />;
    case 'uno':
      return <UnoArena {...shared} />;
    case 'charades':
      return <CharadesArena {...shared} />;
    case 'gk_quiz':
      return <GkQuizArena {...shared} />;
    case 'truth_or_dare':
      return <TruthOrDareArena {...shared} />;
    case 'most_likely_to':
      return <MostLikelyToArena {...shared} sendReaction={sendReaction} />;
    default:
      return null;
  }
};

export const GameArenaPage: React.FC = () => (
  <RoomLayout>
    <GameArenaInner />
  </RoomLayout>
);
