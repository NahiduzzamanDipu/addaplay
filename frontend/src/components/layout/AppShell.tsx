import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  BookOpen,
  Code2,
  Dices,
  ExternalLink,
  Gamepad2,
  Home,
  Languages,
  Menu,
  Moon,
  Plus,
  QrCode,
  Settings,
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
  const isActive = (to: string) =>
    to === '/' ? location.pathname === '/' : location.pathname.startsWith(to);

  const DEVELOPER_NAME = 'MD Nahiduzzaman Dipu';
  const DEVELOPER_URL = 'https://mdnahiduzzaman-dipu.pages.dev/';

  return (
    <div className="min-h-dvh flex flex-col">
      <header className="shell-header sticky top-0 z-40 border-b backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1320px] items-center justify-between gap-2 sm:gap-3 px-4 sm:px-7 py-3 sm:py-4">
          <Link to="/" className="flex items-center gap-2 sm:gap-2.5 group min-w-0">
            <div className="brand-mark flex h-10 w-10 shrink-0 items-center justify-center rounded-full group-hover:rotate-6 transition-transform">
              <Dices className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="font-display text-lg sm:text-xl font-extrabold leading-none tracking-tight truncate">
                {t('brand')}
              </div>
              <div className="text-[10px] sm:text-[11px] font-medium text-[var(--text-secondary)] hidden sm:block tracking-wide">
                {t('brandTag')}
              </div>
            </div>
          </Link>

          <nav className="hidden lg:flex items-center gap-1">
            {navItems.map((item) => {
              const active = isActive(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`desktop-nav-link flex items-center gap-2 rounded-full px-4 py-2 text-[13px] font-semibold transition-colors ${active ? 'is-active' : ''}`}
                >
                  <item.icon className="w-4 h-4" />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="hidden lg:flex items-center gap-2">
            <Link to="/join-room" className="header-join-link">{t('navJoin')}</Link>
            <Link to="/create-room" className="header-create-link"><Plus className="h-3.5 w-3.5" />{t('navCreate')}</Link>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {lastSession && (
              <Link
                to={`/room/${lastSession.roomCode}`}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-bold text-[var(--accent-success)] hover:bg-[var(--bg-surface-2)]"
              >
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                {t('rejoinActive')} {lastSession.roomCode}
              </Link>
            )}

            <button
              onClick={toggleLanguage}
                className="utility-button inline-flex items-center gap-1 rounded-full px-2.5 sm:px-3 py-1.5 sm:py-2 text-[11px] sm:text-xs font-bold cursor-pointer"
              title="Switch English / বাংলা"
              aria-label="Toggle language"
            >
              <Languages className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-violet-400" />
              <span>{lang === 'en' ? 'বাংলা' : 'EN'}</span>
            </button>

            <button
              onClick={() => setSoundEnabled(!soundEnabled)}
              className="utility-button inline-flex min-h-9 min-w-9 sm:min-h-10 sm:min-w-10 items-center justify-center rounded-xl p-1.5 sm:p-2 hover:border-violet-400/60 cursor-pointer"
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
              className="utility-button inline-flex min-h-9 min-w-9 sm:min-h-10 sm:min-w-10 items-center justify-center rounded-xl p-1.5 sm:p-2 hover:border-violet-400/60 cursor-pointer"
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
              className="utility-button lg:hidden inline-flex min-h-9 min-w-9 items-center justify-center rounded-xl p-1.5 cursor-pointer"
              aria-label="Toggle menu"
              aria-expanded={menuOpen}
              aria-controls="mobile-navigation"
            >
              {menuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {menuOpen && (
          <nav id="mobile-navigation" aria-label={pick('Mobile navigation', 'মোবাইল নেভিগেশন')} className="lg:hidden border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-3 space-y-1.5">
            {navItems.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMenuOpen(false)}
                className={`flex min-h-11 items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold hover:bg-[var(--bg-surface-2)] ${isActive(item.to) ? 'text-[var(--accent-primary)]' : ''}`}
              >
                <item.icon className="w-4 h-4 text-violet-400" />
                {item.label}
              </Link>
            ))}
            <div className="grid grid-cols-2 gap-2 pt-2">
              <Link
                to="/create-room"
                onClick={() => setMenuOpen(false)}
                className="party-button-primary rounded-xl px-3 py-3 text-center text-sm font-bold"
              >
                {t('navCreate')}
              </Link>
              <Link
                to="/join-room"
                onClick={() => setMenuOpen(false)}
                className="party-button-coral rounded-xl px-3 py-3 text-center text-sm font-bold"
              >
                {t('navJoin')}
              </Link>
            </div>
          </nav>
        )}
      </header>

      <main className={`flex-1 ${!inRoom ? 'pb-24 md:pb-0' : ''}`}>{children}</main>

      {!inRoom && (
        <nav className="mobile-dock md:hidden" aria-label={pick('Quick navigation', 'দ্রুত নেভিগেশন')}>
          <div className="mobile-dock-grid">
            {[
              { to: '/', label: t('navHome'), icon: Home },
              { to: '/games', label: t('navGames'), icon: Gamepad2 },
              { to: '/create-room', label: t('navCreate'), icon: Plus, create: true },
              { to: '/join-room', label: t('navJoin'), icon: QrCode },
            ].map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className={`mobile-dock-item ${isActive(item.to) ? 'is-active' : ''} ${item.create ? 'is-create' : ''}`}
                aria-current={isActive(item.to) ? 'page' : undefined}
              >
                <item.icon className="h-[17px] w-[17px]" aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            ))}
          </div>
          <div className="mobile-dock-dev">
            <span>{t('developerRole')}:</span>
            <a href={DEVELOPER_URL} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5">
              {DEVELOPER_NAME}
              <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
            </a>
          </div>
        </nav>
      )}

      {!hideFooter && (
        <footer className="lounge-footer mt-12 sm:mt-20 border-t border-[var(--border-subtle)] pt-9 pb-28 md:pb-10">
          <div className="mx-auto grid max-w-[1320px] gap-8 px-4 sm:px-7 md:grid-cols-[1fr_auto] md:items-end">
            <div>
              <div className="font-display text-xl sm:text-2xl font-extrabold">{t('brand')} <span className="text-[var(--accent-primary)]">·</span> আড্ডাপ্লে</div>
              <p className="mt-2 max-w-sm text-xs sm:text-sm text-[var(--text-secondary)]">{t('footerNote')}</p>
            </div>
            <div className="flex flex-col items-center sm:items-end gap-2.5">
              <div className="flex flex-wrap items-center justify-start md:justify-end gap-x-5 gap-y-2 text-xs font-semibold text-[var(--text-secondary)]">
                <Link to="/games" className="hover:text-[var(--accent-primary)]">{t('navGames')}</Link>
                <Link to="/create-room" className="hover:text-[var(--accent-primary)]">{t('navCreate')}</Link>
                <Link to="/join-room" className="hover:text-[var(--accent-primary)]">{t('navJoin')}</Link>
                <Link to="/how-to-play" className="hover:text-[var(--accent-primary)]">{t('navHowToPlay')}</Link>
                <Link to="/settings" className="hover:text-[var(--accent-primary)]">{t('navSettings')}</Link>
              </div>
              <a
                href={DEVELOPER_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1 text-[11px] font-semibold text-[var(--text-secondary)] hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)] transition-colors"
              >
                <Code2 className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                <span>{t('developerRole')}:</span>
                <span className="font-bold text-[var(--accent-primary)]">{DEVELOPER_NAME}</span>
                <ExternalLink className="w-3 h-3 opacity-80" />
              </a>
            </div>
          </div>
        </footer>
      )}
    </div>
  );
};
