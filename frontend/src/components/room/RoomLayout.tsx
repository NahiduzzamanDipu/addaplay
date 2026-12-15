import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  BookOpen,
  Crown,
  LogOut,
  Pause,
  Play,
  Plus,
  QrCode,
  Shield,
  SlidersHorizontal,
  UserMinus,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { AppShell } from '../layout/AppShell';
import { PartyButton, QRInviteModal } from '../ui/Primitives';
import { PlayerAvatar } from '../../lib/avatars';
import { api } from '../../lib/api';
import { clearRoomSession, getRoomSession } from '../../lib/session';
import { useT } from '../../store/usePrefsStore';
import { useRoomStore } from '../../store/useRoomStore';
import type { GameCatalogItem } from '../../types';

export const RoomLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { roomCode = '' } = useParams<{ roomCode: string }>();
  const code = roomCode.trim().toUpperCase();
  const navigate = useNavigate();
  const location = useLocation();
  const { t, pick } = useT();

  const {
    connect,
    disconnect,
    connectionState,
    room,
    players,
    you,
    timer,
    countdownSeconds,
    kickedReason,
    closedReason,
    errorBanner,
    clearError,
    toasts,
    reactions,
    send,
    sendGameAction,
  } = useRoomStore();

  const [qrOpen, setQrOpen] = useState(false);
  const [hostSheetOpen, setHostSheetOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [currentGameMeta, setCurrentGameMeta] = useState<GameCatalogItem | null>(null);

  // Protect room routes: if no saved session token, redirect straight to join with code prefilled
  useEffect(() => {
    const session = getRoomSession(code);
    if (!session) {
      navigate(`/join-room?code=${encodeURIComponent(code)}`, { replace: true });
      return;
    }
    connect(code);
  }, [code, connect, navigate]);

  // Auto-route between /lobby, /game, and /results based on authoritative server room status
  useEffect(() => {
    if (!room || room.code !== code) return;
    if (room.status === 'in_game' && !location.pathname.endsWith('/game')) {
      navigate(`/room/${code}/game`, { replace: true });
    } else if (room.status === 'results' && !location.pathname.endsWith('/results')) {
      navigate(`/room/${code}/results`, { replace: true });
    } else if (
      (room.status === 'lobby' || room.status === 'countdown') &&
      !location.pathname.endsWith('/lobby')
    ) {
      navigate(`/room/${code}/lobby`, { replace: true });
    }
  }, [room?.status, room?.code, code, location.pathname, navigate]);

  // Fetch rules metadata for active game
  useEffect(() => {
    if (!room?.selected_game) return;
    api
      .getGame(room.selected_game)
      .then((res) => setCurrentGameMeta(res.game))
      .catch(() => undefined);
  }, [room?.selected_game]);

  const handleLeave = () => {
    send('leave_room');
    clearRoomSession(code);
    disconnect();
    navigate('/');
  };

  if (kickedReason || closedReason) {
    return (
      <AppShell hideFooter>
        <div className="mx-auto max-w-md px-4 py-20 text-center">
          <div className="glass-card rounded-[2rem] p-8 space-y-4">
            <div className="text-5xl">{kickedReason ? '🚪' : '🌙'}</div>
            <h1 className="font-display text-2xl font-bold">
              {kickedReason
                ? pick('You were removed from the room', 'হোস্ট আপনাকে রুম থেকে বের করেছেন')
                : pick('This Adda Room Has Closed', 'আড্ডা রুমটি বন্ধ হয়ে গেছে')}
            </h1>
            <p className="text-sm text-[var(--text-secondary)]">
              {pick('Thanks for playing! Start a new room anytime.', 'খেলার জন্য ধন্যবাদ! যেকোনো সময় নতুন রুম খুলতে পারেন।')}
            </p>
            <div className="flex justify-center gap-3 pt-2">
              <PartyButton variant="primary" onClick={() => navigate('/')}>
                {t('navHome')}
              </PartyButton>
              <PartyButton variant="secondary" onClick={() => navigate('/create-room')}>
                {t('createRoom')}
              </PartyButton>
            </div>
          </div>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell hideFooter>
      {/* Compact Real-Time Room Status Bar */}
      <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-3 sm:px-4 py-2.5">
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setQrOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600/20 border border-violet-400/40 px-2.5 sm:px-3 py-1.5 font-display text-xs sm:text-sm font-bold tracking-widest text-violet-300 hover:bg-violet-600/30 cursor-pointer whitespace-nowrap"
            >
              <QrCode className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              {code}
            </button>

            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold whitespace-nowrap shrink-0 ${
                connectionState === 'connected'
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : connectionState === 'reconnecting' || connectionState === 'connecting'
                  ? 'bg-amber-500/20 text-amber-300 animate-pulse'
                  : 'bg-rose-500/20 text-rose-300'
              }`}
            >
              {connectionState === 'connected' ? (
                <Wifi className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <WifiOff className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="hidden sm:inline">
                {connectionState === 'connected'
                  ? t('connected')
                  : connectionState === 'reconnecting' || connectionState === 'connecting'
                  ? t('reconnecting')
                  : t('offline')}
              </span>
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {currentGameMeta && (
              <button
                type="button"
                onClick={() => setRulesOpen(true)}
                className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] px-2.5 py-1.5 text-xs font-bold hover:bg-violet-500/15 cursor-pointer whitespace-nowrap"
                aria-label={pick('Rules', 'নিয়ম')}
              >
                <BookOpen className="w-3.5 h-3.5 text-violet-400 shrink-0" />
                <span className="hidden sm:inline">{pick('Rules', 'নিয়ম')}</span>
              </button>
            )}

            {you?.is_host && (
              <button
                type="button"
                onClick={() => setHostSheetOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500/20 border border-amber-400/40 px-2.5 sm:px-3 py-1.5 text-xs font-bold text-amber-300 hover:bg-amber-500/30 cursor-pointer whitespace-nowrap"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                <span className="sm:inline">{pick('Host', 'হোস্ট')}</span>
                <span className="hidden sm:inline">{pick('Controls', 'কন্ট্রোল')}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleLeave}
              className="inline-flex items-center justify-center rounded-xl border border-rose-500/30 p-1.5 text-xs font-bold text-rose-300 hover:bg-rose-500/15 cursor-pointer shrink-0"
              title={t('leaveRoom')}
              aria-label={t('leaveRoom')}
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Error Banner */}
      {errorBanner && (
        <div className="mx-auto max-w-5xl px-4 pt-3">
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-rose-500/40 bg-rose-500/15 px-4 py-2.5 text-sm font-semibold text-rose-200">
            <span className="inline-flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
              {pick(errorBanner.message_en, errorBanner.message_bn)}
            </span>
            <button onClick={clearError} className="p-1 hover:bg-white/10 rounded-lg cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Event Toasts */}
      <div className="fixed top-20 right-4 z-40 space-y-2 max-w-xs pointer-events-none">
        <AnimatePresence>
          {toasts.map((toast) => (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 24 }}
              className="glass-card rounded-2xl border-violet-400/45 px-4 py-3 text-xs font-bold shadow-xl"
            >
              {pick(toast.text_en, toast.text_bn)}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* Floating Party Reactions */}
      <div className="fixed bottom-6 right-5 z-40 pointer-events-none flex flex-col items-end gap-1.5">
        <AnimatePresence>
          {reactions.map((r) => (
            <motion.div
              key={r.id}
              initial={{ opacity: 0, y: 20, scale: 0.7 }}
              animate={{ opacity: 1, y: -12, scale: 1 }}
              exit={{ opacity: 0, y: -48, scale: 0.8 }}
              className="room-reaction-toast inline-flex items-center gap-1.5 rounded-full border px-3 py-1 shadow-lg"
            >
              <span className="text-xl">{r.emoji}</span>
              <span className="text-[11px] font-bold">{r.nickname}</span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* Main Content */}
      <div className="room-main-stage mx-auto max-w-5xl px-4 py-5 pb-16">
        {!room || !you ? (
          <div className="py-20 text-center space-y-4">
            <div className="mx-auto h-12 w-12 animate-spin rounded-full border-4 border-violet-500 border-t-transparent" />
            <p className="font-display text-lg font-bold">
              {pick(`Connecting to Room ${code}...`, `রুম ${code}-এ যুক্ত হচ্ছে...`)}
            </p>
          </div>
        ) : (
          children
        )}
      </div>

      {/* 3-2-1 Animated Countdown Overlay */}
      <AnimatePresence>
        {countdownSeconds !== null && room?.status === 'countdown' && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="countdown-overlay fixed inset-0 z-50 flex flex-col items-center justify-center backdrop-blur-md"
          >
            <p className="text-xs font-extrabold uppercase tracking-[0.3em] text-amber-300 mb-3">
              {pick('GET YOUR PHONES READY', 'নিজের ফোন হাতে রাখো!')}
            </p>
            <motion.div
              key={countdownSeconds}
              initial={{ scale: 0.4, opacity: 0 }}
              animate={{ scale: 1.15, opacity: 1 }}
              exit={{ scale: 1.8, opacity: 0 }}
              transition={{ duration: 0.45 }}
              className="countdown-number font-display text-9xl font-bold bg-gradient-to-br from-violet-400 via-pink-400 to-amber-300 bg-clip-text text-transparent"
            >
              {countdownSeconds}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* QR Modal */}
      <QRInviteModal open={qrOpen} onClose={() => setQrOpen(false)} roomCode={code} />

      {/* Quick Rules Modal */}
      {rulesOpen && currentGameMeta && (
        <div className="room-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="glass-card relative w-full max-w-lg rounded-3xl p-6 max-h-[85vh] overflow-y-auto space-y-4">
            <button
              onClick={() => setRulesOpen(false)}
              className="absolute right-4 top-4 rounded-xl p-2 hover:bg-violet-500/15 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <h3 className="font-display text-2xl font-bold pr-8">
              {pick(currentGameMeta.name_en, currentGameMeta.name_bn)}
            </h3>
            <ol className="space-y-2.5 text-sm leading-relaxed list-decimal pl-5">
              {pick(currentGameMeta.rules_en, currentGameMeta.rules_bn).map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ol>
          </div>
        </div>
      )}

      {/* Host Controls Drawer */}
      {hostSheetOpen && you?.is_host && room && (
        <div className="room-modal-backdrop fixed inset-0 z-50 flex items-end sm:items-center justify-center p-3 backdrop-blur-sm">
          <div className="glass-card relative w-full max-w-md rounded-3xl p-6 max-h-[85vh] overflow-y-auto space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-display text-xl font-bold">
                <Crown className="w-5 h-5 text-amber-400" />
                {t('hostControls')}
              </div>
              <button
                onClick={() => setHostSheetOpen(false)}
                className="rounded-xl p-2 hover:bg-violet-500/15 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {room.status === 'in_game' && timer && (
              <div className="space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                  {pick('Timer Controls', 'টাইমার কন্ট্রোল')}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <PartyButton
                    size="sm"
                    variant="secondary"
                    onClick={() => sendGameAction(timer.paused ? 'resume_timer' : 'pause_timer')}
                  >
                    {timer.paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                    {timer.paused ? pick('Resume', 'চালু') : pick('Pause', 'বিরতি')}
                  </PartyButton>
                  <PartyButton
                    size="sm"
                    variant="secondary"
                    onClick={() => sendGameAction('extend_timer', { seconds: 30 })}
                  >
                    <Plus className="w-4 h-4" />
                    +30s
                  </PartyButton>
                  <PartyButton
                    size="sm"
                    variant="coral"
                    onClick={() => {
                      send('host_end_game');
                      setHostSheetOpen(false);
                    }}
                  >
                    {t('endGame')}
                  </PartyButton>
                </div>
              </div>
            )}

            {room.status === 'lobby' && (() => {
              const minLimit = Math.max(2, players.length);
              const playerLimit = room.selected_game === 'ludo' ? 6 : 25;
              return (
                <div className="space-y-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="uppercase tracking-wider text-[var(--text-secondary)]">
                      {t('playerLimit')}
                    </span>
                    <span className="font-display text-base font-bold text-amber-400">
                      {room.max_players} / {playerLimit}
                    </span>
                  </div>
                  {room.selected_game === 'ludo' && <p className="text-[10px] text-[var(--text-secondary)]">{pick('Maximum 6 players', 'সর্বোচ্চ ৬ জন খেলোয়াড়')}</p>}
                  <input
                    type="range"
                    min={minLimit}
                    max={playerLimit}
                    value={Math.min(playerLimit, Math.max(minLimit, room.max_players))}
                    onChange={(e) => send('host_update_room', { max_players: Number(e.target.value) })}
                    className="w-full cursor-pointer"
                  />
                  <div className="flex justify-between text-[10px] font-semibold text-[var(--text-secondary)]">
                    <span>{minLimit}</span>
                    {minLimit < playerLimit - 2 && <span>{Math.round((minLimit + playerLimit) / 2)}</span>}
                    <span>{playerLimit}</span>
                  </div>
                </div>
              );
            })()}

            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                {pick('Manage Players', 'খেলোয়াড় পরিচালনা')}
              </div>
              <div className="space-y-2">
                {players
                  .filter((p) => p.id !== you.id)
                  .map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2"
                    >
                      <span className="flex items-center gap-2 text-sm font-bold truncate">
                        <PlayerAvatar avatarId={p.avatar_id} size="xs" />
                        <span className="truncate">{p.nickname}</span>
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            send('host_transfer', { target_player_id: p.id });
                            setHostSheetOpen(false);
                          }}
                          className="inline-flex items-center gap-1 rounded-xl bg-amber-500/20 px-2.5 py-1.5 text-[11px] font-bold text-amber-300 hover:bg-amber-500/30 cursor-pointer"
                        >
                          <Shield className="w-3.5 h-3.5" />
                          {t('makeHost')}
                        </button>
                        <button
                          type="button"
                          onClick={() => send('host_kick_player', { target_player_id: p.id })}
                          className="inline-flex items-center gap-1 rounded-xl bg-rose-500/20 px-2.5 py-1.5 text-[11px] font-bold text-rose-300 hover:bg-rose-500/30 cursor-pointer"
                        >
                          <UserMinus className="w-3.5 h-3.5" />
                          {t('kickPlayer')}
                        </button>
                      </div>
                    </div>
                  ))}
                {players.length <= 1 && (
                  <p className="text-xs text-[var(--text-secondary)]">
                    {pick('No other players in the room yet.', 'রুমে এখনো অন্য কেউ যোগ দেয়নি।')}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-[var(--border-subtle)]">
              {room.status !== 'lobby' && (
                <PartyButton
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    send('host_return_lobby');
                    setHostSheetOpen(false);
                  }}
                >
                  {t('returnLobby')}
                </PartyButton>
              )}
              <PartyButton
                size="sm"
                variant="danger"
                className={room.status === 'lobby' ? 'col-span-2' : ''}
                onClick={() => {
                  send('host_close_room');
                  setHostSheetOpen(false);
                }}
              >
                {t('closeRoom')}
              </PartyButton>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
};
