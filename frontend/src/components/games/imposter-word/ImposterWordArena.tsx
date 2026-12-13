import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Check, Eye, EyeOff, Send, Sparkles, Vote } from 'lucide-react';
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

export const ImposterWordArena: React.FC<Props> = ({
  publicState,
  privateState,
  players,
  you,
  timer,
  sendAction,
}) => {
  const { t, pick } = useT();
  const [peeking, setPeeking] = useState(false);
  const [clue, setClue] = useState('');
  const [selectedSuspect, setSelectedSuspect] = useState<string | null>(null);

  const phase = String(publicState.phase || 'WORD_AND_CLUE');
  const roundNumber = Number(publicState.round_number || 1);
  const totalRounds = Number(publicState.total_rounds || 3);
  const activeIds = (publicState.active_player_ids as string[]) || [];
  const submittedIds = (publicState.submitted_clue_ids as string[]) || [];
  const revealedClues = (publicState.revealed_clues as Array<{ player_id: string; nickname: string; avatar_id: string; clue: string }>) || [];
  const votedIds = (publicState.voted_ids as string[]) || [];
  const scores = (publicState.scores as Record<string, number>) || {};
  const summary = publicState.last_round_summary as Record<string, unknown> | null;

  const wordEn = String(privateState.word_en || '');
  const wordBn = String(privateState.word_bn || '');
  const catEn = String(privateState.category_en || publicState.category_en || '');
  const catBn = String(privateState.category_bn || publicState.category_bn || '');
  const hasSubmitted = Boolean(privateState.has_submitted_clue);
  const myClue = privateState.my_clue as string | null;
  const myVote = privateState.my_vote_target_id as string | null;

  return (
    <div className="space-y-5">
      {/* Neon Chameleon Lab Header */}
      <div className="rounded-3xl border border-emerald-400/40 bg-gradient-to-r from-emerald-950 via-teal-950 to-cyan-950 p-4 text-white shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.2em] text-emerald-300">
              <Sparkles className="w-4 h-4" />
              <span>
                {pick('IMPOSTER WORD LAB', 'ইম্পোস্টার শব্দ')} · {roundNumber}/{totalRounds}
              </span>
            </div>
            <div className="text-xs text-teal-200 mt-1">
              {pick('Nobody knows who holds the odd word!', 'কেউ জানে না কার কাছে ভিন্ন শব্দ আছে!')} ·{' '}
              <strong>{pick(catEn, catBn)}</strong>
            </div>
          </div>
          <TimerPill timer={timer} />
        </div>
      </div>

      {/* Private Word Card (NO role badge!) */}
      <div className="rounded-[2rem] border-2 border-cyan-400/45 bg-gradient-to-br from-teal-950 via-cyan-950 to-slate-950 p-5 text-white shadow-xl">
        <div className="flex items-center justify-between gap-2 mb-3">
          <span className="rounded-full bg-cyan-500/20 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-cyan-200">
            {t('imposterCardBadge')}
          </span>
          <button
            type="button"
            onClick={() => {
              soundEngine.cardFlip();
              setPeeking((v) => !v);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-1.5 text-xs font-bold hover:bg-white/25 cursor-pointer"
          >
            {peeking ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            {peeking ? t('hideCard') : t('holdToPeek')}
          </button>
        </div>

        {peeking ? (
          <div className="py-4 text-center">
            <div className="font-display text-4xl font-bold text-emerald-300">
              {pick(wordEn, wordBn)}
            </div>
            <div className="text-sm text-cyan-200/80 mt-1">{pick(wordBn, wordEn)}</div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              soundEngine.cardFlip();
              setPeeking(true);
            }}
            className="w-full py-5 rounded-2xl border border-dashed border-cyan-400/40 bg-black/25 font-display font-bold hover:bg-black/35 cursor-pointer"
          >
            🦎 {t('holdToPeek')}
          </button>
        )}
      </div>

      {/* PHASE 1: SIMULTANEOUS CLUE SUBMISSION */}
      {phase === 'WORD_AND_CLUE' && (
        <div className="glass-card rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold">
              {pick('Drop a Secret 1-Word Clue', 'গোপন ১-শব্দের ক্লু জমা দাও')}
            </h2>
            <span className="rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-bold text-emerald-300">
              {submittedIds.length}/{activeIds.length}
            </span>
          </div>

          {hasSubmitted ? (
            <div className="rounded-2xl border border-emerald-400/40 bg-emerald-500/15 p-5 text-center">
              <div className="font-display text-lg font-bold text-emerald-300">
                ✓ {pick('Clue Locked:', 'ক্লু জমা হয়েছে:')} “{myClue}”
              </div>
              <p className="text-xs text-[var(--text-secondary)] mt-1">{t('waitingOthers')}</p>
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!clue.trim()) return;
                setPeeking(false);
                sendAction('submit_clue', { clue: clue.trim() });
                setClue('');
              }}
              className="flex flex-col sm:flex-row gap-2.5"
            >
              <input
                type="text"
                maxLength={40}
                value={clue}
                onChange={(e) => setClue(e.target.value)}
                placeholder={pick('Type one clever clue word...', 'বুদ্ধিমান একটি ক্লু লিখুন...')}
                className="flex-1 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-3.5 text-base font-bold outline-none focus:border-emerald-400"
                required
              />
              <PartyButton type="submit" variant="emerald">
                <Send className="w-4 h-4" />
                {pick('Lock Clue', 'জমা দিন')}
              </PartyButton>
            </form>
          )}

          {/* Player submission checklist */}
          <div className="flex flex-wrap gap-2">
            {players
              .filter((p) => activeIds.includes(p.id))
              .map((p) => {
                const done = submittedIds.includes(p.id);
                return (
                  <span
                    key={p.id}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold border ${
                      done
                        ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                        : 'border-[var(--border-subtle)] opacity-60'
                    }`}
                  >
                    {done && <Check className="w-3.5 h-3.5" />}
                    {p.nickname}
                  </span>
                );
              })}
          </div>

          {you.is_host && (
            <div className="pt-2 border-t border-[var(--border-subtle)] flex justify-end">
              <PartyButton size="sm" variant="secondary" onClick={() => sendAction('advance_phase')}>
                {pick('Reveal Clue Board Now', 'এখনই ক্লু বোর্ড খুলুন')}
              </PartyButton>
            </div>
          )}
        </div>
      )}

      {/* PHASE 2: LIVE CLUE BOARD + VOTE */}
      {phase === 'CLUE_BOARD_VOTE' && (
        <div className="glass-card rounded-3xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-2xl font-bold">
                {pick('Clue Board — Tap the Imposter!', 'ক্লু বোর্ড — ইম্পোস্টারকে ট্যাপ করো!')}
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                {pick('Spot whose clue sounds slightly off from your word!', 'কার ক্লু তোমার শব্দের সাথে একটু অমিল লাগছে?')}
              </p>
            </div>
            <span className="rounded-full bg-cyan-500/20 px-3 py-1 text-xs font-bold text-cyan-300">
              {votedIds.length}/{activeIds.length} {pick('voted', 'ভোট')}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {revealedClues.map((entry, idx) => {
              const isMe = entry.player_id === you.id;
              const isChosen = selectedSuspect === entry.player_id || myVote === entry.player_id;
              return (
                <motion.button
                  key={entry.player_id}
                  type="button"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.05 }}
                  disabled={isMe || Boolean(myVote)}
                  onClick={() => {
                    soundEngine.pop();
                    setSelectedSuspect(entry.player_id);
                  }}
                  className={`rounded-2xl border-2 p-4 text-left transition-all ${
                    isChosen
                      ? 'border-pink-500 bg-pink-500/20 shadow-lg'
                      : isMe
                      ? 'border-emerald-400/40 bg-emerald-500/10 opacity-85 cursor-default'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-cyan-400 cursor-pointer'
                  }`}
                >
                  <div className="flex items-center gap-2 mb-2">
                    <PlayerAvatar avatarId={entry.avatar_id} size="xs" />
                    <span className="text-xs font-bold truncate">
                      {entry.nickname} {isMe ? `(${t('youBadge')})` : ''}
                    </span>
                  </div>
                  <div className="font-display text-lg font-bold text-cyan-300 break-words">
                    “{entry.clue}”
                  </div>
                </motion.button>
              );
            })}
          </div>

          {myVote ? (
            <div className="rounded-2xl bg-emerald-500/15 border border-emerald-400/40 p-3.5 text-center text-sm font-bold text-emerald-300">
              ✓ {t('voteLocked')}
            </div>
          ) : (
            <PartyButton
              size="lg"
              variant="coral"
              className="w-full"
              disabled={!selectedSuspect}
              onClick={() => {
                if (!selectedSuspect) return;
                soundEngine.voteLock();
                sendAction('cast_vote', { target_id: selectedSuspect });
                setSelectedSuspect(null);
              }}
            >
              <Vote className="w-5 h-5" />
              {pick('Vote Out Imposter', 'ইম্পোস্টার ভোট দিন')}
            </PartyButton>
          )}

          {you.is_host && (
            <div className="flex justify-end">
              <PartyButton size="sm" variant="secondary" onClick={() => sendAction('end_voting')}>
                {t('endVotingNow')}
              </PartyButton>
            </div>
          )}
        </div>
      )}

      {/* PHASE 3: ROUND WORD & IMPOSTER REVEAL */}
      {phase === 'ROUND_REVEAL' && summary && (
        <motion.div
          initial={{ opacity: 0, scale: 0.94 }}
          animate={{ opacity: 1, scale: 1 }}
          className="glass-card rounded-3xl p-6 space-y-5 border-2 border-cyan-400/45 text-center"
        >
          <div className="text-4xl">🦎✨</div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold">
            {pick('The Imposter was:', 'ইম্পোস্টার ছিল:')}{' '}
            <span className="text-pink-400">
              {((summary.imposter_names as string[]) || []).join(', ')}
            </span>
          </h2>

          <div className="grid sm:grid-cols-2 gap-3 max-w-lg mx-auto">
            <div className="rounded-2xl bg-emerald-500/15 border border-emerald-400/40 p-4">
              <div className="text-xs font-bold uppercase text-emerald-300">
                {pick('Main Word', 'মূল শব্দ')}
              </div>
              <div className="font-display text-2xl font-bold mt-1">
                {pick(String(summary.common_word_en || ''), String(summary.common_word_bn || ''))}
              </div>
            </div>
            <div className="rounded-2xl bg-pink-500/15 border border-pink-400/40 p-4">
              <div className="text-xs font-bold uppercase text-pink-300">
                {pick('Imposter Word', 'ইম্পোস্টারের শব্দ')}
              </div>
              <div className="font-display text-2xl font-bold mt-1">
                {pick(String(summary.imposter_word_en || ''), String(summary.imposter_word_bn || ''))}
              </div>
            </div>
          </div>

          {/* Live Scoreboard */}
          <div className="max-w-md mx-auto space-y-1.5 text-left">
            {players
              .slice()
              .sort((a, b) => (scores[b.id] || 0) - (scores[a.id] || 0))
              .map((p) => {
                const delta = ((summary.round_points as Record<string, number>) || {})[p.id] || 0;
                return (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-xl bg-[var(--bg-canvas)] px-3.5 py-2 text-sm"
                  >
                    <span className="font-bold flex items-center gap-2">
                      <PlayerAvatar avatarId={p.avatar_id} size="xs" />
                      {p.nickname}
                    </span>
                    <span className="font-display font-bold">
                      {scores[p.id] || 0}{' '}
                      {delta > 0 && <span className="text-xs text-emerald-400">(+{delta})</span>}
                    </span>
                  </div>
                );
              })}
          </div>

          {you.is_host && (
            <PartyButton size="lg" variant="primary" onClick={() => sendAction('next_round')}>
              {roundNumber >= totalRounds
                ? pick('See Final Results', 'চূড়ান্ত ফলাফল দেখুন')
                : pick('Next Round', 'পরের রাউন্ড')}
            </PartyButton>
          )}
        </motion.div>
      )}
    </div>
  );
};
