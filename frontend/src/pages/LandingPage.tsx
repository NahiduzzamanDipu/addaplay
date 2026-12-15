import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowDownRight, ArrowRight, Clock3, Dices, DoorOpen, Heart, Smartphone, Sparkles, UsersRound } from 'lucide-react';
import { AppShell } from '../components/layout/AppShell';
import { PartyButton, SkeletonCard } from '../components/ui/Primitives';
import { GameArtwork } from '../lib/avatars';
import { api } from '../lib/api';
import { getLastActiveSession } from '../lib/session';
import { useT } from '../store/usePrefsStore';
import type { GameCatalogItem } from '../types';

export const LandingPage: React.FC = () => {
  const { t, pick } = useT();
  const navigate = useNavigate();
  const [games, setGames] = useState<GameCatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const lastSession = getLastActiveSession();

  useEffect(() => {
    api.listGames().then((res) => setGames(res.games)).catch(() => undefined).finally(() => setLoading(false));
  }, []);

  const featured = games.filter((game) => game.featured).slice(0, 4);
  const playableCount = games.filter((game) => game.playable).length;
  const pickName = (game: GameCatalogItem) => pick(game.name_en, game.name_bn);

  return (
    <AppShell>
      <div className="lounge-home">
        <section className="lounge-hero">
          <div className="lounge-hero-copy">
            <p className="eyebrow"><span className="eyebrow-dot" /> {pick('YOUR ADDA. YOUR PEOPLE.', 'আপনার আড্ডা, আপনার মানুষ')}</p>
            <h1 className="lounge-hero-title">{pick('Your people.\nYour next story.', 'আপন মানুষ।\nনতুন এক গল্প।')}</h1>
            <p className="lounge-hero-tagline">{pick('Your Adda. Your People. Endless Games.', 'আপনার আড্ডা। আপনার মানুষ। অফুরন্ত খেলা।')}</p>
            <p className="lounge-hero-intro">{pick('A little friendly rivalry goes a long way. Bring your people together for the games you grew up with and the ones you will talk about tomorrow.', 'পুরোনো খেলার টান, নতুন দিনের গল্প—আপনজনদের নিয়ে শুরু হোক আরেকটা রাউন্ড।')}</p>
            <div className="lounge-hero-actions">
              <PartyButton size="lg" variant="primary" onClick={() => navigate('/create-room')}><Dices className="h-4 w-4" /> {t('createRoom')}</PartyButton>
              <Link to="/join-room" className="lounge-text-link"><DoorOpen className="h-4 w-4" /> {t('joinRoom')} <ArrowRight className="h-3.5 w-3.5" /></Link>
            </div>
            {lastSession && <Link className="resume-session" to={`/room/${lastSession.roomCode}`}><span className="resume-pulse" /> {t('rejoinActive')} <strong>{lastSession.roomCode}</strong><ArrowRight className="h-3.5 w-3.5" /></Link>}
            <div className="lounge-proof"><span>{playableCount || '13'} {pick('games to play', 'টি খেলা')}</span><span className="proof-rule" /><span>{pick('One room. Everyone in.', 'এক রুমে সবাই')}</span></div>
          </div>
          <div className="lounge-hero-art" aria-label={pick('Ludo board and game pieces', 'লুডু বোর্ড ও গুটি')}>
            <div className="hero-art-stamp"><span>AURORA<br />PLAY</span><Dices aria-hidden="true" /></div>
            <div className="hero-art-orbit orbit-one" /><div className="hero-art-orbit orbit-two" />
            <GameArtwork gameId="ludo" className="hero-feature-art" />
            <div className="hero-art-caption"><span>01 / CLASSIC TABLE</span><span>EST. TONIGHT</span></div>
          </div>
          <a className="hero-scroll" href="#games"><span>{pick('SCROLL TO THE TABLE', 'খেলা বেছে নিন')}</span><ArrowDownRight aria-hidden="true" /></a>
        </section>

        <section className="lounge-quickbar" aria-label={pick('Ways to play', 'খেলার ধরন')}>
          <div><span className="quickbar-kicker">01</span><strong>{pick('Make a room', 'রুম খুলুন')}</strong><span>{pick('Pick a game, set the table.', 'খেলা বেছে রুম তৈরি করুন।')}</span></div>
          <div><span className="quickbar-kicker">02</span><strong>{pick('Invite your people', 'বন্ধুদের ডাকুন')}</strong><span>{pick('Share a code. They are in.', 'কোড দিলেই সবাই যোগ দেবে।')}</span></div>
          <div><span className="quickbar-kicker">03</span><strong>{pick('Let the adda begin', 'আড্ডা শুরু')}</strong><span>{pick('Play together, wherever you are.', 'যেখানেই থাকুন, একসাথে খেলুন।')}</span></div>
        </section>

        <section id="games" className="home-games-section">
          <div className="section-heading-row">
            <div><p className="eyebrow">{pick('PICK YOUR TABLE', 'খেলার আসর')}</p><h2>{t('featuredTitle')}</h2><p className="section-deck">{pick('The familiar favourites and the games that make a night.', 'চেনা পছন্দ আর রাত জমিয়ে দেওয়া নতুন খেলা।')}</p></div>
            <Link to="/games" className="section-link">{t('navGames')} <ArrowRight className="h-4 w-4" /></Link>
          </div>
          {loading ? <div className="home-game-grid">{[1,2,3,4].map((n) => <SkeletonCard key={n} className="h-72" />)}</div> : featured.length ? (
            <div className="home-game-grid">
              {featured.map((game, index) => <article className={`home-game-card home-game-card-${index + 1}`} key={game.id}>
                <Link to={game.playable ? `/create-room?game=${game.id}` : `/games/${game.slug}`} className="home-game-image-link" aria-label={`${t('playNow')}: ${pickName(game)}`}>
                  <GameArtwork gameId={game.id} className="home-game-image" />
                  <span className="home-game-index">0{index + 1}</span>
                  <span className="home-game-play"><ArrowRight className="h-5 w-5" /></span>
                </Link>
                <div className="home-game-info"><div><p className="home-game-category">{pick(game.category_en, game.category_bn)}</p><h3>{pickName(game)}</h3></div>
                  <div className="home-game-meta"><span><UsersRound className="h-3.5 w-3.5" />{game.min_players}–{game.max_players}</span><span><Clock3 className="h-3.5 w-3.5" />{game.duration_minutes}</span></div>
                  <p className="home-game-description">{pick(game.tagline_en, game.tagline_bn)}</p>
                </div>
              </article>)}
            </div>
          ) : <div className="home-game-grid">{games.slice(0, 4).map((game, index) => <article className={`home-game-card home-game-card-${index + 1}`} key={game.id}><Link to={`/games/${game.slug}`} className="home-game-image-link"><GameArtwork gameId={game.id} className="home-game-image" /><span className="home-game-play"><ArrowRight className="h-5 w-5" /></span></Link><div className="home-game-info"><p className="home-game-category">{pick(game.category_en, game.category_bn)}</p><h3>{pickName(game)}</h3><p className="home-game-description">{pick(game.tagline_en, game.tagline_bn)}</p></div></article>)}</div>}
          <div className="more-games-note"><span>{pick('13 ways to keep the table lively', 'আড্ডা জমাতে ১৩ রকম খেলা')}</span><Link to="/games">{pick('Browse every game', 'সব খেলা দেখুন')} <ArrowRight className="h-3.5 w-3.5" /></Link></div>
        </section>

        <section className="home-benefits" aria-labelledby="benefits-title">
          <div className="home-benefits-heading">
            <p className="eyebrow">{pick('WHY ADDAPLAY', 'কেন আড্ডাপ্লে')}</p>
            <h2 id="benefits-title">{pick('The best game night is the one you share.', 'যে খেলায় সবাই আছে, সেই আড্ডাই সেরা।')}</h2>
            <p>{pick('No setup fuss. Just familiar games, your people, and a room that is ready when you are.', 'ঝামেলাহীন শুরু—চেনা খেলা, আপন মানুষ আর তৈরি একটা রুম।')}</p>
          </div>
          <div className="home-benefits-grid">
            <article><span className="benefit-icon benefit-violet"><UsersRound aria-hidden="true" /></span><div><h3>{pick('Better together', 'একসাথেই জমে')}</h3><p>{pick('Invite friends and family into one shared room.', 'বন্ধু আর পরিবারকে এক রুমে একসাথে আনুন।')}</p></div></article>
            <article><span className="benefit-icon benefit-blue"><Smartphone aria-hidden="true" /></span><div><h3>{pick('Easy on every phone', 'সবার ফোনেই সহজ')}</h3><p>{pick('Everyone joins from their own browser, no account needed.', 'নিজের ব্রাউজার থেকেই যোগ দিন—অ্যাকাউন্ট লাগবে না।')}</p></div></article>
            <article><span className="benefit-icon benefit-mint"><Sparkles aria-hidden="true" /></span><div><h3>{pick('A game for the moment', 'মুহূর্ত বুঝে খেলা')}</h3><p>{pick('Choose a quick laugh, a classic board, or a little rivalry.', 'হাসির খেলা, চেনা বোর্ড, কিংবা হালকা প্রতিযোগিতা বেছে নিন।')}</p></div></article>
            <article><span className="benefit-icon benefit-coral"><Heart aria-hidden="true" /></span><div><h3>{pick('Made for your people', 'আপনজনদের জন্য')}</h3><p>{pick('Built around the adda, not the account or the download.', 'অ্যাকাউন্ট বা ডাউনলোড নয়—আড্ডাটাই এখানে আসল।')}</p></div></article>
          </div>
        </section>

        <section className="home-invite-band"><div className="invite-mark"><UsersRound aria-hidden="true" /></div><div><p className="eyebrow">{pick('MADE FOR YOUR PEOPLE', 'আপনজনদের জন্য')}</p><h2>{pick('The room is better when everyone’s here.', 'সবাই এলে আড্ডাটাই জমে।')}</h2></div><Link to="/create-room" className="invite-action">{t('createRoom')} <ArrowRight className="h-4 w-4" /></Link></section>
      </div>
    </AppShell>
  );
};
