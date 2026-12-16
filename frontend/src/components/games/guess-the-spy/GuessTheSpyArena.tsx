import React, { useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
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
import './GuessTheSpyArena.css';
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
  const reduceMotion = useReducedMotion();
  const [peeking, setPeeking] = useState(false);
  const [hintText, setHintText] = useState('');
  const [selectedVote, setSelectedVote] = useState<string | null>(null);
  const [spyGuessText, setSpyGuessText] = useState('');

  const phase = String(publicState.phase || 'SECRET_REVEAL');
  const gameSettings = (publicState.settings as Record<string, unknown>) || {};
  const allowHostSkipTurn = gameSettings.allow_host_skip_turn !== false;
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

  const playerMap = Object.fromEntries(players.map((p) => [p.id, p]));
  const currentTurnPlayer = currentTurnId ? playerMap[currentTurnId] : null;
  const isMyHintTurn = phase === 'HINT_ROUND' && currentTurnId === you.id;
  const roundHints = hints.filter((h) => h.round_number === roundNumber);
  const phaseSteps = [
    { id: 'SECRET_REVEAL', en: 'Secret word', bn: 'গোপন শব্দ' },
    { id: 'HINT_ROUND', en: 'Hints', bn: 'ইঙ্গিত' },
    { id: 'DISCUSSION', en: 'Discussion', bn: 'আলোচনা' },
    { id: 'VOTING', en: 'Secret vote', bn: 'গোপন ভোট' },
    { id: 'ELIMINATION_REVEAL', en: 'Reveal', bn: 'রহস্য উন্মোচন' },
  ];
  const phaseStepIndex = phase === 'TIE_DISCUSSION' || phase === 'REVOTE'
    ? 3
    : phase === 'SPY_LAST_GUESS'
      ? 4
      : phaseSteps.findIndex((step) => step.id === phase);
  const noElimination = Boolean(lastElim?.no_elimination);

  const handleTogglePeek = () => {
    soundEngine.cardFlip();
    setPeeking((v) => !v);
  };

  return (
    <div className="spy-arena space-y-4 sm:space-y-5">
      {/* Classified Dossier Theme Banner */}
      <div className="spy-hero rounded-3xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="spy-kicker flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.16em]">
              <Fingerprint className="w-4 h-4" />
              <span>
                {pick('OPERATION: GUESS THE SPY', 'অপারেশন: গোয়েন্দা ধরো')} · R{roundNumber}
              </span>
            </div>
            <div className="spy-hero-meta mt-1 text-xs">
              {pick('Category:', 'বিষয়:')} <strong>{pick(catEn, catBn)}</strong> ·{' '}
              {aliveIds.length} {pick('alive', 'সক্রিয়')} ·{' '}
              <strong className="spy-spy-count">
                🕵️ {spyCountTotal} {pick(spyCountTotal === 1 ? 'Spy' : 'Spies', 'জন স্পাই')}
              </strong>
            </div>
          </div>
          <TimerPill timer={timer} />
        </div>
      </div>

      <nav className="spy-phase-track" aria-label={pick('Game progress', 'খেলার অগ্রগতি')}>
        {phaseSteps.map((step, index) => (
          <div key={step.id} className={`spy-phase-step ${index === phaseStepIndex ? 'is-current' : ''} ${index < phaseStepIndex ? 'is-complete' : ''}`} aria-current={index === phaseStepIndex ? 'step' : undefined}>
            <span className="spy-phase-dot" aria-hidden="true">{index < phaseStepIndex ? '✓' : index + 1}</span>
            <span>{pick(step.en, step.bn)}</span>
          </div>
        ))}
      </nav>

      {/* Persistent Compact Privacy Card (peek anytime during game!) */}
      <div
        className={`spy-secret-card relative overflow-hidden rounded-3xl border p-4 sm:p-5 transition-all ${
          peeking
            ? isSpy
              ? 'is-revealed is-spy'
              : 'is-revealed is-civilian'
            : 'is-hidden'
        }`}
      >
        <div className="flex items-center justify-between gap-2 mb-3">
          <span className="spy-private-label inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-extrabold tracking-wide">
            {peeking
              ? isSpy
                ? t('spyDossierBadge')
                : t('civilianBadge')
              : pick('PRIVATE CLASSIFIED DOSSIER', 'গোপন কার্ড (লুকানো)')}
          </span>
          <button
            type="button"
            onClick={handleTogglePeek}
            aria-pressed={peeking}
            className="spy-reveal-toggle inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer"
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
            transition={{ duration: reduceMotion ? 0 : 0.18 }}
            className="py-4 text-center"
          >
            {isSpy && (
              <div className="spy-role-pill is-spy mx-auto mb-2 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-extrabold">
                <ShieldAlert className="w-4 h-4" />
                {pick('Blend in! Deduce the common word!', 'মিশে যাও! সবার আসল শব্দটা বুঝে নাও!')}
              </div>
            )}
            {!isSpy && <div className="spy-role-pill is-civilian mx-auto mb-2 inline-flex rounded-full border px-3 py-1 text-xs font-extrabold">{pick('CIVILIAN', 'সাধারণ খেলোয়াড়')}</div>}
            <div className="spy-secret-word font-display text-4xl sm:text-5xl font-bold tracking-tight">
              {pick(wordEn, wordBn)}
            </div>
            <div className="spy-word-translation mt-1 text-sm font-semibold">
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
            className="spy-tap-reveal w-full py-5 flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed cursor-pointer"
          >
            <Fingerprint className="w-10 h-10 text-amber-400" />
            <span className="font-display text-base font-bold">{t('holdToPeek')}</span>
            <span className="text-[11px]">
              {pick('Make sure no cousin is peeking at your screen!', 'পাশের কাজিন যেন স্ক্রিন না দেখে!')}
            </span>
          </motion.button>
        )}
      </div>

      {/* PHASE 1: SECRET REVEAL */}
      {phase === 'SECRET_REVEAL' && (
        <div className="spy-phase-panel rounded-3xl p-5 text-center space-y-4">
          <div className="text-sm font-bold text-[var(--text-secondary)]">
            {confirmedIds.length} / {aliveIds.length} {pick('players ready', 'জন দেখে নিয়েছে')}
          </div>
          {isAlive && !hasConfirmed ? (
            <PartyButton
              size="lg"
              variant="emerald"
              className="w-full"
              disabled={!peeking}
              onClick={() => {
                setPeeking(false);
                sendAction('confirm_word');
              }}
            >
              <CheckCircle2 className="w-5 h-5" />
              {peeking ? t('confirmSeen') : pick('Reveal your word first', 'আগে নিজের শব্দ দেখে নিন')}
            </PartyButton>
          ) : (
            <div className="spy-waiting-card rounded-2xl border px-4 py-3 text-sm font-bold">
              ✓ {pick('Word hidden. Pass the device to the next player.', 'শব্দ লুকানো হয়েছে। পরের খেলোয়াড়কে ডিভাইস দিন।')}
            </div>
          )}
          {you.is_host && allowHostSkipTurn && (
            <PartyButton size="sm" variant="secondary" onClick={() => sendAction('advance_phase')}>
              <FastForward className="w-4 h-4" />
              {pick('Start Hint Round Now (Host)', 'এখনই হিন্ট রাউন্ড শুরু করুন (হোস্ট)')}
            </PartyButton>
          )}
        </div>
      )}

      {/* PHASE 2: HINT ROUND */}
      {phase === 'HINT_ROUND' && (
        <div className="spy-phase-panel rounded-3xl p-5 space-y-5">
          {currentTurnPlayer && (
            <div
              className={`spy-turn-card rounded-2xl p-4 border flex items-center justify-between gap-3 ${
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
              {you.is_host && allowHostSkipTurn && (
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

          {isMyHintTurn && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendAction('submit_hint', { text: hintText.trim() });
                setHintText('');
              }}
              className="flex flex-col sm:flex-row gap-2.5"
            >
              <label htmlFor="spy-hint-input" className="sr-only">{pick('Your one-sentence hint', 'আপনার এক বাক্যের ইঙ্গিত')}</label>
              <input
                id="spy-hint-input"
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
                    className="spy-hint-card rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 flex items-center justify-between gap-2"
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

          {you.is_host && allowHostSkipTurn && (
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
        <div className="spy-phase-panel rounded-3xl p-6 text-center space-y-4">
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
        <div className="spy-phase-panel rounded-3xl p-5 sm:p-6 space-y-5">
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
          ) : myVoteTarget && !Boolean(privateState.can_change_vote) ? (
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
                        const active = selectedVote === cid || (!selectedVote && myVoteTarget === cid);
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
                {myVoteTarget ? pick('Update Secret Vote', 'গোপন ভোট বদলান') : pick('Confirm Secret Vote', 'গোপন ভোট নিশ্চিত করুন')}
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
        <div className="spy-phase-panel rounded-3xl p-6 text-center space-y-4 border-2 border-amber-400/50">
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
          transition={{ duration: reduceMotion ? 0 : 0.2 }}
          className="spy-elimination spy-phase-panel rounded-3xl p-6 text-center space-y-4 border-2 border-rose-500/40"
        >
          <div className="text-5xl">{noElimination ? '🗳️' : lastElim.was_spy ? '🕵️‍♂️💥' : '😱☕'}</div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold">
            {noElimination
              ? pick('No one was eliminated', 'কাউকে বাদ দেওয়া হয়নি')
              : <>{String(lastElim.nickname || '')}{' '}{lastElim.was_spy ? pick('WAS A SPY!', 'একজন স্পাই ছিল!') : pick('was INNOCENT!', 'নির্দোষ ছিল!')}</>}
          </h2>
          <p className="text-sm text-[var(--text-secondary)] max-w-md mx-auto">
            {noElimination
              ? pick('The vote is in. Review the count, then continue to another round.', 'ভোট গণনা শেষ। ফল দেখে পরের রাউন্ডে যান।')
              : pick(String(lastElim.quip_en || ''), String(lastElim.quip_bn || ''))}
          </p>
          {noElimination && Boolean(lastElim.tally) && (
            <div className="spy-result-tally mx-auto grid max-w-lg grid-cols-2 gap-2">
              {Object.entries((lastElim.tally || {}) as Record<string, number>).map(([id, count]) => (
                <div key={id} className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm">
                  <span className="truncate font-semibold">{playerMap[id]?.nickname || id}</span><strong>{count}</strong>
                </div>
              ))}
            </div>
          )}
          {you.is_host && (
            <PartyButton size="lg" variant="primary" onClick={() => sendAction('next_round')}>
              {pick('Start Next Round', 'পরের রাউন্ড শুরু করুন')}
            </PartyButton>
          )}
        </motion.div>
      )}

      {/* Private spy guess: only the exposed Spy receives the input control. */}
      {phase === 'SPY_LAST_GUESS' && (
        <div className="spy-last-guess spy-phase-panel rounded-3xl p-5 sm:p-6 text-center space-y-4">
          <div className="text-4xl">🚨🕵️</div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold">
            {t('spyLastGuessTitle')}
          </h2>
          <p className="text-sm max-w-md mx-auto">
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
              <label htmlFor="spy-final-guess" className="sr-only">{pick('Guess the civilians’ word', 'সাধারণ খেলোয়াড়দের শব্দ অনুমান করুন')}</label>
              <input
                id="spy-final-guess"
                type="text"
                maxLength={80}
                value={spyGuessText}
                onChange={(e) => setSpyGuessText(e.target.value)}
                placeholder={pick('Type the common word (EN / বাংলা / Banglish)', 'আসল শব্দটি লিখুন (EN / বাংলা / Banglish)')}
                className="spy-guess-input w-full rounded-2xl border px-4 py-3.5 text-center text-lg font-bold outline-none"
                required
              />
              <PartyButton type="submit" size="lg" variant="coral" className="w-full">
                {t('submitGuess')}
              </PartyButton>
            </form>
          ) : (
            <div role="status" aria-live="polite" className="spy-waiting-card rounded-2xl border p-4 text-sm font-semibold">
              {pick('Hold your breath! The Spy is typing their final guess...', 'দম বন্ধ করে অপেক্ষা করুন! স্পাই শেষ অনুমান লিখছে...')}
            </div>
          )}
        </div>
      )}

    </div>
  );
};
