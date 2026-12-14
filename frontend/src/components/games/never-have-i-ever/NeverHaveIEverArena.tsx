import React from 'react';
import { motion } from 'framer-motion';
import { Flame } from 'lucide-react';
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
  sendReaction: (emoji: string) => void;
}

export const NeverHaveIEverArena: React.FC<Props> = ({
  publicState,
  privateState,
  you,
  timer,
  sendAction,
  sendReaction,
}) => {
  const { pick } = useT();

  const phase = String(publicState.phase || 'CONFESS_PROMPT');
  const roundNum = Number(publicState.round_number || 1);
  const totalRounds = Number(publicState.total_rounds || 8);
  const prompt = publicState.current_prompt as { text_en: string; text_bn: string } | null;
  const answeredIds = (publicState.answered_ids as string[]) || [];
  const playerCount = Number(publicState.player_count || 1);
  const reveal = publicState.last_reveal as {
    have_players: Array<{ player_id: string; nickname: string; avatar_id: string }>;
    never_players: Array<{ player_id: string; nickname: string; avatar_id: string }>;
    have_pct: number;
    never_pct: number;
  } | null;

  const myChoice = privateState.my_choice as string | null;

  return (
    <div className="space-y-4">
      <div className="rounded-2xl sm:rounded-3xl border border-rose-400/40 bg-gradient-to-r from-rose-950 via-red-950 to-amber-950 p-3.5 text-white flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-widest text-rose-200">
          <Flame className="w-4 h-4 text-amber-300" />
          <span>{pick(`NEVER HAVE I EVER · ${roundNum}/${totalRounds}`, `আমি কখনো করিনি · ${roundNum}/${totalRounds}`)}</span>
        </div>
        <TimerPill timer={timer} />
      </div>

      {prompt && (
        <motion.div
          key={roundNum}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-3xl border-2 border-rose-400/50 bg-gradient-to-br from-rose-800 via-pink-900 to-amber-900 p-6 text-center text-white shadow-xl space-y-2"
        >
          <div className="text-3xl">🤫</div>
          <h2 className="font-display text-xl sm:text-3xl font-bold leading-snug">
            {pick(prompt.text_en, prompt.text_bn)}
          </h2>
          <p className="text-xs sm:text-sm text-rose-100/80">{pick(prompt.text_bn, prompt.text_en)}</p>
        </motion.div>
      )}

      {phase === 'CONFESS_PROMPT' && (
        <div className="glass-card rounded-3xl p-5 space-y-4">
          <div className="text-center text-xs font-bold text-[var(--text-secondary)]">
            {answeredIds.length}/{playerCount} {pick('answered', 'উত্তর দিয়েছে')}
          </div>
          {myChoice ? (
            <div className="rounded-2xl bg-emerald-500/15 border border-emerald-400/40 p-4 text-center text-sm font-bold text-emerald-300">
              ✓ {myChoice === 'have' ? pick('You tapped: I Have! 🙋', 'আপনি বেছেছেন: করেছি! 🙋') : pick('You tapped: Never! 😇', 'আপনি বেছেছেন: কখনো না! 😇')}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  soundEngine.voteLock();
                  sendAction('cast_choice', { choice: 'have' });
                }}
                className="btn-tactile rounded-2xl bg-gradient-to-br from-rose-500 to-orange-500 p-5 text-white text-center shadow-lg cursor-pointer"
              >
                <div className="text-3xl mb-1">🙋</div>
                <div className="font-display text-lg font-bold">{pick('I Have!', 'করেছি!')}</div>
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.voteLock();
                  sendAction('cast_choice', { choice: 'never' });
                }}
                className="btn-tactile rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 p-5 text-white text-center shadow-lg cursor-pointer"
              >
                <div className="text-3xl mb-1">😇</div>
                <div className="font-display text-lg font-bold">{pick('Never!', 'কখনো না!')}</div>
              </button>
            </div>
          )}
          {you.is_host && (
            <div className="text-right">
              <PartyButton size="sm" variant="secondary" onClick={() => sendAction('end_voting')}>
                {pick('Reveal Now', 'ফলাফল দেখুন')}
              </PartyButton>
            </div>
          )}
        </div>
      )}

      {phase === 'CONFESS_REVEAL' && reveal && (
        <div className="glass-card rounded-3xl p-5 space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="rounded-2xl border border-rose-400/40 bg-rose-500/10 p-4 space-y-2">
              <div className="flex justify-between font-display font-bold text-rose-300">
                <span>🙋 {pick('I Have!', 'করেছি!')}</span>
                <span>{reveal.have_pct}%</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {reveal.have_players.length ? (
                  reveal.have_players.map((p) => (
                    <span key={p.player_id} className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 px-2.5 py-1 text-xs font-bold">
                      <PlayerAvatar avatarId={p.avatar_id} size="xs" />
                      {p.nickname}
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-[var(--text-secondary)]">{pick('Nobody confessed!', 'কেউ স্বীকার করেনি!')}</span>
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-emerald-400/40 bg-emerald-500/10 p-4 space-y-2">
              <div className="flex justify-between font-display font-bold text-emerald-300">
                <span>😇 {pick('Never!', 'কখনো না!')}</span>
                <span>{reveal.never_pct}%</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {reveal.never_players.length ? (
                  reveal.never_players.map((p) => (
                    <span key={p.player_id} className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-1 text-xs font-bold">
                      <PlayerAvatar avatarId={p.avatar_id} size="xs" />
                      {p.nickname}
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-[var(--text-secondary)]">{pick('Everyone did it!', 'সবাই করেছে!')}</span>
                )}
              </div>
            </div>
          </div>

          <div className="flex justify-center gap-2">
            {['😂', '😱', '🔥', '💀'].map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => sendReaction(em)}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-lg cursor-pointer"
              >
                {em}
              </button>
            ))}
          </div>

          {you.is_host && (
            <div className="text-center">
              <PartyButton variant="primary" onClick={() => sendAction('next_round')}>
                {roundNum >= totalRounds ? pick('See Final Awards', 'চূড়ান্ত ফলাফল দেখুন') : pick('Next Statement →', 'পরের প্রশ্ন →')}
              </PartyButton>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
