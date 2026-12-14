import React, { useState } from 'react';
import { Eye, EyeOff, Search, ShieldAlert, Skull, Siren, Users } from 'lucide-react';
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

const ROLE_INFO: Record<
  string,
  { emoji: string; en: string; bn: string; descEn: string; descBn: string; style: string }
> = {
  killer: {
    emoji: '😉🔪',
    en: 'SECRET KILLER',
    bn: 'গোপন কিলার!',
    descEn: 'Secretly wink at players across the room to eliminate them—do NOT let anyone catch you winking!',
    descBn: 'অন্যদের নজর এড়িয়ে গোপনে চোখে চোখ রেখে চোখ মারো! সাবধান—কেউ দেখে ফেললে ধরিয়ে দেবে!',
    style: 'border-rose-500 bg-gradient-to-br from-rose-950 via-red-950 to-slate-950',
  },
  detective: {
    emoji: '🔍🚨',
    en: 'DETECTIVE',
    bn: 'গোয়েন্দা (২ সুযোগ)',
    descEn: 'Watch everyone closely! You get 2 accusation chances to catch the winking Killer(s)!',
    descBn: 'সবার চোখের দিকে নজর রাখো! কিলার ধরার জন্য তুমি ২ বার অভিযোগ করার সুযোগ পাবে!',
    style: 'border-sky-400 bg-gradient-to-br from-sky-950 via-indigo-950 to-slate-950',
  },
  citizen: {
    emoji: '👀🏡',
    en: 'CITIZEN',
    bn: 'সাধারণ খেলোয়াড়',
    descEn: 'Look around the room! If the Killer winks at you, tap "I Was Winked!" after 2 seconds. Spot them? Accuse!',
    descBn: 'চারপাশে সবার দিকে তাকাও! কিলার চোখ মারলে ২ সেকেন্ড পর "আমি কিল হয়েছি!" ট্যাপ করো। দেখে ফেললে ধরিয়ে দাও!',
    style: 'border-emerald-400 bg-gradient-to-br from-emerald-950 via-teal-950 to-slate-950',
  },
};

