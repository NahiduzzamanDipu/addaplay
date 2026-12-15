import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, Play } from 'lucide-react';
import { AppShell } from '../components/layout/AppShell';
import { PartyButton } from '../components/ui/Primitives';
import { api } from '../lib/api';
import { useT } from '../store/usePrefsStore';
import type { GameCatalogItem } from '../types';

export const HowToPlayPage: React.FC = () => {
  const { t, pick } = useT();
  const navigate = useNavigate();
  const [games, setGames] = useState<GameCatalogItem[]>([]);
  const [activeId, setActiveId] = useState('guess_the_spy');

  useEffect(() => {
    api.listGames().then((res) => setGames(res.games)).catch(() => undefined);
  }, []);

  const current = games.find((g) => g.id === activeId) || games[0];

  return (
    <AppShell>
      <div className="page-editorial mx-auto max-w-4xl px-3 sm:px-4 py-5 sm:py-10 space-y-5 sm:space-y-8">
        <div className="text-center">
          <h1 className="font-display text-2xl sm:text-4xl font-bold">{t('howItWorksTitle')}</h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1.5 max-w-xl mx-auto">
            {pick(
              'Sit together in the living room, rooftop, or Eid dining table. Everyone uses their own phone—zero accounts needed.',
              'ড্রয়িং রুম, ছাদ বা ঈদের আড্ডায় সবাই একসাথে বসে নিজের ফোন দিয়ে খেলো—কোনো লগইন ছাড়াই!'
            )}
          </p>
        </div>

        <div className="grid gap-3 sm:gap-4 sm:grid-cols-3">
          {[
            { num: '01', title: t('howStep1Title'), desc: t('howStep1Desc') },
            { num: '02', title: t('howStep2Title'), desc: t('howStep2Desc') },
            { num: '03', title: t('howStep3Title'), desc: t('howStep3Desc') },
          ].map((s) => (
            <div key={s.num} className="glass-card rounded-2xl sm:rounded-3xl p-4 sm:p-5">
              <div className="font-display text-2xl sm:text-3xl font-bold text-violet-400">{s.num}</div>
              <h2 className="font-display text-base sm:text-lg font-bold mt-1.5">{s.title}</h2>
              <p className="text-[11px] sm:text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">{s.desc}</p>
            </div>
          ))}
        </div>

        <div className="glass-card rounded-2xl sm:rounded-[2rem] p-4 sm:p-8">
          <h2 className="font-display text-lg sm:text-2xl font-bold mb-3 sm:mb-4">
            {pick('Game Rules Quick Guide', 'খেলার নিয়মাবলি')}
          </h2>

          <div className="flex flex-wrap gap-1.5 sm:gap-2 mb-4 sm:mb-6">
            {games.map((g) => (
              <button
                key={g.id}
                onClick={() => setActiveId(g.id)}
                className={`rounded-full px-3 py-1.5 text-[11px] sm:text-xs font-bold cursor-pointer transition-colors ${
                  activeId === g.id
                    ? 'bg-violet-600 text-white'
                    : 'border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]'
                }`}
              >
                {pick(g.name_en, g.name_bn)}
              </button>
            ))}
          </div>

          {current && (
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2.5 mb-3 sm:mb-4">
                <div>
                  <h3 className="font-display text-lg sm:text-2xl font-bold">
                    {pick(current.name_en, current.name_bn)}
                  </h3>
                  <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                    {pick(current.tagline_en, current.tagline_bn)}
                  </p>
                </div>
                {current.playable && (
                  <PartyButton size="sm" onClick={() => navigate(`/create-room?game=${current.id}`)}>
                    <Play className="w-3.5 h-3.5 fill-current" />
                    {t('playNow')}
                  </PartyButton>
                )}
              </div>
              <ol className="space-y-2">
                {pick(current.rules_en, current.rules_bn).map((r, i) => (
                  <li key={i} className="flex items-start gap-2 text-xs sm:text-sm leading-relaxed">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>{r}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
};
