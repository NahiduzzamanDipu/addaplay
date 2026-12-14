import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Bomb, Flame, Heart, Mic, Send } from 'lucide-react';
import { PartyButton } from '../../ui/Primitives';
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

export const PassTheBombArena: React.FC<Props> = ({
  publicState,
  privateState,
  players,
  you,
  sendAction,
}) => {
  const { pick } = useT();
  const [answer, setAnswer] = useState('');

  const phase = String(publicState.phase || 'TICKING');
  const roundNum = Number(publicState.round_number || 1);
  const category = publicState.current_category as { en: string; bn: string } | null;
  const aliveOrder = (publicState.alive_order as string[]) || [];
  const holderId = String(publicState.holder_id || '');
  const lives = (publicState.lives as Record<string, number>) || {};
  const roundAnswers = (publicState.round_answers as Array<{ player_id: string; nickname: string; text: string }>) || [];
  const explosion = publicState.last_explosion as {
    victim_id: string;
    nickname: string;
    eliminated: boolean;
    lives_left: number;
  } | null;

  const holdingBomb = Boolean(privateState.holding_bomb);

  const playerMap = Object.fromEntries(players.map((p) => [p.id, p]));
  const holder = playerMap[holderId];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!answer.trim()) return;
    soundEngine.pop();
    sendAction('pass_bomb', { answer: answer.trim(), verbal: false });
    setAnswer('');
  };

  return (
    <div className="space-y-4">
      {/* Header — Intentionally hides exact countdown so the secret fuse stays suspenseful! */}
      <div className="rounded-2xl sm:rounded-3xl border border-orange-500/45 bg-gradient-to-r from-orange-950 via-red-950 to-slate-950 p-3.5 sm:p-4 text-white flex flex-wrap items-center justify-between gap-2 shadow-xl">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-widest text-orange-300">
            <Bomb className="w-4 h-4" />
            <span>
              {pick('PASS THE BOMB', 'বোমা পাস')} · R{roundNum}
            </span>
          </div>
          <div className="text-xs text-orange-100/85 mt-0.5">
            {aliveOrder.length} {pick('survivors left', 'জন টিকে আছে')} ·{' '}
            {pick('Secret fuse ticking...', 'গোপন সময়ে বোমা ফাটবে!')}
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/25 border border-rose-400/50 px-3 py-1 text-xs font-extrabold text-rose-200 animate-pulse">
          <Flame className="w-3.5 h-3.5 text-amber-300" />
          {phase === 'TICKING' ? pick('TICK... TICK...', 'টিক... টিক...') : '💥 BOOM!'}
        </span>
      </div>

      {/* PHASE 1: TICKING BOMB */}
      {phase === 'TICKING' && (
        <div
          className={`rounded-3xl border-2 p-5 sm:p-7 text-center space-y-5 shadow-2xl transition-all ${
            holdingBomb
              ? 'border-rose-500 bg-gradient-to-br from-rose-950 via-red-950 to-orange-950 text-white'
              : 'glass-card border-orange-400/40'
          }`}
        >
          {/* Category Pill */}
          {category && (
            <div className="space-y-1">
              <div className="text-[11px] font-extrabold uppercase tracking-widest text-amber-300">
                {pick('NAME ONE:', 'একটি নাম বলো / লেখো:')}
              </div>
              <h2 className="font-display text-2xl sm:text-4xl font-bold">
                {pick(category.en, category.bn)}
              </h2>
            </div>
          )}

          {/* Animated Pulsing Bomb */}
          <motion.div
            animate={{ scale: [1, 1.14, 1], rotate: [-5, 5, -5] }}
            transition={{ repeat: Infinity, duration: holdingBomb ? 0.45 : 0.75 }}
            className="text-7xl sm:text-8xl select-none drop-shadow-2xl"
          >
            💣
          </motion.div>

          {holder && (
            <div className="inline-flex items-center gap-2.5 rounded-2xl bg-black/30 border border-white/15 px-4 py-2">
              <PlayerAvatar avatarId={holder.avatar_id} size="sm" highlight={holdingBomb} />
              <div className="text-left">
                <div className="text-[10px] font-extrabold uppercase text-amber-300">
                  {holdingBomb ? pick('YOU HAVE THE BOMB!!', 'বোমা এখন আপনার হাতে!!') : pick('BOMB HOLDER', 'বোমা হাতে আছে')}
                </div>
                <div className="font-display text-lg font-bold">{holder.nickname}</div>
              </div>
            </div>
          )}

          {(holdingBomb || you.is_host) && (
            <div className="max-w-md mx-auto space-y-2.5">
              <form onSubmit={handleSubmit} className="flex gap-2">
                <input
                  type="text"
                  maxLength={40}
                  value={answer}
                  onChange={(e) => setAnswer(e.target.value)}
                  placeholder={pick('Type answer & pass fast!', 'দ্রুত উত্তর লিখে পাস করো!')}
                  className="flex-1 min-w-0 rounded-2xl border border-amber-400/50 bg-black/35 px-4 py-3 text-sm sm:text-base font-bold text-white outline-none focus:border-amber-300"
                  autoFocus={holdingBomb}
                />
                <PartyButton type="submit" variant="coral">
                  <Send className="w-4 h-4" />
                  {pick('Pass!', 'পাস!')}
                </PartyButton>
              </form>

              <PartyButton
                size="md"
                variant="emerald"
                className="w-full"
                onClick={() => {
                  soundEngine.pop();
                  sendAction('pass_bomb', { verbal: true, answer: '' });
                }}
              >
                <Mic className="w-4 h-4" />
                {pick('Said It Aloud — Throw Bomb! 💣', 'মুখে বলেছি — বোমা ছুঁড়ে দাও! 💣')}
              </PartyButton>
            </div>
          )}

          {roundAnswers.length > 0 && (
            <div className="flex flex-wrap justify-center gap-1.5 pt-2">
              {roundAnswers.map((a, idx) => (
                <span
                  key={idx}
                  className="rounded-full bg-white/10 border border-white/15 px-2.5 py-1 text-[11px] font-bold"
                >
                  {a.nickname}: {a.text}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* PHASE 2: EXPLODED! */}
      {phase === 'EXPLODED' && explosion && (
        <motion.div
          initial={{ scale: 0.85, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="rounded-3xl border-2 border-rose-500 bg-gradient-to-br from-rose-950 via-red-950 to-slate-950 p-6 text-center text-white space-y-4 shadow-2xl"
        >
          <div className="text-6xl">💥💣</div>
          <h2 className="font-display text-3xl font-bold text-amber-300">
            {pick(`BOOM! ${explosion.nickname} Got Caught!`, `ধুম! ${explosion.nickname}-এর হাতে বোমা ফেটেছে!`)}
          </h2>
          <p className="text-sm text-rose-100">
            {explosion.eliminated
              ? pick('Out of lives — eliminated!', 'সব লাইফ শেষ — খেলা থেকে বাদ!')
              : pick(`${explosion.lives_left} life remaining!`, `আর ${explosion.lives_left}টি লাইফ বাকি আছে!`)}
          </p>
          {you.is_host && (
            <PartyButton size="lg" variant="coral" onClick={() => sendAction('next_round')}>
              {pick('Light Next Bomb →', 'পরের বোমা চালু করুন →')}
            </PartyButton>
          )}
        </motion.div>
      )}

      {/* Survivors & Lives Strip */}
      <div className="glass-card rounded-3xl p-4">
        <div className="flex flex-wrap gap-2">
          {players.map((p) => {
            const lv = lives[p.id] ?? 0;
            const active = p.id === holderId && phase === 'TICKING';
            return (
              <div
                key={p.id}
                className={`inline-flex items-center gap-2 rounded-2xl border px-3 py-1.5 text-xs font-bold ${
                  lv <= 0
                    ? 'border-white/10 opacity-40 line-through'
                    : active
                    ? 'border-rose-500 bg-rose-500/20 text-rose-200'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]'
                }`}
              >
                <PlayerAvatar avatarId={p.avatar_id} size="xs" highlight={active} />
                <span>{p.nickname}</span>
                <span className="inline-flex items-center gap-0.5 text-rose-400">
                  {Array.from({ length: Math.max(0, lv) }).map((_, i) => (
                    <Heart key={i} className="w-3 h-3 fill-current" />
                  ))}
                  {lv <= 0 && '💀'}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
