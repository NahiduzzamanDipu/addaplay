import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion';
import {
  ArrowDownToLine,
  ArrowLeftRight,
  Check,
  CircleHelp,
  Dices,
  Hand,
  Sparkles,
  Swords,
  X,
} from 'lucide-react';
import { PartyButton, TimerPill } from '../../ui/Primitives';
import { PlayerAvatar } from '../../../lib/avatars';
import { soundEngine } from '../../../lib/sound';
import { useT } from '../../../store/usePrefsStore';
import type { ActiveTimerInfo, RoomPlayer } from '../../../types';
import { getUnoCardLabel, UnoCard, UnoCardBack, type UnoCardData } from './UnoCard';
import './UnoArena.css';

interface Props {
  publicState: Record<string, unknown>;
  privateState: Record<string, unknown>;
  players: RoomPlayer[];
  you: RoomPlayer;
  timer: ActiveTimerInfo | null;
  sendAction: (action: string, data?: Record<string, unknown>) => void;
}

const COLOR_OPTIONS = [
  { id: 'red', label_en: 'Red', label_bn: 'লাল', glyph: '♥' },
  { id: 'blue', label_en: 'Blue', label_bn: 'নীল', glyph: '✦' },
  { id: 'green', label_en: 'Green', label_bn: 'সবুজ', glyph: '♣' },
  { id: 'yellow', label_en: 'Yellow', label_bn: 'হলুদ', glyph: '★' },
] as const;

function PlayerSeat({
  player,
  count,
  isTurn,
  isYou = false,
  shouted = false,
  catchable = false,
  onCatch,
}: {
  player: RoomPlayer;
  count: number;
  isTurn: boolean;
  isYou?: boolean;
  shouted?: boolean;
  catchable?: boolean;
  onCatch?: () => void;
}) {
  const { pick } = useT();
  return (
    <motion.div
      layout
      className={`uno-seat ${isTurn ? 'is-turn' : ''} ${isYou ? 'is-you' : ''} ${count === 1 ? 'is-last-card' : ''}`}
      aria-current={isTurn ? 'step' : undefined}
    >
      <span className="uno-seat-avatar">
        <PlayerAvatar avatarId={player.avatar_id} size={isYou ? 'sm' : 'xs'} />
        <span className="uno-seat-card-count" aria-label={pick(`${count} cards`, `${count}টি কার্ড`)}>
          {count}
        </span>
      </span>
      <span className="uno-seat-copy">
        <span className="uno-seat-name">{player.nickname}{isYou ? pick(' · You', ' · আপনি') : ''}</span>
        <span className="uno-seat-meta">
          {isTurn
            ? pick('At the table', 'চাল চলছে')
            : count === 1
              ? shouted
                ? pick('Called ADDA!', 'আড্ডা বলেছে!')
                : pick('One card left', 'একটি কার্ড বাকি')
              : pick(`${count} in hand`, `হাতে ${count}টি`)}
        </span>
      </span>
      {catchable && onCatch && (
        <button type="button" className="uno-catch-button" onClick={onCatch}>
          {pick('Catch +2', 'ধরো +২')}
        </button>
      )}
    </motion.div>
  );
}

