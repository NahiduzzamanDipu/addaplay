import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  FastForward,
  Fingerprint,
  Gavel,
  MessageSquare,
  Send,
  ShieldAlert,
  SkipForward,
  Vote,
} from 'lucide-react';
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

export const GuessTheSpyArena: React.FC<Props> = ({
  publicState,
  privateState,
  players,
  you,
  timer,
  sendAction,
}) => {
  const { t, pick } = useT();
  const [peeking, setPeeking] = useState(false);
  const [hintText, setHintText] = useState('');
  const [selectedVote, setSelectedVote] = useState<string | null>(null);
  const [spyGuessText, setSpyGuessText] = useState('');

  const phase = String(publicState.phase || 'SECRET_REVEAL');
  const roundNumber = Number(publicState.round_number || 1);
  const spyCountTotal = Number(publicState.spy_count_total || 1);
  const aliveIds = (publicState.alive_ids as string[]) || [];
  const confirmedIds = (publicState.confirmed_word_ids as string[]) || [];
  const currentTurnId = publicState.current_turn_player_id as string | null;
  const hints = (publicState.hints as Array<{ round_number: number; player_id: string; nickname: string; text: string; verbal?: boolean; skipped?: boolean }>) || [];
  const voteCandidates = (publicState.vote_candidates as string[]) || [];
  const votedIds = (publicState.voted_ids as string[]) || [];
  const eligibleVoterCount = Number(publicState.eligible_voter_count || aliveIds.length);
  const tiedIds = (publicState.tied_ids as string[]) || [];
  const readyToVoteIds = (publicState.ready_to_vote_ids as string[]) || [];
  const lastElim = publicState.last_elimination as Record<string, unknown> | null;
  const spyReview = publicState.spy_review_info as Record<string, unknown> | null;
  const spyLastGuessPlayerId = publicState.spy_last_guess_player_id as string | null;

  const isSpy = Boolean(privateState.is_spy);
  const wordEn = String(privateState.word_en || '');
  const wordBn = String(privateState.word_bn || '');
  const catEn = String(privateState.category_en || publicState.category_en || '');
  const catBn = String(privateState.category_bn || publicState.category_bn || '');
  const isAlive = Boolean(privateState.is_alive);
  const hasConfirmed = Boolean(privateState.has_confirmed_word);
  const myVoteTarget = privateState.my_vote_target_id as string | null;
  const canSubmitSpyGuess = Boolean(privateState.can_submit_spy_guess);
  const canReviewSpyGuess = Boolean(privateState.can_review_spy_guess);

  const playerMap = Object.fromEntries(players.map((p) => [p.id, p]));
  const currentTurnPlayer = currentTurnId ? playerMap[currentTurnId] : null;
  const isMyHintTurn = phase === 'HINT_ROUND' && currentTurnId === you.id;
  const roundHints = hints.filter((h) => h.round_number === roundNumber);

  const handleTogglePeek = () => {
    soundEngine.cardFlip();
    setPeeking((v) => !v);
  };

  return (
    <div className="space-y-5">
      {/* Classified Dossier Theme Banner */}
      <div className="rounded-3xl border border-amber-400/35 bg-gradient-to-r from-slate-950 via-indigo-950 to-rose-950 p-4 text-white shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.2em] text-amber-400">
              <Fingerprint className="w-4 h-4" />
              <span>
                {pick('OPERATION: GUESS THE SPY', 'অপারেশন: গোয়েন্দা ধরো')} · R{roundNumber}
              </span>
            </div>
            <div className="text-xs text-slate-300 mt-1">
              {pick('Category:', 'বিষয়:')} <strong className="text-white">{pick(catEn, catBn)}</strong> ·{' '}
              {aliveIds.length} {pick('alive', 'সক্রিয়')} ·{' '}
              <strong className="text-amber-300">
                🕵️ {spyCountTotal} {pick(spyCountTotal === 1 ? 'Spy' : 'Spies', 'জন স্পাই')}
              </strong>
            </div>
          </div>
          <TimerPill timer={timer} />
        </div>
      </div>

      {/* Persistent Compact Privacy Card (peek anytime during game!) */}
      <div
        className={`relative overflow-hidden rounded-[2rem] border-2 p-5 transition-all shadow-xl ${
          peeking
            ? isSpy
              ? 'border-rose-500 bg-gradient-to-br from-rose-950 via-red-950 to-amber-950 text-white'
              : 'border-emerald-400 bg-gradient-to-br from-slate-900 via-indigo-950 to-emerald-950 text-white'
            : 'border-amber-400/40 bg-gradient-to-br from-slate-900 to-indigo-950 text-white'
        }`}
      >
        <div className="flex items-center justify-between gap-2 mb-3">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
            {peeking
              ? isSpy
                ? t('spyDossierBadge')
                : t('civilianBadge')
              : pick('PRIVATE CLASSIFIED DOSSIER', 'গোপন কার্ড (লুকানো)')}
          </span>
          <button
            type="button"
            onClick={handleTogglePeek}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-1.5 text-xs font-bold hover:bg-white/25 cursor-pointer"
          >
            {peeking ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            {peeking ? t('hideCard') : t('holdToPeek')}
          </button>
        </div>

        {peeking ? (
          <motion.div
            key="revealed"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.16 }}
            className="py-4 text-center"
          >
            {isSpy && (
              <div className="mx-auto mb-2 inline-flex items-center gap-1.5 rounded-full bg-rose-500/30 border border-rose-400 px-3 py-1 text-xs font-extrabold text-rose-200">
                <ShieldAlert className="w-4 h-4" />
                {pick('Blend in! Deduce the common word!', 'মিশে যাও! সবার আসল শব্দটা বুঝে নাও!')}
              </div>
            )}
            <div className="font-display text-4xl sm:text-5xl font-bold tracking-tight">
              {pick(wordEn, wordBn)}
            </div>
            <div className="mt-1 text-sm text-white/75 font-semibold">
              {pick(wordBn, wordEn)}
            </div>
          </motion.div>
        ) : (
          <motion.button
            key="shield"
            type="button"
            onClick={handleTogglePeek}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.14 }}
            className="w-full py-5 flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-amber-400/40 bg-black/25 hover:bg-black/35 cursor-pointer"
          >
            <Fingerprint className="w-10 h-10 text-amber-400" />
            <span className="font-display text-base font-bold">{t('holdToPeek')}</span>
            <span className="text-[11px] text-slate-300">
              {pick('Make sure no cousin is peeking at your screen!', 'পাশের কাজিন যেন স্ক্রিন না দেখে!')}
            </span>
          </motion.button>
        )}
      </div>

      {/* PHASE 1: SECRET REVEAL */}
      {phase === 'SECRET_REVEAL' && (
        <div className="glass-card rounded-3xl p-5 text-center space-y-4">
          <div className="text-sm font-bold text-[var(--text-secondary)]">
            {confirmedIds.length} / {aliveIds.length} {pick('players ready', 'জন দেখে নিয়েছে')}
          </div>
          {isAlive && !hasConfirmed ? (
            <PartyButton
              size="lg"
              variant="emerald"
              className="w-full"
              onClick={() => {
                setPeeking(false);
                sendAction('confirm_word');
              }}
            >
              <CheckCircle2 className="w-5 h-5" />
              {t('confirmSeen')}
            </PartyButton>
          ) : (
            <div className="rounded-2xl bg-emerald-500/15 border border-emerald-400/40 px-4 py-3 text-sm font-bold text-emerald-300">
              ✓ {t('waitingOthers')}
            </div>
          )}
          {you.is_host && (
            <PartyButton size="sm" variant="secondary" onClick={() => sendAction('advance_phase')}>
              <FastForward className="w-4 h-4" />
              {pick('Start Hint Round Now (Host)', 'এখনই হিন্ট রাউন্ড শুরু করুন (হোস্ট)')}
            </PartyButton>
          )}
        </div>
      )}

      {/* PHASE 2: HINT ROUND */}
      {phase === 'HINT_ROUND' && (
        <div className="glass-card rounded-3xl p-5 space-y-5">
          {currentTurnPlayer && (
            <div
              className={`rounded-2xl p-4 border flex items-center justify-between gap-3 ${
                isMyHintTurn
                  ? 'border-amber-400 bg-amber-500/15'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <PlayerAvatar avatarId={currentTurnPlayer.avatar_id} size="md" highlight={isMyHintTurn} />
                <div className="min-w-0">
                  <div className="text-xs font-bold uppercase tracking-wider text-amber-400">
                    {isMyHintTurn ? t('yourTurnHint') : pick('CURRENT SPEAKER', 'এখন বলছে')}
                  </div>
                  <div className="font-display text-xl font-bold truncate">
                    {currentTurnPlayer.nickname}
                  </div>
                </div>
              </div>
              {you.is_host && (
                <button
                  type="button"
                  onClick={() => sendAction('skip_turn')}
                  className="inline-flex items-center gap-1 rounded-xl bg-white/10 px-3 py-2 text-xs font-bold hover:bg-white/20 cursor-pointer shrink-0"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                  {pick('Skip', 'স্কিপ')}
                </button>
              )}
            </div>
          )}

          {(isMyHintTurn || you.is_host) && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendAction('submit_hint', { text: hintText.trim() });
                setHintText('');
              }}
              className="flex flex-col sm:flex-row gap-2.5"
            >
              <input
                type="text"
                maxLength={60}
                value={hintText}
                onChange={(e) => setHintText(e.target.value)}
                placeholder={t('hintPlaceholder')}
                className="flex-1 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-3 text-sm font-semibold outline-none focus:border-amber-400"
              />
              <PartyButton type="submit" variant="primary">
                <Send className="w-4 h-4" />
                {t('submitHint')}
              </PartyButton>
            </form>
          )}

          {/* Hints Feed */}
          {roundHints.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                {pick('Round Hints', 'এই রাউন্ডের হিন্ট')}
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {roundHints.map((h, idx) => (
                  <div
                    key={`${h.player_id}-${idx}`}
                    className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 flex items-center justify-between gap-2"
                  >
                    <span className="text-xs font-bold truncate">{h.nickname}</span>
                    <span className="text-xs font-semibold text-amber-300 truncate">
                      {h.skipped
                        ? pick('Skipped', 'স্কিপড')
                        : h.verbal
                        ? pick('Spoke aloud 🗣️', 'মুখে বলেছে 🗣️')
                        : `“${h.text}”`}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {you.is_host && (
            <div className="flex flex-wrap gap-2 pt-2 border-t border-[var(--border-subtle)]">
              <PartyButton size="sm" variant="coral" onClick={() => sendAction('start_voting')}>
                <Vote className="w-4 h-4" />
                {t('startVotingNow')}
              </PartyButton>
              <PartyButton size="sm" variant="secondary" onClick={() => sendAction('advance_phase')}>
                <MessageSquare className="w-4 h-4" />
                {pick('Move to Discussion', 'আলোচনায় যান')}
              </PartyButton>
            </div>
          )}
        </div>
      )}

      {/* PHASE 3: DISCUSSION OR TIE_DISCUSSION */}
      {(phase === 'DISCUSSION' || phase === 'TIE_DISCUSSION') && (
        <div className="glass-card rounded-3xl p-6 text-center space-y-4">
          <div className="text-4xl">{phase === 'TIE_DISCUSSION' ? '⚖️' : '🗣️'}</div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold">
            {phase === 'TIE_DISCUSSION'
              ? pick('Tie-Break Defense!', 'টাই হয়েছে! আত্মরক্ষার সময়!')
              : t('discussionTitle')}
          </h2>
          <p className="text-sm text-[var(--text-secondary)] max-w-md mx-auto">
            {phase === 'TIE_DISCUSSION'
              ? pick(
                  'Tied suspects defend yourselves before the revote!',
                  'টাই হওয়া সন্দেহভাজনরা পুনরায় ভোটের আগে নিজেদের পক্ষে বলো!'
                )
              : t('discussionSub')}
          </p>

          {phase === 'TIE_DISCUSSION' && (
            <div className="flex flex-wrap justify-center gap-3">
              {tiedIds.map((pid) => {
                const p = playerMap[pid];
                if (!p) return null;
                return (
                  <div key={pid} className="inline-flex items-center gap-2 rounded-2xl border border-amber-400/50 bg-amber-500/15 px-4 py-2">
                    <PlayerAvatar avatarId={p.avatar_id} size="xs" />
                    <span className="font-bold text-sm">{p.nickname}</span>
                  </div>
                );
              })}
            </div>
          )}

          <div className="flex flex-wrap justify-center gap-3 pt-2">
            {phase === 'DISCUSSION' && isAlive && (
              <PartyButton
                variant={readyToVoteIds.includes(you.id) ? 'emerald' : 'primary'}
                disabled={readyToVoteIds.includes(you.id)}
                onClick={() => sendAction('ready_to_vote')}
              >
                <Vote className="w-4 h-4" />
                {readyToVoteIds.includes(you.id)
                  ? `${readyToVoteIds.length}/${aliveIds.length} Ready ✓`
                  : t('readyToVote')}
              </PartyButton>
            )}
            {you.is_host && (
              <PartyButton variant="coral" onClick={() => sendAction('start_voting')}>
                {phase === 'TIE_DISCUSSION'
                  ? pick('Start Revote Now', 'পুনরায় ভোট শুরু করুন')
                  : t('startVotingNow')}
              </PartyButton>
            )}
          </div>
        </div>
      )}

      {/* PHASE 4: VOTING & REVOTE */}
      {(phase === 'VOTING' || phase === 'REVOTE') && (
        <div className="glass-card rounded-3xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-2xl font-bold">
                {phase === 'REVOTE' ? t('revoteTitle') : t('votingTitle')}
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                {pick('Votes stay strictly secret until everyone finishes.', 'সবাই ভোট না দেওয়া পর্যন্ত সব ভোট গোপন থাকবে।')}
              </p>
            </div>
            <span className="rounded-full bg-violet-500/20 px-3.5 py-1 text-xs font-bold text-violet-300">
              {votedIds.length} / {eligibleVoterCount} {pick('voted', 'ভোট দিয়েছে')}
            </span>
          </div>

          {!isAlive ? (
            <div className="rounded-2xl border border-amber-400/30 bg-amber-500/10 p-4 text-center text-sm font-semibold">
              👻 {pick('You were eliminated—enjoy watching the drama unfold!', 'আপনি বাদ পড়েছেন—দর্শক হিসেবে মজা দেখুন!')}
            </div>
          ) : myVoteTarget ? (
            <div className="rounded-2xl border border-emerald-400/40 bg-emerald-500/15 p-5 text-center space-y-1">
              <div className="font-display text-lg font-bold text-emerald-300">✓ {t('voteLocked')}</div>
              <div className="text-xs text-[var(--text-secondary)]">
                {pick('Your suspect:', 'আপনার ভোট:')} <strong>{playerMap[myVoteTarget]?.nickname}</strong>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {voteCandidates
                  .filter((cid) => cid !== you.id)
                  .map((cid) => {
                    const p = playerMap[cid];
                    if (!p) return null;
                    const active = selectedVote === cid;
                    return (
                      <button
                        key={cid}
                        type="button"
                        onClick={() => {
                          soundEngine.pop();
                          setSelectedVote(cid);
                        }}
                        className={`flex flex-col items-center gap-2 rounded-2xl border-2 p-4 transition-all cursor-pointer ${
                          active
                            ? 'border-rose-500 bg-rose-500/20 scale-[1.03] shadow-lg'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-violet-400'
                        }`}
                      >
                        <PlayerAvatar avatarId={p.avatar_id} size="md" highlight={active} />
                        <span className="font-bold text-sm truncate max-w-full">{p.nickname}</span>
                      </button>
                    );
                  })}
              </div>
              <PartyButton
                size="lg"
                variant="coral"
                className="w-full"
                disabled={!selectedVote}
                onClick={() => {
                  if (!selectedVote) return;
                  soundEngine.voteLock();
                  sendAction('cast_vote', { target_id: selectedVote });
                  setSelectedVote(null);
                }}
              >
                <Vote className="w-5 h-5" />
                {pick('Confirm Secret Vote', 'গোপন ভোট নিশ্চিত করুন')}
              </PartyButton>
            </div>
          )}

          {you.is_host && (
            <div className="pt-2 border-t border-[var(--border-subtle)] flex justify-end">
              <PartyButton size="sm" variant="secondary" onClick={() => sendAction('end_voting')}>
                {t('endVotingNow')}
              </PartyButton>
            </div>
          )}
        </div>
      )}

      {/* HOST TIE DECISION */}
      {phase === 'HOST_TIE_DECISION' && (
        <div className="glass-card rounded-3xl p-6 text-center space-y-4 border-2 border-amber-400/50">
          <Gavel className="w-10 h-10 text-amber-400 mx-auto" />
          <h2 className="font-display text-2xl font-bold">
            {pick('Persistent Tie! Host Decides', 'পুনরায় ভোটেও টাই! হোস্টের সিদ্ধান্ত')}
          </h2>
          {you.is_host ? (
            <div className="space-y-3">
              <div className="flex flex-wrap justify-center gap-3">
                {tiedIds.map((tid) => {
                  const p = playerMap[tid];
                  if (!p) return null;
                  return (
                    <PartyButton
                      key={tid}
                      variant="danger"
                      onClick={() =>
                        sendAction('host_tie_decide', { decision: 'eliminate', target_id: tid })
                      }
                    >
                      {pick('Eliminate', 'বাদ দিন')} {p.nickname}
                    </PartyButton>
                  );
                })}
              </div>
              <PartyButton
                variant="secondary"
                onClick={() => sendAction('host_tie_decide', { decision: 'no_elimination' })}
              >
                {pick('Spare Everyone (Next Round)', 'কাউকে বাদ নয় (পরের রাউন্ড)')}
              </PartyButton>
            </div>
          ) : (
            <p className="text-sm text-[var(--text-secondary)]">
              {pick('Waiting for the Host to break the tie...', 'হোস্ট টাই-ব্রেক সিদ্ধান্ত নিচ্ছেন...')}
            </p>
          )}
        </div>
      )}

      {/* ELIMINATION REVEAL */}
      {phase === 'ELIMINATION_REVEAL' && lastElim && (
        <motion.div
          initial={{ opacity: 0, scale: 0.92 }}
          animate={{ opacity: 1, scale: 1 }}
          className="glass-card rounded-3xl p-6 text-center space-y-4 border-2 border-rose-500/40"
        >
          <div className="text-5xl">{lastElim.was_spy ? '🕵️‍♂️💥' : '😱☕'}</div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold">
            {String(lastElim.nickname || '')}{' '}
            {lastElim.was_spy
              ? pick('WAS A SPY!', 'একজন স্পাই ছিল!')
              : pick('was INNOCENT!', 'নির্দোষ ছিল!')}
          </h2>
          <p className="text-sm text-[var(--text-secondary)] max-w-md mx-auto">
            {pick(String(lastElim.quip_en || ''), String(lastElim.quip_bn || ''))}
          </p>
          {you.is_host && (
            <PartyButton size="lg" variant="primary" onClick={() => sendAction('next_round')}>
              {pick('Start Next Round', 'পরের রাউন্ড শুরু করুন')}
            </PartyButton>
          )}
        </motion.div>
      )}

      {/* SPY LAST GUESS */}
      {phase === 'SPY_LAST_GUESS' && (
        <div className="rounded-3xl border-2 border-rose-500 bg-gradient-to-br from-rose-950 via-red-950 to-slate-950 p-6 text-white text-center space-y-4 shadow-2xl">
          <div className="text-4xl">🚨🕵️</div>
          <h2 className="font-display text-3xl font-bold text-amber-300">
            {t('spyLastGuessTitle')}
          </h2>
          <p className="text-sm text-rose-100 max-w-md mx-auto">
            {spyLastGuessPlayerId && playerMap[spyLastGuessPlayerId]
              ? `${playerMap[spyLastGuessPlayerId].nickname}: `
              : ''}
            {t('spyLastGuessSub')}
          </p>

          {canSubmitSpyGuess ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!spyGuessText.trim()) return;
                sendAction('submit_spy_guess', { guess: spyGuessText.trim() });
              }}
              className="max-w-md mx-auto space-y-3"
            >
              <input
                type="text"
                maxLength={80}
                value={spyGuessText}
                onChange={(e) => setSpyGuessText(e.target.value)}
                placeholder={pick('Type the common word (EN / বাংলা / Banglish)', 'আসল শব্দটি লিখুন (EN / বাংলা / Banglish)')}
                className="w-full rounded-2xl border border-amber-400/50 bg-black/40 px-4 py-3.5 text-center text-lg font-bold text-white outline-none focus:border-amber-300"
                required
              />
              <PartyButton type="submit" size="lg" variant="coral" className="w-full">
                {t('submitGuess')}
              </PartyButton>
            </form>
          ) : (
            <div className="rounded-2xl bg-white/10 p-4 text-sm font-semibold">
              {pick('Hold your breath! The Spy is typing their final guess...', 'দম বন্ধ করে অপেক্ষা করুন! স্পাই শেষ অনুমান লিখছে...')}
            </div>
          )}
        </div>
      )}

      {/* SPY GUESS REVIEW (Designated Reviewer judges close/Banglish spelling) */}
      {phase === 'SPY_GUESS_REVIEW' && spyReview && (
        <div className="glass-card rounded-3xl p-6 text-center space-y-4 border-2 border-amber-400">
          <h2 className="font-display text-2xl font-bold">{t('spyReviewTitle')}</h2>
          <div className="grid sm:grid-cols-2 gap-3 max-w-lg mx-auto">
            <div className="rounded-2xl bg-rose-500/15 border border-rose-400/40 p-4">
              <div className="text-xs uppercase font-bold text-rose-300">
                {pick('Spy Guessed', 'স্পাই লিখেছে')}
              </div>
              <div className="font-display text-2xl font-bold mt-1">
                “{String(spyReview.guess_text || '')}”
              </div>
            </div>
            <div className="rounded-2xl bg-emerald-500/15 border border-emerald-400/40 p-4">
              <div className="text-xs uppercase font-bold text-emerald-300">
                {pick('Actual Common Word', 'আসল শব্দ')}
              </div>
              <div className="font-display text-2xl font-bold mt-1">
                {pick(String(spyReview.common_word_en || ''), String(spyReview.common_word_bn || ''))}
              </div>
            </div>
          </div>

          {canReviewSpyGuess ? (
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <PartyButton
                variant="emerald"
                onClick={() => sendAction('review_spy_guess', { accept: true })}
              >
                ✓ {t('acceptGuess')}
              </PartyButton>
              <PartyButton
                variant="danger"
                onClick={() => sendAction('review_spy_guess', { accept: false })}
              >
                ✕ {t('rejectGuess')}
              </PartyButton>
            </div>
          ) : (
            <p className="text-sm text-[var(--text-secondary)]">
              {pick('Designated reviewer is checking if the Banglish guess counts...', 'রিভিউয়ার যাচাই করছেন অনুমানটি সঠিক কিনা...')}
            </p>
          )}
        </div>
      )}
    </div>
  );
};
