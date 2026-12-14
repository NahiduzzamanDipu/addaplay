import React, { useEffect, useRef, useState } from 'react';
import { Eraser, Palette, Send, Trash2, Undo2 } from 'lucide-react';
import { PartyButton, TimerPill } from '../../ui/Primitives';
import { PlayerAvatar } from '../../../lib/avatars';
import { soundEngine } from '../../../lib/sound';
import { useT } from '../../../store/usePrefsStore';
import type { ActiveTimerInfo, RoomPlayer } from '../../../types';

interface Stroke {
  color: string;
  width: number;
  points: Array<[number, number]>;
}

interface WordEntry {
  en: string;
  bn: string;
  cat_en: string;
  cat_bn: string;
}

interface Props {
  publicState: Record<string, unknown>;
  privateState: Record<string, unknown>;
  players: RoomPlayer[];
  you: RoomPlayer;
  timer: ActiveTimerInfo | null;
  sendAction: (action: string, data?: Record<string, unknown>) => void;
}

const PALETTE = ['#FFFFFF', '#FDE047', '#F97316', '#EF4444', '#EC4899', '#38BDF8', '#22C55E', '#A855F7'];

export const DrawAndGuessArena: React.FC<Props> = ({
  publicState,
  privateState,
  players,
  you,
  timer,
  sendAction,
}) => {
  const { pick } = useT();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const livePointsRef = useRef<Array<[number, number]>>([]);

  const [color, setColor] = useState('#FFFFFF');
  const [brushWidth, setBrushWidth] = useState(5);
  const [guessText, setGuessText] = useState('');

  const phase = String(publicState.phase || 'WORD_PICK');
  const turnNumber = Number(publicState.turn_number || 1);
  const totalTurns = Number(publicState.total_turns || 6);
  const artistId = String(publicState.artist_id || '');
  const wordHint = publicState.word_hint as { cat_en: string; cat_bn: string; letter_count: number } | null;
  const revealedWord = publicState.revealed_word as WordEntry | null;
  const strokes = (publicState.strokes as Stroke[]) || [];
  const guesses = (publicState.guesses as Array<{ player_id: string; nickname: string; text: string; correct: boolean }>) || [];
  const guessedIds = (publicState.guessed_ids as string[]) || [];
  const scores = (publicState.scores as Record<string, number>) || {};

  const isArtist = Boolean(privateState.is_artist);
  const wordOptions = (privateState.word_options as WordEntry[]) || [];
  const secretWord = privateState.secret_word as WordEntry | null;
  const hasGuessed = Boolean(privateState.has_guessed);

  const playerMap = Object.fromEntries(players.map((p) => [p.id, p]));
  const artist = playerMap[artistId];

  // Redraw server-synced strokes whenever strokes update
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, w, h);

    for (const s of strokes) {
      if (!s.points || s.points.length === 0) continue;
      ctx.strokeStyle = s.color || '#FFFFFF';
      ctx.lineWidth = s.width || 5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      const [sx, sy] = s.points[0];
      ctx.moveTo(sx * w, sy * h);
      if (s.points.length === 1) {
        ctx.lineTo(sx * w + 0.5, sy * h + 0.5);
      } else {
        for (let i = 1; i < s.points.length; i++) {
          const [px, py] = s.points[i];
          ctx.lineTo(px * w, py * h);
        }
      }
      ctx.stroke();
    }
  }, [strokes, phase]);

  const getNormPoint = (e: React.PointerEvent<HTMLCanvasElement>): [number, number] | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    return [Number(x.toFixed(4)), Number(y.toFixed(4))];
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isArtist || phase !== 'DRAWING') return;
    const pt = getNormPoint(e);
    if (!pt) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    livePointsRef.current = [pt];
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !isArtist || phase !== 'DRAWING') return;
    const pt = getNormPoint(e);
    if (!pt) return;
    const pts = livePointsRef.current;
    const prev = pts[pts.length - 1];
    if (prev && Math.hypot(pt[0] - prev[0], pt[1] - prev[1]) < 0.008) return;
    pts.push(pt);

    // Draw locally immediately for zero-latency feel
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx && prev) {
      ctx.strokeStyle = color;
      ctx.lineWidth = brushWidth;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(prev[0] * canvas.width, prev[1] * canvas.height);
      ctx.lineTo(pt[0] * canvas.width, pt[1] * canvas.height);
      ctx.stroke();
    }

    // Stream chunk every 25 points so guessers watch strokes appear LIVE
    if (pts.length >= 25) {
      sendAction('add_stroke', { color, width: brushWidth, points: pts.slice() });
      livePointsRef.current = [pt];
    }
  };

  const handlePointerUp = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    if (livePointsRef.current.length > 0 && isArtist && phase === 'DRAWING') {
      sendAction('add_stroke', { color, width: brushWidth, points: livePointsRef.current.slice() });
    }
    livePointsRef.current = [];
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="rounded-2xl sm:rounded-3xl border border-pink-400/40 bg-gradient-to-r from-fuchsia-950 via-indigo-950 to-cyan-950 p-3.5 sm:p-4 text-white flex flex-wrap items-center justify-between gap-2 shadow-xl">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-widest text-pink-300">
            <Palette className="w-4 h-4" />
            <span>
              {pick('DRAW & GUESS', 'ছবি এঁকে বলো')} · {turnNumber}/{totalTurns}
            </span>
          </div>
          <div className="text-xs text-slate-200 mt-0.5">
            {pick('Artist:', 'আঁকিয়ে:')} <strong className="text-white">{artist?.nickname || '...'}</strong>
            {wordHint && !isArtist && phase === 'DRAWING' && (
              <>
                {' '}· {pick('Hint:', 'ক্লু:')}{' '}
                <strong className="text-cyan-300">
                  {pick(wordHint.cat_en, wordHint.cat_bn)} ({wordHint.letter_count} {pick('letters', 'অক্ষর')})
                </strong>
              </>
            )}
          </div>
        </div>
        <TimerPill timer={timer} />
      </div>

      {/* PHASE 1: ARTIST PICKS WORD */}
      {phase === 'WORD_PICK' && (
        <div className="glass-card rounded-3xl p-6 text-center space-y-4">
          {isArtist ? (
            <>
              <div className="text-4xl">🎨</div>
              <h2 className="font-display text-2xl font-bold">
                {pick('Pick a Secret Word to Draw!', 'আঁকার জন্য একটি গোপন শব্দ বেছে নাও!')}
              </h2>
              <div className="grid sm:grid-cols-3 gap-3">
                {wordOptions.map((opt, idx) => (
                  <button
                    key={opt.en}
                    type="button"
                    onClick={() => {
                      soundEngine.pop();
                      sendAction('pick_word', { option_index: idx });
                    }}
                    className="btn-tactile rounded-2xl border-2 border-pink-400/40 bg-gradient-to-br from-fuchsia-900/60 to-indigo-900/60 p-4 text-white hover:border-amber-300 cursor-pointer"
                  >
                    <div className="text-[11px] font-bold uppercase text-pink-200">
                      {pick(opt.cat_en, opt.cat_bn)}
                    </div>
                    <div className="font-display text-xl font-bold mt-1">{pick(opt.en, opt.bn)}</div>
                    <div className="text-xs text-white/75">{pick(opt.bn, opt.en)}</div>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <div className="py-6 space-y-2">
              <div className="text-4xl">🖌️</div>
              <h2 className="font-display text-xl font-bold">
                {pick(
                  `${artist?.nickname || 'Artist'} is choosing a secret word...`,
                  `${artist?.nickname || 'আঁকিয়ে'} আঁকার জন্য শব্দ বেছে নিচ্ছে...`
                )}
              </h2>
            </div>
          )}
        </div>
      )}

      {/* PHASE 2: LIVE DRAWING & GUESSING */}
      {phase === 'DRAWING' && (
        <div className="grid gap-4 lg:grid-cols-12 items-start">
          {/* Canvas Column */}
          <div className="lg:col-span-8 space-y-3">
            {isArtist && secretWord && (
              <div className="rounded-2xl border border-amber-400/50 bg-amber-500/15 px-4 py-2.5 flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-amber-300">
                  🤫 {pick('DRAW THIS WORD:', 'এই শব্দটি আঁকো:')}
                </span>
                <span className="font-display text-lg sm:text-xl font-bold text-white">
                  {pick(secretWord.en, secretWord.bn)} ({pick(secretWord.bn, secretWord.en)})
                </span>
              </div>
            )}

            <div className="glass-card rounded-3xl p-2.5 sm:p-3">
              <canvas
                ref={canvasRef}
                width={640}
                height={420}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                className={`w-full aspect-[16/10] rounded-2xl border-2 border-white/15 bg-slate-950 touch-none ${
                  isArtist ? 'cursor-crosshair' : 'cursor-default'
                }`}
              />

              {isArtist && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {PALETTE.map((col) => (
                      <button
                        key={col}
                        type="button"
                        onClick={() => setColor(col)}
                        className={`h-7 w-7 rounded-full border-2 cursor-pointer transition-transform ${
                          color === col ? 'border-amber-300 scale-115' : 'border-white/25'
                        }`}
                        style={{ backgroundColor: col }}
                        aria-label={`Color ${col}`}
                      />
                    ))}
                    <button
                      type="button"
                      onClick={() => setColor('#0F172A')}
                      className={`rounded-xl border px-2.5 py-1 text-xs font-bold inline-flex items-center gap-1 cursor-pointer ${
                        color === '#0F172A'
                          ? 'border-amber-300 bg-amber-500/20 text-amber-200'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]'
                      }`}
                    >
                      <Eraser className="w-3.5 h-3.5" />
                      {pick('Erase', 'মুছুন')}
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {[4, 8, 14].map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => setBrushWidth(sz)}
                        className={`rounded-lg px-2 py-1 text-[11px] font-bold border cursor-pointer ${
                          brushWidth === sz
                            ? 'border-pink-400 bg-pink-500/20 text-pink-200'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]'
                        }`}
                      >
                        {sz === 4 ? 'S' : sz === 8 ? 'M' : 'L'}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => sendAction('undo_stroke')}
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2 hover:bg-white/10 cursor-pointer"
                      title={pick('Undo', 'আনডু')}
                    >
                      <Undo2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => sendAction('clear_canvas')}
                      className="rounded-xl border border-rose-500/35 bg-rose-500/15 p-2 text-rose-300 hover:bg-rose-500/25 cursor-pointer"
                      title={pick('Clear', 'সব মুছুন')}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Guess Feed + Input Column */}
          <div className="lg:col-span-4 glass-card rounded-3xl p-4 space-y-3">
            <div className="flex items-center justify-between text-xs font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
              <span>{pick('Live Guesses', 'লাইভ অনুমান')}</span>
              <span className="text-emerald-400">
                ✓ {guessedIds.length}/{Math.max(1, players.length - 1)}
              </span>
            </div>

            <div className="h-52 overflow-y-auto space-y-1.5 pr-1">
              {guesses.length === 0 ? (
                <p className="text-xs text-[var(--text-secondary)] text-center py-8">
                  {pick('Guesses appear here live!', 'সবার অনুমান এখানে দেখা যাবে!')}
                </p>
              ) : (
                guesses.map((g, i) => (
                  <div
                    key={i}
                    className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${
                      g.correct
                        ? 'bg-emerald-500/20 border border-emerald-400/40 text-emerald-300'
                        : 'bg-[var(--bg-canvas)]'
                    }`}
                  >
                    {g.correct ? (
                      <span>🎉 {g.nickname} {pick('guessed it!', 'সঠিক ধরে ফেলেছে!')}</span>
                    ) : (
                      <>
                        <strong className="text-amber-300">{g.nickname}:</strong> {g.text}
                      </>
                    )}
                  </div>
                ))
              )}
            </div>

            {!isArtist && (
              hasGuessed ? (
                <div className="rounded-xl bg-emerald-500/20 border border-emerald-400/40 p-3 text-center text-xs font-bold text-emerald-300">
                  ✓ {pick('You nailed it! Waiting for others...', 'দারুণ! আপনি সঠিক উত্তর দিয়েছেন!')}
                </div>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!guessText.trim()) return;
                    soundEngine.pop();
                    sendAction('submit_guess', { guess: guessText.trim() });
                    setGuessText('');
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    maxLength={50}
                    value={guessText}
                    onChange={(e) => setGuessText(e.target.value)}
                    placeholder={pick('Guess (EN / বাংলা / Banglish)...', 'অনুমান লিখুন...')}
                    className="flex-1 min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2.5 text-xs sm:text-sm font-bold outline-none focus:border-pink-400"
                  />
                  <PartyButton type="submit" size="sm" variant="coral">
                    <Send className="w-4 h-4" />
                  </PartyButton>
                </form>
              )
            )}

            {you.is_host && (
              <PartyButton size="sm" variant="secondary" className="w-full" onClick={() => sendAction('advance_phase')}>
                {pick('Reveal Word & End Turn', 'শব্দ দেখিয়ে পালা শেষ করুন')}
              </PartyButton>
            )}
          </div>
        </div>
      )}

      {/* PHASE 3: TURN REVEAL */}
      {phase === 'TURN_REVEAL' && revealedWord && (
        <div className="glass-card rounded-3xl p-6 text-center space-y-4 border-2 border-cyan-400/50">
          <div className="text-4xl">🎨✨</div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-cyan-300">
              {pick('THE SECRET WORD WAS', 'আসল শব্দটি ছিল')}
            </p>
            <h2 className="font-display text-3xl font-bold mt-1">
              {pick(revealedWord.en, revealedWord.bn)}{' '}
              <span className="text-lg text-[var(--text-secondary)]">({pick(revealedWord.bn, revealedWord.en)})</span>
            </h2>
          </div>

          <div className="max-w-md mx-auto space-y-1.5 text-left">
            {players
              .slice()
              .sort((a, b) => (scores[b.id] || 0) - (scores[a.id] || 0))
              .slice(0, 8)
              .map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded-xl bg-[var(--bg-canvas)] px-3 py-2 text-xs font-bold"
                >
                  <span className="flex items-center gap-2">
                    <PlayerAvatar avatarId={p.avatar_id} size="xs" />
                    {p.nickname}
                  </span>
                  <span className="font-display text-amber-400">{scores[p.id] || 0} pts</span>
                </div>
              ))}
          </div>

          {you.is_host && (
            <PartyButton size="lg" variant="primary" onClick={() => sendAction('next_turn')}>
              {turnNumber >= totalTurns
                ? pick('See Final Results', 'চূড়ান্ত ফলাফল দেখুন')
                : pick('Next Artist →', 'পরের আঁকিয়ে →')}
            </PartyButton>
          )}
        </div>
      )}
    </div>
  );
};
