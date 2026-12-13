import React from 'react';
import { motion } from 'framer-motion';
import { Flame, RefreshCw, Sparkles, ThumbsUp, Zap } from 'lucide-react';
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

export const TruthOrDareArena: React.FC<Props> = ({
  publicState,
  privateState,
  players,
  you,
  timer,
  sendAction,
}) => {
  const { pick } = useT();

  const phase = String(publicState.phase || 'SPIN_PLAYER');
  const turnNumber = Number(publicState.turn_number || 1);
  const totalTurns = Number(publicState.total_turns || players.length * 2);
  const activePlayerId = String(publicState.active_player_id || '');
  const spinAngle = Number(publicState.spin_angle || 1080);
  const selectedMode = publicState.selected_mode as 'truth' | 'dare' | null;
  const wasMystery = Boolean(publicState.was_mystery);
  const prompt = publicState.current_prompt as { text_en: string; text_bn: string; intensity: string } | null;
  const ratedIds = (publicState.rated_ids as string[]) || [];
  const scores = (publicState.scores as Record<string, number>) || {};

  const isMyTurn = Boolean(privateState.is_my_turn);
  const swapAvailable = Boolean(privateState.swap_available);
  const myRating = privateState.my_rating as string | null;

  const activePlayer = players.find((p) => p.id === activePlayerId);
  const sliceColors = ['#FF4F7B', '#7C3AED', '#FF8A2B', '#2563EB', '#10B981', '#EC4899', '#F59E0B', '#06B6D4'];

  return (
    <div className="space-y-5">
      {/* Carnival Stage Header */}
      <div className="rounded-3xl border border-rose-400/40 bg-gradient-to-r from-rose-950 via-fuchsia-950 to-orange-950 p-4 text-white shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.2em] text-amber-300">
              <Flame className="w-4 h-4 text-orange-400" />
              <span>
                {pick('TRUTH OR DARE CARNIVAL', 'ট্রুথ অর ডেয়ার স্টেজ')} · {turnNumber}/{totalTurns}
              </span>
            </div>
            {activePlayer && (
              <div className="text-xs text-rose-200 mt-1">
                {pick('In the Spotlight:', 'এখন স্পটলাইটে:')} <strong className="text-white">{activePlayer.nickname}</strong>
              </div>
            )}
          </div>
          <TimerPill timer={timer} />
        </div>
      </div>

      {/* PHASE 1: SPIN THE WHEEL */}
      {phase === 'SPIN_PLAYER' && (
        <div className="glass-card rounded-[2rem] p-6 sm:p-8 text-center space-y-5">
          <div className="relative mx-auto w-56 h-56 flex items-center justify-center">
            {/* Pointer */}
            <div className="absolute -top-2 left-1/2 -translate-x-1/2 z-20 w-0 h-0 border-l-[12px] border-l-transparent border-r-[12px] border-r-transparent border-t-[20px] border-t-amber-300 drop-shadow" />
            <motion.div
              key={turnNumber}
              initial={{ rotate: 0 }}
              animate={{ rotate: spinAngle }}
              transition={{ duration: 2.2, ease: [0.16, 1, 0.3, 1] }}
              className="w-52 h-52 rounded-full border-4 border-amber-300 shadow-2xl overflow-hidden relative"
              style={{
                background: `conic-gradient(${players
                  .map(
                    (_, i) =>
                      `${sliceColors[i % sliceColors.length]} ${(i / Math.max(1, players.length)) * 100}% ${
                        ((i + 1) / Math.max(1, players.length)) * 100
                      }%`
                  )
                  .join(', ')})`,
              }}
            >
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="w-16 h-16 rounded-full bg-slate-950 border-4 border-amber-300 flex items-center justify-center shadow-lg">
                  {activePlayer && <PlayerAvatar avatarId={activePlayer.avatar_id} size="sm" />}
                </div>
              </div>
            </motion.div>
          </div>

          {activePlayer && (
            <div>
              <p className="text-xs font-extrabold uppercase tracking-widest text-rose-400">
                {pick('THE WHEEL LANDED ON', 'চাকা থেমেছে')}
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold mt-1">
                {activePlayer.nickname}!
              </h2>
            </div>
          )}

          {(isMyTurn || you.is_host) && (
            <PartyButton
              size="lg"
              variant="coral"
              onClick={() => {
                soundEngine.spinClick();
                sendAction('confirm_spin');
              }}
            >
              <Sparkles className="w-5 h-5" />
              {pick('Step Into the Spotlight!', 'স্পটলাইটে আসো!')}
            </PartyButton>
          )}
        </div>
      )}

      {/* PHASE 2: CHOOSE TRUTH, DARE, OR MYSTERY */}
      {phase === 'CHOOSE_MODE' && activePlayer && (
        <div className="glass-card rounded-[2rem] p-6 sm:p-8 text-center space-y-6">
          <div className="flex flex-col items-center gap-2">
            <PlayerAvatar avatarId={activePlayer.avatar_id} size="lg" highlight />
            <h2 className="font-display text-3xl font-bold">{activePlayer.nickname}</h2>
            <p className="text-sm text-[var(--text-secondary)]">
              {isMyTurn
                ? pick('Pick your destiny!', 'তোমার চ্যালেঞ্জ বেছে নাও!')
                : pick(`Waiting for ${activePlayer.nickname} to pick...`, `${activePlayer.nickname} বেছে নিচ্ছে...`)}
            </p>
          </div>

          {(isMyTurn || you.is_host) && (
            <div className="grid sm:grid-cols-3 gap-3.5">
              <button
                type="button"
                onClick={() => sendAction('choose_mode', { choice: 'truth' })}
                className="btn-tactile rounded-3xl bg-gradient-to-br from-blue-600 to-indigo-700 border-b-4 border-indigo-950 p-6 text-white text-center shadow-xl cursor-pointer hover:brightness-110"
              >
                <div className="text-4xl mb-2">🤫</div>
                <div className="font-display text-2xl font-bold">{pick('TRUTH', 'ট্রুথ')}</div>
                <div className="text-xs text-blue-100 mt-1">{pick('Spill the real story', 'সত্যি কথা বলো')}</div>
              </button>

              <button
                type="button"
                onClick={() => sendAction('choose_mode', { choice: 'dare' })}
                className="btn-tactile rounded-3xl bg-gradient-to-br from-rose-500 to-orange-600 border-b-4 border-rose-900 p-6 text-white text-center shadow-xl cursor-pointer hover:brightness-110"
              >
                <div className="text-4xl mb-2">🔥</div>
                <div className="font-display text-2xl font-bold">{pick('DARE', 'ডেয়ার')}</div>
                <div className="text-xs text-orange-100 mt-1">{pick('Take the stage!', 'সাহস দেখাও!')}</div>
              </button>

              <button
                type="button"
                onClick={() => sendAction('choose_mode', { choice: 'mystery' })}
                className="btn-tactile rounded-3xl bg-gradient-to-br from-violet-600 to-fuchsia-600 border-b-4 border-purple-950 p-6 text-white text-center shadow-xl cursor-pointer hover:brightness-110"
              >
                <div className="text-4xl mb-2">🎲</div>
                <div className="font-display text-2xl font-bold">{pick('MYSTERY', 'মিস্ট্রি')}</div>
                <div className="text-xs text-fuchsia-100 mt-1">+20 {pick('bonus pts!', 'বোনাস পয়েন্ট!')}</div>
              </button>
            </div>
          )}
        </div>
      )}

      {/* PHASE 3: CHALLENGE CARD ACTIVE */}
      {phase === 'CHALLENGE_ACTIVE' && prompt && activePlayer && (
        <motion.div
          initial={{ opacity: 0, rotateY: -18 }}
          animate={{ opacity: 1, rotateY: 0 }}
          className={`rounded-[2rem] border-2 p-6 sm:p-8 text-white shadow-2xl text-center space-y-5 ${
            selectedMode === 'dare'
              ? 'border-orange-400 bg-gradient-to-br from-rose-700 via-pink-700 to-orange-600'
              : 'border-cyan-400 bg-gradient-to-br from-indigo-700 via-violet-700 to-blue-700'
          }`}
        >
          <div className="flex flex-wrap items-center justify-center gap-2">
            <span className="rounded-full bg-black/30 px-4 py-1 text-xs font-extrabold uppercase tracking-widest">
              {selectedMode === 'dare' ? '🔥 DARE · ডেয়ার' : '🤫 TRUTH · ট্রুথ'}
            </span>
            {wasMystery && (
              <span className="rounded-full bg-amber-400 text-slate-950 px-3 py-1 text-xs font-extrabold">
                +20 MYSTERY BONUS
              </span>
            )}
          </div>

          <h2 className="font-display text-2xl sm:text-3xl font-bold leading-snug">
            {pick(prompt.text_en, prompt.text_bn)}
          </h2>
          <p className="text-sm text-white/80 font-medium">
            {pick(prompt.text_bn, prompt.text_en)}
          </p>

          {(isMyTurn || you.is_host) && (
            <div className="flex flex-wrap justify-center gap-3 pt-3">
              <PartyButton
                size="lg"
                variant="emerald"
                onClick={() => sendAction('complete_challenge')}
              >
                <ThumbsUp className="w-5 h-5" />
                {pick('Completed!', 'সম্পন্ন করেছি!')}
              </PartyButton>

              {swapAvailable && (
                <PartyButton
                  variant="secondary"
                  className="!bg-white/20 !text-white !border-white/30"
                  onClick={() => sendAction('swap_prompt')}
                >
                  <RefreshCw className="w-4 h-4" />
                  {pick('Swap Card (1x)', 'কার্ড পাল্টান (১ বার)')}
                </PartyButton>
              )}

              <PartyButton variant="danger" onClick={() => sendAction('skip_challenge')}>
                🐔 {pick('Chicken Out (Skip)', 'স্কিপ (ভয় পেলাম)')}
              </PartyButton>
            </div>
          )}
        </motion.div>
      )}

      {/* PHASE 4: GROUP VERDICT */}
      {phase === 'GROUP_VERDICT' && activePlayer && (
        <div className="glass-card rounded-[2rem] p-6 text-center space-y-5">
          <h2 className="font-display text-2xl sm:text-3xl font-bold">
            {pick(`How did ${activePlayer.nickname} do?`, `${activePlayer.nickname} কেমন পারফর্ম করল?`)}
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            {ratedIds.length}/{Math.max(1, players.length - 1)} {pick('judges voted', 'জন রেটিং দিয়েছে')}
          </p>

          {isMyTurn ? (
            <div className="rounded-2xl bg-violet-500/15 border border-violet-400/40 p-4 text-sm font-bold">
              🎤 {pick('The audience is judging your courage!', 'সবাই তোমার সাহসের বিচার করছে!')}
            </div>
          ) : myRating ? (
            <div className="rounded-2xl bg-emerald-500/15 border border-emerald-400/40 p-4 text-sm font-bold text-emerald-300">
              ✓ {pick('Rating locked:', 'রেটিং জমা হয়েছে:')} {myRating.toUpperCase()}
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-3">
              <PartyButton variant="primary" onClick={() => sendAction('rate_performance', { rating: 'epic' })}>
                <Zap className="w-4 h-4" />
                {pick('Epic! +120', 'দুর্দান্ত! +১২০')}
              </PartyButton>
              <PartyButton variant="emerald" onClick={() => sendAction('rate_performance', { rating: 'nailed' })}>
                👏 {pick('Nailed +80', 'দারুণ +৮০')}
              </PartyButton>
              <PartyButton variant="danger" onClick={() => sendAction('rate_performance', { rating: 'chicken' })}>
                🐔 {pick('Chicken 0', 'ভয় ০')}
              </PartyButton>
            </div>
          )}

          {you.is_host && (
            <PartyButton size="sm" variant="secondary" onClick={() => sendAction('finish_verdict')}>
              {pick('Finalize Rating & Next Spin', 'ফলাফল দেখিয়ে পরের চাকা ঘোরান')}
            </PartyButton>
          )}
        </div>
      )}

      {/* Compact Live Courage Scoreboard */}
      <div className="glass-card rounded-3xl p-4">
        <div className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-secondary)] mb-2.5">
          {pick('Courage Leaderboard', 'সাহসের পয়েন্ট বোর্ড')}
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1">
          {players
            .slice()
            .sort((a, b) => (scores[b.id] || 0) - (scores[a.id] || 0))
            .map((p) => (
              <div
                key={p.id}
                className="shrink-0 inline-flex items-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5"
              >
                <PlayerAvatar avatarId={p.avatar_id} size="xs" />
                <span className="text-xs font-bold">{p.nickname}</span>
                <span className="font-display text-xs font-bold text-amber-400">{scores[p.id] || 0}</span>
              </div>
            ))}
        </div>
      </div>
    </div>
  );
};
