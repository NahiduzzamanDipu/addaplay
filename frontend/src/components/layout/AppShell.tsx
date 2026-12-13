import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  BookOpen,
  Gamepad2,
  Home,
  Languages,
  Menu,
  Moon,
  Settings,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { usePrefsStore, useT } from '../../store/usePrefsStore';
import { getLastActiveSession } from '../../lib/session';

export const AppShell: React.FC<{ children: React.ReactNode; hideFooter?: boolean }> = ({
  children,
  hideFooter = false,
}) => {
  const { t, lang, pick } = useT();
  const { theme, toggleTheme, toggleLanguage, soundEnabled, setSoundEnabled } = usePrefsStore();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);

  const inRoom = location.pathname.startsWith('/room/');
  const lastSession = !inRoom ? getLastActiveSession() : null;

  const navItems = [
    { to: '/', label: t('navHome'), icon: Home },
    { to: '/games', label: t('navGames'), icon: Gamepad2 },
    { to: '/how-to-play', label: t('navHowToPlay'), icon: BookOpen },
    { to: '/settings', label: t('navSettings'), icon: Settings },
  ];

  return (
    <div className="min-h-dvh flex flex-col">
      <header className="sticky top-0 z-40 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2.5 sm:py-3">
          <Link to="/" className="flex items-center gap-2.5 group">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-violet-400 shadow-lg shadow-black/15 group-hover:scale-105 transition-transform">
              <Sparkles className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="font-display text-xl font-bold leading-none tracking-tight">
                {t('brand')}
              </div>
              <div className="text-[11px] font-medium text-[var(--text-secondary)] hidden sm:block">
                {t('brandTag')}
              </div>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-1">
            {navItems.map((item) => {
              const active =
                item.to === '/'
                  ? location.pathname === '/'
                  : location.pathname.startsWith(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold transition-colors ${
                    active
                      ? 'bg-violet-500/15 text-violet-400'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-violet-500/10'
                  }`}
                >
                  <item.icon className="w-4 h-4" />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {lastSession && (
              <Link
                to={`/room/${lastSession.roomCode}`}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/40 px-3 py-1.5 text-xs font-bold text-emerald-300 hover:bg-emerald-500/30"
              >
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                {t('rejoinActive')} {lastSession.roomCode}
              </Link>
            )}

            <button
              onClick={toggleLanguage}
              className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2 text-xs font-bold hover:border-violet-400/60 cursor-pointer"
              title="Switch English / বাংলা"
              aria-label="Toggle language"
            >
              <Languages className="w-4 h-4 text-violet-400" />
              <span>{lang === 'en' ? 'বাংলা' : 'EN'}</span>
            </button>

            <button
              onClick={() => setSoundEnabled(!soundEnabled)}
              className="inline-flex items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2 hover:border-violet-400/60 cursor-pointer"
              aria-label={soundEnabled ? 'Mute sound' : 'Unmute sound'}
            >
              {soundEnabled ? (
                <Volume2 className="w-4 h-4 text-emerald-400" />
              ) : (
                <VolumeX className="w-4 h-4 text-[var(--text-secondary)]" />
              )}
            </button>

            <button
              onClick={toggleTheme}
              className="inline-flex items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2 hover:border-violet-400/60 cursor-pointer"
              aria-label="Toggle light or dark theme"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-violet-600" />
              )}
            </button>

            <button
              onClick={() => setMenuOpen((v) => !v)}
              className="md:hidden inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2 cursor-pointer"
              aria-label="Toggle menu"
              aria-expanded={menuOpen}
              aria-controls="mobile-navigation"
            >
              {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {menuOpen && (
          <nav id="mobile-navigation" aria-label={pick('Mobile navigation', 'মোবাইল নেভিগেশন')} className="md:hidden border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-3 space-y-1.5">
            {navItems.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMenuOpen(false)}
                className="flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold hover:bg-violet-500/15"
              >
                <item.icon className="w-4 h-4 text-violet-400" />
                {item.label}
              </Link>
            ))}
            <div className="grid grid-cols-2 gap-2 pt-2">
              <Link
                to="/create-room"
                onClick={() => setMenuOpen(false)}
                className="rounded-xl bg-violet-600 px-3 py-2.5 text-center text-sm font-bold text-white"
              >
                {t('navCreate')}
              </Link>
              <Link
                to="/join-room"
                onClick={() => setMenuOpen(false)}
                className="rounded-xl bg-rose-500 px-3 py-2.5 text-center text-sm font-bold text-white"
              >
                {t('navJoin')}
              </Link>
            </div>
          </nav>
        )}
      </header>

      <main className="flex-1">{children}</main>

      {!hideFooter && (
        <footer className="mt-16 border-t border-[var(--border-subtle)] py-8">
          <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 text-center sm:flex-row sm:text-left">
            <div>
              <div className="font-display text-lg font-bold">{t('brand')} · আড্ডাপ্লে</div>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">{t('footerNote')}</p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-4 text-xs font-semibold text-[var(--text-secondary)]">
              <Link to="/games" className="hover:text-violet-400">{t('navGames')}</Link>
              <Link to="/create-room" className="hover:text-violet-400">{t('navCreate')}</Link>
              <Link to="/join-room" className="hover:text-violet-400">{t('navJoin')}</Link>
              <Link to="/how-to-play" className="hover:text-violet-400">{t('navHowToPlay')}</Link>
              <Link to="/settings" className="hover:text-violet-400">{t('navSettings')}</Link>
            </div>
          </div>
        </footer>
      )}
    </div>
  );
};