export const KillerKillerArena: React.FC<Props> = ({
  publicState,
  privateState,
  players,
  you,
  timer,
  sendAction,
}) => {
  const { pick } = useT();
  const [peeking, setPeeking] = useState(false);
  const [accuseOpen, setAccuseOpen] = useState(false);

  const phase = String(publicState.phase || 'ROLE_REVEAL');
  const killerTotal = Number(publicState.killer_count_total || 1);
  const caughtKillers = (publicState.caught_killer_ids as string[]) || [];
  const aliveIds = (publicState.alive_ids as string[]) || [];
  const killedIds = (publicState.killed_ids as string[]) || [];
  const confirmedIds = (publicState.confirmed_ids as string[]) || [];
  const log = (publicState.log as Array<{ kind: string; text_en: string; text_bn: string }>) || [];

  const role = String(privateState.role || 'citizen');
  const isAlive = Boolean(privateState.is_alive);
  const hasConfirmed = Boolean(privateState.has_confirmed);
  const accusationsLeft = Number(privateState.accusations_left || 0);
  const fellowKillers = (privateState.fellow_killer_ids as string[]) || [];

  const rMeta = ROLE_INFO[role] || ROLE_INFO.citizen;
  const playerMap = Object.fromEntries(players.map((p) => [p.id, p]));
  const remainingKillers = Math.max(0, killerTotal - caughtKillers.length);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="rounded-2xl sm:rounded-3xl border border-rose-500/40 bg-gradient-to-r from-slate-950 via-rose-950 to-violet-950 p-3.5 sm:p-4 text-white flex flex-wrap items-center justify-between gap-2 shadow-xl">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-widest text-rose-300">
            <Skull className="w-4 h-4" />
            <span>{pick('KILLER KILLER · WINK MURDER', 'কিলার কিলার · চোখ মারা খেলা')}</span>
          </div>
          <div className="text-xs text-slate-300 mt-1 flex flex-wrap items-center gap-2">
            <span>
              <Users className="w-3.5 h-3.5 inline mr-1 text-emerald-400" />
              {aliveIds.length} {pick('alive', 'জীবিত')}
            </span>
            <span>·</span>
            <span className="text-amber-300 font-bold">
              🔪 {remainingKillers}/{killerTotal} {pick('Killers on the loose', 'জন কিলার বাকি')}
            </span>
            <span>·</span>
            <span className="text-rose-300 font-bold">
              💀 {killedIds.length} {pick('winked', 'কিল হয়েছে')}
            </span>
          </div>
        </div>
        <TimerPill timer={timer} />
      </div>

      {/* Private Tap-to-Peek Role Shield */}
      <div
        className={`rounded-3xl border-2 p-4 sm:p-5 text-white shadow-xl transition-all ${
          peeking ? rMeta.style : 'border-rose-400/35 bg-slate-900/95'
        }`}
      >
        <div className="flex items-center justify-between gap-2 mb-3">
          <span className="rounded-full bg-white/10 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
            {pick('SECRET ROLE CARD', 'গোপন রোল কার্ড')}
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
            {peeking ? pick('Hide Card', 'লুকান') : pick('Tap to Peek', 'রোল দেখুন')}
          </button>
        </div>

        {peeking ? (
          <div className="text-center py-3 space-y-2">
            <div className="text-4xl">{rMeta.emoji}</div>
            <div className="font-display text-2xl sm:text-3xl font-bold">{pick(rMeta.en, rMeta.bn)}</div>
            <p className="text-xs sm:text-sm text-white/85 max-w-md mx-auto">
              {pick(rMeta.descEn, rMeta.descBn)}
            </p>
            {fellowKillers.length > 0 && (
              <div className="inline-block rounded-xl bg-rose-500/25 border border-rose-400/50 px-3 py-1.5 text-xs font-bold text-rose-200">
                {pick('Partner Killer(s):', 'সাথী কিলার:')}{' '}
                {fellowKillers.map((id) => playerMap[id]?.nickname).filter(Boolean).join(', ')}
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
            className="w-full py-4 rounded-2xl border border-dashed border-rose-400/40 bg-black/25 text-xs sm:text-sm font-bold hover:bg-black/35 cursor-pointer"
          >
            🤫 {pick('Tap to secretly check if YOU are the Killer!', 'গোপনে দেখে নাও তুমি কিলার কিনা!')}
          </button>
        )}
      </div>

      {/* PHASE 1: ROLE REVEAL */}
      {phase === 'ROLE_REVEAL' && (
        <div className="glass-card rounded-3xl p-5 text-center space-y-3.5">
          <div className="text-xs sm:text-sm font-bold text-[var(--text-secondary)]">
            {confirmedIds.length}/{aliveIds.length} {pick('players checked their role', 'জন নিজের রোল দেখেছে')}
          </div>
          {!hasConfirmed ? (
            <PartyButton
              size="lg"
              variant="emerald"
              className="w-full"
              onClick={() => {
                setPeeking(false);
                sendAction('confirm_role');
              }}
            >
              {pick("I've Seen My Role — Ready!", 'রোল দেখে নিয়েছি — প্রস্তুত!')}
            </PartyButton>
          ) : (
            <div className="rounded-2xl bg-emerald-500/15 border border-emerald-400/40 p-3 text-xs sm:text-sm font-bold text-emerald-300">
              ✓ {pick('Waiting for everyone to lock in...', 'বাকিদের জন্য অপেক্ষা করা হচ্ছে...')}
            </div>
          )}
          {you.is_host && (
            <PartyButton size="sm" variant="secondary" onClick={() => sendAction('advance_phase')}>
              {pick('Start Eye-Contact Hunt Now (Host)', 'এখনই খেলা শুরু করুন (হোস্ট)')}
            </PartyButton>
          )}
        </div>
      )}

      {/* PHASE 2: LIVE EYE-CONTACT HUNT */}
      {phase === 'HUNT_ACTIVE' && (
        <div className="space-y-4">
          <div className="glass-card rounded-3xl p-5 space-y-4">
            {!isAlive ? (
              <div className="rounded-2xl border border-rose-500/40 bg-rose-500/15 p-5 text-center space-y-1.5">
                <div className="text-4xl">👻</div>
                <div className="font-display text-xl font-bold text-rose-200">
                  {pick("You're Out! Stay Silent & Enjoy the Show!", 'আপনি আউট! চুপচাপ বসে মজা দেখুন!')}
                </div>
                <p className="text-xs text-[var(--text-secondary)]">
                  {pick('Do NOT point out who winked at you!', 'কে চোখ মেরেছে তা বলে দেবেন না!')}
                </p>
              </div>
            ) : role === 'killer' ? (
              <div className="rounded-2xl border border-rose-500/50 bg-rose-950/50 p-5 text-center space-y-2 text-white">
                <div className="text-4xl">😉</div>
                <h2 className="font-display text-xl sm:text-2xl font-bold text-rose-200">
                  {pick('Stay Cool & Wink Secretly!', 'স্বাভাবিক থাকো আর গোপনে চোখ মারো!')}
                </h2>
                <p className="text-xs sm:text-sm text-rose-100/80 max-w-md mx-auto">
                  {pick(
                    'Make sneaky eye contact with targets across the room and wink. When they tap "I Was Winked!", they drop out!',
                    'সবার চোখের দিকে তাকাও এবং অন্যদের অগোচরে চোখ মারো। শিকার ফোনে "আমি কিল হয়েছি" চাপলেই আউট হয়ে যাবে!'
                  )}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="text-center">
                  <h2 className="font-display text-xl font-bold">
                    👀 {pick('Look Around the Room!', 'সবার চোখের দিকে নজর রাখো!')}
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                    {pick(
                      'Got winked at? Tap red below. Caught a Killer winking? Accuse them!',
                      'কেউ চোখ মারলে লাল বাটন চাপো। কিলারকে দেখে ফেললে ধরিয়ে দাও!'
                    )}
                  </p>
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <PartyButton
                    size="lg"
                    variant="danger"
                    className="w-full"
                    onClick={() => {
                      soundEngine.voteLock();
                      sendAction('report_killed');
                    }}
                  >
                    <Skull className="w-5 h-5" />
                    {pick('I Was Winked! (Dead)', 'আমি কিল হয়েছি! 💀')}
                  </PartyButton>

                  <PartyButton
                    size="lg"
                    variant="coral"
                    className="w-full"
                    disabled={accusationsLeft <= 0}
                    onClick={() => setAccuseOpen((v) => !v)}
                  >
                    <Siren className="w-5 h-5" />
                    {pick(`Accuse Killer (${accusationsLeft})`, `কিলার ধরো! (${accusationsLeft})`)}
                  </PartyButton>
                </div>

                {accuseOpen && accusationsLeft > 0 && (
                  <div className="rounded-2xl border border-amber-400/50 bg-[var(--bg-canvas)] p-4 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-extrabold text-amber-300">
                      <ShieldAlert className="w-4 h-4" />
                      {pick(
                        'Pick who you caught winking! (Wrong guess = you are out!)',
                        'কাকে চোখ মারতে দেখেছ বাছো! (ভুল ধরলে নিজেই আউট!)'
                      )}
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {aliveIds
                        .filter((pid) => pid !== you.id)
                        .map((pid) => {
                          const p = playerMap[pid];
                          if (!p) return null;
                          return (
                            <button
                              key={pid}
                              type="button"
                              onClick={() => {
                                soundEngine.pop();
                                sendAction('accuse_player', { target_id: pid });
                                setAccuseOpen(false);
                              }}
                              className="btn-tactile flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 hover:border-rose-400 cursor-pointer text-left"
                            >
                              <PlayerAvatar avatarId={p.avatar_id} size="xs" />
                              <span className="text-xs font-bold truncate">{p.nickname}</span>
                            </button>
                          );
                        })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Live Room Status Roster */}
          <div className="glass-card rounded-3xl p-4 space-y-3">
            <div className="flex items-center justify-between text-xs font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
              <span>{pick('Live Room Status', 'খেলোয়াড়দের অবস্থা')}</span>
              <span className="inline-flex items-center gap-1 text-emerald-400">
                <Search className="w-3.5 h-3.5" />
                {aliveIds.length}/{players.length}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {players.map((p) => {
                const alive = aliveIds.includes(p.id);
                const bustedKiller = caughtKillers.includes(p.id);
                return (
                  <div
                    key={p.id}
                    className={`inline-flex items-center gap-2 rounded-2xl border px-3 py-1.5 text-xs font-bold ${
                      bustedKiller
                        ? 'border-rose-500 bg-rose-500/20 text-rose-200 line-through'
                        : alive
                        ? 'border-emerald-400/35 bg-emerald-500/10'
                        : 'border-white/10 bg-white/5 opacity-50 line-through'
                    }`}
                  >
                    <PlayerAvatar avatarId={p.avatar_id} size="xs" />
                    <span>{p.nickname}</span>
                    <span>{bustedKiller ? '🚨' : alive ? '👀' : '💀'}</span>
                  </div>
                );
              })}
            </div>

            {log.length > 0 && (
              <div className="pt-2 border-t border-[var(--border-subtle)] space-y-1.5">
                {log
                  .slice()
                  .reverse()
                  .map((ev, i) => (
                    <div
                      key={i}
                      className="rounded-xl bg-[var(--bg-canvas)] px-3 py-2 text-xs font-semibold"
                    >
                      {pick(ev.text_en, ev.text_bn)}
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
