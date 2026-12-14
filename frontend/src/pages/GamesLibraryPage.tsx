import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Clock, Search, Users } from 'lucide-react';
import { AppShell } from '../components/layout/AppShell';
import { PartyButton, SkeletonCard } from '../components/ui/Primitives';
import { GameArtwork } from '../lib/avatars';
import { api } from '../lib/api';
import { useT } from '../store/usePrefsStore';
import type { GameCatalogItem, GameCategory } from '../types';

export const GamesLibraryPage: React.FC = () => {
  const { t, pick } = useT();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [games, setGames] = useState<GameCatalogItem[]>([]);
  const [categories, setCategories] = useState<GameCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [playableOnly, setPlayableOnly] = useState(false);

  const selectedCategory = searchParams.get('category') || 'all';

  useEffect(() => {
    api
      .listGames()
      .then((res) => {
        setGames(res.games);
        setCategories(res.categories);
      })
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return games.filter((g) => {
      if (selectedCategory !== 'all' && g.category_id !== selectedCategory) return false;
      if (playableOnly && !g.playable) return false;
      if (!q) return true;
      return (
        g.name_en.toLowerCase().includes(q) ||
        g.name_bn.toLowerCase().includes(q) ||
        g.description_en.toLowerCase().includes(q) ||
        g.category_en.toLowerCase().includes(q)
      );
    });
  }, [games, selectedCategory, playableOnly, query]);

  const setCategory = (catId: string) => {
    if (catId === 'all') {
      searchParams.delete('category');
    } else {
      searchParams.set('category', catId);
    }
    setSearchParams(searchParams);
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl px-3 sm:px-4 py-5 sm:py-10">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 sm:gap-4 mb-4 sm:mb-6">
          <div>
            <h1 className="font-display text-2xl sm:text-4xl font-bold">{t('navGames')}</h1>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-0.5 sm:mt-1">{t('popularSub')}</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-3.5 h-3.5 sm:w-4 sm:h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-secondary)]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('searchGames')}
                className="w-full rounded-xl sm:rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] pl-9 pr-3 py-2 text-xs sm:text-sm outline-none focus:border-violet-400"
              />
            </div>
            <button
              onClick={() => setPlayableOnly((v) => !v)}
              className={`rounded-xl sm:rounded-2xl border px-3 py-2 text-[11px] sm:text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                playableOnly
                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
              }`}
            >
              {t('playableNow')}
            </button>
          </div>
        </div>

        {/* Category filter tabs */}
        <div className="flex gap-1.5 sm:gap-2 overflow-x-auto pb-2.5 mb-4 sm:mb-6">
          <button
            onClick={() => setCategory('all')}
            className={`shrink-0 rounded-full px-3 sm:px-4 py-1.5 sm:py-2 text-[11px] sm:text-xs font-bold cursor-pointer transition-colors ${
              selectedCategory === 'all'
                ? 'bg-violet-600 text-white'
                : 'glass-card text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {t('allCategories')}
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setCategory(cat.id)}
              className={`shrink-0 rounded-full px-3 sm:px-4 py-1.5 sm:py-2 text-[11px] sm:text-xs font-bold cursor-pointer transition-colors ${
                selectedCategory === cat.id
                  ? 'bg-violet-600 text-white'
                  : 'glass-card text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {pick(cat.name_en, cat.name_bn)}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="grid grid-cols-2 gap-2.5 sm:gap-5 lg:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <SkeletonCard key={n} className="h-56 sm:h-80" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="glass-card rounded-2xl sm:rounded-3xl p-8 sm:p-12 text-center">
            <div className="text-3xl sm:text-4xl mb-2">🎲</div>
            <h3 className="font-display text-lg sm:text-xl font-bold">{t('noGamesMatch')}</h3>
            <div className="mt-4">
              <PartyButton
                size="sm"
                variant="secondary"
                onClick={() => {
                  setQuery('');
                  setPlayableOnly(false);
                  setCategory('all');
                }}
              >
                {t('resetFilters')}
              </PartyButton>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5 sm:gap-5 lg:grid-cols-3">
            {filtered.map((game) => (
              <div
                key={game.id}
                className="glass-card flex flex-col rounded-2xl sm:rounded-3xl p-2.5 sm:p-4 hover:border-violet-400/50 transition-all"
              >
                <div className="relative">
                  <GameArtwork gameId={game.id} className="w-full h-24 sm:h-40" />
                  <span
                    className={`absolute top-1.5 left-1.5 sm:top-2.5 sm:left-2.5 rounded-full px-2 py-0.5 text-[9px] sm:text-[11px] font-extrabold shadow ${
                      game.playable
                        ? 'bg-emerald-500 text-white'
                        : 'bg-slate-900/80 text-amber-300 border border-amber-400/40'
                    }`}
                  >
                    {game.playable ? t('playableNow') : t('comingSoon')}
                  </span>
                  <span className="hidden sm:inline-block absolute top-2.5 right-2.5 rounded-full bg-black/55 px-2.5 py-0.5 text-[11px] font-bold text-white backdrop-blur">
                    {game.difficulty}
                  </span>
                </div>

                <div className="mt-2 sm:mt-4 flex-1 flex flex-col">
                  <span className="text-[9px] sm:text-[11px] font-bold uppercase tracking-wider text-violet-400 truncate">
                    {pick(game.category_en, game.category_bn)}
                  </span>
                  <h2 className="font-display text-sm sm:text-xl font-bold mt-0.5 line-clamp-1">
                    {pick(game.name_en, game.name_bn)}
                  </h2>
                  <p className="text-[11px] sm:text-xs text-[var(--text-secondary)] mt-1 flex-1 leading-snug line-clamp-2 sm:line-clamp-3">
                    {pick(game.description_en, game.description_bn)}
                  </p>

                  <div className="mt-2 sm:mt-3.5 flex items-center justify-between text-[10px] sm:text-xs font-semibold text-[var(--text-secondary)] border-t border-[var(--border-subtle)] pt-2 sm:pt-3">
                    <span className="inline-flex items-center gap-1">
                      <Users className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-violet-400" />
                      {game.min_players}–{game.max_players}
                    </span>
                    <span className="inline-flex items-center gap-1 truncate">
                      <Clock className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-amber-400" />
                      {game.duration_minutes}
                    </span>
                  </div>

                  <div className="mt-2.5 sm:mt-4 flex gap-1.5 sm:gap-2">
                    {game.playable ? (
                      <PartyButton
                        size="sm"
                        variant="primary"
                        className="flex-1 px-1.5 sm:px-3 text-[11px] sm:text-sm whitespace-nowrap"
                        onClick={() => navigate(`/create-room?game=${game.id}`)}
                      >
                        <span className="sm:hidden">{pick('Play', 'খেলুন')}</span>
                        <span className="hidden sm:inline">{t('playNow')}</span>
                      </PartyButton>
                    ) : null}
                    <PartyButton
                      size="sm"
                      variant="secondary"
                      className="flex-1 px-1.5 sm:px-3 text-[11px] sm:text-sm whitespace-nowrap"
                      onClick={() => navigate(`/games/${game.slug}`)}
                    >
                      {pick('Rules', 'নিয়ম')}
                    </PartyButton>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
};
