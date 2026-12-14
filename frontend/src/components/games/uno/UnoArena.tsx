import React, { useState } from 'react';
import { Bell, Layers, RotateCw } from 'lucide-react';
import { PartyButton, TimerPill } from '../../ui/Primitives';
import { PlayerAvatar } from '../../../lib/avatars';
import { soundEngine } from '../../../lib/sound';
import { useT } from '../../../store/usePrefsStore';
import type { ActiveTimerInfo, RoomPlayer } from '../../../types';

interface CardItem {
  cid: string;
  color: string;
  value: string;
  playable?: boolean;
}

interface Props {
  publicState: Record<string, unknown>;
  privateState: Record<string, unknown>;
  players: RoomPlayer[];
  you: RoomPlayer;
  timer: ActiveTimerInfo | null;
  sendAction: (action: string, data?: Record<string, unknown>) => void;
}

const CARD_BG: Record<string, string> = {
  red: 'from-rose-500 to-red-700 border-rose-300',
  blue: 'from-sky-500 to-blue-700 border-sky-300',
  green: 'from-emerald-500 to-teal-700 border-emerald-300',
  yellow: 'from-amber-400 to-orange-500 border-yellow-200 text-slate-950',
  wild: 'from-fuchsia-600 via-violet-600 to-amber-500 border-white',
};

const LABEL: Record<string, string> = {
  skip: '⊘',
  reverse: '⇄',
  draw2: '+2',
  wild: '★',
  wild4: '+4',
};

