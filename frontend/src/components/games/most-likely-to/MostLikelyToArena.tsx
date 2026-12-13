import React, { useEffect } from 'react';
import { motion } from 'framer-motion';
import confetti from 'canvas-confetti';
import { Crown, Sparkles, Vote } from 'lucide-react';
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

export const MostLikelyToArena: React.FC<Props> = ({
  publicState,
  privateState,
  players,
  you,
  timer,
  sendAction,
  sendReaction,
}) => {
  const { t, pick } = useT();

  const phase = String(publicState.phase || 'QUESTION_VOTING');
  const roundNumber = Number(publicState.round_number || 1);
  const totalRounds = Number(publicState.total_rounds || 8);
  const question = publicState.current_question as { text_en: string; text_bn: string } | null;
  const candidateIds = (publicState.candidate_ids as string[]) || [];
  const votedIds = (publicState.voted_ids as string[]) || [];
  const settings = (publicState.settings as { allow_self_vote?: boolean }) || {};
  const reveal = publicState.last_reveal as {
    winner_names: string[];
    total_votes: number;
    breakdown: Array<{
      player_id: string;
      nickname: string;
      avatar_id: string;
      votes: number;
      percentage: number;
      is_winner: boolean;
      voter_nicknames: string[];
    }>;
  } | null;

  const hasVoted = Boolean(privateState.has_voted);
  const myVoteTarget = privateState.my_vote_target_id as string | null;
  const allowSelfVote = settings.allow_self_vote !== false;

  useEffect(() => {
    if (phase === 'SUPERLATIVE_REVEAL') {
      confetti({ particleCount: 55, spread: 68, origin: { y: 0.65 } });
    }
  }, [phase, roundNumber]);

  const playerMap = Object.fromEntries(players.map((p) => [p.id, p]));

  return (
    <div className="space-y-5">
      {/* Gold Award-Show Spotlight Header */}
      <div className="rounded-3xl border border-amber-400/45 bg-gradient-to-r from-purple-950 via-violet-950 to-amber-950 p-4 text-white shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.2em] text-amber-300">
            <Crown className="w-4 h-4" />
            <span>
              {pick('ADDA AWARDS SHOW', 'আড্ডা অ্যাওয়ার্ড শো')} · {roundNumber}/{totalRounds}
            </span>
          </div>
          <TimerPill timer={timer} />
        </div>
      </div>

      {/* Question Marquee */}
      {question && (
        <motion.div
          key={roundNumber}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative overflow-hidden rounded-[2rem] border-2 border-amber-400/55 bg-gradient-to-br from-[#2B1055] via-[#4C1D95] to-[#78350F] p-6 sm:p-8 text-center text-white shadow-2xl"
        >
          <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 px-3.5 py-1 text-xs font-extrabold text-amber-200 mb-3">
            <Sparkles className="w-3.5 h-3.5" />
            {pick('MOST LIKELY TO...', 'সবচেয়ে বেশি কে...?')}
          </div>
          <h2 className="font-display text-2xl sm:text-4xl font-bold leading-tight">
            {pick(question.text_en, question.text_bn)}
          </h2>
          <p className="mt-2 text-sm text-amber-100/80 font-medium">
            {pick(question.text_bn, question.text_en)}
          </p>
        </motion.div>
      )}

      {/* PHASE 1: SECRET NOMINEE VOTING */}
      {phase === 'QUESTION_VOTING' && (
        <div className="glass-card rounded-3xl p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between">
            <span className="font-display text-lg font-bold">
              {pick('Tap who fits best!', 'যাকে সবচেয়ে বেশি মানায় ট্যাপ করো!')}
            </span>
            <span className="rounded-full bg-amber-500/20 px-3 py-1 text-xs font-bold text-amber-300">
              {votedIds.length}/{candidateIds.length} {pick('voted', 'ভোট')}
            </span>
          </div>

          {hasVoted ? (
            <div className="rounded-2xl border border-emerald-400/40 bg-emerald-500/15 p-5 text-center space-y-1">
              <div className="font-display text-lg font-bold text-emerald-300">✓ {t('voteLocked')}</div>
              {myVoteTarget && (
                <div className="text-xs text-[var(--text-secondary)]">
                  {pick('You picked:', 'আপনার ভোট:')} <strong>{playerMap[myVoteTarget]?.nickname}</strong>
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {candidateIds.map((cid) => {
                const p = playerMap[cid];
                if (!p) return null;
                const blocked = cid === you.id && !allowSelfVote;
                return (
                  <button
                    key={cid}
                    type="button"
                    disabled={blocked}
                    onClick={() => {
                      soundEngine.voteLock();
                      sendAction('cast_vote', { target_id: cid });
                    }}
                    className="btn-tactile flex flex-col items-center gap-2 rounded-2xl border-2 border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 hover:border-amber-400 hover:bg-amber-500/10 disabled:opacity-40 cursor-pointer"
                  >
                    <PlayerAvatar avatarId={p.avatar_id} size="md" />
                    <span className="font-bold text-sm truncate max-w-full">
                      {p.nickname} {cid === you.id ? `(${t('youBadge')})` : ''}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {you.is_host && (
            <div className="flex justify-end">
              <PartyButton size="sm" variant="secondary" onClick={() => sendAction('end_voting')}>
                <Vote className="w-4 h-4" />
                {t('endVotingNow')}
              </PartyButton>
            </div>
          )}
        </div>
      )}

      {/* PHASE 2: SUPERLATIVE SPOTLIGHT REVEAL */}
      {phase === 'SUPERLATIVE_REVEAL' && reveal && (
        <div className="glass-card rounded-3xl p-5 sm:p-7 space-y-5 border-2 border-amber-400/50">
          <div className="text-center">
            <div className="inline-flex items-center gap-2 rounded-full bg-amber-400/20 px-4 py-1 text-xs font-extrabold text-amber-300">
              👑 {pick('CROWNED THIS ROUND', 'এই রাউন্ডের সেরা')}
            </div>
            <h3 className="font-display text-3xl sm:text-4xl font-bold mt-2 text-amber-300">
              {reveal.winner_names.join(' & ') || pick('No votes cast', 'কোনো ভোট পড়েনি')}
            </h3>
          </div>

          {/* Animated Percentage Bars */}
          <div className="space-y-3">
            {reveal.breakdown.map((row) => (
              <div key={row.player_id} className="space-y-1">
                <div className="flex items-center justify-between text-sm">
                  <span className="flex items-center gap-2 font-bold">
                    <PlayerAvatar avatarId={row.avatar_id} size="xs" highlight={row.is_winner} />
                    <span>{row.nickname}</span>
                    {row.is_winner && <span>👑</span>}
                  </span>
                  <span className="font-display font-bold text-amber-300">
                    {row.percentage}% ({row.votes})
                  </span>
                </div>
                <div className="h-3.5 w-full overflow-hidden rounded-full bg-white/10">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${Math.max(row.percentage, row.votes > 0 ? 6 : 0)}%` }}
                    transition={{ duration: 0.7, ease: 'easeOut' }}
                    className={`h-full rounded-full ${
                      row.is_winner
                        ? 'bg-gradient-to-r from-amber-400 via-orange-400 to-rose-500'
                        : 'bg-gradient-to-r from-violet-500 to-indigo-500'
                    }`}
                  />
                </div>
                {row.voter_nicknames.length > 0 && (
                  <div className="text-[11px] text-[var(--text-secondary)]">
                    {pick('Voted by:', 'ভোট দিয়েছে:')} {row.voter_nicknames.join(', ')}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Quick Live Reactions */}
          <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
            {['😂', '🔥', '👑', '😱', '👏', '💀'].map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => sendReaction(em)}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 text-xl hover:scale-110 transition-transform cursor-pointer"
              >
                {em}
              </button>
            ))}
          </div>

          {you.is_host && (
            <div className="text-center pt-2">
              <PartyButton size="lg" variant="primary" onClick={() => sendAction('next_round')}>
                {roundNumber >= totalRounds
                  ? pick('Open Adda Awards Ceremony!', 'আড্ডা অ্যাওয়ার্ড ফলাফল দেখুন!')
                  : pick('Next Question →', 'পরের প্রশ্ন →')}
              </PartyButton>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
