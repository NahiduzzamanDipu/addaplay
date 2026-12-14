import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Clock,
  Flame,
  Gamepad2,
  Play,
  QrCode,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { AppShell } from '../components/layout/AppShell';
import { PartyButton, SkeletonCard } from '../components/ui/Primitives';
import { GameArtwork, PlayerAvatar } from '../lib/avatars';
import { api } from '../lib/api';
import { getLastActiveSession } from '../lib/session';
import { useT } from '../store/usePrefsStore';
import type { GameCatalogItem, GameCategory } from '../types';

export const LandingPage: React.FC = () => {
  const { t, pick } = useT();
  const navigate = useNavigate();
  const [games, setGames] = useState<GameCatalogItem[]>([]);
  const [categories, setCategories] = useState<GameCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const lastSession = getLastActiveSession();

  useEffect(() => {
    api
      .listGames()
      .then((res) => {
        setGames(res.games);
        setCategories(res.categories);
      })
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, []);

  const featuredGames = games.filter((g) => g.featured);
  const morePlayableGames = games.filter((g) => !g.featured);

  const culturalModes = [
    { id: 'family_friendly', emoji: '🏡', label: t('modeFamily'), color: 'from-emerald-500/20 to-teal-500/10 border-emerald-400/30' },
    { id: 'eid_gathering', emoji: '🌙', label: t('modeEid'), color: 'from-amber-500/25 to-yellow-500/10 border-amber-400/35' },
    { id: 'wedding_holud', emoji: '💐', label: t('modeWedding'), color: 'from-rose-500/20 to-orange-500/10 border-rose-400/30' },
    { id: 'cousins_night', emoji: '🔥', label: t('modeCousins'), color: 'from-violet-500/25 to-purple-500/10 border-violet-400/35' },
    { id: 'university_friends', emoji: '🎓', label: t('modeUniversity'), color: 'from-indigo-500/20 to-violet-500/10 border-indigo-400/30' },
  ];

  return (
    <AppShell>
      {/* HERO SECTION */}
      <section className="home-hero relative overflow-hidden pt-4 pb-8 sm:pt-14 sm:pb-20">
        <div className="mx-auto max-w-6xl px-3 sm:px-4">
          <div className="grid items-center gap-6 lg:gap-10 lg:grid-cols-12">
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4 }}
              className="lg:col-span-7 text-center lg:text-left"
            >
              <div className="hero-badge inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[10px] sm:text-xs font-bold mb-3 sm:mb-5">
                <Sparkles className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-amber-400" />
                {t('heroBadge')}
              </div>

              <h1 className="hero-title font-display mx-auto max-w-[16ch] text-balance text-[1.75rem] sm:text-5xl lg:mx-0 lg:text-6xl font-bold leading-[1.08]">
                {t('heroTitle')}
              </h1>

              <p className="mt-2.5 sm:mt-5 text-xs sm:text-lg text-[var(--text-secondary)] max-w-xl mx-auto lg:mx-0 leading-relaxed">
                {t('heroSubtitle')}
              </p>

              <div className="mt-4 sm:mt-8 grid grid-cols-2 sm:flex sm:flex-row items-stretch sm:items-center justify-center lg:justify-start gap-2.5 sm:gap-3.5">
                <PartyButton size="lg" variant="primary" className="px-2.5 sm:px-7 text-xs sm:text-base whitespace-nowrap" onClick={() => navigate('/create-room')}>
                  <Play className="w-3.5 h-3.5 sm:w-5 sm:h-5 fill-current shrink-0" />
                  <span>{t('createRoom')}</span>
                </PartyButton>
                <PartyButton size="lg" variant="coral" className="px-2.5 sm:px-7 text-xs sm:text-base whitespace-nowrap" onClick={() => navigate('/join-room')}>
                  <QrCode className="w-3.5 h-3.5 sm:w-5 sm:h-5 shrink-0" />
                  <span>{t('joinRoom')}</span>
                </PartyButton>
              </div>

              {lastSession && (
                <div className="mt-3 sm:mt-4 flex justify-center lg:justify-start">
                  <Link
                    to={`/room/${lastSession.roomCode}`}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3 py-1.5 text-xs sm:text-sm font-bold text-emerald-300 hover:bg-emerald-500/25 transition-colors"
                  >
                    <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
                    {t('rejoinActive')}: <span className="tracking-widest">{lastSession.roomCode}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              )}

              <div className="mt-4 sm:mt-8 flex flex-wrap items-center justify-center lg:justify-start gap-x-3.5 gap-y-1.5 sm:gap-5 text-[11px] sm:text-xs font-semibold text-[var(--text-secondary)]">
                <span className="inline-flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                  {pick('Private cards per phone', 'প্রতি ফোনে আলাদা গোপন কার্ড')}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Users className="w-3.5 h-3.5 text-amber-400" />
                  {pick('2–25 players · Zero login', '২–২৫ জন · লগইন ছাড়াই')}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Flame className="w-3.5 h-3.5 text-rose-400" />
                  {pick('13 Unique Party Games', '১৩টি ভিন্ন স্বাদের গেম')}
                </span>
              </div>
            </motion.div>

            {/* HERO LIVE ROOM PREVIEW SHOWCASE */}
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.45, delay: 0.08 }}
              className="lg:col-span-5"
            >
              <div className="relative mx-auto max-w-md">
                <div className="absolute -inset-2 sm:-inset-3 rounded-[1.5rem] sm:rounded-[2rem] bg-gradient-to-tr from-amber-500/20 via-rose-500/12 to-violet-500/15 blur-xl sm:blur-2xl" />
                <div className="hero-room-card glass-card relative p-3.5 sm:p-5 shadow-2xl">
                  <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2.5 sm:pb-3.5">
                    <div>
                      <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-violet-400">
                        {pick('LIVE ROOM CODE', 'লাইভ রুম কোড')}
                      </p>
                      <p className="font-display text-xl sm:text-2xl font-bold tracking-[0.2em]">K7P9XZ</p>
                    </div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-2.5 py-0.5 sm:py-1 text-[11px] sm:text-xs font-bold text-emerald-300">
                      <span className="h-1.5 w-1.5 sm:h-2 sm:w-2 rounded-full bg-emerald-400 animate-pulse" />
                      5 / 25
                    </span>
                  </div>

                  <div className="mt-3 sm:mt-4 flex items-center justify-between gap-1.5 sm:gap-2">
                    {[
                      { nick: 'Dipu', av: 'tiger', host: true },
                      { nick: 'Nahid', av: 'cricket', host: false },
                      { nick: 'Anisha', av: 'lotus', host: false },
                      { nick: 'Farah', av: 'mango', host: false },
                      { nick: 'Ruhit', av: 'detective', host: false },
                    ].map((p) => (
                      <div key={p.nick} className="flex flex-col items-center gap-0.5 sm:gap-1">
                        <PlayerAvatar avatarId={p.av} size="sm" highlight={p.host} />
                        <span className="text-[10px] sm:text-[11px] font-semibold truncate max-w-[48px]">{p.nick}</span>
                      </div>
                    ))}
                  </div>

                  {/* Classified Spy Word Teaser Card */}
                  <div className="mt-3.5 sm:mt-5 rounded-xl sm:rounded-2xl bg-gradient-to-br from-[#3C2834] via-[#241F2A] to-[#302532] p-3 sm:p-4 border border-rose-400/30 text-white shadow-inner">
                    <div className="flex items-center justify-between text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-amber-300">
                      <span>🕵️ {pick('Guess the Spy', 'গোয়েন্দা ধরো')}</span>
                      <span className="rounded-md bg-rose-500/30 px-1.5 py-0.5 text-[9px] sm:text-[10px] text-rose-200">SECRET</span>
                    </div>
                    <div className="mt-2 sm:mt-3 grid grid-cols-2 gap-2 text-center">
                      <div className="rounded-xl bg-white/10 p-2 sm:p-2.5">
                        <div className="text-[9px] sm:text-[10px] uppercase tracking-wider text-slate-300">
                          {pick('Cousins See', 'সবাই দেখবে')}
                        </div>
                        <div className="font-display text-sm sm:text-lg font-bold text-emerald-300 mt-0.5">
                          {pick('Mango', 'আম')} 🥭
                        </div>
                      </div>
                      <div className="rounded-xl bg-rose-500/20 border border-rose-400/40 p-2 sm:p-2.5">
                        <div className="text-[9px] sm:text-[10px] uppercase tracking-wider text-rose-200">
                          {pick('Spy Sees', 'স্পাই দেখবে')}
                        </div>
                        <div className="font-display text-sm sm:text-lg font-bold text-amber-300 mt-0.5">
                          {pick('Jackfruit', 'কাঁঠাল')} 🍈
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* FEATURED / TOP 4 SIGNATURE GAMES */}
      <section className="py-5 sm:py-10">
        <div className="mx-auto max-w-6xl px-3 sm:px-4">
          <div className="flex items-end justify-between gap-2 mb-4 sm:mb-7">
            <div>
              <h2 className="font-display text-xl sm:text-3xl font-bold">{t('featuredTitle')}</h2>
              <p className="text-[11px] sm:text-sm text-[var(--text-secondary)] mt-0.5 sm:mt-1">{t('featuredSub')}</p>
            </div>
            <Link
              to="/games"
              className="shrink-0 inline-flex items-center gap-1 text-xs sm:text-sm font-bold text-violet-400 hover:text-violet-300"
            >
              {t('navGames')} <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </Link>
          </div>

          {loading ? (
            <div className="grid grid-cols-2 gap-2.5 sm:gap-5 lg:grid-cols-4">
              {[1, 2, 3, 4].map((n) => (
                <SkeletonCard key={n} className="h-56 sm:h-80" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5 sm:gap-5 lg:grid-cols-4">
              {featuredGames.map((game, idx) => (
                <motion.div
                  key={game.id}
                  initial={{ opacity: 0, y: 12 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: idx * 0.05 }}
                  className="glass-card group flex flex-col rounded-2xl sm:rounded-3xl p-2.5 sm:p-4 hover:border-violet-400/50 transition-all hover:-translate-y-0.5 shadow-lg"
                >
                  <div className="relative overflow-hidden rounded-xl sm:rounded-2xl">
                    <GameArtwork gameId={game.id} className="w-full h-24 sm:h-36 transition-transform duration-300 group-hover:scale-[1.03]" />
                    <span className="absolute top-1.5 left-1.5 sm:top-2.5 sm:left-2.5 rounded-full bg-emerald-500 px-2 py-0.5 text-[9px] sm:text-[11px] font-extrabold text-white shadow">
                      {t('playableNow')}
                    </span>
                  </div>
                  <div className="mt-2 sm:mt-3.5 flex-1 flex flex-col">
                    <span className="text-[9px] sm:text-[11px] font-bold uppercase tracking-wider text-violet-400 truncate">
                      {pick(game.category_en, game.category_bn)}
                    </span>
                    <h3 className="font-display text-sm sm:text-xl font-bold mt-0.5 leading-snug line-clamp-1">
                      {pick(game.name_en, game.name_bn)}
                    </h3>
                    <p className="text-[11px] sm:text-xs text-[var(--text-secondary)] mt-1 line-clamp-2 flex-1 leading-snug">
                      {pick(game.tagline_en, game.tagline_bn)}
                    </p>
                    <div className="mt-2 sm:mt-3 flex items-center gap-2 sm:gap-3 text-[10px] sm:text-xs font-semibold text-[var(--text-secondary)]">
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-violet-400" />
                        {game.min_players}–{game.max_players}
                      </span>
                      <span className="inline-flex items-center gap-1 truncate">
                        <Clock className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-amber-400" />
                        {game.duration_minutes}
                      </span>
                    </div>
                    <div className="mt-2.5 sm:mt-4 grid grid-cols-2 gap-1.5 sm:gap-2">
                      <PartyButton
                        size="sm"
                        variant="primary"
                        className="px-1.5 sm:px-3 text-[11px] sm:text-sm whitespace-nowrap"
                        onClick={() => navigate(`/create-room?game=${game.id}`)}
                      >
                        <span className="sm:hidden">{pick('Play', 'খেলুন')}</span>
                        <span className="hidden sm:inline">{t('playNow')}</span>
                      </PartyButton>
                      <PartyButton
                        size="sm"
                        variant="secondary"
                        className="px-1.5 sm:px-3 text-[11px] sm:text-sm whitespace-nowrap"
                        onClick={() => navigate(`/games/${game.slug}`)}
                      >
                        {pick('Rules', 'নিয়ম')}
                      </PartyButton>
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* MORE PLAYABLE PARTY GAMES (ALL 6 NEW GAMES LIVE!) */}
      <section className="py-5 sm:py-10">
        <div className="mx-auto max-w-6xl px-3 sm:px-4">
          <div className="mb-4 sm:mb-6">
            <h2 className="font-display text-xl sm:text-3xl font-bold">{t('popularTitle')}</h2>
            <p className="text-[11px] sm:text-sm text-[var(--text-secondary)] mt-0.5 sm:mt-1">{t('popularSub')}</p>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-3">
            {morePlayableGames.map((game) => (
              <div
                key={game.id}
                className="glass-card group flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-4 rounded-2xl sm:rounded-3xl p-2.5 sm:p-4 hover:border-violet-400/50 transition-all"
              >
                <div className="relative shrink-0">
                  <GameArtwork gameId={game.id} className="w-full h-20 sm:w-24 sm:h-24" />
                  <span className="absolute top-1.5 left-1.5 rounded-full bg-emerald-500 px-2 py-0.5 text-[9px] font-extrabold text-white shadow sm:hidden">
                    {t('playableNow')}
                  </span>
                </div>
                <div className="min-w-0 flex-1 flex flex-col">
                  <span className="hidden sm:inline-block self-start rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                    {t('playableNow')}
                  </span>
                  <h3 className="font-display text-sm sm:text-lg font-bold sm:mt-1 truncate">
                    {pick(game.name_en, game.name_bn)}
                  </h3>
                  <p className="text-[11px] sm:text-xs text-[var(--text-secondary)] line-clamp-2 mt-0.5 flex-1">
                    {pick(game.tagline_en, game.tagline_bn)}
                  </p>
                  <div className="mt-1.5 text-[10px] sm:text-[11px] font-semibold text-violet-400">
                    {game.min_players}–{game.max_players} {t('playersLabel')} · {game.duration_minutes}
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-1.5">
                    <PartyButton
                      size="sm"
                      variant="primary"
                      className="px-1.5 text-[11px] whitespace-nowrap"
                      onClick={() => navigate(`/create-room?game=${game.id}`)}
                    >
                      <span className="sm:hidden">{pick('Play', 'খেলুন')}</span>
                      <span className="hidden sm:inline">{t('playNow')}</span>
                    </PartyButton>
                    <PartyButton
                      size="sm"
                      variant="secondary"
                      className="px-1.5 text-[11px] whitespace-nowrap"
                      onClick={() => navigate(`/games/${game.slug}`)}
                    >
                      {pick('Rules', 'নিয়ম')}
                    </PartyButton>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CULTURAL MODES STRIP */}
      <section className="py-5 sm:py-10">
        <div className="mx-auto max-w-6xl px-3 sm:px-4">
          <div className="glass-card rounded-2xl sm:rounded-[2rem] p-4 sm:p-8">
            <div className="max-w-2xl">
              <h2 className="font-display text-lg sm:text-3xl font-bold">{t('culturalTitle')}</h2>
              <p className="text-[11px] sm:text-sm text-[var(--text-secondary)] mt-1">{t('culturalSub')}</p>
            </div>
            <div className="mt-4 sm:mt-6 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 sm:gap-3">
              {culturalModes.map((mode) => (
                <Link
                  key={mode.id}
                  to={`/create-room`}
                  className={`rounded-xl sm:rounded-2xl border bg-gradient-to-br p-3 sm:p-4 text-center hover:scale-[1.02] transition-transform ${mode.color}`}
                >
                  <div className="text-2xl sm:text-3xl mb-1 sm:mb-2">{mode.emoji}</div>
                  <div className="text-xs sm:text-sm font-bold">{mode.label}</div>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section className="py-5 sm:py-10">
        <div className="mx-auto max-w-6xl px-3 sm:px-4">
          <h2 className="font-display text-xl sm:text-3xl font-bold text-center mb-4 sm:mb-8">
            {t('howItWorksTitle')}
          </h2>
          <div className="grid gap-3 sm:gap-5 md:grid-cols-3">
            {[
              { emoji: '👑', title: t('howStep1Title'), desc: t('howStep1Desc'), grad: 'from-violet-500/20 to-purple-500/5' },
              { emoji: '📱', title: t('howStep2Title'), desc: t('howStep2Desc'), grad: 'from-rose-500/20 to-orange-500/5' },
              { emoji: '🎉', title: t('howStep3Title'), desc: t('howStep3Desc'), grad: 'from-emerald-500/20 to-cyan-500/5' },
            ].map((step) => (
              <div key={step.title} className={`glass-card rounded-2xl sm:rounded-3xl p-4 sm:p-6 bg-gradient-to-br ${step.grad}`}>
                <div className="text-2xl sm:text-4xl mb-1.5 sm:mb-3">{step.emoji}</div>
                <h3 className="font-display text-base sm:text-xl font-bold">{step.title}</h3>
                <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1 sm:mt-2 leading-relaxed">{step.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CATEGORIES */}
      <section className="py-4 sm:py-8">
        <div className="mx-auto max-w-6xl px-3 sm:px-4">
          <h2 className="font-display text-lg sm:text-2xl font-bold mb-3 sm:mb-5">{t('categoriesTitle')}</h2>
          <div className="flex flex-wrap gap-2">
            {categories.map((cat) => (
              <Link
                key={cat.id}
                to={`/games?category=${cat.id}`}
                className="glass-card rounded-xl sm:rounded-2xl px-3 py-1.5 sm:px-4 sm:py-2.5 text-xs sm:text-sm font-bold hover:border-violet-400 hover:bg-violet-500/15 transition-colors inline-flex items-center gap-1.5 sm:gap-2"
              >
                <Gamepad2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-violet-400" />
                {pick(cat.name_en, cat.name_bn)}
              </Link>
            ))}
          </div>
        </div>
      </section>
    </AppShell>
  );
};
