import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Crown, Eye, EyeOff, Shield, Siren } from 'lucide-react';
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

export const ChorPoliceArena: React.FC<Props> = ({
  publicState,
  privateState,
  players,
  you,
  timer,
  sendAction,
}) => {
  const { pick } = useT();
  const [chitOpen, setChitOpen] = useState(false);
  const [selectedSuspects, setSelectedSuspects] = useState<string[]>([]);

  const phase = String(publicState.phase || 'CHIT_PEEK');
  const roundNum = Number(publicState.round_number || 1);
  const totalRounds = Number(publicState.total_rounds || 5);
  const activeIds = (publicState.active_player_ids as string[]) || [];
  const rajaId = publicState.raja_id as string | null;
  const policeId = publicState.police_id as string | null;
  const culpritCount = Number(publicState.culprit_count || 1);
  const scores = (publicState.scores as Record<string, number>) || {};
  const reveal = publicState.last_round_reveal as {
    police_success: boolean;
    rows: Array<{
      player_id: string;
      nickname: string;
      avatar_id: string;
      chit_en: string;
      chit_bn: string;
      chit_emoji: string;
      is_culprit: boolean;
      was_arrested: boolean;
      round_points: number;
    }>;
  } | null;

  const chitEn = String(privateState.chit_en || '');
  const chitBn = String(privateState.chit_bn || '');
  const chitEmoji = String(privateState.chit_emoji || '📜');
  const chitPoints = Number(privateState.chit_points || 0);
  const isRaja = Boolean(privateState.is_raja);
  const isPolice = Boolean(privateState.is_police);
  const isCulprit = Boolean(privateState.is_culprit);

  const playerMap = Object.fromEntries(players.map((p) => [p.id, p]));
  const hiddenSuspectIds = activeIds.filter((pid) => pid !== rajaId && pid !== policeId);

  const toggleSuspect = (pid: string) => {
    soundEngine.pop();
    setSelectedSuspects((prev) => {
      if (prev.includes(pid)) return prev.filter((x) => x !== pid);
      if (culpritCount === 1) return [pid];
      if (prev.length >= culpritCount) return [...prev.slice(1), pid];
      return [...prev, pid];
    });
  };

  return (
    <div className="space-y-4">
      {/* Royal Court Banner */}
      <div className="rounded-2xl sm:rounded-3xl border border-amber-400/45 bg-gradient-to-r from-amber-950 via-yellow-950 to-emerald-950 p-3.5 sm:p-4 text-white flex flex-wrap items-center justify-between gap-2 shadow-xl">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-widest text-amber-300">
            <Crown className="w-4 h-4" />
            <span>
              {pick('RAJA MANTRI CHOR POLICE', 'রাজা মন্ত্রী চোর পুলিশ')} · R{roundNum}/{totalRounds}
            </span>
          </div>
          <div className="text-xs text-amber-100/85 mt-0.5">
            {culpritCount === 1
              ? pick('1 Hidden Chor to catch!', '১ জন গোপন চোর ধরতে হবে!')
              : pick(
                  `${culpritCount} Hidden Culprits (Chor/Dakat) to catch!`,
                  `${culpritCount} জন গোপন চোর/ডাকাত ধরতে হবে!`
                )}
          </div>
        </div>
        <TimerPill timer={timer} />
      </div>

      {/* Private Folded Paper Chit (চিরকুট) */}
      <div
        className={`rounded-3xl border-2 p-4 sm:p-5 text-white shadow-xl transition-all ${
          chitOpen
            ? isCulprit
              ? 'border-rose-500 bg-gradient-to-br from-rose-950 via-red-950 to-slate-950'
              : isRaja
              ? 'border-amber-400 bg-gradient-to-br from-amber-900 via-yellow-900 to-orange-950'
              : isPolice
              ? 'border-sky-400 bg-gradient-to-br from-blue-950 via-indigo-950 to-slate-950'
              : 'border-emerald-400 bg-gradient-to-br from-emerald-950 via-teal-950 to-slate-950'
            : 'border-amber-400/40 bg-slate-900/95'
        }`}
      >
        <div className="flex items-center justify-between gap-2 mb-3">
          <span className="rounded-full bg-white/10 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
            📜 {pick('YOUR PAPER CHIT', 'আপনার গোপন চিরকুট')}
          </span>
          <button
            type="button"
            onClick={() => {
              soundEngine.cardFlip();
              setChitOpen((v) => !v);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-1.5 text-xs font-bold hover:bg-white/25 cursor-pointer"
          >
            {chitOpen ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            {chitOpen ? pick('Fold Chit', 'ভাজ করুন') : pick('Open Chit', 'চিরকুট খুলুন')}
          </button>
        </div>

        {chitOpen ? (
          <motion.div
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            className="py-3 text-center space-y-1.5"
          >
            <div className="text-5xl">{chitEmoji}</div>
            <div className="font-display text-3xl sm:text-4xl font-bold">
              {pick(chitEn, chitBn)}
            </div>
            <div className="text-sm font-extrabold text-amber-300">
              {chitPoints} {pick('Points', 'পয়েন্ট')}
            </div>
            {isCulprit && (
              <p className="text-xs text-rose-200 font-semibold">
                🤫 {pick('Keep a poker face! If Police misses, you steal 500 pts!', 'মুখ শক্ত করে থাকো! পুলিশ ভুল ধরলে তুমি ৫০০ পয়েন্ট পাবে!')}
              </p>
            )}
          </motion.div>
        ) : (
          <button
            type="button"
            onClick={() => {
              soundEngine.cardFlip();
              setChitOpen(true);
            }}
            className="w-full py-4 rounded-2xl border border-dashed border-amber-400/45 bg-black/25 font-display text-sm sm:text-base font-bold hover:bg-black/35 cursor-pointer"
          >
            ✉️ {pick('Tap to unfold your secret chit!', 'ট্যাপ করে নিজের চিরকুট খুলে দেখো!')}
          </button>
        )}
      </div>

      {/* PHASE 1: CHIT PEEK — Raja summons Police */}
      {phase === 'CHIT_PEEK' && (
        <div className="glass-card rounded-3xl p-5 text-center space-y-3.5">
          <h2 className="font-display text-xl sm:text-2xl font-bold">
            👑 {pick('Who Got the RAJA Chit?', 'কার হাতে রাজা পড়েছে?')}
          </h2>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
            {pick(
              'Open your chit privately! The Raja announces themselves and calls out the Police!',
              'সবাই চুপচাপ চিরকুট দেখো! রাজা এখন সামনে এসে পুলিশকে ডাকবেন!'
            )}
          </p>
          {(isRaja || you.is_host) && (
            <PartyButton
              size="lg"
              variant="primary"
              className="w-full"
              onClick={() => {
                soundEngine.victory();
                sendAction('raja_call_police');
              }}
            >
              <Crown className="w-5 h-5" />
              {isRaja
                ? pick('I AM RAJA! Summon the Police!', 'আমি রাজা! পুলিশ কে?')
                : pick('Summon Police Now (Host)', 'পুলিশকে ডাকুন (হোস্ট)')}
            </PartyButton>
          )}
        </div>
      )}

      {/* PHASE 2: POLICE HUNT */}
      {phase === 'POLICE_HUNT' && (
        <div className="glass-card rounded-3xl p-5 space-y-4">
          {/* Revealed Raja & Police */}
          <div className="grid grid-cols-2 gap-3">
            {rajaId && playerMap[rajaId] && (
              <div className="rounded-2xl border border-amber-400/50 bg-amber-500/15 p-3 flex items-center gap-2.5">
                <PlayerAvatar avatarId={playerMap[rajaId].avatar_id} size="sm" highlight />
                <div className="min-w-0">
                  <div className="text-[10px] font-extrabold uppercase text-amber-300">👑 {pick('RAJA', 'রাজা')}</div>
                  <div className="font-bold text-sm truncate">{playerMap[rajaId].nickname}</div>
                </div>
              </div>
            )}
            {policeId && playerMap[policeId] && (
              <div className="rounded-2xl border border-sky-400/50 bg-sky-500/15 p-3 flex items-center gap-2.5">
                <PlayerAvatar avatarId={playerMap[policeId].avatar_id} size="sm" highlight />
                <div className="min-w-0">
                  <div className="text-[10px] font-extrabold uppercase text-sky-300">👮 {pick('POLICE', 'পুলিশ')}</div>
                  <div className="font-bold text-sm truncate">{playerMap[policeId].nickname}</div>
                </div>
              </div>
            )}
          </div>

          <div className="text-center">
            <h2 className="font-display text-xl font-bold">
              {isPolice
                ? pick(
                    `Police! Pick ${culpritCount} suspect(s) to arrest!`,
                    `পুলিশ! ${culpritCount} জন চোর/ডাকাত শনাক্ত করে ধরো!`
                  )
                : pick(
                    `${playerMap[policeId || '']?.nickname || 'Police'} is hunting the Chor...`,
                    `পুলিশ ${playerMap[policeId || '']?.nickname || ''} এখন চোর খুঁজছে...`
                  )}
            </h2>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {hiddenSuspectIds.map((pid) => {
              const p = playerMap[pid];
              if (!p) return null;
              const picked = selectedSuspects.includes(pid);
              const canTap = isPolice || you.is_host;
              return (
                <button
                  key={pid}
                  type="button"
                  disabled={!canTap}
                  onClick={() => toggleSuspect(pid)}
                  className={`flex flex-col items-center gap-2 rounded-2xl border-2 p-3.5 transition-all ${
                    picked
                      ? 'border-rose-500 bg-rose-500/20 scale-[1.03] shadow-lg'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-sky-400'
                  } ${canTap ? 'cursor-pointer' : 'cursor-default opacity-85'}`}
                >
                  <PlayerAvatar avatarId={p.avatar_id} size="sm" highlight={picked} />
                  <span className="text-xs sm:text-sm font-bold truncate max-w-full">{p.nickname}</span>
                  <span className="text-[10px] font-bold text-[var(--text-secondary)]">
                    {picked ? '🚨 ' + pick('Selected', 'নির্বাচিত') : '✉️ ' + pick('Hidden Chit', 'গোপন চিরকুট')}
                  </span>
                </button>
              );
            })}
          </div>

          {(isPolice || you.is_host) && (
            <PartyButton
              size="lg"
              variant="coral"
              className="w-full"
              disabled={selectedSuspects.length !== culpritCount}
              onClick={() => {
                soundEngine.voteLock();
                sendAction('police_arrest', { target_ids: selectedSuspects });
                setSelectedSuspects([]);
              }}
            >
              <Siren className="w-5 h-5" />
              {pick(
                `Arrest Suspect${culpritCount > 1 ? 's' : ''} (${selectedSuspects.length}/${culpritCount})`,
                `চোর ধরুন! (${selectedSuspects.length}/${culpritCount})`
              )}
            </PartyButton>
          )}
        </div>
      )}

      {/* PHASE 3: ROUND CHIT REVEAL */}
      {phase === 'ROUND_REVEAL' && reveal && (
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="glass-card rounded-3xl p-5 space-y-4 border-2 border-amber-400/50"
        >
          <div className="text-center space-y-1">
            <div className="text-4xl">{reveal.police_success ? '👮‍♂️🎉' : '🦹‍♂️💨'}</div>
            <h2 className="font-display text-2xl font-bold">
              {reveal.police_success
                ? pick('Police Caught the Chor!', 'পুলিশ আসল চোর ধরে ফেলেছে!')
                : pick('The Chor Escaped & Stole 500 pts!', 'চোর পালিয়ে ৫০০ পয়েন্ট হাতিয়ে নিল!')}
            </h2>
          </div>

          <div className="grid sm:grid-cols-2 gap-2">
            {reveal.rows.map((r) => (
              <div
                key={r.player_id}
                className={`flex items-center justify-between rounded-2xl border px-3.5 py-2.5 ${
                  r.is_culprit
                    ? 'border-rose-500/50 bg-rose-500/15'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <PlayerAvatar avatarId={r.avatar_id} size="xs" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate">{r.nickname}</div>
                    <div className="text-[11px] font-semibold text-amber-300">
                      {r.chit_emoji} {pick(r.chit_en, r.chit_bn)}
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-display text-sm font-bold text-emerald-400">+{r.round_points}</div>
                  <div className="text-[10px] text-[var(--text-secondary)]">
                    {pick('Total', 'মোট')}: {scores[r.player_id] || 0}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {you.is_host && (
            <PartyButton size="lg" variant="primary" className="w-full" onClick={() => sendAction('next_round')}>
              <Shield className="w-4 h-4" />
              {roundNum >= totalRounds
                ? pick('Crown the Maharaja!', 'মহারাজা ঘোষণা করুন!')
                : pick('Deal Next Round Chits →', 'পরের রাউন্ডের চিরকুট বিলি করুন →')}
            </PartyButton>
          )}
        </motion.div>
      )}
    </div>
  );
};
