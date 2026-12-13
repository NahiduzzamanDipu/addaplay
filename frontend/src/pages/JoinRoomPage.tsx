import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import jsQR from 'jsqr';
import { Camera, CameraOff, QrCode, RefreshCw, Users } from 'lucide-react';
import { AppShell } from '../components/layout/AppShell';
import { PartyButton } from '../components/ui/Primitives';
import { AVATARS, PlayerAvatar } from '../lib/avatars';
import { api, ApiError } from '../lib/api';
import { saveRoomSession } from '../lib/session';
import { useT } from '../store/usePrefsStore';
import type { PublicRoomListing } from '../types';

export const JoinRoomPage: React.FC = () => {
  const { t, pick } = useT();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [roomCode, setRoomCode] = useState((searchParams.get('code') || '').toUpperCase().slice(0, 6));
  const [nickname, setNickname] = useState('');
  const [avatarId, setAvatarId] = useState('mango');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [publicRooms, setPublicRooms] = useState<PublicRoomListing[]>([]);
  const [loadingPublic, setLoadingPublic] = useState(true);

  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  const fetchPublicRooms = () => {
    setLoadingPublic(true);
    api
      .listPublicRooms()
      .then((res) => setPublicRooms(res.rooms))
      .catch(() => undefined)
      .finally(() => setLoadingPublic(false));
  };

  useEffect(() => {
    fetchPublicRooms();
    return () => stopScanner();
  }, []);

  const stopScanner = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    setScanning(false);
  };

  const startScanner = async () => {
    setScanError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setScanError(
        pick(
          'Camera scanning is unavailable in this browser. Point your phone camera directly at the QR code instead!',
          'এই ব্রাউজারে ক্যামেরা স্ক্যান কাজ করছে না। সরাসরি ফোনের ক্যামেরা দিয়ে QR স্ক্যান করুন!'
        )
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setScanning(true);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => undefined);
          scanFrame();
        }
      }, 100);
    } catch {
      setScanError(
        pick(
          'Camera permission denied. Type the 6-letter room code below instead.',
          'ক্যামেরার অনুমতি পাওয়া যায়নি। নিচে ৬ অক্ষরের রুম কোড লিখে যোগ দিন।'
        )
      );
    }
  };

  const scanFrame = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !streamRef.current) return;
    if (video.readyState === video.HAVE_ENOUGH_DATA) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const qr = jsQR(imageData.data, imageData.width, imageData.height);
        if (qr?.data) {
          const match = qr.data.match(/code=([A-Za-z0-9]{6})/i) || qr.data.match(/([A-Za-z0-9]{6})/);
          if (match) {
            setRoomCode(match[1].toUpperCase());
            stopScanner();
            return;
          }
        }
      }
    }
    rafRef.current = requestAnimationFrame(scanFrame);
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = roomCode.trim().toUpperCase();
    const cleanNick = nickname.trim();
    if (!/^[A-Z0-9]{6}$/.test(code)) {
      setError(
        pick(
          'Room code must be 6 letters or numbers (e.g. K7P9XZ).',
          'রুম কোড অবশ্যই ৬ অক্ষর বা সংখ্যার হতে হবে (যেমন: K7P9XZ)।'
        )
      );
      return;
    }
    if (cleanNick.length < 2 || cleanNick.length > 20) {
      setError(
        pick('Nickname must be 2–20 characters long.', 'ডাকনাম ২ থেকে ২০ অক্ষরের মধ্যে হতে হবে।')
      );
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const res = await api.joinRoom(code, { nickname: cleanNick, avatar_id: avatarId });
      saveRoomSession({
        roomCode: res.room_code,
        playerId: res.player_id,
        sessionToken: res.session_token,
        nickname: cleanNick,
        avatarId,
        savedAt: Date.now(),
      });
      navigate(`/room/${res.room_code}/lobby`);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(pick(err.messageEn, err.messageBn));
      } else {
        setError(pick('Unable to join room. Please check the code.', 'রুমে যোগ দেওয়া যায়নি। কোডটি যাচাই করুন।'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-4xl px-4 py-8 sm:py-12">
        <div className="text-center mb-8">
          <h1 className="font-display text-3xl sm:text-4xl font-bold">{t('joinRoomTitle')}</h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1.5">{t('joinRoomSub')}</p>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          <form onSubmit={handleJoin} className="lg:col-span-7 glass-card rounded-[2rem] p-5 sm:p-7 space-y-5">
            {error && (
              <div
                role="alert"
                className="rounded-2xl border border-rose-500/40 bg-rose-500/15 px-4 py-3 text-sm font-semibold text-rose-300"
              >
                {error}
              </div>
            )}

            <div>
              <div className="flex items-center justify-between mb-2">
                <label htmlFor="join-code" className="text-sm font-bold">
                  {t('roomCodeLabel')}
                </label>
                <button
                  type="button"
                  onClick={scanning ? stopScanner : startScanner}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-violet-500/15 px-3 py-1 text-xs font-bold text-violet-300 hover:bg-violet-500/25 cursor-pointer"
                >
                  {scanning ? <CameraOff className="w-3.5 h-3.5" /> : <Camera className="w-3.5 h-3.5" />}
                  {scanning ? t('stopScan') : t('scanQr')}
                </button>
              </div>
              <input
                id="join-code"
                type="text"
                maxLength={6}
                value={roomCode}
                onChange={(e) => setRoomCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                placeholder="K7P9XZ"
                className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-4 text-center font-display text-3xl font-bold tracking-[0.28em] uppercase outline-none focus:border-violet-400"
                required
              />
            </div>

            {scanError && (
              <p className="text-xs font-semibold text-amber-300 bg-amber-500/10 rounded-xl px-3 py-2">
                {scanError}
              </p>
            )}

            {scanning && (
              <div className="overflow-hidden rounded-2xl border border-violet-400/50 bg-black relative">
                <video ref={videoRef} playsInline muted className="w-full h-56 object-cover" />
                <canvas ref={canvasRef} className="hidden" />
                <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                  <div className="w-40 h-40 rounded-2xl border-2 border-emerald-400 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]" />
                </div>
              </div>
            )}

            <div>
              <label htmlFor="join-nick" className="block text-sm font-bold mb-2">
                {t('yourNickname')}
              </label>
              <input
                id="join-nick"
                type="text"
                maxLength={20}
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder={t('nicknamePlaceholder')}
                className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-3.5 text-base font-semibold outline-none focus:border-violet-400"
                required
              />
            </div>

            <div>
              <span className="block text-sm font-bold mb-2">{t('chooseAvatar')}</span>
              <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                {AVATARS.map((av) => (
                  <button
                    key={av.id}
                    type="button"
                    onClick={() => setAvatarId(av.id)}
                    className={`flex items-center justify-center rounded-2xl p-1.5 transition-all cursor-pointer ${
                      avatarId === av.id
                        ? 'bg-rose-500/25 ring-2 ring-rose-400 scale-105'
                        : 'hover:bg-violet-500/10 opacity-80'
                    }`}
                    title={pick(av.label_en, av.label_bn)}
                  >
                    <PlayerAvatar avatarId={av.id} size="sm" />
                  </button>
                ))}
              </div>
            </div>

            <PartyButton type="submit" size="lg" variant="coral" loading={submitting} className="w-full">
              <QrCode className="w-5 h-5" />
              {submitting ? t('joining') : t('joinNow')}
            </PartyButton>
          </form>

          {/* Public Rooms Panel */}
          <div className="lg:col-span-5 glass-card rounded-[2rem] p-5 sm:p-6 flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-xl font-bold">{t('publicRoomsTitle')}</h2>
              <button
                type="button"
                onClick={fetchPublicRooms}
                className="rounded-xl p-2 hover:bg-violet-500/15 cursor-pointer"
                aria-label={t('refresh')}
              >
                <RefreshCw className={`w-4 h-4 ${loadingPublic ? 'animate-spin' : ''}`} />
              </button>
            </div>

            {loadingPublic ? (
              <div className="space-y-3">
                <div className="h-16 rounded-2xl bg-violet-500/10 animate-pulse" />
                <div className="h-16 rounded-2xl bg-violet-500/10 animate-pulse" />
              </div>
            ) : publicRooms.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-8">
                <div className="text-4xl mb-2">🛋️</div>
                <p className="text-sm text-[var(--text-secondary)] max-w-xs">{t('noPublicRooms')}</p>
                <div className="mt-4">
                  <PartyButton size="sm" variant="primary" onClick={() => navigate('/create-room')}>
                    {t('createRoom')}
                  </PartyButton>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                {publicRooms.map((r) => (
                  <button
                    key={r.code}
                    type="button"
                    onClick={() => setRoomCode(r.code)}
                    className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5 text-left hover:border-violet-400 transition-colors cursor-pointer flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="font-display text-lg font-bold tracking-widest text-violet-400">
                        {r.code}
                      </div>
                      <div className="text-xs text-[var(--text-secondary)] truncate">
                        Host: {r.host_nickname} · {r.selected_game.replace(/_/g, ' ')}
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-1 text-xs font-bold text-emerald-300 shrink-0">
                      <Users className="w-3.5 h-3.5" />
                      {r.player_count}/{r.max_players}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
};
