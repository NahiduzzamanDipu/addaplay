import React, { useState } from 'react';
import { Eye, EyeOff, Moon, Shield, Search, Skull, Sun, Vote } from 'lucide-react';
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

const ROLE_META: Record<string, { emoji: string; en: string; bn: string; descEn: string; descBn: string; cls: string }> = {
  mafia: {
    emoji: '🕶️',
    en: 'MAFIA',
    bn: 'মাফিয়া',
    descEn: 'Eliminate villagers secretly at night and blend in by day.',
    descBn: 'রাতে গোপনে গ্রামবাসী সরিয়ে দাও, আর দিনে নির্দোষের ভান করো।',
    cls: 'border-rose-500 bg-gradient-to-br from-rose-950 to-slate-950',
  },
  doctor: {
    emoji: '🩺',
    en: 'DOCTOR',
    bn: 'ডাক্তার',
    descEn: 'Choose one player each night to save from the Mafia.',
    descBn: 'প্রতি রাতে একজনকে মাফিয়ার হাত থেকে বাঁচাও।',
    cls: 'border-emerald-400 bg-gradient-to-br from-emerald-950 to-slate-950',
  },
  detective: {
    emoji: '🔍',
    en: 'DETECTIVE',
    bn: 'গোয়েন্দা',
    descEn: 'Investigate one suspect each night to learn if they are Mafia.',
    descBn: 'প্রতি রাতে একজনকে তদন্ত করে জেনে নাও সে মাফিয়া কিনা।',
    cls: 'border-sky-400 bg-gradient-to-br from-sky-950 to-slate-950',
  },
  villager: {
    emoji: '🏡',
    en: 'VILLAGER',
    bn: 'গ্রামবাসী',
    descEn: 'Watch closely by day and vote out the hidden Mafia!',
    descBn: 'দিনে সবাইকে লক্ষ্য করো আর ভোট দিয়ে মাফিয়াকে বাদ দাও!',
    cls: 'border-amber-400 bg-gradient-to-br from-amber-950/80 to-slate-950',
  },
};

