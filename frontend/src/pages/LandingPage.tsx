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

  const featuredGames = games.filter((g) => g.playable);
  const popularUpcoming = games.filter((g) => !g.playable);

  const culturalModes = [
    { id: 'family_friendly', emoji: '🏡', label: t('modeFamily'), color: 'from-emerald-500/20 to-teal-500/10 border-emerald-400/30' },
    { id: 'eid_gathering', emoji: '🌙', label: t('modeEid'), color: 'from-amber-500/20 to-yellow-500/10 border-amber-400/30' },
    { id: 'wedding_holud', emoji: '💐', label: t('modeWedding'), color: 'from-pink-500/20 to-rose-500/10 border-pink-400/30' },
    { id: 'cousins_night', emoji: '🔥', label: t('modeCousins'), color: 'from-violet-500/20 to-purple-500/10 border-violet-400/30' },
    { id: 'university_friends', emoji: '🎓', label: t('modeUniversity'), color: 'from-blue-500/20 to-cyan-500/10 border-blue-400/30' },
  ];

  return (
    <AppShell>
      {/* HERO SECTION */}
      <section className="relative overflow-hidden pt-8 pb-14 sm:pt-14 sm:pb-20">
        <div className="mx-auto max-w-6xl px-4">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45 }}
              className="lg:col-span-7 text-center lg:text-left"
            >
              <div className="inline-flex items-center gap-2 rounded-full border border-violet-400/35 bg-violet-500/15 px-4 py-1.5 text-xs font-bold text-violet-300 mb-5">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                {t('heroBadge')}
              </div>

              <h1 className="font-display mx-auto max-w-[18ch] text-balance text-4xl sm:text-5xl lg:mx-0 lg:text-6xl font-bold leading-[1.08] tracking-tight">
                {t('heroTitle')}
              </h1>

              <p className="mt-5 text-base sm:text-lg text-[var(--text-secondary)] max-w-xl mx-auto lg:mx-0 leading-relaxed">
                {t('heroSubtitle')}
              </p>

              <div className="mt-8 flex flex-col sm:flex-row items-stretch sm:items-center justify-center lg:justify-start gap-3.5">
                <PartyButton size="lg" variant="primary" onClick={() => navigate('/create-room')}>
                  <Play className="w-5 h-5 fill-current" />
                  {t('createRoom')}
                </PartyButton>
                <PartyButton size="lg" variant="coral" onClick={() => navigate('/join-room')}>
                  <QrCode className="w-5 h-5" />
                  {t('joinRoom')}
                </PartyButton>
              </div>

              {lastSession && (
                <div className="mt-4 flex justify-center lg:justify-start">
                  <Link
                    to={`/room/${lastSession.roomCode}`}
                    className="inline-flex items-center gap-2 rounded-2xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-2 text-sm font-bold text-emerald-300 hover:bg-emerald-500/25 transition-colors"
                  >
                    <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
                    {t('rejoinActive')}: <span className="tracking-widest">{lastSession.roomCode}</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              )}

              <div className="mt-8 flex flex-wrap items-center justify-center lg:justify-start gap-5 text-xs font-semibold text-[var(--text-secondary)]">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  {pick('Private secret cards per phone', 'প্রতি ফোনে আলাদা গোপন কার্ড')}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-amber-400" />
                  {pick('2–20 players · Zero login', '২–২০ জন · লগইন ছাড়াই')}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Flame className="w-4 h-4 text-rose-400" />
                  {pick('170+ Bangla & English prompts', '১৭০+ বাংলা ও ইংরেজি প্রশ্ন')}
                </span>
              </div>
            </motion.div>

            {/* HERO LIVE ROOM PREVIEW SHOWCASE */}
            <motion.div
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.5, delay: 0.1 }}
              className="lg:col-span-5"
            >
              <div className="relative mx-auto max-w-md">
                <div className="absolute -inset-3 rounded-[2rem] bg-gradient-to-tr from-violet-600/35 via-violet-400/25 to-[#CAD2C5]/35 blur-2xl" />
                <div className="glass-card relative rounded-[2rem] p-5 shadow-2xl">
                  <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3.5">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-widest text-violet-400">
                        {pick('LIVE ROOM CODE', 'লাইভ রুম কোড')}
                      </p>
                      <p className="font-display text-2xl font-bold tracking-[0.2em]">K7P9XZ</p>
                    </div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-bold text-emerald-300">
                      <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                      5 / 10
                    </span>
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-2">
                    {[
                      { nick: 'Dipu', av: 'tiger', host: true },
                      { nick: 'Tania', av: 'lotus', host: false },
                      { nick: 'Nabil', av: 'cricket', host: false },
                      { nick: 'Zara', av: 'mango', host: false },
                      { nick: 'Rafi', av: 'detective', host: false },
                    ].map((p) => (
                      <div key={p.nick} className="flex flex-col items-center gap-1">
                        <PlayerAvatar avatarId={p.av} size="sm" highlight={p.host} />
                        <span className="text-[11px] font-semibold truncate max-w-[54px]">{p.nick}</span>
                      </div>
                    ))}
                  </div>

                  {/* Classified Spy Word Teaser Card */}
                  <div className="mt-5 rounded-2xl bg-gradient-to-br from-[#354F52] via-[#2F3E46] to-[#52796F] p-4 border border-[#84A98C]/35 text-white shadow-inner">
                    <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-widest text-amber-300">
                      <span>🕵️ {pick('Guess the Spy', 'গোয়েন্দা ধরো')}</span>
                      <span className="rounded-md bg-rose-500/30 px-2 py-0.5 text-rose-200">SECRET</span>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-2.5 text-center">
                      <div className="rounded-xl bg-white/10 p-2.5">
                        <div className="text-[10px] uppercase tracking-wider text-slate-300">
                          {pick('Cousins See', 'সবাই দেখবে')}
                        </div>
                        <div className="font-display text-lg font-bold text-emerald-300 mt-0.5">
                          {pick('Mango', 'আম')} 🥭
                        </div>
                      </div>
                      <div className="rounded-xl bg-rose-500/20 border border-rose-400/40 p-2.5">
                        <div className="text-[10px] uppercase tracking-wider text-rose-200">
                          {pick('Spy Sees', 'স্পাই দেখবে')}
                        </div>
                        <div className="font-display text-lg font-bold text-amber-300 mt-0.5">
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

      {/* FEATURED / PLAYABLE TONIGHT */}
      <section className="py-10">
        <div className="mx-auto max-w-6xl px-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-7">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold">{t('featuredTitle')}</h2>
              <p className="text-sm text-[var(--text-secondary)] mt-1">{t('featuredSub')}</p>
            </div>
            <Link
              to="/games"
              className="inline-flex items-center gap-1.5 text-sm font-bold text-violet-400 hover:text-violet-300"
            >
              {t('navGames')} <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {loading ? (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {[1, 2, 3, 4].map((n) => (
                <SkeletonCard key={n} className="h-80" />
              ))}
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {featuredGames.map((game, idx) => (
                <motion.div
                  key={game.id}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: idx * 0.06 }}
                  className="glass-card group flex flex-col rounded-3xl p-4 hover:border-violet-400/50 transition-all hover:-translate-y-1 shadow-lg"
                >
                  <div className="relative overflow-hidden rounded-2xl">
                    <GameArtwork gameId={game.id} className="w-full h-36 transition-transform duration-300 group-hover:scale-[1.03]" />
                    <span className="absolute top-2.5 left-2.5 rounded-full bg-emerald-500 px-2.5 py-0.5 text-[11px] font-extrabold text-white shadow">
                      {t('playableNow')}
                    </span>
                  </div>
                  <div className="mt-3.5 flex-1 flex flex-col">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-violet-400">
                      {pick(game.category_en, game.category_bn)}
                    </span>
                    <h3 className="font-display text-xl font-bold mt-0.5">
                      {pick(game.name_en, game.name_bn)}
                    </h3>
                    <p className="text-xs text-[var(--text-secondary)] mt-1.5 line-clamp-2 flex-1">
                      {pick(game.tagline_en, game.tagline_bn)}
                    </p>
                    <div className="mt-3 flex items-center gap-3 text-xs font-semibold text-[var(--text-secondary)]">
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3.5 h-3.5 text-violet-400" />
                        {game.min_players}–{game.max_players}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-amber-400" />
                        {game.duration_minutes}
                      </span>
                    </div>
                    <div className="mt-4 grid grid-cols-2 gap-2">
                      <PartyButton
                        size="sm"
                        variant="primary"
                        onClick={() => navigate(`/create-room?game=${game.id}`)}
                      >
                        {t('playNow')}
                      </PartyButton>
                      <PartyButton
                        size="sm"
                        variant="secondary"
                        onClick={() => navigate(`/games/${game.slug}`)}
                      >
                        {t('viewRules')}
                      </PartyButton>
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* CULTURAL MODES STRIP */}
      <section className="py-10">
        <div className="mx-auto max-w-6xl px-4">
          <div className="glass-card rounded-[2rem] p-6 sm:p-8">
            <div className="max-w-2xl">
              <h2 className="font-display text-2xl sm:text-3xl font-bold">{t('culturalTitle')}</h2>
              <p className="text-sm text-[var(--text-secondary)] mt-1.5">{t('culturalSub')}</p>
            </div>
            <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {culturalModes.map((mode) => (
                <Link
                  key={mode.id}
                  to={`/create-room`}
                  className={`rounded-2xl border bg-gradient-to-br p-4 text-center hover:scale-[1.02] transition-transform ${mode.color}`}
                >
                  <div className="text-3xl mb-2">{mode.emoji}</div>
                  <div className="text-sm font-bold">{mode.label}</div>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section className="py-10">
        <div className="mx-auto max-w-6xl px-4">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-center mb-8">
            {t('howItWorksTitle')}
          </h2>
          <div className="grid gap-5 md:grid-cols-3">
            {[
              { emoji: '👑', title: t('howStep1Title'), desc: t('howStep1Desc'), grad: 'from-violet-500/20 to-purple-500/5' },
              { emoji: '📱', title: t('howStep2Title'), desc: t('howStep2Desc'), grad: 'from-rose-500/20 to-orange-500/5' },
              { emoji: '🎉', title: t('howStep3Title'), desc: t('howStep3Desc'), grad: 'from-emerald-500/20 to-cyan-500/5' },
            ].map((step) => (
              <div key={step.title} className={`glass-card rounded-3xl p-6 bg-gradient-to-br ${step.grad}`}>
                <div className="text-4xl mb-3">{step.emoji}</div>
                <h3 className="font-display text-xl font-bold">{step.title}</h3>
                <p className="text-sm text-[var(--text-secondary)] mt-2 leading-relaxed">{step.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CATEGORIES */}
      <section className="py-8">
        <div className="mx-auto max-w-6xl px-4">
          <h2 className="font-display text-2xl font-bold mb-5">{t('categoriesTitle')}</h2>
          <div className="flex flex-wrap gap-2.5">
            {categories.map((cat) => (
              <Link
                key={cat.id}
                to={`/games?category=${cat.id}`}
                className="glass-card rounded-2xl px-4 py-2.5 text-sm font-bold hover:border-violet-400 hover:bg-violet-500/15 transition-colors inline-flex items-center gap-2"
              >
                <Gamepad2 className="w-4 h-4 text-violet-400" />
                {pick(cat.name_en, cat.name_bn)}
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* POPULAR / COMING SOON CATALOG */}
      <section className="py-10">
        <div className="mx-auto max-w-6xl px-4">
          <div className="mb-6">
            <h2 className="font-display text-2xl sm:text-3xl font-bold">{t('popularTitle')}</h2>
            <p className="text-sm text-[var(--text-secondary)] mt-1">{t('popularSub')}</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {popularUpcoming.map((game) => (
              <Link
                key={game.id}
                to={`/games/${game.slug}`}
                className="glass-card group flex items-center gap-4 rounded-3xl p-4 hover:border-violet-400/50 transition-all"
              >
                <GameArtwork gameId={game.id} className="w-24 h-24 shrink-0" />
                <div className="min-w-0 flex-1">
                  <span className="inline-block rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[10px] font-bold text-amber-300">
                    {t('comingSoon')}
                  </span>
                  <h3 className="font-display text-lg font-bold mt-1 truncate">
                    {pick(game.name_en, game.name_bn)}
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)] line-clamp-2 mt-0.5">
                    {pick(game.tagline_en, game.tagline_bn)}
                  </p>
                  <div className="mt-2 text-[11px] font-semibold text-violet-400">
                    {game.min_players}–{game.max_players} {t('playersLabel')} · {game.duration_minutes}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </AppShell>
  );
};