export const UnoArena: React.FC<Props> = ({
  publicState,
  privateState,
  players,
  you,
  timer,
  sendAction,
}) => {
  const { pick } = useT();
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [wildPendingCardId, setWildPendingCardId] = useState<string | null>(null);
  const [newCardId, setNewCardId] = useState<string | null>(null);
  const previousHandCount = useRef(0);

  const topCard = publicState.top_card as UnoCardData | null;
  const activeColor = String(publicState.active_color || 'red');
  const currentTurnId = String(publicState.current_turn_player_id || '');
  const direction = Number(publicState.direction || 1);
  const handCounts = (publicState.hand_counts as Record<string, number>) || {};
  const shoutedIds = (publicState.shouted_adda_ids as string[]) || [];
  const lastEn = String(publicState.last_action_en || '');
  const lastBn = String(publicState.last_action_bn || '');
  const deckCount = Number(publicState.draw_pile_count || 0);
  const hand = (privateState.hand as UnoCardData[]) || [];
  const isMyTurn = Boolean(privateState.is_my_turn);
  const hasShouted = Boolean(privateState.has_shouted_adda);
  const selectedCard = hand.find((card) => card.cid === selectedCardId) ?? null;
  const selectedIsPlayable = Boolean(isMyTurn && selectedCard?.playable);
  const opponents = useMemo(() => players.filter((player) => player.id !== you.id), [players, you.id]);
  const currentTurnPlayer = players.find((player) => player.id === currentTurnId);
  const waitingName = currentTurnPlayer?.nickname ?? '…';
  const actionText = pick(lastEn, lastBn);
  const actionClass = lastEn.toLowerCase().includes('revers')
    ? 'is-reverse'
    : /skip/i.test(lastEn)
      ? 'is-skip'
      : /\+4|wild/i.test(lastEn)
        ? 'is-wild'
        : /\+2/i.test(lastEn)
          ? 'is-draw'
          : '';

  useEffect(() => {
    if (selectedCardId && !hand.some((card) => card.cid === selectedCardId)) {
      setSelectedCardId(null);
      setWildPendingCardId(null);
    }
    if (hand.length > previousHandCount.current) {
      const newest = hand[hand.length - 1];
      if (newest) {
        setNewCardId(newest.cid);
        soundEngine.cardFlip();
        const timeout = window.setTimeout(() => setNewCardId(null), 1100);
        previousHandCount.current = hand.length;
        return () => window.clearTimeout(timeout);
      }
    }
    previousHandCount.current = hand.length;
  }, [hand, selectedCardId]);

  const selectCard = (card: UnoCardData) => {
    if (!isMyTurn || !card.playable) return;
    soundEngine.pop();
    setSelectedCardId((current) => (current === card.cid ? null : card.cid));
  };

  const playSelected = () => {
    if (!selectedCard || !selectedIsPlayable) return;
    if (selectedCard.color === 'wild') {
      setWildPendingCardId(selectedCard.cid);
      soundEngine.pop();
      return;
    }
    soundEngine.cardFlip();
    sendAction('play_card', { card_id: selectedCard.cid });
  };

  const drawCard = () => {
    if (!isMyTurn) return;
    soundEngine.cardFlip();
    sendAction('draw_card');
  };

  const shoutAdda = () => {
    if (hasShouted || hand.length > 2) return;
    soundEngine.victory();
    sendAction('shout_adda');
  };

  const lastCardOpponent = opponents.find((player) => handCounts[player.id] === 1 && !shoutedIds.includes(player.id));

  return (
    <main className="uno-arena" aria-label={pick('RangCard game table', 'রংকার্ড খেলার টেবিল')}>
      <header className="uno-game-header">
        <div className="uno-game-brand">
          <span className="uno-game-brand-icon"><Dices aria-hidden="true" /></span>
          <span>
            <span className="uno-eyebrow">ADDAPLAY CARD CLUB</span>
            <span className="uno-game-name">RangCard <i>·</i> UNO</span>
          </span>
        </div>
        <div className={`uno-turn-pill ${isMyTurn ? 'is-yours' : ''}`} aria-live="polite">
          <span className="uno-turn-light" />
          <span>{isMyTurn ? pick('Your move', 'আপনার চাল') : pick(`${waitingName} is playing`, `${waitingName} চাল দিচ্ছে`)}</span>
          <TimerPill timer={timer} />
        </div>
      </header>

      <section className="uno-table" aria-label={pick('Shared card table', 'সবার কার্ডের টেবিল')}>
        <div className="uno-table-rim">
          <div className="uno-table-felt">
            <div className="uno-table-grain" aria-hidden="true" />
            <div className="uno-opponents" aria-label={pick('Other players', 'অন্য খেলোয়াড়')}>
              {opponents.map((player) => {
                const count = handCounts[player.id] ?? 0;
                const shouted = shoutedIds.includes(player.id);
                return (
                  <PlayerSeat
                    key={player.id}
                    player={player}
                    count={count}
                    isTurn={player.id === currentTurnId}
                    shouted={shouted}
                    catchable={count === 1 && !shouted}
                    onCatch={() => sendAction('catch_no_adda', { target_id: player.id })}
                  />
                );
              })}
            </div>

            <div className="uno-center-stage">
              <div className="uno-pile-column">
                <span className="uno-pile-label">{pick('DRAW PILE', 'কার্ডের স্তূপ')}</span>
                <button
                  type="button"
                  className="uno-draw-pile"
                  onClick={drawCard}
                  disabled={!isMyTurn}
                  aria-label={pick(`Draw a card, ${deckCount} cards remain`, `কার্ড তুলুন, ${deckCount}টি বাকি`)}
                >
                  <span className="uno-draw-depth uno-draw-depth-back" />
                  <span className="uno-draw-depth uno-draw-depth-middle" />
                  <UnoCardBack />
                  <span className="uno-deck-count">{deckCount}</span>
                  <span className="uno-draw-label"><ArrowDownToLine aria-hidden="true" />{pick('Draw', 'তুলুন')}</span>
                </button>
              </div>

              <div className="uno-discard-column">
                <span className="uno-pile-label">{pick('ON THE TABLE', 'টেবিলে')}</span>
                <div className="uno-discard-pile" data-active-color={activeColor}>
                  <span className="uno-discard-depth uno-discard-depth-back" />
                  <span className="uno-discard-depth uno-discard-depth-front" />
                  {topCard ? (
                    <UnoCard
                      card={topCard}
                      index={0}
                      handSize={1}
                      selected={false}
                      playable={false}
                      newlyDrawn={false}
                      onClick={() => undefined}
                    />
                  ) : (
                    <div className="uno-empty-discard"><Dices aria-hidden="true" /></div>
                  )}
                </div>
              </div>

              <div className="uno-color-panel">
                <span className="uno-current-color-label">{pick('CURRENT COLOR', 'এখনকার রং')}</span>
                <span className="uno-color-value" data-color={activeColor}>
                  <i aria-hidden="true" />{pick(activeColor, activeColor === 'green' ? 'সবুজ' : activeColor === 'red' ? 'লাল' : activeColor === 'blue' ? 'নীল' : 'হলুদ')}
                </span>
                <span className="uno-direction">
                  <ArrowLeftRight aria-hidden="true" className={direction < 0 ? 'is-reversed' : ''} />
                  {pick(direction < 0 ? 'Counter-clockwise' : 'Clockwise', direction < 0 ? 'উল্টো দিকে' : 'সোজা দিকে')}
                </span>
              </div>
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={`${lastEn}-${lastBn}`}
                className={`uno-table-callout ${actionClass}`}
                initial={{ opacity: 0, y: 8, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.98 }}
                transition={{ duration: 0.18 }}
                aria-live="polite"
              >
                <Sparkles aria-hidden="true" />
                <span>{actionText || pick('Cards dealt. Let the adda begin!', 'কার্ড বিলি হয়ে গেছে। খেলা শুরু!')}</span>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </section>

      <section className="uno-player-area" aria-label={pick('Your cards', 'আপনার কার্ড')}>
        <div className="uno-hand-heading">
          <div className="uno-you-card">
            <PlayerSeat player={you} count={hand.length} isTurn={isMyTurn} isYou />
          </div>
          <div className="uno-hand-instructions">
            <Hand aria-hidden="true" />
            <span>{isMyTurn
              ? pick('Choose a matching card, then play it.', 'মেলা কার্ড বেছে নিয়ে খেলুন।')
              : pick(`${waitingName} has the table.`, `${waitingName}-এর চাল চলছে।`)}</span>
          </div>
          <span className="uno-card-total">{hand.length} <small>{pick('CARDS', 'কার্ড')}</small></span>
        </div>

        <LayoutGroup id={`uno-hand-${you.id}`}>
          <div className="uno-hand-scroller" role="group" aria-label={pick(`Your private hand, ${hand.length} cards`, `আপনার গোপন হাতে ${hand.length}টি কার্ড`)}>
            <div className="uno-hand-row">
              <AnimatePresence initial={false}>
                {hand.map((card, index) => (
                  <UnoCard
                    key={card.cid}
                    card={card}
                    index={index}
                    handSize={hand.length}
                    selected={card.cid === selectedCardId}
                    playable={isMyTurn && Boolean(card.playable)}
                    newlyDrawn={card.cid === newCardId}
                    onClick={() => selectCard(card)}
                  />
                ))}
              </AnimatePresence>
            </div>
          </div>
        </LayoutGroup>
      </section>

      <section className="uno-action-bar" aria-label={pick('Game actions', 'খেলার নিয়ন্ত্রণ')}>
        <div className="uno-action-hint" aria-live="polite">
          {selectedIsPlayable && selectedCard
            ? pick(`${selectedCard.color} ${getUnoCardLabel(selectedCard.value)} selected`, `${selectedCard.color === 'red' ? 'লাল' : selectedCard.color === 'blue' ? 'নীল' : selectedCard.color === 'green' ? 'সবুজ' : selectedCard.color === 'yellow' ? 'হলুদ' : 'ওয়াইল্ড'} ${getUnoCardLabel(selectedCard.value)} বেছে নিয়েছেন`)
            : isMyTurn
              ? pick('Tap a lit card to select it.', 'কার্ড বাছতে উজ্জ্বল কার্ডে ট্যাপ করুন।')
              : pick(`Waiting for ${waitingName}…`, `${waitingName}-এর পালার অপেক্ষায়…`)}
        </div>
        <div className="uno-action-buttons">
          {hand.length <= 2 && (
            <button
              type="button"
              className={`uno-declare-button ${hand.length <= 2 && !hasShouted ? 'is-ready' : ''} ${hasShouted ? 'is-called' : ''}`}
              onClick={shoutAdda}
              disabled={hasShouted || hand.length > 2}
            >
              <span>{hasShouted ? <Check aria-hidden="true" /> : <span className="uno-declare-exclaim">!</span>}</span>
              <span>{hasShouted ? pick('ADDA CALLED', 'আড্ডা বলা হয়েছে') : pick('CALL ADDA!', 'আড্ডা বলুন!')}</span>
            </button>
          )}
          <PartyButton
            variant="primary"
            onClick={playSelected}
            disabled={!selectedIsPlayable}
            className="uno-action-play"
          >
            <Swords aria-hidden="true" />
            {selectedCard?.color === 'wild'
              ? pick('Choose Color', 'রং বাছুন')
              : selectedIsPlayable
                ? pick('Play Card', 'কার্ড ফেলুন')
                : pick('Select a Card', 'কার্ড বাছুন')}
          </PartyButton>
          {isMyTurn && (
            <PartyButton variant="secondary" onClick={drawCard} className="uno-action-draw">
              <ArrowDownToLine aria-hidden="true" />
              {pick('Draw One', 'একটি তুলুন')}
            </PartyButton>
          )}
        </div>
      </section>

      <AnimatePresence>
        {lastCardOpponent && (
          <motion.div
            key={lastCardOpponent.id}
            className="uno-last-card-alert"
            initial={{ opacity: 0, y: -12, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.96 }}
          >
            <span className="uno-alert-siren">!</span>
            <span>{pick(`${lastCardOpponent.nickname} has one card left!`, `${lastCardOpponent.nickname}-এর হাতে ১টি কার্ড!`)}</span>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {wildPendingCardId && (
          <motion.div
            className="uno-modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setWildPendingCardId(null);
            }}
          >
            <motion.section
              role="dialog"
              aria-modal="true"
              aria-labelledby="uno-color-title"
              className="uno-color-dialog"
              initial={{ opacity: 0, y: 24, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.98 }}
            >
              <button type="button" className="uno-dialog-close" onClick={() => setWildPendingCardId(null)} aria-label={pick('Close color picker', 'রং বাছাই বন্ধ করুন')}>
                <X aria-hidden="true" />
              </button>
              <span className="uno-dialog-overline">{pick('WILD CARD', 'ওয়াইল্ড কার্ড')}</span>
              <h2 id="uno-color-title">{pick('Set the next color', 'পরের রং ঠিক করুন')}</h2>
              <p>{pick('Choose the color everyone must match next.', 'পরের চাল থেকে যে রং মিলাতে হবে তা বেছে নিন।')}</p>
              <div className="uno-color-options">
                {COLOR_OPTIONS.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    className="uno-color-option"
                    data-color={option.id}
                    onClick={() => {
                      soundEngine.cardFlip();
                      sendAction('play_card', { card_id: wildPendingCardId, chosen_color: option.id });
                      setWildPendingCardId(null);
                    }}
                  >
                    <span aria-hidden="true">{option.glyph}</span>
                    {pick(option.label_en, option.label_bn)}
                  </button>
                ))}
              </div>
            </motion.section>
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
};