export const MafiaArena: React.FC<Props> = ({
  publicState,
  privateState,
  players,
  you,
  timer,
  sendAction,
}) => {
  const { pick } = useT();
  const [peeking, setPeeking] = useState(false);

  const phase = String(publicState.phase || 'ROLE_REVEAL');
  const dayNum = Number(publicState.day_number || 1);
  const aliveIds = (publicState.alive_ids as string[]) || [];
  const confirmedIds = (publicState.confirmed_ids as string[]) || [];
  const votedIds = (publicState.voted_ids as string[]) || [];
  const nightSummary = publicState.last_night_summary as { text_en: string; text_bn: string } | null;
  const dayElim = publicState.last_day_elimination as { nickname?: string; role?: string; tie?: boolean } | null;

  const role = String(privateState.role || 'villager');
  const isAlive = Boolean(privateState.is_alive);
  const hasConfirmed = Boolean(privateState.has_confirmed);
  const mafiaPeers = (privateState.mafia_teammate_ids as string[]) || [];
  const myNightTarget = privateState.my_night_target as string | null;
  const detResults = (privateState.detective_results as Array<{ day: number; nickname: string; is_mafia: boolean }>) || [];
  const myDayVote = privateState.my_day_vote as string | null;

  const rMeta = ROLE_META[role] || ROLE_META.villager;
  const playerMap = Object.fromEntries(players.map((p) => [p.id, p]));

  return (
    <div className="space-y-4">
      <div className="rounded-2xl sm:rounded-3xl border border-rose-500/35 bg-gradient-to-r from-slate-950 via-rose-950/90 to-indigo-950 p-3.5 sm:p-4 text-white shadow-xl flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-widest text-rose-300">
            {phase === 'NIGHT' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5 text-amber-300" />}
            <span>{pick(`MAFIA · DAY ${dayNum}`, `মাফিয়া · দিন ${dayNum}`)}</span>
          </div>
          <div className="text-xs text-slate-300 mt-0.5">
            {aliveIds.length} {pick('alive', 'জীবিত')}
          </div>
        </div>
        <TimerPill timer={timer} />
      </div>

      {/* Tap-to-peek Role Card */}
      <div className={`rounded-2xl sm:rounded-3xl border-2 p-4 text-white shadow-lg ${peeking ? rMeta.cls : 'border-white/15 bg-slate-900/90'}`}>
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
            {pick('SECRET ROLE', 'গোপন রোল')}
          </span>
          <button
            type="button"
            onClick={() => {
              soundEngine.cardFlip();
              setPeeking((v) => !v);
            }}
            className="inline-flex items-center gap-1 rounded-xl bg-white/15 px-2.5 py-1 text-xs font-bold cursor-pointer"
          >
            {peeking ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            {peeking ? pick('Hide', 'লুকান') : pick('Peek Role', 'রোল দেখুন')}
          </button>
        </div>

        {peeking ? (
          <div className="text-center py-2 space-y-1.5">
            <div className="text-3xl">{rMeta.emoji}</div>
            <div className="font-display text-2xl font-bold">{pick(rMeta.en, rMeta.bn)}</div>
            <p className="text-xs text-white/80 max-w-sm mx-auto">{pick(rMeta.descEn, rMeta.descBn)}</p>
            {mafiaPeers.length > 0 && (
              <p className="text-xs font-bold text-rose-300">
                {pick('Fellow Mafia:', 'সাথী মাফিয়া:')}{' '}
                {mafiaPeers.map((id) => playerMap[id]?.nickname).filter(Boolean).join(', ')}
              </p>
            )}
            {detResults.length > 0 && (
              <div className="mt-2 rounded-xl bg-black/35 p-2 text-xs space-y-1">
                {detResults.map((res, i) => (
                  <div key={i} className={res.is_mafia ? 'text-rose-300 font-bold' : 'text-emerald-300 font-bold'}>
                    {pick('Night', 'রাত')} {res.day}: {res.nickname} →{' '}
                    {res.is_mafia ? pick('MAFIA!', 'মাফিয়া!') : pick('Not Mafia', 'নির্দোষ')}
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              soundEngine.cardFlip();
              setPeeking(true);
            }}
            className="w-full py-3.5 rounded-xl border border-dashed border-white/25 bg-black/25 text-xs sm:text-sm font-bold cursor-pointer"
          >
            🌙 {pick('Tap to privately check your secret role', 'গোপনে নিজের রোল দেখতে ট্যাপ করুন')}
          </button>
        )}
      </div>

      {/* ROLE REVEAL */}
      {phase === 'ROLE_REVEAL' && (
        <div className="glass-card rounded-2xl sm:rounded-3xl p-4 sm:p-5 text-center space-y-3">
          <div className="text-xs font-bold text-[var(--text-secondary)]">
            {confirmedIds.length}/{aliveIds.length} {pick('ready', 'প্রস্তুত')}
          </div>
          {!hasConfirmed ? (
            <PartyButton
              variant="emerald"
              className="w-full"
              onClick={() => {
                setPeeking(false);
                sendAction('confirm_role');
              }}
            >
              {pick("I Know My Role", 'রোল দেখে নিয়েছি')}
            </PartyButton>
          ) : (
            <p className="text-xs font-bold text-emerald-400">✓ {pick('Waiting for everyone...', 'অন্যদের জন্য অপেক্ষা...')}</p>
          )}
          {you.is_host && (
            <PartyButton size="sm" variant="secondary" onClick={() => sendAction('advance_phase')}>
              {pick('Start Night Now', 'এখনই রাত শুরু করুন')}
            </PartyButton>
          )}
        </div>
      )}

      {/* NIGHT PHASE */}
      {phase === 'NIGHT' && (
        <div className="glass-card rounded-2xl sm:rounded-3xl p-4 sm:p-5 space-y-4">
          <div className="text-center">
            <div className="text-3xl mb-1">🌃</div>
            <h2 className="font-display text-lg sm:text-xl font-bold">
              {pick('Night Falls Over the Village', 'গ্রামে রাত নেমেছে...')}
            </h2>
          </div>

          {!isAlive ? (
            <p className="text-center text-xs text-[var(--text-secondary)]">👻 {pick('You are spectating.', 'আপনি দর্শক হিসেবে দেখছেন।')}</p>
          ) : role === 'villager' ? (
            <div className="rounded-2xl bg-indigo-500/10 border border-indigo-400/30 p-4 text-center text-xs sm:text-sm font-semibold">
              😴 {pick('Close your eyes or stay quiet! Mafia, Doctor & Detective are acting...', 'চুপচাপ অপেক্ষা করো! মাফিয়া, ডাক্তার ও গোয়েন্দা কাজ করছে...')}
            </div>
          ) : myNightTarget ? (
            <div className="rounded-2xl bg-emerald-500/15 border border-emerald-400/40 p-4 text-center text-xs sm:text-sm font-bold text-emerald-300">
              ✓ {pick('Night action locked on', 'সিদ্ধান্ত জমা হয়েছে:')} {playerMap[myNightTarget]?.nickname}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="text-xs font-bold text-center text-amber-300 flex items-center justify-center gap-1.5">
                {role === 'mafia' && <Skull className="w-4 h-4 text-rose-400" />}
                {role === 'doctor' && <Shield className="w-4 h-4 text-emerald-400" />}
                {role === 'detective' && <Search className="w-4 h-4 text-sky-400" />}
                {role === 'mafia'
                  ? pick('Select a player to eliminate tonight:', 'আজ রাতে কাকে সরিয়ে দেবে বাছো:')
                  : role === 'doctor'
                  ? pick('Select a player to protect tonight:', 'আজ রাতে কাকে বাঁচাবে বাছো:')
                  : pick('Select a player to investigate:', 'আজ রাতে কাকে তদন্ত করবে বাছো:')}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {aliveIds
                  .filter((id) => (role === 'detective' ? id !== you.id : role === 'mafia' ? !mafiaPeers.includes(id) && id !== you.id : true))
                  .map((pid) => {
                    const p = playerMap[pid];
                    if (!p) return null;
                    return (
                      <button
                        key={pid}
                        type="button"
                        onClick={() => {
                          soundEngine.voteLock();
                          sendAction('night_action', { target_id: pid });
                        }}
                        className="btn-tactile flex flex-col items-center gap-1.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 hover:border-amber-400 cursor-pointer"
                      >
                        <PlayerAvatar avatarId={p.avatar_id} size="sm" />
                        <span className="text-xs font-bold truncate max-w-full">{p.nickname}</span>
                      </button>
                    );
                  })}
              </div>
            </div>
          )}

          {you.is_host && (
            <div className="text-center pt-1">
              <PartyButton size="sm" variant="secondary" onClick={() => sendAction('advance_phase')}>
                {pick('End Night & Wake Village', 'রাত শেষ করে সকাল করুন')}
              </PartyButton>
            </div>
          )}
        </div>
      )}

      {/* DAY ANNOUNCE */}
      {phase === 'DAY_ANNOUNCE' && (
        <div className="glass-card rounded-2xl sm:rounded-3xl p-5 text-center space-y-3">
          <div className="text-4xl">🌅</div>
          <h2 className="font-display text-lg sm:text-2xl font-bold">
            {nightSummary ? pick(nightSummary.text_en, nightSummary.text_bn) : pick('Morning Discussion!', 'সকালের আলোচনা!')}
          </h2>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
            {pick('Debate together! Who is acting suspicious?', 'সবাই মিলে আলোচনা করো! কাকে মাফিয়া মনে হচ্ছে?')}
          </p>
          {you.is_host && (
            <PartyButton variant="coral" onClick={() => sendAction('start_voting')}>
              <Vote className="w-4 h-4" />
              {pick('Start Day Voting', 'দিনের ভোট শুরু করুন')}
            </PartyButton>
          )}
        </div>
      )}

      {/* DAY VOTE */}
      {phase === 'DAY_VOTE' && (
        <div className="glass-card rounded-2xl sm:rounded-3xl p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold">{pick('Vote Out a Suspect', 'সন্দেহভাজনকে ভোট দিন')}</h2>
            <span className="text-xs font-bold text-amber-400">
              {votedIds.length}/{aliveIds.length}
            </span>
          </div>
          {!isAlive ? (
            <p className="text-center text-xs text-[var(--text-secondary)]">👻 {pick('Eliminated players watch silently.', 'বাদ পড়া খেলোয়াড়রা দর্শক।')}</p>
          ) : myDayVote ? (
            <div className="rounded-2xl bg-emerald-500/15 border border-emerald-400/40 p-3.5 text-center text-xs font-bold text-emerald-300">
              ✓ {pick('Voted for', 'ভোট দিয়েছেন:')} {playerMap[myDayVote]?.nickname}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {aliveIds
                .filter((id) => id !== you.id)
                .map((pid) => {
                  const p = playerMap[pid];
                  if (!p) return null;
                  return (
                    <button
                      key={pid}
                      type="button"
                      onClick={() => {
                        soundEngine.voteLock();
                        sendAction('cast_vote', { target_id: pid });
                      }}
                      className="btn-tactile flex flex-col items-center gap-1.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 hover:border-rose-400 cursor-pointer"
                    >
                      <PlayerAvatar avatarId={p.avatar_id} size="sm" />
                      <span className="text-xs font-bold truncate max-w-full">{p.nickname}</span>
                    </button>
                  );
                })}
            </div>
          )}
          {you.is_host && (
            <div className="text-right">
              <PartyButton size="sm" variant="secondary" onClick={() => sendAction('end_voting')}>
                {pick('Reveal Vote', 'ভোটের ফলাফল দেখুন')}
              </PartyButton>
            </div>
          )}
        </div>
      )}

      {/* DAY RESULT */}
      {phase === 'DAY_RESULT' && dayElim && (
        <div className="glass-card rounded-2xl sm:rounded-3xl p-5 text-center space-y-3">
          <div className="text-4xl">{dayElim.tie ? '⚖️' : '🔥'}</div>
          <h2 className="font-display text-xl font-bold">
            {dayElim.tie
              ? pick('Tie vote! Nobody was eliminated today.', 'ভোট টাই! আজ কেউ বাদ পড়েনি।')
              : pick(
                  `${dayElim.nickname} was eliminated! Role: ${String(dayElim.role || '').toUpperCase()}`,
                  `${dayElim.nickname} বাদ পড়েছে! রোল ছিল: ${String(dayElim.role || '').toUpperCase()}`
                )}
          </h2>
          {you.is_host && (
            <PartyButton variant="primary" onClick={() => sendAction('next_night')}>
              {pick('Begin Next Night', 'পরের রাত শুরু করুন')}
            </PartyButton>
          )}
        </div>
      )}
    </div>
  );
};
