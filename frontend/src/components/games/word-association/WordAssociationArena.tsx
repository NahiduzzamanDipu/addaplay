import React, { useState } from 'react';
import { Heart, Send, Zap } from 'lucide-react';
import { PartyButton, TimerPill } from '../../ui/Primitives';
import { PlayerAvatar } from '../../../lib/avatars';
import { soundEngine } from '../../../lib/sound';
import { useT } from '../../../store/usePrefsStore';
import type { ActiveTimerInfo, RoomPlayer } from '../../../types';

interface Props {
  publicState: Record<string, unknown>;
  privateState: Record<string, unknown>;
  players: RoomPlayer[];
  you: RoomPlayer;
  timer: ActiveTimerInfo | null;
  sendAction: (action: string, data?: Record<string, unknown>) => void;
}

export const WordAssociationArena: React.FC<Props> = ({
  publicState,
  privateState,
  players,
  timer,
  sendAction,
}) => {
  const { pick } = useT();
  const [word, setWord] = useState('');

  const currentTurnId = String(publicState.current_turn_player_id || '');
  const lives = (publicState.lives as Record<string, number>) || {};
  const currentWord = String(publicState.current_word || '');
  const chain = (publicState.chain as Array<{ nickname: string; word: string }>) || [];
  const chainLength = Number(publicState.chain_length || 1);
  const isMyTurn = Boolean(privateState.is_my_turn);
  const currentTurnPlayer = players.find((p) => p.id === currentTurnId);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl sm:rounded-3xl border border-sky-400/40 bg-gradient-to-r from-sky-950 via-indigo-950 to-slate-950 p-3.5 text-white flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-widest text-sky-300">
          <Zap className="w-4 h-4 text-amber-300" />
          <span>{pick(`WORD CHAIN BLITZ · ${chainLength} WORDS`, `শব্দের ঝড় · ${chainLength}টি শব্দ`)}</span>
        </div>
        <TimerPill timer={timer} />
      </div>

      {/* Lives Strip */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {players.map((p) => {
          const lv = lives[p.id] ?? 0;
          const active = p.id === currentTurnId;
          return (
            <div
              key={p.id}
              className={`shrink-0 rounded-2xl border px-3 py-1.5 flex items-center gap-2 ${
                lv <= 0
                  ? 'opacity-40 border-rose-500/30'
                  : active
                  ? 'border-amber-400 bg-amber-500/15'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
              }`}
            >
              <PlayerAvatar avatarId={p.avatar_id} size="xs" highlight={active} />
              <div className="text-xs">
                <div className="font-bold truncate max-w-[72px]">{p.nickname}</div>
                <div className="flex gap-0.5 text-rose-400">
                  {lv > 0 ? Array.from({ length: lv }).map((_, i) => <Heart key={i} className="w-3 h-3 fill-current" />) : '💀'}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Active Word Spotlight */}
      <div className="rounded-3xl border-2 border-sky-400/50 bg-gradient-to-br from-sky-900 via-indigo-900 to-slate-950 p-6 text-center text-white shadow-xl space-y-2">
        <div className="text-[11px] font-bold uppercase tracking-widest text-sky-200">
          {pick('MATCH A WORD RELATED TO', 'এর সাথে মিল রেখে নতুন শব্দ দাও')}
        </div>
        <div className="font-display text-3xl sm:text-4xl font-bold text-amber-300 break-words">
          {currentWord}
        </div>
        <div className="text-xs text-sky-200">
          {isMyTurn
            ? pick('⚡ YOUR TURN! Type fast before the fuse blows!', '⚡ আপনার পালা! সময় শেষ হওয়ার আগেই লিখুন!')
            : pick(`${currentTurnPlayer?.nickname || '...'} is thinking...`, `${currentTurnPlayer?.nickname || '...'} ভাবছে...`)}
        </div>
      </div>

      {isMyTurn && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!word.trim()) return;
            soundEngine.pop();
            sendAction('submit_word', { word: word.trim() });
            setWord('');
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            autoFocus
            maxLength={36}
            value={word}
            onChange={(e) => setWord(e.target.value)}
            placeholder={pick('Type related word...', 'সম্পর্কিত শব্দ লিখুন...')}
            className="flex-1 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 text-base font-bold outline-none focus:border-amber-400"
            required
          />
          <PartyButton type="submit" variant="primary">
            <Send className="w-4 h-4" />
          </PartyButton>
        </form>
      )}

      {/* Recent Chain History */}
      <div className="glass-card rounded-2xl p-3.5">
        <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-2">
          {pick('Word Chain', 'শব্দের চেইন')}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {chain.map((entry, idx) => (
            <span
              key={idx}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 text-xs font-semibold"
            >
              <span className="text-[var(--text-secondary)]">{entry.nickname}:</span> {entry.word}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
};
