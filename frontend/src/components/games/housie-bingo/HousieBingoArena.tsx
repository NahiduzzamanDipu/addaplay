import React from 'react';
import { motion } from 'framer-motion';
import { Bell, Sparkles, Ticket, Trophy } from 'lucide-react';
import { PartyButton, TimerPill } from '../../ui/Primitives';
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

const HEADERS = ['B', 'I', 'N', 'G', 'O'];

function ballLabel(num: number): string {
  if (num <= 15) return `B-${num}`;
  if (num <= 30) return `I-${num}`;
  if (num <= 45) return `N-${num}`;
  if (num <= 60) return `G-${num}`;
  return `O-${num}`;
}

export const HousieBingoArena: React.FC<Props> = ({
  publicState,
  privateState,
  you,
  timer,
  sendAction,
}) => {
  const { pick } = useT();

  const currentNumber = publicState.current_number as number | null;
  const calledNumbers = (publicState.called_numbers as number[]) || [];
  const remainingCount = Number(publicState.remaining_count || 0);
  const prizes = (publicState.prizes as Record<string, { player_id: string; nickname: string } | null>) || {};

  const ticket = (privateState.ticket as number[][]) || [];
  const marked = (privateState.marked as number[]) || [0];
  const canCorners = Boolean(privateState.can_claim_corners);
  const canLine = Boolean(privateState.can_claim_line);
  const canFullHouse = Boolean(privateState.can_claim_full_house);

  const calledSet = new Set(calledNumbers);
  const markedSet = new Set(marked);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="rounded-2xl sm:rounded-3xl border border-violet-400/45 bg-gradient-to-r from-violet-950 via-fuchsia-950 to-indigo-950 p-3.5 sm:p-4 text-white flex flex-wrap items-center justify-between gap-2 shadow-xl">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-widest text-fuchsia-300">
            <Ticket className="w-4 h-4" />
            <span>{pick('HOUSIE / BINGO NIGHT', 'হাউজি / বিঙ্গো নাইট')}</span>
          </div>
          <div className="text-xs text-violet-200 mt-0.5">
            {calledNumbers.length}/75 {pick('numbers called', 'টি নম্বর ডাকা হয়েছে')} ·{' '}
            {remainingCount} {pick('left', 'বাকি')}
          </div>
        </div>
        <TimerPill timer={timer} />
      </div>

      {/* Live Caller Ball + Recent Calls */}
      <div className="glass-card rounded-3xl p-4 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <motion.div
            key={currentNumber ?? 'none'}
            initial={{ scale: 0.65, rotate: -15 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: 'spring', stiffness: 320, damping: 18 }}
            className="flex h-20 w-20 sm:h-24 sm:w-24 shrink-0 flex-col items-center justify-center rounded-full border-4 border-amber-300 bg-gradient-to-br from-fuchsia-600 via-violet-600 to-indigo-700 text-white shadow-2xl"
          >
            <span className="text-[11px] font-extrabold uppercase tracking-widest text-amber-200">
              {currentNumber ? ballLabel(currentNumber).split('-')[0] : '🎲'}
            </span>
            <span className="font-display text-3xl sm:text-4xl font-extrabold leading-none">
              {currentNumber ?? '--'}
            </span>
          </motion.div>

          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              {pick('RECENT NUMBERS', 'সাম্প্রতিক নম্বর')}
            </div>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {calledNumbers
                .slice(-8)
                .reverse()
                .map((n, idx) => (
                  <span
                    key={n}
                    className={`rounded-lg px-2 py-0.5 text-xs font-extrabold ${
                      idx === 0
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-white/10 text-[var(--text-primary)]'
                    }`}
                  >
                    {ballLabel(n)}
                  </span>
                ))}
            </div>
          </div>
        </div>

        {you.is_host && (
          <PartyButton
            size="md"
            variant="primary"
            className="w-full sm:w-auto shrink-0"
            onClick={() => {
              soundEngine.pop();
              sendAction('call_next');
            }}
          >
            <Bell className="w-4 h-4" />
            {pick('Call Next Number', 'পরের নম্বর ডাকুন')}
          </PartyButton>
        )}
      </div>

      {/* Prize Status Strip */}
      <div className="grid grid-cols-3 gap-2">
        {[
          { key: 'corners', en: '4 Corners (+100)', bn: 'চার কোণা (+১০০)', can: canCorners },
          { key: 'line', en: 'Full Line (+150)', bn: 'এক লাইন (+১৫০)', can: canLine },
          { key: 'full_house', en: 'FULL HOUSE (+300)', bn: 'ফুল হাউস (+৩০০)', can: canFullHouse },
        ].map((pr) => {
          const winner = prizes[pr.key];
          return (
            <button
              key={pr.key}
              type="button"
              disabled={Boolean(winner) || !pr.can}
              onClick={() => {
                soundEngine.victory();
                sendAction('claim_prize', { prize: pr.key });
              }}
              className={`rounded-2xl border-2 p-2.5 text-center transition-all ${
                winner
                  ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300 cursor-default'
                  : pr.can
                  ? 'border-amber-400 bg-amber-500/25 text-white animate-pulse cursor-pointer shadow-lg'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] opacity-75 cursor-not-allowed'
              }`}
            >
              <div className="text-[10px] sm:text-xs font-extrabold flex items-center justify-center gap-1">
                {pr.can && !winner ? <Sparkles className="w-3.5 h-3.5 text-amber-300" /> : <Trophy className="w-3 h-3" />}
                <span className="truncate">{pick(pr.en, pr.bn)}</span>
              </div>
              <div className="text-[10px] mt-0.5 font-bold truncate">
                {winner
                  ? `🏆 ${winner.nickname}`
                  : pr.can
                  ? pick('TAP TO CLAIM!', 'এখনই ক্লেইম করো!')
                  : pick('Open', 'খোলা')}
              </div>
            </button>
          );
        })}
      </div>

      {/* Personal 5x5 BINGO Ticket */}
      <div className="glass-card rounded-3xl p-4 sm:p-5 max-w-md mx-auto">
        <div className="grid grid-cols-5 gap-1.5 sm:gap-2 mb-2">
          {HEADERS.map((h) => (
            <div
              key={h}
              className="rounded-xl bg-gradient-to-br from-violet-600 to-fuchsia-600 py-1.5 text-center font-display text-base sm:text-lg font-extrabold text-white shadow"
            >
              {h}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
          {ticket.flatMap((row, rIdx) =>
            row.map((num, cIdx) => {
              const isFree = num === 0;
              const isCalled = isFree || calledSet.has(num);
              const isMarked = isFree || markedSet.has(num);
              return (
                <button
                  key={`${rIdx}-${cIdx}`}
                  type="button"
                  disabled={isFree || !isCalled || isMarked}
                  onClick={() => {
                    soundEngine.pop();
                    sendAction('mark_cell', { number: num });
                  }}
                  className={`aspect-square rounded-xl sm:rounded-2xl border-2 flex flex-col items-center justify-center font-display text-base sm:text-xl font-bold transition-all ${
                    isFree
                      ? 'border-amber-400 bg-amber-500/25 text-amber-300'
                      : isMarked
                      ? 'border-emerald-400 bg-emerald-500/30 text-white scale-[0.97]'
                      : isCalled
                      ? 'border-amber-400 bg-amber-500/20 text-amber-200 ring-2 ring-amber-400/50 cursor-pointer hover:scale-105'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-primary)] opacity-85 cursor-default'
                  }`}
                >
                  <span>{isFree ? '⭐' : num}</span>
                  {!isFree && isMarked && <span className="text-[10px] text-emerald-300 leading-none">✓</span>}
                </button>
              );
            })
          )}
        </div>
        <p className="mt-3 text-center text-[11px] font-semibold text-[var(--text-secondary)]">
          {pick(
            'Glowing golden numbers have been called—tap to daub & claim prizes above!',
            'সোনালি রঙের নম্বরগুলো ডাকা হয়েছে—ট্যাপ করে দাগ দাও আর ওপরে বিঙ্গো ক্লেইম করো!'
          )}
        </p>
      </div>
    </div>
  );
};