export const UnoArena: React.FC<Props> = ({
  publicState,
  privateState,
  players,
  you,
  timer,
  sendAction,
}) => {
  const { pick } = useT();
  const [wildPendingCardId, setWildPendingCardId] = useState<string | null>(null);

  const topCard = publicState.top_card as CardItem | null;
  const activeColor = String(publicState.active_color || 'red');
  const currentTurnId = String(publicState.current_turn_player_id || '');
  const direction = Number(publicState.direction || 1);
  const handCounts = (publicState.hand_counts as Record<string, number>) || {};
  const shoutedIds = (publicState.shouted_adda_ids as string[]) || [];
  const lastEn = String(publicState.last_action_en || '');
  const lastBn = String(publicState.last_action_bn || '');

  const hand = (privateState.hand as CardItem[]) || [];
  const isMyTurn = Boolean(privateState.is_my_turn);
  const hasShouted = Boolean(privateState.has_shouted_adda);

  const playerMap = Object.fromEntries(players.map((p) => [p.id, p]));
  const currentTurnPlayer = playerMap[currentTurnId];

  const handleCardTap = (card: CardItem) => {
    if (!isMyTurn || !card.playable) return;
    soundEngine.cardFlip();
    if (card.color === 'wild') {
      setWildPendingCardId(card.cid);
      return;
    }
    sendAction('play_card', { card_id: card.cid });
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl sm:rounded-3xl border border-amber-400/35 bg-gradient-to-r from-blue-950 via-indigo-950 to-orange-950 p-3.5 text-white flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-widest text-amber-300">
            <RotateCw className={`w-3.5 h-3.5 ${direction < 0 ? '-scale-x-100' : ''}`} />
            <span>{pick('RANGCARD · UNO STYLE', 'রংকার্ড · উনো স্টাইল')}</span>
          </div>
          <div className="text-xs text-slate-200 mt-0.5">{pick(lastEn, lastBn)}</div>
        </div>
        <TimerPill timer={timer} />
      </div>

      {/* Opponents strip */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {players.map((p) => {
          const cnt = handCounts[p.id] ?? 0;
          const isTurn = p.id === currentTurnId;
          const catchable = cnt === 1 && !shoutedIds.includes(p.id) && p.id !== you.id;
          return (
            <div
              key={p.id}
              className={`shrink-0 rounded-2xl border px-3 py-2 flex items-center gap-2 ${
                isTurn ? 'border-amber-400 bg-amber-500/15' : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
              }`}
            >
              <PlayerAvatar avatarId={p.avatar_id} size="xs" highlight={isTurn} />
              <div className="text-xs">
                <div className="font-bold truncate max-w-[78px]">{p.nickname}</div>
                <div className="text-[11px] text-[var(--text-secondary)]">
                  🃏 {cnt} {shoutedIds.includes(p.id) && cnt <= 2 ? '· ADDA!' : ''}
                </div>
              </div>
              {catchable && (
                <button
                  type="button"
                  onClick={() => sendAction('catch_no_adda', { target_id: p.id })}
                  className="rounded-lg bg-rose-500 px-2 py-1 text-[10px] font-extrabold text-white cursor-pointer"
                >
                  {pick('Catch +2!', 'ধরো +২!')}
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Center Table Pile */}
      <div className="glass-card rounded-3xl p-5 flex items-center justify-center gap-5 sm:gap-8">
        {/* Draw Pile */}
        <button
          type="button"
          disabled={!isMyTurn}
          onClick={() => {
            soundEngine.cardFlip();
            sendAction('draw_card');
          }}
          className="btn-tactile w-24 h-36 sm:w-28 sm:h-40 rounded-2xl border-2 border-amber-300/60 bg-gradient-to-br from-slate-800 to-slate-950 text-white flex flex-col items-center justify-center gap-1.5 shadow-xl disabled:opacity-50 cursor-pointer"
        >
          <Layers className="w-7 h-7 text-amber-300" />
          <span className="font-display text-xs font-bold">{pick('DRAW', 'কার্ড তুলুন')}</span>
        </button>

        {/* Active Discard Card */}
        {topCard && (
          <div className="text-center space-y-2">
            <div
              className={`w-24 h-36 sm:w-28 sm:h-40 rounded-2xl border-4 bg-gradient-to-br ${CARD_BG[topCard.color === 'wild' ? activeColor : topCard.color] || CARD_BG.red} text-white flex flex-col items-center justify-center shadow-2xl`}
            >
              <span className="font-display text-4xl font-extrabold drop-shadow">
                {LABEL[topCard.value] || topCard.value}
              </span>
            </div>
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
              {pick('Active Color:', 'চলমান রং:')} <span className="text-[var(--text-primary)]">{activeColor}</span>
            </div>
          </div>
        )}
      </div>

      {/* Turn banner + ADDA shout */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="text-xs sm:text-sm font-bold">
          {isMyTurn
            ? pick('🔥 YOUR TURN! Tap a glowing card or Draw.', '🔥 আপনার পালা! উজ্জ্বল কার্ডে ট্যাপ করুন বা কার্ড তুলুন।')
            : pick(`Waiting for ${currentTurnPlayer?.nickname || '...'}`, `${currentTurnPlayer?.nickname || '...'} চাল দিচ্ছে...`)}
        </div>
        {hand.length <= 2 && !hasShouted && (
          <PartyButton size="sm" variant="coral" onClick={() => sendAction('shout_adda')}>
            <Bell className="w-4 h-4" />
            {pick('SHOUT ADDA!', 'আড্ডা! বলুন')}
          </PartyButton>
        )}
      </div>

      {/* Player's Private Hand */}
      <div className="glass-card rounded-3xl p-3.5 sm:p-4">
        <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-2.5">
          {pick(`Your Private Hand (${hand.length})`, `আপনার গোপন কার্ড (${hand.length}টি)`)}
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          {hand.map((card) => {
            const canPlay = isMyTurn && Boolean(card.playable);
            return (
              <button
                key={card.cid}
                type="button"
                disabled={!canPlay}
                onClick={() => handleCardTap(card)}
                className={`btn-tactile w-16 h-24 sm:w-20 sm:h-28 rounded-xl border-2 bg-gradient-to-br ${CARD_BG[card.color] || CARD_BG.wild} text-white flex flex-col items-center justify-center shadow-md transition-all ${
                  canPlay
                    ? '-translate-y-1.5 ring-2 ring-amber-300 shadow-lg cursor-pointer hover:-translate-y-2.5'
                    : 'opacity-45 cursor-not-allowed'
                }`}
              >
                <span className="font-display text-2xl sm:text-3xl font-extrabold drop-shadow">
                  {LABEL[card.value] || card.value}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Wild Color Picker Modal */}
      {wildPendingCardId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="glass-card rounded-3xl p-5 w-full max-w-xs text-center space-y-4">
            <h3 className="font-display text-lg font-bold">{pick('Choose Wild Color', 'নতুন রং বাছুন')}</h3>
            <div className="grid grid-cols-2 gap-2.5">
              {(['red', 'blue', 'green', 'yellow'] as const).map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() => {
                    sendAction('play_card', { card_id: wildPendingCardId, chosen_color: col });
                    setWildPendingCardId(null);
                  }}
                  className={`btn-tactile rounded-2xl py-4 font-display font-bold uppercase text-white bg-gradient-to-br ${CARD_BG[col]} cursor-pointer`}
                >
                  {col}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
