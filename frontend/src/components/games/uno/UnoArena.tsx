import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion';
import { ArrowDownToLine, ArrowLeftRight, Check, CircleHelp, Dices, Hand, Sparkles, X } from 'lucide-react';
import { PartyButton, TimerPill } from '../../ui/Primitives';
import { PlayerAvatar } from '../../../lib/avatars';
import { soundEngine } from '../../../lib/sound';
import { useT } from '../../../store/usePrefsStore';
import type { ActiveTimerInfo, RoomPlayer } from '../../../types';
import { UnoCard, UnoCardBack, type UnoCardData } from './UnoCard';
import './UnoArena.css';

interface Props {
  publicState: Record<string, unknown>;
  privateState: Record<string, unknown>;
  players: RoomPlayer[];
  you: RoomPlayer;
  timer: ActiveTimerInfo | null;
  sendAction: (action: string, data?: Record<string, unknown>) => void;
}

const COLORS = [
  { id: 'red', en: 'Red', bn: 'লাল', glyph: '♥' },
  { id: 'blue', en: 'Blue', bn: 'নীল', glyph: '✦' },
  { id: 'green', en: 'Green', bn: 'সবুজ', glyph: '♣' },
  { id: 'yellow', en: 'Yellow', bn: 'হলুদ', glyph: '★' },
] as const;

const PlayerSeat = memo(function PlayerSeat({
  player, count, isTurn, isYou = false, shouted = false, catchable = false, eliminated = false, onCatch,
}: {
  player: RoomPlayer; count: number; isTurn: boolean; isYou?: boolean; shouted?: boolean;
  catchable?: boolean; eliminated?: boolean; onCatch?: () => void;
}) {
  const { pick } = useT();
  return (
    <motion.div layout className={`uno-seat ${isTurn ? 'is-turn' : ''} ${isYou ? 'is-you' : ''} ${count === 1 ? 'is-last-card' : ''} ${eliminated ? 'is-eliminated' : ''}`} aria-current={isTurn ? 'step' : undefined}>
      <span className="uno-seat-avatar"><PlayerAvatar avatarId={player.avatar_id} size={isYou ? 'sm' : 'xs'} />
        <span className="uno-seat-card-count" aria-label={pick(`${count} cards`, `${count}টি কার্ড`)}>{count}</span>
      </span>
      <span className="uno-seat-copy">
        <span className="uno-seat-name">{player.nickname}{isYou ? pick(' · You', ' · আপনি') : ''}</span>
        <span className="uno-seat-meta">{eliminated ? pick('Eliminated', 'বাদ পড়েছে') : isTurn ? pick('At the table', 'চাল চলছে') : count === 1 ? shouted ? pick('Called ADDA!', 'আড্ডা বলেছে!') : pick('One card left', 'একটি কার্ড বাকি') : pick(`${count} in hand`, `হাতে ${count}টি`)}</span>
      </span>
      {catchable && onCatch && <button type="button" className="uno-catch-button" onClick={onCatch}>{pick('Catch +2', 'ধরো +২')}</button>}
    </motion.div>
  );
});

