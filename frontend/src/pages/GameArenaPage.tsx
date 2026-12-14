import React from 'react';
import { RoomLayout } from '../components/room/RoomLayout';
import { GuessTheSpyArena } from '../components/games/guess-the-spy/GuessTheSpyArena';
import { ImposterWordArena } from '../components/games/imposter-word/ImposterWordArena';
import { TruthOrDareArena } from '../components/games/truth-or-dare/TruthOrDareArena';
import { MostLikelyToArena } from '../components/games/most-likely-to/MostLikelyToArena';
import { MafiaArena } from '../components/games/mafia/MafiaArena';
import { UnoArena } from '../components/games/uno/UnoArena';
import { CharadesArena } from '../components/games/charades/CharadesArena';
import { WordAssociationArena } from '../components/games/word-association/WordAssociationArena';
import { NeverHaveIEverArena } from '../components/games/never-have-i-ever/NeverHaveIEverArena';
import { GkQuizArena } from '../components/games/gk-quiz/GkQuizArena';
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
    case 'mafia':
      return (
        <MafiaArena
          publicState={gamePublic}
          privateState={gamePrivate}
          players={players}
          you={you}
          timer={timer}
          sendAction={sendGameAction}
        />
      );
    case 'uno':
      return (
        <UnoArena
          publicState={gamePublic}
          privateState={gamePrivate}
          players={players}
          you={you}
          timer={timer}
          sendAction={sendGameAction}
        />
      );
    case 'charades':
      return (
        <CharadesArena
          publicState={gamePublic}
          privateState={gamePrivate}
          players={players}
          you={you}
          timer={timer}
          sendAction={sendGameAction}
        />
      );
    case 'word_association':
      return (
        <WordAssociationArena
          publicState={gamePublic}
          privateState={gamePrivate}
          players={players}
          you={you}
          timer={timer}
          sendAction={sendGameAction}
        />
      );
    case 'never_have_i_ever':
      return (
        <NeverHaveIEverArena
          publicState={gamePublic}
          privateState={gamePrivate}
          players={players}
          you={you}
          timer={timer}
          sendAction={sendGameAction}
          sendReaction={sendReaction}
        />
      );
    case 'gk_quiz':
      return (
        <GkQuizArena
          publicState={gamePublic}
          privateState={gamePrivate}
          players={players}
          you={you}
          timer={timer}
          sendAction={sendGameAction}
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
