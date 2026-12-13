import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Globe, Lock, Sparkles, Users } from 'lucide-react';
import { AppShell } from '../components/layout/AppShell';
import { PartyButton } from '../components/ui/Primitives';
import { AVATARS, PlayerAvatar } from '../lib/avatars';
import { api, ApiError } from '../lib/api';
import { saveRoomSession } from '../lib/session';
import { useT } from '../store/usePrefsStore';
import type { GameCatalogItem } from '../types';

export const CreateRoomPage: React.FC = () => {
  const { t, pick } = useT();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [nickname, setNickname] = useState('');
  const [avatarId, setAvatarId] = useState('tiger');
  const [maxPlayers, setMaxPlayers] = useState(10);
  const [privacy, setPrivacy] = useState<'private' | 'public'>('private');
  const [selectedGame, setSelectedGame] = useState(searchParams.get('game') || 'guess_the_spy');
  const [playableGames, setPlayableGames] = useState<GameCatalogItem[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
        avatar_id: avatarId,
        max_players: maxPlayers,
        privacy,
        selected_game: selectedGame,
      });
      saveRoomSession({
        roomCode: res.room_code,
        playerId: res.player_id,
        sessionToken: res.session_token,
        nickname: clean,
        avatarId,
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
      <div className="mx-auto max-w-2xl px-4 py-8 sm:py-12">
        <div className="text-center mb-8">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-500/20 px-3.5 py-1 text-xs font-bold text-violet-300 mb-3">
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            {t('hostBadge')}
          </span>
          <h1 className="font-display text-3xl sm:text-4xl font-bold">{t('createRoomTitle')}</h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1.5">{t('createRoomSub')}</p>
        </div>

        <form onSubmit={handleSubmit} className="glass-card rounded-[2rem] p-5 sm:p-8 space-y-6">
          {error && (
            <div className="rounded-2xl border border-rose-500/40 bg-rose-500/15 px-4 py-3 text-sm font-semibold text-rose-300">
              {error}
            </div>
          )}

          {/* Nickname */}
          <div>
            <label htmlFor="host-nick" className="block text-sm font-bold mb-2">
              {t('yourNickname')}
            </label>
            <input
              id="host-nick"
              type="text"
              maxLength={20}
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder={t('nicknamePlaceholder')}
              className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-3.5 text-base font-semibold outline-none focus:border-violet-400"
              required
            />
          </div>

          {/* Avatar Picker */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-bold">{t('chooseAvatar')}</span>
              <span className="text-xs font-semibold text-violet-400">
                {pick(
                  AVATARS.find((a) => a.id === avatarId)?.label_en || '',
                  AVATARS.find((a) => a.id === avatarId)?.label_bn || ''
                )}
              </span>
            </div>
            <div className="grid grid-cols-4 sm:grid-cols-8 gap-2.5">
              {AVATARS.map((av) => {
                const selected = av.id === avatarId;
                return (
                  <button
                    key={av.id}
                    type="button"
                    onClick={() => setAvatarId(av.id)}
                    className={`flex items-center justify-center rounded-2xl p-1.5 transition-all cursor-pointer ${
                      selected
                        ? 'bg-violet-600/30 ring-2 ring-violet-400 scale-105'
                        : 'hover:bg-violet-500/10 opacity-80 hover:opacity-100'
                    }`}
                    title={pick(av.label_en, av.label_bn)}
                  >
                    <PlayerAvatar avatarId={av.id} size="sm" />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Player Limit */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label htmlFor="max-players" className="text-sm font-bold inline-flex items-center gap-1.5">
                <Users className="w-4 h-4 text-violet-400" />
                {t('playerLimit')}
              </label>
              <span className="font-display text-xl font-bold text-violet-400">{maxPlayers}</span>
            </div>
            <input
              id="max-players"
              type="range"
              min={2}
              max={20}
              value={maxPlayers}
              onChange={(e) => setMaxPlayers(Number(e.target.value))}
              className="w-full accent-violet-500 cursor-pointer"
            />
            <div className="flex justify-between text-[11px] font-semibold text-[var(--text-secondary)]">
              <span>2</span>
              <span>8</span>
              <span>14</span>
              <span>20</span>
            </div>
          </div>

          {/* Privacy */}
          <div>
            <span className="block text-sm font-bold mb-2">{t('roomPrivacy')}</span>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setPrivacy('private')}
                className={`flex items-center justify-center gap-2 rounded-2xl border p-3.5 text-sm font-bold cursor-pointer transition-all ${
                  privacy === 'private'
                    ? 'border-violet-400 bg-violet-600/20 text-violet-200'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]'
                }`}
              >
                <Lock className="w-4 h-4" />
                <span>{t('privacyPrivate')}</span>
              </button>
              <button
                type="button"
                onClick={() => setPrivacy('public')}
                className={`flex items-center justify-center gap-2 rounded-2xl border p-3.5 text-sm font-bold cursor-pointer transition-all ${
                  privacy === 'public'
                    ? 'border-emerald-400 bg-emerald-600/20 text-emerald-200'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]'
                }`}
              >
                <Globe className="w-4 h-4" />
                <span>{t('privacyPublic')}</span>
              </button>
            </div>
          </div>

          {/* Starting Game */}
          {playableGames.length > 0 && (
            <div>
              <span className="block text-sm font-bold mb-2">{t('startingGame')}</span>
              <div className="grid grid-cols-2 gap-2.5">
                {playableGames.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setSelectedGame(g.id)}
                    className={`rounded-2xl border p-3 text-left transition-all cursor-pointer ${
                      selectedGame === g.id
                        ? 'border-amber-400 bg-amber-500/15'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-violet-400/50'
                    }`}
                  >
                    <div className="font-display font-bold text-sm">{pick(g.name_en, g.name_bn)}</div>
                    <div className="text-[11px] text-[var(--text-secondary)]">
                      {g.min_players}–{g.max_players} {t('playersLabel')}
                    </div>
                  </button>
                ))}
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
