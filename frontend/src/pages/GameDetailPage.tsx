import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Clock3, Play, UsersRound } from 'lucide-react';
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
    setLoading(true); setNotFound(false);
    api.getGame(slug).then((res) => setGame(res.game)).catch(() => setNotFound(true)).finally(() => setLoading(false));
  }, [slug]);
  return <AppShell>
    <div className="detail-page">
      <Link to="/games" className="detail-back"><ArrowLeft />{t('navGames')}</Link>
      {loading ? <SkeletonCard className="h-[440px]" /> : notFound || !game ? <div className="catalog-empty"><p className="eyebrow">{pick('EMPTY SEAT', 'খেলা পাওয়া যায়নি')}</p><h1>{pick('Could not find that game.', 'খেলাটি খুঁজে পাওয়া যায়নি।')}</h1><button onClick={() => navigate('/games')}>{t('navGames')}</button></div> : <>
        <section className="detail-hero">
          <div className="detail-art"><GameArtwork gameId={game.id} className="detail-art-image" /><span className="detail-art-caption">ADdAPLAY · GAME NOTES</span></div>
          <div className="detail-copy"><p className="eyebrow"><span className="eyebrow-dot" />{pick(game.category_en, game.category_bn)}</p><h1>{pick(game.name_en, game.name_bn)}</h1><p className="detail-tagline">{pick(game.tagline_en, game.tagline_bn)}</p><p className="detail-description">{pick(game.description_en, game.description_bn)}</p>
            <div className="detail-facts"><span><UsersRound />{game.min_players}–{game.max_players} {t('playersLabel')}</span><span><Clock3 />{game.duration_minutes}</span><span className="detail-status">{game.playable ? t('playableNow') : t('comingSoon')}</span></div>
            <div className="detail-actions">{game.playable ? <><PartyButton size="md" onClick={() => navigate(`/create-room?game=${game.id}`)}><Play className="h-4 w-4 fill-current" />{t('createRoom')}</PartyButton><button className="catalog-rules" onClick={() => navigate('/join-room')}>{t('joinRoom')} <ArrowRight className="h-4 w-4" /></button></> : <button className="catalog-rules" onClick={() => navigate('/games')}>{pick('Browse the shelf', 'অন্য খেলা দেখুন')}<ArrowRight className="h-4 w-4" /></button>}</div>
          </div>
        </section>
        <section className="detail-rules"><div className="rules-title"><p className="eyebrow">{pick('THE HOUSE RULES', 'খেলার নিয়ম')}</p><h2>{pick('How to play', 'কীভাবে খেলবেন')}</h2><p>{pick('A quick read before the first round.', 'প্রথম রাউন্ডের আগে একবার দেখে নিন।')}</p></div><ol>{pick(game.rules_en, game.rules_bn).map((rule, index) => <li key={`${index}-${rule}`}><span>{String(index + 1).padStart(2, '0')}</span><p>{rule}</p></li>)}</ol></section>
      </>}
    </div>
  </AppShell>;
};
