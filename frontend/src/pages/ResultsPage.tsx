import React, { useEffect } from 'react';
import confetti from 'canvas-confetti';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowLeft, Crown, RotateCcw, Trophy } from 'lucide-react';
import { RoomLayout } from '../components/room/RoomLayout';
import { PartyButton } from '../components/ui/Primitives';
import { PlayerAvatar } from '../lib/avatars';
import { useT } from '../store/usePrefsStore';
import { useRoomStore } from '../store/useRoomStore';
import '../components/games/guess-the-spy/GuessTheSpyResults.css';

const ResultsInner: React.FC = () => {
  const { t, pick } = useT();
  const reduceMotion = useReducedMotion();
  const { room, players, you, results, send } = useRoomStore();

  useEffect(() => {
    if (reduceMotion) return;
    confetti({ particleCount: 110, spread: 80, origin: { y: 0.6 } });
    const id = window.setTimeout(() => {
      confetti({ particleCount: 70, angle: 60, spread: 55, origin: { x: 0 } });
      confetti({ particleCount: 70, angle: 120, spread: 55, origin: { x: 1 } });
    }, 350);
    return () => window.clearTimeout(id);
  }, [reduceMotion]);

  if (!room || !you || !results) return null;

  const gameId = String(results.game_id || room.selected_game);
  const scores = (results.player_scores as Array<{
    player_id: string;
    nickname: string;
    avatar_id: string;
    role?: string | null;
    is_winner: boolean;
    score: number;
    total_score?: number;
    titles_won?: Array<{ text_en: string; text_bn: string }>;
  }>) || [];
  const votingHistory = (results.voting_history as Array<{
    round_number: number;
    is_revote?: boolean;
    votes: Record<string, string>;
    outcome: string;
  }>) || [];
  const playerMap = Object.fromEntries(players.map((p) => [p.id, p]));

  return (
    <div className={`space-y-4 sm:space-y-6 max-w-3xl mx-auto ${gameId === 'guess_the_spy' ? 'spy-results' : ''}`}>
      {/* Winner Hero Card */}
      <motion.div
        initial={reduceMotion ? false : { opacity: 0, scale: 0.92 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: reduceMotion ? 0 : 0.22 }}
        className={`rounded-2xl sm:rounded-[2rem] border-2 p-5 sm:p-9 text-center shadow-2xl space-y-2.5 sm:space-y-3 ${gameId === 'guess_the_spy' ? 'spy-results-hero' : 'border-amber-400/60 bg-gradient-to-br from-violet-900 via-purple-900 to-rose-900 text-white'}`}
      >
        <div className="mx-auto inline-flex h-12 w-12 sm:h-16 sm:w-16 items-center justify-center rounded-2xl sm:rounded-3xl bg-amber-400/20 border border-amber-300/50">
          <Trophy className="w-6 h-6 sm:w-9 sm:h-9 text-amber-300" />
        </div>
        <p className="text-[10px] sm:text-xs font-extrabold uppercase tracking-[0.22em] text-amber-300">
          {t('resultsTitle')} · {Number(results.rounds_played || 1)}{' '}
          {pick('Rounds', 'রাউন্ড')}
        </p>
        <h1 className="font-display text-2xl sm:text-4xl font-bold leading-tight">
          {pick(String(results.winner_summary_en || ''), String(results.winner_summary_bn || ''))}
        </h1>
        {(Boolean(results.funny_message_en) || Boolean(results.funny_message_bn)) && (
          <p className="text-xs sm:text-sm text-purple-100/90 max-w-lg mx-auto">
            {pick(String(results.funny_message_en || ''), String(results.funny_message_bn || ''))}
          </p>
        )}
      </motion.div>

      {/* Guess the Spy Specific Reveal */}
      {gameId === 'guess_the_spy' && (
        <div className="spy-results-panel glass-card rounded-3xl p-5 sm:p-6 space-y-4">
          <div className="grid sm:grid-cols-3 gap-3 text-center">
            <div className="spy-result-card is-role rounded-2xl border p-4">
              <div className="text-xs font-bold uppercase text-rose-300">
                {pick('The Spy', 'স্পাই ছিল')}
              </div>
              <div className="font-display text-xl font-bold mt-1">
                🕵️ {((results.spy_names as string[]) || []).join(', ')}
              </div>
            </div>
            <div className="spy-result-card is-common-word rounded-2xl border p-4">
              <div className="text-xs font-bold uppercase text-emerald-300">
                {pick('Common Word', 'সাধারণ শব্দ')}
              </div>
              <div className="font-display text-xl font-bold mt-1">
                {pick(String(results.common_word_en || ''), String(results.common_word_bn || ''))}
              </div>
              <div className="text-xs text-[var(--text-secondary)]">
                {pick(String(results.common_word_bn || ''), String(results.common_word_en || ''))}
              </div>
            </div>
            <div className="spy-result-card is-spy-word rounded-2xl border p-4">
              <div className="text-xs font-bold uppercase text-amber-300">
                {pick('Spy Word', 'স্পাইয়ের শব্দ')}
              </div>
              <div className="font-display text-xl font-bold mt-1">
                {pick(String(results.spy_word_en || ''), String(results.spy_word_bn || ''))}
              </div>
              <div className="text-xs text-[var(--text-secondary)]">
                {pick(String(results.spy_word_bn || ''), String(results.spy_word_en || ''))}
              </div>
            </div>
          </div>

          {votingHistory.length > 0 && (
            <div className="pt-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-secondary)] mb-2.5">
                {pick('Voting History', 'ভোটের ইতিহাস')}
              </h3>
              <div className="space-y-2">
                {votingHistory.map((vh, idx) => (
                  <div
                    key={idx}
                    className="spy-vote-history rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 text-xs space-y-1"
                  >
                    <div className="font-bold text-violet-400">
                      {pick('Round', 'রাউন্ড')} {vh.round_number} {vh.is_revote ? '(Revote)' : ''} · {vh.outcome}
                    </div>
                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[var(--text-secondary)]">
                      {Object.entries(vh.votes || {}).map(([voter, target]) => (
                        <span key={voter}>
                          <strong>{playerMap[voter]?.nickname || voter}</strong> →{' '}
                          {playerMap[target]?.nickname || target}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Killer Killer Reveal */}
      {gameId === 'killer_killer' && Array.isArray(results.killer_names) && (
        <div className="glass-card rounded-3xl p-5 grid sm:grid-cols-2 gap-3 text-center">
          <div className="rounded-2xl bg-rose-500/15 border border-rose-400/40 p-4">
            <div className="text-xs font-bold uppercase text-rose-300">
              {pick('The Secret Killer(s)', 'আসল কিলার ছিল')}
            </div>
            <div className="font-display text-xl font-bold mt-1">
              😉🔪 {(results.killer_names as string[]).join(', ')}
            </div>
          </div>
          <div className="rounded-2xl bg-amber-500/15 border border-amber-400/40 p-4">
            <div className="text-xs font-bold uppercase text-amber-300">
              {pick('Wink Eliminations', 'চোখ মারায় আউট')}
            </div>
            <div className="font-display text-2xl font-bold mt-1">
              💀 {Number(results.kills_count || 0)}
            </div>
          </div>
        </div>
      )}

      {/* Truth or Dare Awards */}
      {gameId === 'truth_or_dare' && Boolean(results.awards) && (
        <div className="glass-card rounded-3xl p-5 grid sm:grid-cols-3 gap-3 text-center">
          <div className="rounded-2xl bg-amber-500/15 border border-amber-400/40 p-4">
            <div className="text-2xl">🦁</div>
            <div className="text-xs font-bold uppercase text-amber-300 mt-1">
              {pick('Bravest Cousin', 'সবচেয়ে সাহসী')}
            </div>
            <div className="font-display text-lg font-bold">
              {String((results.awards as Record<string, unknown>).bravest || '')}
            </div>
          </div>
          <div className="rounded-2xl bg-violet-500/15 border border-violet-400/40 p-4">
            <div className="text-2xl">⚡</div>
            <div className="text-xs font-bold uppercase text-violet-300 mt-1">
              {pick('Stage Legend', 'স্টেজ হিরো')}
            </div>
            <div className="font-display text-lg font-bold">
              {String((results.awards as Record<string, unknown>).epic_star || '')}
            </div>
          </div>
          <div className="rounded-2xl bg-rose-500/15 border border-rose-400/40 p-4">
            <div className="text-2xl">🐔</div>
            <div className="text-xs font-bold uppercase text-rose-300 mt-1">
              {pick('Chicken Award', 'ভীতু খেতাব')}
            </div>
            <div className="font-display text-lg font-bold">
              {String((results.awards as Record<string, unknown>).chicken_crown || pick('Nobody!', 'কেউ না!'))}
            </div>
          </div>
        </div>
      )}

      {/* Player Scoreboard */}
      <div className="glass-card rounded-3xl p-5 sm:p-6 space-y-3">
        <h2 className="font-display text-xl font-bold">
          {pick('Scoreboard & Titles', 'স্কোরবোর্ড ও খেতাব')}
        </h2>
        <div className="space-y-2.5">
          {scores.map((row, idx) => (
            <div
              key={row.player_id}
              className={`rounded-2xl border p-3.5 flex flex-col gap-2 ${
                row.is_winner
                  ? 'border-amber-400/50 bg-amber-500/10'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]'
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="font-display text-lg font-bold w-6 text-center text-violet-400">
                    #{idx + 1}
                  </span>
                  <PlayerAvatar avatarId={row.avatar_id} size="sm" highlight={row.is_winner} />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold truncate">{row.nickname}</span>
                      {row.is_winner && <Crown className="w-4 h-4 text-amber-400 shrink-0" />}
                      {row.role && (
                        <span
                          className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                            row.role === 'spy'
                              ? 'bg-rose-500/25 text-rose-300'
                              : 'bg-emerald-500/20 text-emerald-300'
                          }`}
                        >
                          {row.role}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-display text-xl font-bold text-amber-400">+{row.score}</div>
                  {typeof row.total_score === 'number' && (
                    <div className="text-[10px] font-semibold text-[var(--text-secondary)]">
                      {pick('Total', 'মোট')}: {row.total_score}
                    </div>
                  )}
                </div>
              </div>

              {row.titles_won && row.titles_won.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pl-9">
                  {row.titles_won.map((title, ti) => (
                    <span
                      key={ti}
                      className="rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-amber-200"
                    >
                      👑 {pick(title.text_en, title.text_bn)}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Host Play Again / Back to Lobby */}
      {you.is_host ? (
        <div className="grid sm:grid-cols-2 gap-3">
          <PartyButton size="lg" variant="emerald" onClick={() => send('host_play_again')}>
            <RotateCcw className="w-5 h-5" />
            {t('playAgain')}
          </PartyButton>
          <PartyButton size="lg" variant="secondary" onClick={() => send('host_return_lobby')}>
            <ArrowLeft className="w-5 h-5" />
            {t('returnLobby')}
          </PartyButton>
        </div>
      ) : (
        <div className="glass-card rounded-2xl p-4 text-center text-sm font-semibold text-[var(--text-secondary)]">
          {pick(
            'Waiting for the Host to start another round or return to the lobby...',
            'হোস্ট নতুন রাউন্ড শুরু করবেন অথবা লবিতে ফিরবেন...'
          )}
        </div>
      )}
    </div>
  );
};

export const ResultsPage: React.FC = () => (
  <RoomLayout>
    <ResultsInner />
  </RoomLayout>
);