export const UnoArena: React.FC<Props> = ({ publicState, privateState, players, you, timer, sendAction }) => {
  const { pick } = useT();
  const [wildCardId, setWildCardId] = useState<string | null>(null);
  const [newCardId, setNewCardId] = useState<string | null>(null);
  const [invalidCardId, setInvalidCardId] = useState<string | null>(null);
  const [actionPending, setActionPending] = useState(false);
  const pendingRef = useRef(false);
  const previousHandCount = useRef(0);
  const invalidCardTimeout = useRef<number | null>(null);

  const topCard = publicState.top_card as UnoCardData | null;
  const activeColor = String(publicState.active_color || 'red');
  const turnId = String(publicState.current_turn_player_id || '');
  const direction = Number(publicState.direction || 1);
  const handCounts = (publicState.hand_counts as Record<string, number>) || {};
  const eliminatedIds = (publicState.eliminated_ids as string[]) || [];
  const shoutedIds = (publicState.shouted_adda_ids as string[]) || [];
  const settings = (publicState.settings as Record<string, unknown>) || {};
  const isNoMercy = settings.game_mode === 'no_mercy';
  const pendingPenalty = (privateState.pending_penalty as { amount: number } | null) || null;
  const hand = (privateState.hand as UnoCardData[]) || [];
  const isMyTurn = Boolean(privateState.is_my_turn);
  const hasShouted = Boolean(privateState.has_shouted_adda);
  const opponents = useMemo(() => players.filter((player) => player.id !== you.id), [players, you.id]);
  const currentPlayer = players.find((player) => player.id === turnId);
  const waitingName = currentPlayer?.nickname || '…';
  const lastEn = String(publicState.last_action_en || '');
  const lastBn = String(publicState.last_action_bn || '');
  const actionText = pick(lastEn, lastBn);
  const deckCount = Number(publicState.draw_pile_count || 0);
  const actionClass = /reverse/i.test(lastEn) ? 'is-reverse' : /skip/i.test(lastEn) ? 'is-skip' : /\+\d+/.test(lastEn) ? 'is-draw' : '';

  useEffect(() => () => {
    if (invalidCardTimeout.current !== null) window.clearTimeout(invalidCardTimeout.current);
  }, []);

  useEffect(() => {
    if (!isMyTurn) setWildCardId(null);
    if (hand.length > previousHandCount.current) {
      const newest = hand[hand.length - 1];
      if (newest) {
        setNewCardId(newest.cid);
        if (settings.sound_enabled !== false) soundEngine.cardFlip();
        const timeout = window.setTimeout(() => setNewCardId(null), 850);
        previousHandCount.current = hand.length;
        return () => window.clearTimeout(timeout);
      }
    }
    previousHandCount.current = hand.length;
  }, [hand, isMyTurn, settings.sound_enabled]);

  const submit = (action: string, data: Record<string, unknown> = {}) => {
    if (pendingRef.current) return false;
    pendingRef.current = true;
    setActionPending(true);
    sendAction(action, data);
    window.setTimeout(() => {
      pendingRef.current = false;
      setActionPending(false);
    }, 1400);
    return true;
  };

  const onCard = (card: UnoCardData) => {
    if (!isMyTurn || actionPending) return;
    if (!card.playable) {
      setInvalidCardId(card.cid);
      if (invalidCardTimeout.current !== null) window.clearTimeout(invalidCardTimeout.current);
      invalidCardTimeout.current = window.setTimeout(() => {
        setInvalidCardId((current) => current === card.cid ? null : current);
        invalidCardTimeout.current = null;
      }, 420);
      if (settings.sound_enabled !== false) soundEngine.pop();
      return;
    }
    if (card.color === 'wild') {
      setWildCardId(card.cid);
      if (settings.sound_enabled !== false) soundEngine.pop();
      return;
    }
    if (settings.sound_enabled !== false) soundEngine.cardFlip();
    submit('play_card', { card_id: card.cid });
  };

  const drawOrTake = () => {
    if (!isMyTurn || actionPending) return;
    if (settings.sound_enabled !== false) soundEngine.cardFlip();
    submit(pendingPenalty ? 'accept_penalty' : 'draw_card');
  };
  const shout = () => {
    if (hasShouted || hand.length > 2 || actionPending) return;
    if (settings.sound_enabled !== false) soundEngine.victory();
    submit('shout_adda');
  };
  const lastCardOpponent = opponents.find((player) => handCounts[player.id] === 1 && !shoutedIds.includes(player.id) && !eliminatedIds.includes(player.id));

  return (
    <main className="uno-arena" data-animation={settings.animation_intensity === 'reduced' ? 'reduced' : 'full'} aria-label={pick('RangCard game table', 'রংকার্ড খেলার টেবিল')}>
      <LayoutGroup id={`uno-match-${you.id}`}>
      <header className="uno-game-header">
        <div className="uno-game-brand"><span className="uno-game-brand-icon"><Dices aria-hidden="true" /></span><span><span className="uno-eyebrow">ADDAPLAY CARD CLUB</span><span className="uno-game-name">RangCard <i>·</i> {isNoMercy ? 'NO MERCY' : 'CLASSIC'}</span></span></div>
        <div className={`uno-turn-pill ${isMyTurn ? 'is-yours' : ''}`} aria-live="polite"><span className="uno-turn-light" /><span>{isMyTurn ? pick('Your move', 'আপনার চাল') : pick(`${waitingName} is playing`, `${waitingName} চাল দিচ্ছে`)}</span><TimerPill timer={timer} /></div>
      </header>

      <section className="uno-table" aria-label={pick('Shared card table', 'সবার কার্ডের টেবিল')}>
        <div className="uno-table-rim"><div className="uno-table-felt"><div className="uno-table-grain" aria-hidden="true" />
          <div className="uno-opponents" aria-label={pick('Other players', 'অন্য খেলোয়াড়')}>
            {opponents.map((player) => {
              const count = handCounts[player.id] ?? 0;
              const shouted = shoutedIds.includes(player.id);
              const eliminated = eliminatedIds.includes(player.id);
              return <PlayerSeat key={player.id} player={player} count={count} isTurn={player.id === turnId} shouted={shouted} eliminated={eliminated} catchable={!isNoMercy && !eliminated && count === 1 && !shouted} onCatch={() => submit('catch_no_adda', { target_id: player.id })} />;
            })}
          </div>
          <div className="uno-center-stage">
            <div className="uno-pile-column"><span className="uno-pile-label">{pick('DRAW PILE', 'কার্ডের স্তূপ')}</span>
              <button type="button" className="uno-draw-pile" onClick={drawOrTake} disabled={!isMyTurn || actionPending} aria-label={pendingPenalty ? pick(`Take ${pendingPenalty.amount} penalty cards`, `${pendingPenalty.amount}টি পেনাল্টি নিন`) : pick(`Draw a card, ${deckCount} cards remain`, `কার্ড তুলুন, ${deckCount}টি বাকি`)}>
                <span className="uno-draw-depth uno-draw-depth-back" /><span className="uno-draw-depth uno-draw-depth-middle" /><UnoCardBack /><span className="uno-deck-count">{deckCount}</span><span className="uno-draw-label"><ArrowDownToLine aria-hidden="true" />{pendingPenalty ? `+${pendingPenalty.amount}` : pick('Draw', 'তুলুন')}</span>
              </button>
            </div>
            <div className="uno-discard-column"><span className="uno-pile-label">{pick('ON THE TABLE', 'টেবিলে')}</span><div className="uno-discard-pile" data-active-color={activeColor}>
              <span className="uno-discard-depth uno-discard-depth-back" /><span className="uno-discard-depth uno-discard-depth-front" />
              {topCard ? <UnoCard card={topCard} index={0} handSize={1} selected={false} playable={false} canInteract={false} newlyDrawn={false} invalidPulse={false} reducedMotion={settings.animation_intensity === 'reduced'} layoutId={`uno-card-${topCard.cid}`} onClick={() => undefined} /> : <div className="uno-empty-discard"><Dices aria-hidden="true" /></div>}
            </div></div>
            <div className="uno-color-panel"><span className="uno-current-color-label">{pick('CURRENT COLOR', 'এখনকার রং')}</span><span className="uno-color-value" data-color={activeColor}><i aria-hidden="true" />{pick(activeColor, activeColor === 'green' ? 'সবুজ' : activeColor === 'red' ? 'লাল' : activeColor === 'blue' ? 'নীল' : 'হলুদ')}</span>
              <span className="uno-direction"><ArrowLeftRight aria-hidden="true" className={direction < 0 ? 'is-reversed' : ''} />{pick(direction < 0 ? 'Counter-clockwise' : 'Clockwise', direction < 0 ? 'উল্টো দিকে' : 'সোজা দিকে')}</span>
              {pendingPenalty && <span className="uno-penalty-total" role="status">+{pendingPenalty.amount} {pick('to take', 'নিতে হবে')}</span>}
            </div>
          </div>
          <AnimatePresence mode="wait"><motion.div key={`${lastEn}-${lastBn}`} className={`uno-table-callout ${actionClass}`} initial={{ opacity: 0, y: 8, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6, scale: 0.98 }} transition={{ duration: 0.18 }} aria-live="polite"><Sparkles aria-hidden="true" /><span>{actionText || pick('Cards dealt. Let the adda begin!', 'কার্ড বিলি হয়ে গেছে। খেলা শুরু!')}</span></motion.div></AnimatePresence>
        </div></div>
      </section>

      <section className="uno-player-area" aria-label={pick('Your cards', 'আপনার কার্ড')}>
        <div className="uno-hand-heading"><div className="uno-you-card"><PlayerSeat player={you} count={hand.length} isTurn={isMyTurn} isYou eliminated={Boolean(privateState.is_eliminated)} /></div><div className="uno-hand-instructions"><Hand aria-hidden="true" /><span>{isMyTurn ? pick('Tap a playable card to send it to the table.', 'কার্ড খেলতে উজ্জ্বল কার্ডে ট্যাপ করুন।') : `${waitingName} ${pick('has the table.', 'এর চাল চলছে।')}`}</span></div><span className="uno-card-total">{hand.length} <small>{pick('CARDS', 'কার্ড')}</small></span></div>
        <div className="uno-hand-scroller" role="group" aria-label={pick(`Your private hand, ${hand.length} cards`, `আপনার গোপন হাতে ${hand.length}টি কার্ড`)}><div className="uno-hand-row"><AnimatePresence initial={false}>{hand.map((card, index) => <UnoCard key={card.cid} card={card} index={index} handSize={hand.length} selected={false} playable={isMyTurn && Boolean(card.playable)} canInteract={isMyTurn && !actionPending} newlyDrawn={card.cid === newCardId} invalidPulse={card.cid === invalidCardId} reducedMotion={settings.animation_intensity === 'reduced'} onClick={() => onCard(card)} />)}</AnimatePresence></div></div>
      </section>

      <section className="uno-action-bar" aria-label={pick('Game actions', 'খেলার নিয়ন্ত্রণ')}><div className="uno-action-hint" aria-live="polite">{pendingPenalty ? pick(`Stack an eligible card or take +${pendingPenalty.amount}.`, `বৈধ কার্ড স্ট্যাক করুন অথবা +${pendingPenalty.amount} নিন।`) : actionPending ? pick('Sending your move…', 'আপনার চাল পাঠানো হচ্ছে…') : isMyTurn ? pick('Tap a playable card to play it.', 'খেলতে উজ্জ্বল কার্ডে ট্যাপ করুন।') : pick(`Waiting for ${waitingName}…`, `${waitingName}-এর পালার অপেক্ষায়…`)}</div><div className="uno-action-buttons">
        {hand.length <= 2 && <button type="button" className={`uno-declare-button ${!hasShouted ? 'is-ready' : ''} ${hasShouted ? 'is-called' : ''}`} onClick={shout} disabled={hasShouted || hand.length > 2 || actionPending}><span>{hasShouted ? <Check aria-hidden="true" /> : <span className="uno-declare-exclaim">!</span>}</span><span>{hasShouted ? pick('ADDA CALLED', 'আড্ডা বলা হয়েছে') : pick('CALL ADDA!', 'আড্ডা বলুন!')}</span></button>}
        {isMyTurn && <PartyButton variant={pendingPenalty ? 'primary' : 'secondary'} onClick={drawOrTake} disabled={actionPending} className="uno-action-draw"><ArrowDownToLine aria-hidden="true" />{pendingPenalty ? pick(`Take +${pendingPenalty.amount}`, `+${pendingPenalty.amount} নিন`) : pick('Draw One', 'একটি তুলুন')}</PartyButton>}
      </div></section>

      <details className="uno-rules"><summary><CircleHelp aria-hidden="true" />{pick('Rules & special cards', 'নিয়ম ও বিশেষ কার্ড')}</summary>
        {isNoMercy ? <ul>
          <li><strong>+2 / +4 / +6 / +10:</strong> {settings.stacking_enabled === false ? pick('the next player draws the listed amount.', 'পরের খেলোয়াড় নির্দিষ্ট সংখ্যক কার্ড তোলে।') : settings.stacking_mode === 'same_type' ? pick('stack the same penalty size only, or take the total.', 'শুধু একই পেনাল্টি সাইজ স্ট্যাক করুন, অথবা মোট কার্ড নিন।') : pick('stack an equal or higher penalty, or take the total.', 'সমান বা বেশি পেনাল্টি স্ট্যাক করুন, অথবা মোট কার্ড নিন।')}</li>
          <li><strong>Draw +4 / ↶+4:</strong> {pick('colored +4 draws four; Reverse +4 changes direction and adds four.', 'রঙিন +৪ চারটি কার্ড তোলে; Reverse +৪ দিক বদলে চারটি যোগ করে।')}</li>
          <li><strong>Skip everyone:</strong> {pick('take another turn.', 'আপনি আবার চাল পাবেন।')}</li>
          <li><strong>Discard all:</strong> {pick('also drops every other card of that color from your hand.', 'একই রঙের বাকি কার্ডগুলোও ফেলে দেয়।')}</li>
          <li><strong>Wild +4 / +6 / +10:</strong> {pick('choose a color and add the penalty.', 'রং বেছে পেনাল্টি যোগ করুন।')}</li>
          {Boolean(settings.mercy_rule) && <li><strong>{pick('Mercy limit:', 'মার্সি সীমা:')}</strong> {Number(settings.elimination_threshold) || 25} {pick('cards; reaching it eliminates you.', 'কার্ড হলে বাদ পড়বেন।')}</li>}
        </ul> : <ul><li>{pick('Match the color or symbol. Wild cards choose the next color.', 'রং বা চিহ্ন মেলান। ওয়াইল্ড কার্ডে পরের রং বেছে নিন।')}</li><li>{pick('Call ADDA! before playing your final card.', 'শেষ কার্ড খেলার আগে ADDA বলুন।')}</li><li>{pick('Draw Two and Wild Draw Four skip the next player.', 'Draw Two ও Wild Draw Four পরের খেলোয়াড়কে স্কিপ করে।')}</li></ul>}
      </details>

      <AnimatePresence>{lastCardOpponent && <motion.div key={lastCardOpponent.id} className="uno-last-card-alert" initial={{ opacity: 0, y: -12, scale: 0.94 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -12, scale: 0.96 }}><span className="uno-alert-siren">!</span><span>{pick(`${lastCardOpponent.nickname} has one card left!`, `${lastCardOpponent.nickname}-এর হাতে ১টি কার্ড!`)}</span></motion.div>}</AnimatePresence>

      <AnimatePresence>{wildCardId && <motion.div className="uno-modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(event) => { if (event.target === event.currentTarget) setWildCardId(null); }}><motion.section role="dialog" aria-modal="true" aria-labelledby="uno-color-title" className="uno-color-dialog" initial={{ opacity: 0, y: 24, scale: 0.94 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 12, scale: 0.98 }}><button type="button" className="uno-dialog-close" onClick={() => setWildCardId(null)} aria-label={pick('Close color picker', 'রং বাছাই বন্ধ করুন')}><X aria-hidden="true" /></button><span className="uno-dialog-overline">{pick('WILD CARD', 'ওয়াইল্ড কার্ড')}</span><h2 id="uno-color-title">{pick('Set the next color', 'পরের রং ঠিক করুন')}</h2><p>{pick('Choose the color everyone must match next.', 'পরের চাল থেকে যে রং মিলাতে হবে তা বেছে নিন।')}</p><div className="uno-color-options">{COLORS.map((color) => <button key={color.id} type="button" className="uno-color-option" data-color={color.id} disabled={actionPending} onClick={() => { if (settings.sound_enabled !== false) soundEngine.cardFlip(); if (submit('play_card', { card_id: wildCardId, chosen_color: color.id })) setWildCardId(null); }}><span aria-hidden="true">{color.glyph}</span>{pick(color.en, color.bn)}</button>)}</div></motion.section></motion.div>}</AnimatePresence>
      </LayoutGroup>
    </main>
  );
};
