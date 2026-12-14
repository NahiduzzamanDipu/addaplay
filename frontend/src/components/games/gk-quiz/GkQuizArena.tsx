import React from 'react';
import { Brain, Check, Flame } from 'lucide-react';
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

const TILE_COLORS = [
  'from-rose-500 to-red-600 border-rose-300',
  'from-blue-500 to-indigo-600 border-sky-300',
  'from-amber-400 to-orange-500 border-yellow-200 text-slate-950',
  'from-emerald-500 to-teal-600 border-emerald-300',
];
const LETTERS = ['A', 'B', 'C', 'D'];

export const GkQuizArena: React.FC<Props> = ({
  publicState,
  privateState,
  players,
  you,
  timer,
  sendAction,
}) => {
  const { pick } = useT();

  const phase = String(publicState.phase || 'QUESTION_ACTIVE');
  const qNum = Number(publicState.question_number || 1);
  const totalQ = Number(publicState.total_questions || 8);
  const question = publicState.current_question as {
    q_en: string;
    q_bn: string;
    opts_en: string[];
    opts_bn: string[];
  } | null;
  const answeredIds = (publicState.answered_ids as string[]) || [];
  const playerCount = Number(publicState.player_count || 1);
  const scores = (publicState.scores as Record<string, number>) || {};
  const reveal = publicState.last_reveal as {
    correct_index: number;
    distribution: number[];
    round_points: Record<string, number>;
  } | null;

  const myOpt = privateState.my_option as number | null;
  const myStreak = Number(privateState.my_streak || 0);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl sm:rounded-3xl border border-blue-400/40 bg-gradient-to-r from-blue-950 via-indigo-950 to-emerald-950 p-3.5 text-white flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-widest text-sky-300">
          <Brain className="w-4 h-4 text-emerald-300" />
          <span>{pick(`QUIZ · Q${qNum}/${totalQ}`, `কুইজ · প্রশ্ন ${qNum}/${totalQ}`)}</span>
          {myStreak >= 2 && (
            <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-400 text-slate-950 px-2 py-0.5 text-[10px]">
              <Flame className="w-3 h-3" /> {myStreak}x
            </span>
          )}
        </div>
        <TimerPill timer={timer} />
      </div>

      {question && (
        <div className="glass-card rounded-3xl p-5 sm:p-6 text-center space-y-2">
          <h2 className="font-display text-lg sm:text-2xl font-bold leading-snug">
            {pick(question.q_en, question.q_bn)}
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            {pick(question.q_bn, question.q_en)}
          </p>
        </div>
      )}

      {question && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {question.opts_en.map((optEn, idx) => {
            const optBn = question.opts_bn[idx] || optEn;
            const isCorrect = phase === 'QUESTION_REVEAL' && reveal?.correct_index === idx;
            const isMine = myOpt === idx;
            const locked = phase !== 'QUESTION_ACTIVE' || myOpt !== null;
            return (
              <button
                key={idx}
                type="button"
                disabled={locked}
                onClick={() => {
                  soundEngine.voteLock();
                  sendAction('submit_answer', { option_index: idx });
                }}
                className={`btn-tactile rounded-2xl border-2 bg-gradient-to-br ${TILE_COLORS[idx]} p-4 text-left text-white shadow-lg flex items-center justify-between gap-3 transition-all ${
                  phase === 'QUESTION_REVEAL'
                    ? isCorrect
                      ? 'ring-4 ring-emerald-300 scale-[1.01]'
                      : 'opacity-45'
                    : isMine
                    ? 'ring-4 ring-white'
                    : locked
                    ? 'opacity-65'
                    : 'cursor-pointer hover:brightness-110'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-black/25 font-display text-sm font-extrabold">
                    {LETTERS[idx]}
                  </span>
                  <span className="font-bold text-sm sm:text-base leading-tight">
                    {pick(optEn, optBn)}
                  </span>
                </div>
                {phase === 'QUESTION_REVEAL' && reveal && (
                  <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-black/30 px-2.5 py-0.5 text-xs font-extrabold">
                    {isCorrect && <Check className="w-3.5 h-3.5" />}
                    {reveal.distribution[idx] || 0}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {phase === 'QUESTION_ACTIVE' && (
        <div className="flex items-center justify-between px-1 text-xs font-bold text-[var(--text-secondary)]">
          <span>
            {answeredIds.length}/{playerCount} {pick('answered', 'উত্তর দিয়েছে')}
          </span>
          {you.is_host && (
            <PartyButton size="sm" variant="secondary" onClick={() => sendAction('end_question')}>
              {pick('Reveal Answer', 'উত্তর দেখুন')}
            </PartyButton>
          )}
        </div>
      )}

      {phase === 'QUESTION_REVEAL' && reveal && (
        <div className="glass-card rounded-3xl p-4 sm:p-5 space-y-3">
          <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
            {pick('Live Leaderboard', 'লাইভ স্কোরবোর্ড')}
          </div>
          <div className="space-y-1.5">
            {players
              .slice()
              .sort((a, b) => (scores[b.id] || 0) - (scores[a.id] || 0))
              .slice(0, 6)
              .map((p, idx) => {
                const earned = reveal.round_points[p.id] || 0;
                return (
                  <div key={p.id} className="flex items-center justify-between rounded-xl bg-[var(--bg-canvas)] px-3 py-2 text-xs sm:text-sm">
                    <span className="flex items-center gap-2 font-bold">
                      <span className="text-amber-400">#{idx + 1}</span>
                      <PlayerAvatar avatarId={p.avatar_id} size="xs" />
                      {p.nickname}
                    </span>
                    <span className="font-display font-bold">
                      {scores[p.id] || 0}{' '}
                      {earned > 0 && <span className="text-emerald-400 text-xs">(+{earned})</span>}
                    </span>
                  </div>
                );
              })}
          </div>
          {you.is_host && (
            <div className="text-center pt-1">
              <PartyButton variant="primary" onClick={() => sendAction('next_question')}>
                {qNum >= totalQ ? pick('Final Podium →', 'চূড়ান্ত ফলাফল →') : pick('Next Question →', 'পরের প্রশ্ন →')}
              </PartyButton>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
