import React, { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Check, Copy, Crown, Play, Share2, Sliders, Users } from 'lucide-react';
import { RoomLayout } from '../components/room/RoomLayout';
import { PartyButton } from '../components/ui/Primitives';
import { GameArtwork, PlayerAvatar } from '../lib/avatars';
import { api } from '../lib/api';
import { soundEngine } from '../lib/sound';
import { useT } from '../store/usePrefsStore';
import { useRoomStore } from '../store/useRoomStore';
import type { ContentPack, GameCatalogItem } from '../types';
import '../components/games/guess-the-spy/GuessTheSpyLobby.css';

const LobbyInner: React.FC = () => {
  const { t, pick } = useT();
  const { room, players, you, send, sendReaction } = useRoomStore();

  const [playableGames, setPlayableGames] = useState<GameCatalogItem[]>([]);
  const [packs, setPacks] = useState<ContentPack[]>([]);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    api.listGames().then((res) => setPlayableGames(res.games.filter((g) => g.playable))).catch(() => undefined);
    api.listPacks().then((res) => setPacks(res.packs)).catch(() => undefined);
  }, []);

  if (!room || !you) return null;

  const activeGame = playableGames.find((g) => g.id === room.selected_game);
  const settings = room.game_settings || {};
  const baseMinPlayers = activeGame?.min_players || 3;
  const spyCountSetting = Number(settings.spy_count || 1);
  const killerCountSetting = Number(settings.killer_count || 1);
  const minPlayers =
    room.selected_game === 'guess_the_spy'
      ? Math.max(baseMinPlayers, spyCountSetting * 2 + 1)
      : room.selected_game === 'killer_killer'
      ? Math.max(baseMinPlayers, killerCountSetting * 2 + 2)
      : baseMinPlayers;
  const ludoSeatColors = players.length > 4
    ? ['red', 'orange', 'yellow', 'green', 'blue', 'purple']
    : players.length === 2
      ? ['red', 'yellow']
      : players.length === 3
        ? ['red', 'green', 'yellow']
        : players.length === 4 && settings.game_mode === 'team'
          ? ['red', 'red', 'blue', 'blue']
          : ['red', 'green', 'yellow', 'blue'];
  const ludoHouseStyle: Record<string, { en: string; bn: string; color: string }> = {
    red: { en: 'Red', bn: 'লাল', color: '#E4474F' },
    green: { en: 'Green', bn: 'সবুজ', color: '#168E69' },
    yellow: { en: 'Yellow', bn: 'হলুদ', color: '#E6AD2F' },
    blue: { en: 'Blue', bn: 'নীল', color: '#3978D4' },
    orange: { en: 'Orange', bn: 'কমলা', color: '#E77736' },
    purple: { en: 'Purple', bn: 'বেগুনি', color: '#8658C9' },
  };
  const canStart = players.length >= minPlayers;
  const joinUrl = `${window.location.origin}/join-room?code=${room.code}`;

  const packTypeForGame =
    room.selected_game === 'guess_the_spy'
      ? 'word_pairs'
      : room.selected_game === 'truth_or_dare' || room.selected_game === 'most_likely_to'
      ? room.selected_game
      : null;
  const matchingPacks = packTypeForGame ? packs.filter((p) => p.game_type === packTypeForGame) : [];
  const selectedSpyPack = String(settings.pack_id || 'random');
  const spyWordPairs = matchingPacks
    .filter((pack) => selectedSpyPack === 'random' || pack.id === selectedSpyPack || pack.slug === selectedSpyPack)
    .flatMap((pack) => pack.word_pairs || []);
  const categoryKey = (label: string) => label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const spyCategoryOptions = Array.from(
    new Map(spyWordPairs.map((pair) => [categoryKey(pair.category_en), { id: categoryKey(pair.category_en), en: pair.category_en, bn: pair.category_bn }])).values(),
  ).sort((a, b) => a.en.localeCompare(b.en));
  const selectedSpyCategory = String(settings.category_id || 'all');
  const selectedDifficulty = String(settings.difficulty || 'mixed');
  const availableSpyPairs = spyWordPairs.filter((pair) =>
    (selectedSpyCategory === 'all' || categoryKey(pair.category_en) === selectedSpyCategory)
    && (selectedDifficulty === 'mixed' || pair.difficulty === selectedDifficulty),
  ).length;
  const spyContentReady = room.selected_game !== 'guess_the_spy' || packs.length === 0 || availableSpyPairs > 0;
  const canStartGame = canStart && spyContentReady;

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(room.code);
      setCopied(true);
      soundEngine.pop();
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore
    }
  };

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Join AddaPlay Room ${room.code}`,
          text: `Join my AddaPlay party room! Code: ${room.code}`,
          url: joinUrl,
        });
        return;
      } catch {
        // Ignore
      }
    }
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore
    }
  };

  const updateSetting = (key: string, value: unknown) => {
    send('host_update_settings', { settings: { [key]: value } });
  };

  return (
    <div className="grid gap-4 sm:gap-6 lg:grid-cols-12">
      {/* LEFT: Room Code + QR + Live Player Roster */}
      <div className="lg:col-span-5 space-y-4">
        <div className="glass-card rounded-2xl sm:rounded-[2rem] p-3.5 sm:p-5 text-center space-y-3">
          <div className="flex items-center justify-between text-[11px] sm:text-xs font-bold uppercase tracking-widest text-violet-400">
            <span>{t('lobbyTitle')}</span>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-emerald-300">
              <Users className="w-3.5 h-3.5" />
              {players.length}/{room.max_players}
            </span>
          </div>

          <div className="font-display text-3xl sm:text-5xl font-bold tracking-[0.2em]">
            {room.code}
          </div>

          <div className="mx-auto inline-flex rounded-2xl sm:rounded-3xl bg-white p-2.5 sm:p-3.5 shadow-xl">
            <QRCodeSVG value={joinUrl} size={126} level="M" />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <PartyButton size="sm" variant="secondary" onClick={handleCopyCode}>
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? t('copied') : t('copyCode')}
            </PartyButton>
            <PartyButton size="sm" variant="primary" onClick={handleShare}>
              <Share2 className="w-3.5 h-3.5" />
              {t('shareInvite')}
            </PartyButton>
          </div>
        </div>

        {/* Player Roster */}
        <div className="glass-card rounded-2xl sm:rounded-[2rem] p-3.5 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base sm:text-lg font-bold">
              {pick('Players in Room', 'রুমে যারা আছে')} ({players.length})
            </h2>
            <div className="flex gap-1">
              {['🔥', '😂', '👑', '🎉'].map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => sendReaction(em)}
                  className="rounded-lg bg-white/5 px-1.5 py-0.5 text-sm sm:text-base hover:scale-110 transition-transform cursor-pointer"
                >
                  {em}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5 sm:space-y-2 max-h-[420px] overflow-y-auto pr-1">
            {players.map((p, seatIndex) => (
              <div
                key={p.id}
                className={`flex items-center justify-between gap-2.5 rounded-xl sm:rounded-2xl border px-3 py-2 transition-all ${
                  p.id === you.id
                    ? 'border-violet-400/60 bg-violet-600/15'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="relative">
                    <PlayerAvatar avatarId={p.avatar_id} size="sm" highlight={p.is_host} />
                    <span
                      className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white ${
                        p.connection_status === 'connected'
                          ? 'bg-emerald-400'
                          : p.connection_status === 'reconnecting'
                          ? 'bg-amber-400 animate-pulse'
                          : 'bg-slate-500'
                      }`}
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1">
                      <span className="font-bold text-xs sm:text-sm truncate">{p.nickname}</span>
                      {p.id === you.id && (
                        <span className="rounded-md bg-violet-500/25 px-1.5 py-0.5 text-[9px] font-extrabold text-violet-300">
                          {t('youBadge')}
                        </span>
                      )}
                      {p.is_host && (
                        <span className="inline-flex items-center gap-0.5 rounded-md bg-amber-500/25 px-1.5 py-0.5 text-[9px] font-extrabold text-amber-300">
                          <Crown className="w-2.5 h-2.5" />
                          {t('hostBadge')}
                        </span>
                      )}
                    </div>
                    {room.selected_game === 'ludo' && ludoHouseStyle[ludoSeatColors[seatIndex]] && (
                      <div className="mt-0.5 flex items-center gap-1 text-[9px] font-bold text-[var(--text-secondary)]">
                        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: ludoHouseStyle[ludoSeatColors[seatIndex]].color }} />
                        {pick(`${ludoHouseStyle[ludoSeatColors[seatIndex]].en} house`, `${ludoHouseStyle[ludoSeatColors[seatIndex]].bn} ঘর`)}
                      </div>
                    )}
                    {p.score > 0 && (
                      <div className="text-[10px] font-semibold text-amber-400">
                        {p.score} pts
                      </div>
                    )}
                  </div>
                </div>

                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                    p.ready
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-white/10 text-[var(--text-secondary)]'
                  }`}
                >
                  {p.ready ? pick('Ready ✓', 'প্রস্তুত ✓') : pick('Waiting', 'অপেক্ষায়')}
                </span>
              </div>
            ))}
          </div>

          {!you.is_host && (
            <PartyButton
              size="md"
              variant={you.ready ? 'emerald' : 'coral'}
              className="w-full mt-2"
              onClick={() => send('toggle_ready', { ready: !you.ready })}
            >
              {you.ready ? t('unreadyBtn') : t('readyBtn')}
            </PartyButton>
          )}
        </div>
      </div>

      {/* RIGHT: Game Picker (All 10 Playable!) + Dynamic Game Settings + Start CTA */}
      <div className="lg:col-span-7 space-y-4">
        <div className="glass-card rounded-2xl sm:rounded-[2rem] p-3.5 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg sm:text-2xl font-bold">
              {t('selectGame')} <span className="text-xs font-semibold text-amber-400">({playableGames.length})</span>
            </h2>
            {!you.is_host && (
              <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                {pick('Host chooses', 'হোস্ট বেছে নেবেন')}
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
            {playableGames.map((g) => {
              const selected = room.selected_game === g.id;
              return (
                <button
                  key={g.id}
                  type="button"
                  disabled={!you.is_host}
                  onClick={() => send('host_select_game', { game_id: g.id })}
                  className={`rounded-2xl border-2 p-2 sm:p-2.5 text-left transition-all ${
                    selected
                      ? 'border-amber-400 bg-amber-500/10 shadow-md shadow-amber-500/10'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-violet-400/50'
                  } ${you.is_host ? 'cursor-pointer' : 'cursor-default'}`}
                >
                  <GameArtwork gameId={g.id} className="w-full h-14 sm:h-20 mb-1.5 sm:mb-2" />
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-display font-bold text-xs sm:text-sm truncate">
                      {pick(g.name_en, g.name_bn)}
                    </span>
                    <span className="text-[10px] font-bold text-violet-400 shrink-0">
                      {g.min_players}–{g.max_players}p
                    </span>
                  </div>
                  <p className="text-[10px] sm:text-xs text-[var(--text-secondary)] line-clamp-1 sm:line-clamp-2 mt-0.5">
                    {pick(g.tagline_en, g.tagline_bn)}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Dynamic Game Settings Panel */}
        <div className={`${room.selected_game === 'guess_the_spy' ? 'spy-lobby-settings' : ''} glass-card rounded-2xl sm:rounded-[2rem] p-3.5 sm:p-5 space-y-3.5`}>
          <div className="flex items-center gap-2 font-display text-base sm:text-xl font-bold">
            <Sliders className="w-4 h-4 sm:w-5 sm:h-5 text-violet-400" />
            {t('gameSettings')}
          </div>

          <div className="grid gap-3 grid-cols-2">
            {/* Pack selector (for pack-backed games only) */}
            {packTypeForGame && (
              <div className={room.selected_game === 'truth_or_dare' ? 'col-span-2 sm:col-span-1' : 'col-span-2'}>
                <label className="block text-[11px] sm:text-xs font-bold mb-1 text-[var(--text-secondary)]">
                  {pick('Word / Question Pack', 'শব্দ / প্রশ্ন প্যাক')}
                </label>
                <select
                  disabled={!you.is_host}
                  value={String(settings.pack_id || 'random')}
                  onChange={(e) => send('host_update_settings', { settings: { pack_id: e.target.value, category_id: 'all' } })}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs sm:text-sm font-semibold disabled:opacity-70"
                >
                  <option value="random">{pick('Random Mix (All BD Packs)', 'সব প্যাকের মিক্স')}</option>
                  {matchingPacks.map((pk) => (
                    <option key={pk.id} value={pk.id}>
                      {pick(pk.title_en, pk.title_bn)} ({pk.item_count})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {room.selected_game === 'guess_the_spy' && (
              <>
                <div className="col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] sm:text-xs font-bold mb-1 text-[var(--text-secondary)]">
                      {pick('Word category', 'শব্দের ক্যাটাগরি')}
                    </label>
                    <select
                      disabled={!you.is_host || spyCategoryOptions.length === 0}
                      value={selectedSpyCategory}
                      onChange={(e) => updateSetting('category_id', e.target.value)}
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs sm:text-sm font-semibold disabled:opacity-70"
                    >
                      <option value="all">{pick('All categories', 'সব ক্যাটাগরি')}</option>
                      {spyCategoryOptions.map((category) => (
                        <option key={category.id} value={category.id}>{pick(category.en, category.bn)}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] sm:text-xs font-bold mb-1 text-[var(--text-secondary)]">
                      {pick('Turn order', 'পালার ক্রম')}
                    </label>
                    <select
                      disabled={!you.is_host}
                      value={String(settings.turn_order_mode || 'random')}
                      onChange={(e) => updateSetting('turn_order_mode', e.target.value)}
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs sm:text-sm font-semibold disabled:opacity-70"
                    >
                      <option value="random">{pick('Shuffle each round', 'প্রতি রাউন্ডে এলোমেলো')}</option>
                      <option value="join_order">{pick('Room join order', 'রুমে যোগ দেওয়ার ক্রম')}</option>
                    </select>
                  </div>
                </div>

                <div className="col-span-2">
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-[11px] sm:text-xs font-bold text-[var(--text-secondary)]">
                      🕵️ {pick('Number of Spies', 'স্পাই সংখ্যা')}
                    </label>
                    <span className="text-[11px] font-bold text-amber-400">
                      {spyCountSetting} {pick(spyCountSetting === 1 ? 'Spy' : 'Spies', 'জন স্পাই')}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {([1, 2, 3] as const).map((cnt) => {
                      const active = spyCountSetting === cnt;
                      const minRec = cnt * 2 + 1;
                      return (
                        <button
                          key={cnt}
                          type="button"
                          disabled={!you.is_host}
                          onClick={() => updateSetting('spy_count', cnt)}
                          className={`rounded-xl border px-2.5 py-2 text-center transition-all ${
                            active
                              ? 'border-amber-400 bg-amber-500/15 text-[var(--text-primary)] shadow-sm'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-amber-400/50'
                          } ${you.is_host ? 'cursor-pointer' : 'cursor-default opacity-80'}`}
                        >
                          <div className="font-display text-sm sm:text-base font-bold">
                            {cnt} {pick(cnt === 1 ? 'Spy' : 'Spies', 'জন')}
                          </div>
                          <div className="text-[10px] font-semibold text-[var(--text-secondary)]">
                            {minRec}+ {t('playersLabel')}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  {players.length < minPlayers && (
                    <p className="mt-1.5 text-[11px] font-semibold text-amber-300">
                      {pick(
                        `${spyCountSetting} ${spyCountSetting === 1 ? 'spy requires' : 'spies require'} at least ${minPlayers} players (${players.length}/${minPlayers} joined).`,
                        `${spyCountSetting} জন স্পাই নিয়ে খেলতে কমপক্ষে ${minPlayers} জন খেলোয়াড় লাগবে (${players.length}/${minPlayers} জন আছে)।`
                      )}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-[11px] sm:text-xs font-bold mb-1 text-[var(--text-secondary)]">
                    {pick('Word Difficulty', 'শব্দের কঠিনতা')}
                  </label>
                  <select
                    disabled={!you.is_host}
                    value={String(settings.difficulty || 'mixed')}
                    onChange={(e) => updateSetting('difficulty', e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs sm:text-sm font-semibold disabled:opacity-70"
                  >
                    <option value="mixed">{pick('Mixed', 'মিশ্র')}</option>
                    <option value="easy">{pick('Easy', 'সহজ')}</option>
                    <option value="medium">{pick('Medium', 'মাঝারি')}</option>
                    <option value="hard">{pick('Hard', 'কঠিন')}</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] sm:text-xs font-bold mb-1 text-[var(--text-secondary)]">
                    {pick('Hint Turn Timer', 'হিন্ট টাইমার')}
                  </label>
                  <select
                    disabled={!you.is_host}
                    value={Number(settings.turn_timer_seconds ?? 30)}
                    onChange={(e) => updateSetting('turn_timer_seconds', Number(e.target.value))}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs sm:text-sm font-semibold disabled:opacity-70"
                  >
                    <option value={0}>{pick('No Timer', 'টাইমার নেই')}</option>
                    <option value={15}>15s</option>
                    <option value={30}>30s</option>
                    <option value={45}>45s</option>
                    <option value={60}>60s</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] sm:text-xs font-bold mb-1 text-[var(--text-secondary)]">
                    {pick('Discussion Timer', 'আলোচনার টাইমার')}
                  </label>
                  <select
                    disabled={!you.is_host}
                    value={Number(settings.discussion_seconds ?? 60)}
                    onChange={(e) => updateSetting('discussion_seconds', Number(e.target.value))}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs sm:text-sm font-semibold disabled:opacity-70"
                  >
                    {[30, 45, 60, 90, 120, 180].map((seconds) => <option key={seconds} value={seconds}>{seconds}s</option>)}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] sm:text-xs font-bold mb-1 text-[var(--text-secondary)]">
                    {pick('Voting Timer', 'ভোটের টাইমার')}
                  </label>
                  <select
                    disabled={!you.is_host}
                    value={Number(settings.voting_seconds ?? 45)}
                    onChange={(e) => updateSetting('voting_seconds', Number(e.target.value))}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs sm:text-sm font-semibold disabled:opacity-70"
                  >
                    {[15, 30, 45, 60, 90, 120, 180].map((seconds) => <option key={seconds} value={seconds}>{seconds}s</option>)}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] sm:text-xs font-bold mb-1 text-[var(--text-secondary)]">
                    {pick('Voting rounds', 'ভোটের রাউন্ড')}
                  </label>
                  <select
                    disabled={!you.is_host}
                    value={Number(settings.max_voting_rounds ?? 8)}
                    onChange={(e) => updateSetting('max_voting_rounds', Number(e.target.value))}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs sm:text-sm font-semibold disabled:opacity-70"
                  >
                    {[3, 5, 8, 12, 20].map((rounds) => <option key={rounds} value={rounds}>{rounds}</option>)}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] sm:text-xs font-bold mb-1 text-[var(--text-secondary)]">
                    {pick('Tie-break revotes', 'টাই-ব্রেক ভোট')}
                  </label>
                  <select
                    disabled={!you.is_host}
                    value={Number(settings.max_tie_break_revotes ?? 1)}
                    onChange={(e) => updateSetting('max_tie_break_revotes', Number(e.target.value))}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs sm:text-sm font-semibold disabled:opacity-70"
                  >
                    {[0, 1, 2, 3].map((rounds) => <option key={rounds} value={rounds}>{rounds}</option>)}
                  </select>
                </div>

                <div className="col-span-2">
                  <label className="block text-[11px] sm:text-xs font-bold mb-1 text-[var(--text-secondary)]">
                    {pick('Persistent tie rule', 'সমান ভোট হলে')}
                  </label>
                  <select
                    disabled={!you.is_host}
                    value={String(settings.tie_break_rule || 'revote_then_host')}
                    onChange={(e) => updateSetting('tie_break_rule', e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs sm:text-sm font-semibold disabled:opacity-70"
                  >
                    <option value="revote_then_host">{pick('Host chooses or spares the tied players', 'হোস্ট টাই হওয়া খেলোয়াড় বাছবেন বা কাউকে বাদ দেবেন না')}</option>
                    <option value="revote_then_no_elimination">{pick('No elimination; begin next round', 'কাউকে বাদ নয়; পরের রাউন্ড')}</option>
                  </select>
                </div>

                <div className="col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {([
                    ['allow_elimination', 'Eliminate the top-voted player', 'সর্বোচ্চ ভোট পাওয়া খেলোয়াড় বাদ দিন', true],
                    ['allow_vote_change', 'Allow changing a vote before close', 'ভোট বন্ধ হওয়ার আগে ভোট বদলানো যাবে', false],
                    ['allow_host_skip_turn', 'Let host skip unfinished turns', 'হোস্ট অসমাপ্ত পালা স্কিপ করতে পারবেন', true],
                    ['allow_spy_last_guess', 'Give caught Spies one final guess', 'ধরা পড়া স্পাইকে শেষ অনুমানের সুযোগ দিন', true],
                  ] as const).map(([key, labelEn, labelBn, defaultValue]) => (
                    <label key={key} className="flex min-h-11 items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-[11px] sm:text-xs font-semibold">
                      <span>{pick(labelEn, labelBn)}</span>
                      <input
                        type="checkbox"
                        disabled={!you.is_host}
                        checked={settings[key] === undefined ? defaultValue : settings[key] === true}
                        onChange={(e) => updateSetting(key, e.target.checked)}
                        className="h-4 w-4 shrink-0 accent-violet-500"
                      />
                    </label>
                  ))}
                </div>

                {packs.length > 0 && availableSpyPairs === 0 && (
                  <p role="status" className="col-span-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
                    {pick('No words match this category and difficulty. Choose another category or difficulty.', 'এই ক্যাটাগরি ও কঠিনতায় শব্দ নেই। অন্য ক্যাটাগরি বা কঠিনতা বেছে নিন।')}
                  </p>
                )}

              </>
            )}

            {room.selected_game === 'ludo' && (
              <>
                <div>
                  <label className="block text-[11px] sm:text-xs font-bold mb-1 text-[var(--text-secondary)]">
                    {pick('Player mode', 'খেলার ধরন')}
                  </label>
                  <select
                    disabled={!you.is_host}
                    value={String(settings.game_mode || 'classic')}
                    onChange={(e) => updateSetting('game_mode', e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs sm:text-sm font-semibold disabled:opacity-70"
                  >
                    <option value="classic">{pick('Classic · 2–4 players', 'ক্লাসিক · ২–৪ জন')}</option>
                    <option value="team" disabled={players.length !== 4}>{pick('Two teams · 2 players each', 'দুই দল · প্রতি দলে ২ জন')}</option>
                    <option value="six-player" disabled={players.length < 5 || players.length > 6}>{pick('Extended six-house · 5–6 players', 'বর্ধিত ছয় ঘর · ৫–৬ জন')}</option>
                  </select>
                  {players.length > 4
                    ? <p className="mt-1 text-[10px] text-[var(--text-secondary)]">{pick('The six-house hex board is active for 5–6 players.', '৫–৬ জনের জন্য ছয় ঘরের ষড়ভুজ বোর্ড চালু।')}</p>
                    : players.length !== 4 && <p className="mt-1 text-[10px] text-[var(--text-secondary)]">{pick('Team mode unlocks with exactly 4 players. The six-house board unlocks at 5.', 'ঠিক ৪ জন হলে টিম মোড, আর ৫ জন হলে ছয় ঘরের বোর্ড চালু হবে।')}</p>}
                </div>
                <div>
                  <label className="block text-[11px] sm:text-xs font-bold mb-1 text-[var(--text-secondary)]">
                    {pick('Tokens to Win', 'জিততে প্রয়োজনীয় গুটি')}
                  </label>
                  <select
                    disabled={!you.is_host}
                    value={Number(settings.tokens_to_win || 4)}
                    onChange={(e) => updateSetting('tokens_to_win', Number(e.target.value))}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs sm:text-sm font-semibold disabled:opacity-70"
                  >
                    <option value={4}>{pick('All 4 tokens · Classic', '৪টি গুটি · ক্লাসিক')}</option>
                    <option value={2}>{pick('2 tokens · Quick game', '২টি গুটি · দ্রুত খেলা')}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] sm:text-xs font-bold mb-1 text-[var(--text-secondary)]">
                    {pick('Turn Timer', 'টার্ন টাইমার')}
                  </label>
                  <select
                    disabled={!you.is_host}
                    value={Number(settings.turn_seconds ?? 30)}
                    onChange={(e) => updateSetting('turn_seconds', Number(e.target.value))}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs sm:text-sm font-semibold disabled:opacity-70"
                  >
                    <option value={0}>{pick('No timer', 'টাইমার নেই')}</option>
                    {[15, 25, 30, 45, 60].map((s) => (
                      <option key={s} value={s}>{s}s</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] sm:text-xs font-bold mb-1 text-[var(--text-secondary)]">
                    {pick('Safe squares', 'নিরাপদ ঘর')}
                  </label>
                  <select
                    disabled={!you.is_host}
                    value={String(settings.safe_zone_mode || 'classic')}
                    onChange={(e) => updateSetting('safe_zone_mode', e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs sm:text-sm font-semibold disabled:opacity-70"
                  >
                    <option value="classic">{pick('Classic stars + starts', 'স্টার ও শুরুর ঘর')}</option>
                    <option value="starts_only">{pick('Starting squares only', 'শুধু শুরুর ঘর')}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] sm:text-xs font-bold mb-1 text-[var(--text-secondary)]">
                    {pick('Token animation', 'গুটির অ্যানিমেশন')}
                  </label>
                  <select
                    disabled={!you.is_host}
                    value={String(settings.animation_speed || 'normal')}
                    onChange={(e) => updateSetting('animation_speed', e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs sm:text-sm font-semibold disabled:opacity-70"
                  >
                    <option value="fast">{pick('Fast', 'দ্রুত')}</option>
                    <option value="normal">{pick('Classic', 'স্বাভাবিক')}</option>
                    <option value="relaxed">{pick('Relaxed', 'ধীর')}</option>
                  </select>
                </div>
                <div className="col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {([
                    ['extra_turn_on_six', 'Extra turn on a six', '৬ উঠলে আবার চাল'],
                    ['extra_turn_on_capture', 'Extra turn on capture', 'গুটি কাটলে আবার চাল'],
                    ['extra_turn_on_home', 'Extra turn for reaching home', 'গুটি ঘরে গেলে আবার চাল'],
                    ['three_sixes_penalty', 'Penalty for three sixes', 'পরপর তিন ছক্কায় চাল বাতিল'],
                  ] as const).map(([key, labelEn, labelBn]) => (
                    <label key={key} className="flex min-h-10 items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-[10px] sm:text-xs font-semibold">
                      <span>{pick(labelEn, labelBn)}</span>
                      <input
                        type="checkbox"
                        disabled={!you.is_host}
                        checked={settings[key] !== false}
                        onChange={(e) => updateSetting(key, e.target.checked)}
                        className="h-4 w-4 shrink-0 accent-amber-500"
                      />
                    </label>
                  ))}
                </div>
              </>
            )}

            {room.selected_game === 'killer_killer' && (
              <>
                <div className="col-span-2">
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-[11px] sm:text-xs font-bold text-[var(--text-secondary)]">
                      😉 {pick('Number of Killers', 'কিলার সংখ্যা')}
                    </label>
                    <span className="text-[11px] font-bold text-rose-400">
                      {killerCountSetting} {pick(killerCountSetting === 1 ? 'Killer' : 'Killers', 'জন কিলার')}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {([1, 2, 3] as const).map((cnt) => {
                      const active = killerCountSetting === cnt;
                      const minRec = cnt * 2 + 2;
                      return (
                        <button
                          key={cnt}
                          type="button"
                          disabled={!you.is_host}
                          onClick={() => updateSetting('killer_count', cnt)}
                          className={`rounded-xl border px-2.5 py-2 text-center transition-all ${
                            active
                              ? 'border-rose-400 bg-rose-500/15 text-[var(--text-primary)] shadow-sm'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-rose-400/50'
                          } ${you.is_host ? 'cursor-pointer' : 'cursor-default opacity-80'}`}
                        >
                          <div className="font-display text-sm sm:text-base font-bold">
                            {cnt} {pick(cnt === 1 ? 'Killer' : 'Killers', 'জন')}
                          </div>
                          <div className="text-[10px] font-semibold text-[var(--text-secondary)]">
                            {minRec}+ {t('playersLabel')}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  {players.length < minPlayers && (
                    <p className="mt-1.5 text-[11px] font-semibold text-rose-300">
                      {pick(
                        `${killerCountSetting} ${killerCountSetting === 1 ? 'killer requires' : 'killers require'} at least ${minPlayers} players (${players.length}/${minPlayers} joined).`,
                        `${killerCountSetting} জন কিলার নিয়ে খেলতে কমপক্ষে ${minPlayers} জন খেলোয়াড় লাগবে (${players.length}/${minPlayers} জন আছে)।`
                      )}
                    </p>
                  )}
                </div>
                <div className="col-span-2">
                  <label className="block text-[11px] sm:text-xs font-bold mb-1 text-[var(--text-secondary)]">
                    {pick('Hunt Timer', 'খেলার সময়')}
                  </label>
                  <select
                    disabled={!you.is_host}
                    value={Number(settings.round_seconds || 180)}
                    onChange={(e) => updateSetting('round_seconds', Number(e.target.value))}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs sm:text-sm font-semibold disabled:opacity-70"
                  >
                    <option value={120}>2 {pick('min', 'মিনিট')}</option>
                    <option value={180}>3 {pick('min', 'মিনিট')}</option>
                    <option value={240}>4 {pick('min', 'মিনিট')}</option>
                    <option value={300}>5 {pick('min', 'মিনিট')}</option>
                  </select>
                </div>
              </>
            )}

            {room.selected_game === 'chor_police' && (
              <>
                <div>
                  <label className="block text-[11px] sm:text-xs font-bold mb-1 text-[var(--text-secondary)]">
                    {pick('Total Rounds', 'মোট রাউন্ড')}
                  </label>
                  <select
                    disabled={!you.is_host}
                    value={Number(settings.total_rounds || 5)}
                    onChange={(e) => updateSetting('total_rounds', Number(e.target.value))}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs sm:text-sm font-semibold disabled:opacity-70"
                  >
                    {[3, 5, 8, 10].map((r) => (
                      <option key={r} value={r}>{r} {pick('Rounds', 'রাউন্ড')}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] sm:text-xs font-bold mb-1 text-[var(--text-secondary)]">
                    {pick('Arrest Timer', 'চোর ধরার সময়')}
                  </label>
                  <select
                    disabled={!you.is_host}
                    value={Number(settings.guess_seconds || 45)}
                    onChange={(e) => updateSetting('guess_seconds', Number(e.target.value))}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs sm:text-sm font-semibold disabled:opacity-70"
                  >
                    {[30, 45, 60].map((s) => (
                      <option key={s} value={s}>{s}s</option>
                    ))}
                  </select>
                </div>
              </>
            )}

            {room.selected_game === 'draw_and_guess' && (
              <>
                <div>
                  <label className="block text-[11px] sm:text-xs font-bold mb-1 text-[var(--text-secondary)]">
                    {pick('Drawing Turns', 'মোট আঁকার পালা')}
                  </label>
                  <select
                    disabled={!you.is_host}
                    value={Number(settings.total_turns || 6)}
                    onChange={(e) => updateSetting('total_turns', Number(e.target.value))}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs sm:text-sm font-semibold disabled:opacity-70"
                  >
                    {[4, 6, 8, 12].map((r) => (
                      <option key={r} value={r}>{r} {pick('Turns', 'বার')}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] sm:text-xs font-bold mb-1 text-[var(--text-secondary)]">
                    {pick('Draw Timer', 'আঁকার সময়')}
                  </label>
                  <select
                    disabled={!you.is_host}
                    value={Number(settings.draw_seconds || 60)}
                    onChange={(e) => updateSetting('draw_seconds', Number(e.target.value))}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs sm:text-sm font-semibold disabled:opacity-70"
                  >
                    {[45, 60, 90].map((s) => (
                      <option key={s} value={s}>{s}s</option>
                    ))}
                  </select>
                </div>
              </>
            )}

            {room.selected_game === 'snakes_and_ladders' && (
              <div className="col-span-2">
                <label className="block text-[11px] sm:text-xs font-bold mb-1 text-[var(--text-secondary)]">
                  {pick('Dice Turn Timer', 'ছক্কা চালার সময়')}
                </label>
                <select
                  disabled={!you.is_host}
                  value={Number(settings.turn_seconds || 20)}
                  onChange={(e) => updateSetting('turn_seconds', Number(e.target.value))}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs sm:text-sm font-semibold disabled:opacity-70"
                >
                  {[15, 20, 30].map((s) => (
                    <option key={s} value={s}>{s}s</option>
                  ))}
                </select>
              </div>
            )}

            {room.selected_game === 'housie_bingo' && (
              <div className="col-span-2">
                <label className="block text-[11px] sm:text-xs font-bold mb-1 text-[var(--text-secondary)]">
                  {pick('Number Caller Speed', 'নম্বর ডাকার গতি')}
                </label>
                <select
                  disabled={!you.is_host}
                  value={Number(settings.auto_call_seconds ?? 6)}
                  onChange={(e) => updateSetting('auto_call_seconds', Number(e.target.value))}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs sm:text-sm font-semibold disabled:opacity-70"
                >
                  <option value={0}>{pick('Manual (Host Calls Each Number)', 'ম্যানুয়াল (হোস্ট ডাকবেন)')}</option>
                  <option value={4}>4s ({pick('Fast', 'দ্রুত')})</option>
                  <option value={6}>6s ({pick('Normal', 'মাঝারি')})</option>
                  <option value={8}>8s ({pick('Chill', 'ধীরে')})</option>
                </select>
              </div>
            )}

            {room.selected_game === 'pass_the_bomb' && (
              <>
                <div>
                  <label className="block text-[11px] sm:text-xs font-bold mb-1 text-[var(--text-secondary)]">
                    {pick('Player Lives', 'লাইফ সংখ্যা')}
                  </label>
                  <select
                    disabled={!you.is_host}
                    value={Number(settings.lives || 2)}
                    onChange={(e) => updateSetting('lives', Number(e.target.value))}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs sm:text-sm font-semibold disabled:opacity-70"
                  >
                    {[1, 2, 3].map((l) => (
                      <option key={l} value={l}>{l} ❤️ {pick('Lives', 'লাইফ')}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] sm:text-xs font-bold mb-1 text-[var(--text-secondary)]">
                    {pick('Category Pack', 'বিষয়ের ধরন')}
                  </label>
                  <select
                    disabled={!you.is_host}
                    value={String(settings.category_mode || 'all')}
                    onChange={(e) => updateSetting('category_mode', e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs sm:text-sm font-semibold disabled:opacity-70"
                  >
                    <option value="all">{pick('All Mixed', 'সব মিক্স')}</option>
                    <option value="bangladesh">{pick('Bangladesh Special', 'বাংলাদেশ স্পেশাল')}</option>
                    <option value="fun">{pick('General Fun', 'সাধারণ ও মজার')}</option>
                  </select>
                </div>
              </>
            )}

            {(room.selected_game === 'truth_or_dare' || room.selected_game === 'most_likely_to') && (
              <div className={room.selected_game === 'truth_or_dare' ? 'col-span-2 sm:col-span-1' : ''}>
                <label className="block text-[11px] sm:text-xs font-bold mb-1 text-[var(--text-secondary)]">
                  {pick('Bangladeshi Party Mode', 'আড্ডার মুড')}
                </label>
                <select
                  disabled={!you.is_host}
                  value={String(settings.cultural_mode || 'family_friendly')}
                  onChange={(e) => updateSetting('cultural_mode', e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs sm:text-sm font-semibold disabled:opacity-70"
                >
                  <option value="all">{pick('All Modes Mixed', 'সব মুড মিক্স')}</option>
                  <option value="family_friendly">{t('modeFamily')}</option>
                  <option value="eid_gathering">{t('modeEid')}</option>
                  <option value="wedding_holud">{t('modeWedding')}</option>
                  <option value="cousins_night">{t('modeCousins')}</option>
                  <option value="university_friends">{t('modeUniversity')}</option>
                </select>
              </div>
            )}

            {room.selected_game === 'most_likely_to' && (
              <div>
                <label className="block text-[11px] sm:text-xs font-bold mb-1 text-[var(--text-secondary)]">
                  {pick('Total Rounds', 'মোট রাউন্ড')}
                </label>
                <select
                  disabled={!you.is_host}
                  value={Number(settings.total_rounds || 8)}
                  onChange={(e) => updateSetting('total_rounds', Number(e.target.value))}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs sm:text-sm font-semibold disabled:opacity-70"
                >
                  {[5, 8, 10, 15].map((n) => (
                    <option key={n} value={n}>
                      {n} {pick('Rounds', 'রাউন্ড')}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {room.selected_game === 'uno' && (
              <>
                <div className="col-span-full grid gap-1.5">
                  <label className="block text-[11px] sm:text-xs font-bold text-[var(--text-secondary)]">{pick('UNO Game Mode', 'UNO খেলার ধরন')}</label>
                  <select disabled={!you.is_host} value={String(settings.game_mode || 'classic')} onChange={(e) => send('host_update_settings', { settings: { game_mode: e.target.value, stacking_enabled: e.target.value === 'no_mercy', mercy_rule: e.target.value === 'no_mercy' } })} className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2.5 text-xs sm:text-sm font-semibold disabled:opacity-70">
                    <option value="classic">{pick('UNO Classic · Familiar rules', 'UNO Classic · পরিচিত নিয়ম')}</option>
                    <option value="no_mercy">{pick('UNO No Mercy · Stacking and elimination', 'UNO No Mercy · স্ট্যাকিং ও এলিমিনেশন')}</option>
                  </select>
                  <span className="text-[10px] leading-relaxed text-[var(--text-muted)]">{settings.game_mode === 'no_mercy' ? pick('Includes +6, +10, Reverse +4, Skip Everyone, Discard All, stacking and optional elimination.', '+৬, +১০, Reverse +৪, Skip Everyone, Discard All, স্ট্যাকিং ও ঐচ্ছিক এলিমিনেশন রয়েছে।') : pick('Classic colors, actions and Wild cards. Every playable card is played with one tap.', 'Classic রং, অ্যাকশন ও Wild কার্ড। বৈধ কার্ডে একবার ট্যাপ করলেই খেলা হবে।')}</span>
                </div>
                <div>
                  <label className="block text-[11px] sm:text-xs font-bold mb-1 text-[var(--text-secondary)]">
                    {pick('Starting Cards', 'শুরুর কার্ড')}
                  </label>
                  <select
                    disabled={!you.is_host}
                    value={Number(settings.starting_cards || 7)}
                    onChange={(e) => updateSetting('starting_cards', Number(e.target.value))}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs sm:text-sm font-semibold disabled:opacity-70"
                  >
                    {[5, 7, 9].map((c) => (
                      <option key={c} value={c}>{c} {pick('Cards', 'টি কার্ড')}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] sm:text-xs font-bold mb-1 text-[var(--text-secondary)]">
                    {pick('Turn Timer', 'টার্ন টাইমার')}
                  </label>
                  <select
                    disabled={!you.is_host}
                    value={Number(settings.turn_seconds || 30)}
                    onChange={(e) => updateSetting('turn_seconds', Number(e.target.value))}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs sm:text-sm font-semibold disabled:opacity-70"
                  >
                    {[15, 25, 30, 45].map((s) => (
                      <option key={s} value={s}>{s}s</option>
                    ))}
                  </select>
                </div>
                {settings.game_mode === 'no_mercy' && (
                  <>
                    <label className="col-span-full flex min-h-10 items-center gap-2 rounded-xl border border-[var(--border-subtle)] px-3 py-2 text-xs font-semibold">
                      <input type="checkbox" disabled={!you.is_host} checked={Boolean(settings.stacking_enabled)} onChange={(e) => updateSetting('stacking_enabled', e.target.checked)} />
                      {pick('Allow penalty stacking (+2 / +4 / +6 / +10)', 'পেনাল্টি স্ট্যাক করার অনুমতি (+২ / +৪ / +৬ / +১০)')}
                    </label>
                    {settings.stacking_enabled && <div>
                      <label className="block text-[11px] sm:text-xs font-bold mb-1 text-[var(--text-secondary)]">{pick('Stack rule', 'স্ট্যাক নিয়ম')}</label>
                      <select disabled={!you.is_host} value={String(settings.stacking_mode || 'same_or_higher')} onChange={(e) => updateSetting('stacking_mode', e.target.value)} className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs sm:text-sm font-semibold disabled:opacity-70">
                        <option value="same_or_higher">{pick('Same or higher penalty', 'সমান বা বেশি পেনাল্টি')}</option>
                        <option value="same_type">{pick('Same penalty type only', 'শুধু একই পেনাল্টি ধরন')}</option>
                      </select>
                    </div>}
                    <label className="col-span-full flex min-h-10 items-center gap-2 rounded-xl border border-[var(--border-subtle)] px-3 py-2 text-xs font-semibold">
                      <input type="checkbox" disabled={!you.is_host} checked={Boolean(settings.mercy_rule)} onChange={(e) => updateSetting('mercy_rule', e.target.checked)} />
                      {pick('Mercy rule: eliminate players at the card limit', 'Mercy rule: নির্দিষ্ট কার্ডে পৌঁছালে খেলোয়াড় বাদ দিন')}
                    </label>
                    {settings.mercy_rule && <div>
                      <label className="block text-[11px] sm:text-xs font-bold mb-1 text-[var(--text-secondary)]">{pick('Elimination threshold', 'বাদ পড়ার কার্ড সংখ্যা')}</label>
                      <select disabled={!you.is_host} value={Number(settings.elimination_threshold || 25)} onChange={(e) => updateSetting('elimination_threshold', Number(e.target.value))} className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs sm:text-sm font-semibold disabled:opacity-70">
                        {[20, 25, 30, 40].map((limit) => <option key={limit} value={limit}>{limit} {pick('cards', 'টি কার্ড')}</option>)}
                      </select>
                    </div>}
                    <div>
                      <label className="block text-[11px] sm:text-xs font-bold mb-1 text-[var(--text-secondary)]">{pick('Animation intensity', 'অ্যানিমেশনের গতি')}</label>
                      <select disabled={!you.is_host} value={String(settings.animation_intensity || 'full')} onChange={(e) => updateSetting('animation_intensity', e.target.value)} className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs sm:text-sm font-semibold disabled:opacity-70">
                        <option value="full">{pick('Full', 'পূর্ণ')}</option>
                        <option value="reduced">{pick('Reduced', 'কম')}</option>
                      </select>
                    </div>
                    <label className="col-span-full flex min-h-10 items-center gap-2 rounded-xl border border-[var(--border-subtle)] px-3 py-2 text-xs font-semibold">
                      <input type="checkbox" disabled={!you.is_host} checked={settings.sound_enabled !== false} onChange={(e) => updateSetting('sound_enabled', e.target.checked)} />
                      {pick('Game sound effects', 'খেলার সাউন্ড ইফেক্ট')}</label>
                  </>
                )}
              </>
            )}

            {room.selected_game === 'charades' && (
              <>
                <div>
                  <label className="block text-[11px] sm:text-xs font-bold mb-1 text-[var(--text-secondary)]">
                    {pick('Round Timer', 'অভিনয়ের সময়')}
                  </label>
                  <select
                    disabled={!you.is_host}
                    value={Number(settings.round_seconds || 60)}
                    onChange={(e) => updateSetting('round_seconds', Number(e.target.value))}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs sm:text-sm font-semibold disabled:opacity-70"
                  >
                    {[45, 60, 90].map((s) => (
                      <option key={s} value={s}>{s}s</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] sm:text-xs font-bold mb-1 text-[var(--text-secondary)]">
                    {pick('Turns per Team', 'প্রতি দলের পালা')}
                  </label>
                  <select
                    disabled={!you.is_host}
                    value={Number(settings.turns_per_team || 2)}
                    onChange={(e) => updateSetting('turns_per_team', Number(e.target.value))}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs sm:text-sm font-semibold disabled:opacity-70"
                  >
                    {[1, 2, 3, 4].map((n) => (
                      <option key={n} value={n}>{n} {pick('Turns', 'বার')}</option>
                    ))}
                  </select>
                </div>
              </>
            )}

            {room.selected_game === 'gk_quiz' && (
              <>
                <div>
                  <label className="block text-[11px] sm:text-xs font-bold mb-1 text-[var(--text-secondary)]">
                    {pick('Quiz Category', 'কুইজ ক্যাটাগরি')}
                  </label>
                  <select
                    disabled={!you.is_host}
                    value={String(settings.category || 'all')}
                    onChange={(e) => updateSetting('category', e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs sm:text-sm font-semibold disabled:opacity-70"
                  >
                    <option value="all">{pick('All Topics Mixed', 'সব বিষয় মিক্স')}</option>
                    <option value="bangladesh">{pick('Bangladesh', 'বাংলাদেশ')}</option>
                    <option value="cricket">{pick('BD Cricket', 'বাংলাদেশ ক্রিকেট')}</option>
                    <option value="culture">{pick('Culture & Food', 'সংস্কৃতি ও খাবার')}</option>
                    <option value="world">{pick('World Trivia', 'বিশ্ব সাধারণ জ্ঞান')}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] sm:text-xs font-bold mb-1 text-[var(--text-secondary)]">
                    {pick('Total Questions', 'প্রশ্নের সংখ্যা')}
                  </label>
                  <select
                    disabled={!you.is_host}
                    value={Number(settings.total_questions || 8)}
                    onChange={(e) => updateSetting('total_questions', Number(e.target.value))}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs sm:text-sm font-semibold disabled:opacity-70"
                  >
                    {[5, 8, 10, 15].map((q) => (
                      <option key={q} value={q}>{q} {pick('Questions', 'টি প্রশ্ন')}</option>
                    ))}
                  </select>
                </div>
              </>
            )}
          </div>

          {you.is_host ? (
            <div className="pt-1">
              <PartyButton
                size="lg"
                variant="emerald"
                className="w-full"
                disabled={!canStartGame}
                onClick={() => send('host_start_game')}
              >
                <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-current" />
                {canStartGame
                  ? `${t('startGameBtn')} · ${pick(activeGame?.name_en || '', activeGame?.name_bn || '')}`
                  : canStart
                    ? pick('No words match this category and difficulty', 'এই ক্যাটাগরি ও কঠিনতায় কোনো শব্দ নেই')
                    : t('needMorePlayers', { min: minPlayers })}
              </PartyButton>
            </div>
          ) : (
            <div className="rounded-xl bg-violet-500/10 border border-violet-400/30 p-3 text-center text-xs sm:text-sm font-semibold text-violet-300">
              {pick('Waiting for the Host to start the game...', 'হোস্ট খেলা শুরু করা পর্যন্ত অপেক্ষা করুন...')}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const LobbyPage: React.FC = () => (
  <RoomLayout>
    <LobbyInner />
  </RoomLayout>
);
