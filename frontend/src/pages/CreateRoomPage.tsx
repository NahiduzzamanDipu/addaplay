import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Globe, Lock, Sparkles, Users } from 'lucide-react';
import { AppShell } from '../components/layout/AppShell';
import { PartyButton } from '../components/ui/Primitives';
import { api, ApiError } from '../lib/api';
import { saveRoomSession } from '../lib/session';
import { useT } from '../store/usePrefsStore';
import type { GameCatalogItem } from '../types';

export const CreateRoomPage: React.FC = () => {
  const { t, pick } = useT();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [nickname, setNickname] = useState('');
  const [maxPlayers, setMaxPlayers] = useState(25);
  const [privacy, setPrivacy] = useState<'private' | 'public'>('private');
  const [selectedGame, setSelectedGame] = useState(searchParams.get('game') || 'guess_the_spy');
  const [spyCount, setSpyCount] = useState<1 | 2 | 3>(1);
  const [killerCount, setKillerCount] = useState<1 | 2 | 3>(1);
  const [playableGames, setPlayableGames] = useState<GameCatalogItem[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const playerCapacityLimit = selectedGame === 'ludo' ? 6 : 25;

  useEffect(() => {
    if (selectedGame === 'ludo' && maxPlayers > 6) setMaxPlayers(6);
  }, [selectedGame, maxPlayers]);

  useEffect(() => {
    api
      .listGames()
      .then((res) => {
        const playable = res.games.filter((g) => g.playable);
        setPlayableGames(playable);
        if (playable.length && !playable.some((g) => g.id === selectedGame)) {
          setSelectedGame(playable[0].id);
        }
      })
      .catch(() => undefined);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = nickname.trim();
    if (clean.length < 2 || clean.length > 20) {
      setError(
        pick('Nickname must be 2–20 characters long.', 'ডাকনাম ২ থেকে ২০ অক্ষরের মধ্যে হতে হবে।')
      );
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const res = await api.createRoom({
        nickname: clean,
        max_players: maxPlayers,
        privacy,
        selected_game: selectedGame,
        game_settings:
          selectedGame === 'guess_the_spy'
            ? { spy_count: spyCount }
            : selectedGame === 'killer_killer'
            ? { killer_count: killerCount }
            : undefined,
      });
      saveRoomSession({
        roomCode: res.room_code,
        playerId: res.player_id,
        sessionToken: res.session_token,
        nickname: clean,
        avatarId: res.avatar_id || 'tiger',
        savedAt: Date.now(),
      });
      navigate(`/room/${res.room_code}/lobby`);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(pick(err.messageEn, err.messageBn));
      } else {
        setError(pick('Could not create room. Please try again.', 'রুম তৈরি করা যায়নি। আবার চেষ্টা করুন।'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell>
      <div className="page-editorial page-editorial-narrow mx-auto max-w-xl px-3.5 sm:px-4 py-5 sm:py-10">
        <div className="text-center mb-5 sm:mb-7">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-3 py-1 text-[11px] font-bold text-amber-400 mb-2">
            <Sparkles className="w-3.5 h-3.5" />
            {t('hostBadge')}
          </span>
          <h1 className="font-display text-2xl sm:text-4xl font-bold">{t('createRoomTitle')}</h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1">{t('createRoomSub')}</p>
        </div>

        <form onSubmit={handleSubmit} className="glass-card rounded-2xl sm:rounded-[2rem] p-4 sm:p-7 space-y-4 sm:space-y-5">
          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-rose-300">
              {error}
            </div>
          )}

          {/* Nickname Only — Unique Avatar Auto-Assigned */}
          <div>
            <label htmlFor="host-nick" className="block text-xs sm:text-sm font-bold mb-1.5">
              {t('yourNickname')}
            </label>
            <input
              id="host-nick"
              type="text"
              maxLength={20}
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder={t('nicknamePlaceholder')}
              className="w-full rounded-xl sm:rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-3 text-sm sm:text-base font-semibold outline-none focus:border-amber-400"
              required
            />
            <p className="mt-1.5 text-[11px] font-medium text-[var(--text-secondary)]">
              ✨ {pick('A unique avatar will be auto-assigned for every player!', 'সবার জন্য আলাদা আলাদা অবতার অটোমেটিক সেট হয়ে যাবে!')}
            </p>
          </div>

          {/* Player Limit */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="max-players" className="text-xs sm:text-sm font-bold inline-flex items-center gap-1.5">
                <Users className="w-4 h-4 text-amber-400" />
                {t('playerLimit')}
              </label>
              <span className="font-display text-lg sm:text-xl font-bold text-amber-400">{selectedGame === 'ludo' ? Math.min(maxPlayers, 6) : maxPlayers}</span>
            </div>
            {selectedGame === 'ludo' && <p className="mb-2 text-[11px] font-medium text-[var(--text-secondary)]">{pick('Maximum 6 players · 1 player is in the room', 'সর্বোচ্চ ৬ জন · রুমে এখন ১ জন')}</p>}
            <input
              id="max-players"
              type="range"
              min={2}
              max={playerCapacityLimit}
              value={Math.min(maxPlayers, playerCapacityLimit)}
              onChange={(e) => setMaxPlayers(Number(e.target.value))}
              className="w-full cursor-pointer"
            />
            <div className="flex justify-between text-[10px] font-semibold text-[var(--text-secondary)]">
              <span>2</span>
              {selectedGame === 'ludo' ? <span>4</span> : <><span>10</span><span>18</span></>}
              <span>{playerCapacityLimit}</span>
            </div>
          </div>

          {/* Privacy */}
          <div>
            <span className="block text-xs sm:text-sm font-bold mb-1.5">{t('roomPrivacy')}</span>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setPrivacy('private')}
                className={`flex items-center justify-center gap-1.5 rounded-xl sm:rounded-2xl border p-2.5 sm:p-3 text-xs sm:text-sm font-bold cursor-pointer transition-all ${
                  privacy === 'private'
                    ? 'border-amber-400 bg-amber-500/15 text-[var(--text-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]'
                }`}
              >
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{t('privacyPrivate')}</span>
              </button>
              <button
                type="button"
                onClick={() => setPrivacy('public')}
                className={`flex items-center justify-center gap-1.5 rounded-xl sm:rounded-2xl border p-2.5 sm:p-3 text-xs sm:text-sm font-bold cursor-pointer transition-all ${
                  privacy === 'public'
                    ? 'border-emerald-400 bg-emerald-500/15 text-[var(--text-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]'
                }`}
              >
                <Globe className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{t('privacyPublic')}</span>
              </button>
            </div>
          </div>

          {/* Starting Game (all 10 playable!) */}
          {playableGames.length > 0 && (
            <div>
              <span className="block text-xs sm:text-sm font-bold mb-1.5">{t('startingGame')}</span>
              <div className="grid grid-cols-2 gap-2">
                {playableGames.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => {
                      setSelectedGame(g.id);
                      if (g.id === 'ludo' && maxPlayers > 6) setMaxPlayers(6);
                    }}
                    className={`rounded-xl sm:rounded-2xl border p-2.5 text-left transition-all cursor-pointer ${
                      selectedGame === g.id
                        ? 'border-amber-400 bg-amber-500/15'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-amber-400/50'
                    }`}
                  >
                    <div className="font-display font-bold text-xs sm:text-sm truncate">
                      {pick(g.name_en, g.name_bn)}
                    </div>
                    <div className="text-[10px] sm:text-[11px] text-[var(--text-secondary)]">
                      {g.min_players}–{g.max_players} {t('playersLabel')}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Optional Spy Count Picker when Guess the Spy is selected */}
          {selectedGame === 'guess_the_spy' && (
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs sm:text-sm font-bold">
                  🕵️ {pick('Number of Spies (Optional)', 'স্পাই সংখ্যা (ইচ্ছামতো বাছুন)')}
                </span>
                <span className="text-[11px] font-semibold text-amber-400">
                  {spyCount} {pick(spyCount === 1 ? 'Spy' : 'Spies', 'জন স্পাই')}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {([1, 2, 3] as const).map((cnt) => {
                  const minRec = cnt * 2 + 1;
                  const active = spyCount === cnt;
                  return (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => {
                        setSpyCount(cnt);
                        if (maxPlayers < minRec) {
                          setMaxPlayers(minRec);
                        }
                      }}
                      className={`rounded-xl sm:rounded-2xl border p-2.5 text-center transition-all cursor-pointer ${
                        active
                          ? 'border-amber-400 bg-amber-500/15 text-[var(--text-primary)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-amber-400/50'
                      }`}
                    >
                      <div className="font-display text-base sm:text-lg font-bold">
                        {cnt} {pick(cnt === 1 ? 'Spy' : 'Spies', 'জন')}
                      </div>
                      <div className="text-[10px] font-semibold text-[var(--text-secondary)]">
                        {minRec}+ {t('playersLabel')}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Optional Killer Count Picker when Killer Killer is selected */}
          {selectedGame === 'killer_killer' && (
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs sm:text-sm font-bold">
                  😉 {pick('Number of Killers (Optional)', 'কিলার সংখ্যা (ইচ্ছামতো বাছুন)')}
                </span>
                <span className="text-[11px] font-semibold text-rose-400">
                  {killerCount} {pick(killerCount === 1 ? 'Killer' : 'Killers', 'জন কিলার')}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {([1, 2, 3] as const).map((cnt) => {
                  const minRec = cnt * 2 + 2;
                  const active = killerCount === cnt;
                  return (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => {
                        setKillerCount(cnt);
                        if (maxPlayers < minRec) {
                          setMaxPlayers(minRec);
                        }
                      }}
                      className={`rounded-xl sm:rounded-2xl border p-2.5 text-center transition-all cursor-pointer ${
                        active
                          ? 'border-rose-400 bg-rose-500/15 text-[var(--text-primary)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-rose-400/50'
                      }`}
                    >
                      <div className="font-display text-base sm:text-lg font-bold">
                        {cnt} {pick(cnt === 1 ? 'Killer' : 'Killers', 'জন')}
                      </div>
                      <div className="text-[10px] font-semibold text-[var(--text-secondary)]">
                        {minRec}+ {t('playersLabel')}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <PartyButton type="submit" size="lg" variant="primary" loading={submitting} className="w-full">
            {submitting ? t('creating') : t('launchLobby')}
          </PartyButton>
        </form>
      </div>
    </AppShell>
  );
};
