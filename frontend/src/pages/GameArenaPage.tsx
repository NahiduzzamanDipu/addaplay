import React from 'react';
import { RoomLayout } from '../components/room/RoomLayout';
import { GuessTheSpyArena } from '../components/games/guess-the-spy/GuessTheSpyArena';
import { ImposterWordArena } from '../components/games/imposter-word/ImposterWordArena';
import { TruthOrDareArena } from '../components/games/truth-or-dare/TruthOrDareArena';
import { MostLikelyToArena } from '../components/games/most-likely-to/MostLikelyToArena';
import { useRoomStore } from '../store/useRoomStore';

const GameArenaInner: React.FC = () => {
  const { room, players, you, gamePublic, gamePrivate, timer, sendGameAction, sendReaction } =
    useRoomStore();

  if (!room || !you || !gamePublic || !gamePrivate) {
    return (
      <div className="py-16 text-center">
        <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-violet-500 border-t-transparent" />
      </div>
    );
  }

  switch (room.selected_game) {
    case 'guess_the_spy':
      return (
        <GuessTheSpyArena
          publicState={gamePublic}
          privateState={gamePrivate}
          players={players}
          you={you}
          timer={timer}
          sendAction={sendGameAction}
        />
      );
    case 'imposter_word':
      return (
        <ImposterWordArena
          publicState={gamePublic}
          privateState={gamePrivate}
          players={players}
          you={you}
          timer={timer}
          sendAction={sendGameAction}
        />
      );
    case 'truth_or_dare':
      return (
        <TruthOrDareArena
          publicState={gamePublic}
          privateState={gamePrivate}
          players={players}
          you={you}
          timer={timer}
          sendAction={sendGameAction}
        />
      );
    case 'most_likely_to':
      return (
        <MostLikelyToArena
          publicState={gamePublic}
          privateState={gamePrivate}
          players={players}
          you={you}
          timer={timer}
          sendAction={sendGameAction}
          sendReaction={sendReaction}
        />
      );
    default:
      return null;
  }
};

export const GameArenaPage: React.FC = () => (
  <RoomLayout>
    <GameArenaInner />
  </RoomLayout>
);
