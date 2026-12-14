import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Clock, Play, Sparkles, Users } from 'lucide-react';
import { AppShell } from '../components/layout/AppShell';
import { PartyButton, SkeletonCard } from '../components/ui/Primitives';
import { GameArtwork } from '../lib/avatars';
import { api } from '../lib/api';
import { useT } from '../store/usePrefsStore';
import type { GameCatalogItem } from '../types';

export const GameDetailPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { t, pick } = useT();
  const [game, setGame] = useState<GameCatalogItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (!slug) return;
    setLoading(true);
    setNotFound(false);
    api
      .getGame(slug)
      .then((res) => setGame(res.game))
      .catch(() => setNotFound(true))
      .finally(() => setLoading(false));
  }, [slug]);

  return (
    <AppShell>
      <div className="mx-auto max-w-4xl px-3 sm:px-4 py-5 sm:py-10">
        <Link
          to="/games"
          className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-violet-400 hover:text-violet-300 mb-4 sm:mb-6"
        >
          <ArrowLeft className="w-4 h-4" />
          {t('navGames')}
        </Link>

        {loading ? (
          <SkeletonCard className="h-80 sm:h-96" />
        ) : notFound || !game ? (
          <div className="glass-card rounded-2xl sm:rounded-3xl p-8 sm:p-10 text-center">
            <h1 className="font-display text-xl sm:text-2xl font-bold">
              {pick('Game not found', 'খেলাটি পাওয়া যায়নি')}
            </h1>
            <div className="mt-4">
              <PartyButton size="sm" onClick={() => navigate('/games')}>{t('navGames')}</PartyButton>
            </div>
          </div>
        ) : (
          <div className="space-y-4 sm:space-y-6">
            <div className="glass-card overflow-hidden rounded-2xl sm:rounded-[2rem] p-4 sm:p-8">
              <div className="grid gap-4 sm:gap-6 md:grid-cols-12 items-center">
                <div className="md:col-span-5">
                  <GameArtwork gameId={game.id} className="w-full h-36 sm:h-52" />
                </div>
                <div className="md:col-span-7">
                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 mb-2 sm:mb-3">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] sm:text-xs font-extrabold ${
                        game.playable
                          ? 'bg-emerald-500 text-white'
                          : 'bg-amber-500/20 text-amber-300 border border-amber-400/40'
                      }`}
                    >
                      {game.playable ? t('playableNow') : t('comingSoon')}
                    </span>
                    <span className="rounded-full bg-violet-500/20 px-2.5 py-0.5 text-[10px] sm:text-xs font-bold text-violet-300">
                      {pick(game.category_en, game.category_bn)}
                    </span>
                  </div>
                  <h1 className="font-display text-2xl sm:text-4xl font-bold">
                    {pick(game.name_en, game.name_bn)}
                  </h1>
                  <p className="mt-2 text-xs sm:text-base text-[var(--text-secondary)] leading-relaxed">
                    {pick(game.description_en, game.description_bn)}
                  </p>
                  <div className="mt-3 sm:mt-4 flex flex-wrap gap-3 sm:gap-4 text-[11px] sm:text-xs font-bold text-[var(--text-secondary)]">
                    <span className="inline-flex items-center gap-1">
                      <Users className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-violet-400" />
                      {game.min_players}–{game.max_players} {t('playersLabel')}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-400" />
                      {game.duration_minutes}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-rose-400" />
                      {game.difficulty}
                    </span>
                  </div>

                  <div className="mt-4 sm:mt-6 grid grid-cols-2 sm:flex sm:flex-wrap gap-2.5 sm:gap-3">
                    {game.playable ? (
                      <>
                        <PartyButton
                          size="md"
                          variant="primary"
                          onClick={() => navigate(`/create-room?game=${game.id}`)}
                        >
                          <Play className="w-4 h-4 fill-current" />
                          {t('createRoom')}
                        </PartyButton>
                        <PartyButton size="md" variant="secondary" onClick={() => navigate('/join-room')}>
                          {t('joinRoom')}
                        </PartyButton>
                      </>
                    ) : (
                      <PartyButton size="md" variant="secondary" onClick={() => navigate('/games')}>
                        {pick('Explore Playable Games', 'চলমান খেলাগুলো দেখুন')}
                      </PartyButton>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="glass-card rounded-2xl sm:rounded-3xl p-4 sm:p-8">
              <h2 className="font-display text-lg sm:text-2xl font-bold mb-3 sm:mb-4">
                {pick('How to Play', 'খেলার নিয়মাবলি')}
              </h2>
              <ol className="space-y-2.5 sm:space-y-3">
                {pick(game.rules_en, game.rules_bn).map((rule, i) => (
                  <li key={i} className="flex items-start gap-2.5 text-xs sm:text-base leading-relaxed">
                    <CheckCircle2 className="w-4 h-4 sm:w-5 sm:h-5 shrink-0 text-emerald-400 mt-0.5" />
                    <span>{rule}</span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
};
