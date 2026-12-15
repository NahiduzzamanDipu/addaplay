import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, Brain, Clock3, Dices, Gamepad2, Search, Sparkles, UsersRound } from 'lucide-react';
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

  useEffect(() => { api.listGames().then((res) => { setGames(res.games); setCategories(res.categories); }).finally(() => setLoading(false)); }, []);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return games.filter((game) => {
      if (selectedCategory !== 'all' && game.category_id !== selectedCategory) return false;
      if (playableOnly && !game.playable) return false;
      return !q || [game.name_en, game.name_bn, game.description_en, game.category_en].some((text) => text.toLowerCase().includes(q));
    });
  }, [games, selectedCategory, playableOnly, query]);
  const setCategory = (id: string) => { const next = new URLSearchParams(searchParams); if (id === 'all') next.delete('category'); else next.set('category', id); setSearchParams(next); };
  const categoryIcon = (id: string) => {
    if (id.includes('quiz') || id.includes('knowledge')) return Brain;
    if (id.includes('funny') || id.includes('party')) return Sparkles;
    if (id.includes('social') || id.includes('team')) return UsersRound;
    return Gamepad2;
  };

  return <AppShell>
    <div className="catalog-page">
      <header className="catalog-heading">
        <div><p className="eyebrow"><span className="eyebrow-dot" /> {pick('THE GAME CABINET', 'খেলার তালিকা')}</p><h1>{pick('Choose your next table.', 'এবার কোন খেলায় বসবেন?')}</h1><p>{pick('A well-stocked shelf makes every adda a little different.', 'প্রতিটি আড্ডার জন্য আছে আলাদা খেলা।')}</p></div>
        <div className="catalog-counter"><span>{String(filtered.length).padStart(2, '0')}</span><small>{pick('GAMES', 'টি খেলা')}</small></div>
      </header>
      <div className="catalog-controls">
        <label className="catalog-search"><Search className="h-4 w-4" /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('searchGames')} aria-label={t('searchGames')} /></label>
        <button type="button" onClick={() => setPlayableOnly((value) => !value)} className={`catalog-toggle ${playableOnly ? 'selected' : ''}`} aria-pressed={playableOnly}><span className="toggle-mark" />{t('playableNow')}</button>
      </div>
      <div className="catalog-filters" role="group" aria-label={pick('Filter by category', 'ধরন অনুযায়ী বাছুন')}>
        <button type="button" onClick={() => setCategory('all')} className={selectedCategory === 'all' ? 'selected' : ''}><Dices aria-hidden="true" />{t('allCategories')}</button>
        {categories.map((category) => { const Icon = categoryIcon(category.id); return <button type="button" key={category.id} onClick={() => setCategory(category.id)} className={selectedCategory === category.id ? 'selected' : ''}><Icon aria-hidden="true" />{pick(category.name_en, category.name_bn)}</button>; })}
      </div>
      {loading ? <div className="catalog-grid">{[1,2,3,4,5,6].map((i) => <SkeletonCard key={i} className="h-72" />)}</div> : filtered.length ? <div className="catalog-grid">
        {filtered.map((game, index) => <article key={game.id} className="catalog-card">
          <div className="catalog-art-wrap"><GameArtwork gameId={game.id} className="catalog-art" /><div className="catalog-cover-copy"><p className="catalog-cover-category">{pick(game.category_en, game.category_bn)}</p><h2>{pick(game.name_en, game.name_bn)}</h2></div><span className="catalog-order">{String(index + 1).padStart(2, '0')}</span><span className={`catalog-status ${game.playable ? 'ready' : ''}`}>{game.playable ? t('playableNow') : t('comingSoon')}</span></div>
          <div className="catalog-card-body"><div className="catalog-card-title"><span className="catalog-difficulty">{game.difficulty}</span></div>
            <p className="catalog-description">{pick(game.description_en, game.description_bn)}</p>
            <div className="catalog-card-meta"><span><UsersRound />{game.min_players}–{game.max_players}</span><span><Clock3 />{game.duration_minutes}</span></div>
            <div className="catalog-card-actions">{game.playable && <PartyButton size="sm" onClick={() => navigate(`/create-room?game=${game.id}`)}>{t('playNow')} <ArrowRight className="h-3.5 w-3.5" /></PartyButton>}<button className="catalog-rules" onClick={() => navigate(`/games/${game.slug}`)}>{pick('Game notes', 'খেলার নিয়ম')} <ArrowRight className="h-3.5 w-3.5" /></button></div>
          </div>
        </article>)}
      </div> : <div className="catalog-empty"><Dices /><p className="eyebrow">{pick('NO MATCH AT THIS TABLE', 'এই তালিকায় মিল পাওয়া যায়নি')}</p><h2>{t('noGamesMatch')}</h2><p>{pick('Try a different name or clear your filters.', 'অন্য নাম দিয়ে খুঁজুন অথবা ফিল্টার মুছুন।')}</p><button onClick={() => { setQuery(''); setPlayableOnly(false); setCategory('all'); }}>{t('resetFilters')}</button></div>}
    </div>
  </AppShell>;
};
