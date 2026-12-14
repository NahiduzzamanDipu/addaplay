import React from 'react';
import { motion } from 'framer-motion';
import { Dices, Trophy } from 'lucide-react';
import { PartyButton, TimerPill } from '../../ui/Primitives';
import { PlayerAvatar, getAvatar } from '../../../lib/avatars';
import { soundEngine } from '../../../lib/sound';
import { useT } from '../../../store/usePrefsStore';
import type { ActiveTimerInfo, RoomPlayer } from '../../../types';

interface Props {
  publicState: Record<string, unknown>;
  privateState: Record<string, unknown>;
  players: RoomPlayer[];
  you: RoomPlayer;
  timer: ActiveTimerInfo | null;
  sendAction: (action: string, data?: Record<string, unknown>) => void;
}

const DICE_GLYPHS = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];

function tileToXY(tile: number): [number, number] {
  // 1..100 zig-zag (boustrophedon) on 10x10 board (0..9, 0..9)
  const clamped = Math.max(1, Math.min(100, tile));
  const zeroBased = clamped - 1;
  const rowFromBottom = Math.floor(zeroBased / 10);
  const colInRow = zeroBased % 10;
  const col = rowFromBottom % 2 === 0 ? colInRow : 9 - colInRow;
  const row = 9 - rowFromBottom;
  return [col + 0.5, row + 0.5];
}

export const SnakesAndLaddersArena: React.FC<Props> = ({
  publicState,
  privateState,
  players,
  you,
  timer,
  sendAction,
}) => {
  const { pick } = useT();

  const currentTurnId = String(publicState.current_turn_player_id || '');
  const positions = (publicState.positions as Record<string, number>) || {};
  const ladders = (publicState.ladders as Record<string, number>) || {};
  const snakes = (publicState.snakes as Record<string, number>) || {};
  const lastDice = publicState.last_dice as number | null;
  const lastEn = String(publicState.last_action_en || '');
  const lastBn = String(publicState.last_action_bn || '');

  const isMyTurn = Boolean(privateState.is_my_turn);
  const myPos = Number(privateState.my_position || 0);

  const playerMap = Object.fromEntries(players.map((p) => [p.id, p]));
  const currentPlayer = playerMap[currentTurnId];

  // Build 100 cells top-left to bottom-right
  const boardTiles: Array<{ num: number; row: number; col: number }> = [];
  for (let r = 0; r < 10; r++) {
    const rowFromBottom = 9 - r;
    for (let c = 0; c < 10; c++) {
      const colInRow = rowFromBottom % 2 === 0 ? c : 9 - c;
      const num = rowFromBottom * 10 + colInRow + 1;
      boardTiles.push({ num, row: r, col: c });
    }
  }

  // Group players on each tile
  const playersByTile: Record<number, RoomPlayer[]> = {};
  for (const p of players) {
    const pos = positions[p.id] || 0;
    if (pos >= 1 && pos <= 100) {
      if (!playersByTile[pos]) playersByTile[pos] = [];
      playersByTile[pos].push(p);
    }
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="rounded-2xl sm:rounded-3xl border border-emerald-400/40 bg-gradient-to-r from-emerald-950 via-teal-950 to-amber-950 p-3.5 sm:p-4 text-white flex flex-wrap items-center justify-between gap-2 shadow-xl">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-widest text-emerald-300">
            <span>🐍🪜</span>
            <span>{pick('SNAKES & LADDERS · RACE TO 100', 'সাপ-লুডু · ১০০ ঘরের দৌড়')}</span>
          </div>
          <div className="text-xs text-slate-200 mt-1">{pick(lastEn, lastBn)}</div>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-amber-500/20 border border-amber-400/40 px-2.5 py-1 text-[11px] font-extrabold text-amber-300">
            {pick('You:', 'আপনি:')} #{myPos}
          </span>
          <TimerPill timer={timer} />
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-12 items-start">
        {/* 10x10 SVG Board */}
        <div className="lg:col-span-7 glass-card rounded-3xl p-2.5 sm:p-4">
          <svg
            viewBox="0 0 10 10"
            className="w-full max-w-[480px] mx-auto rounded-2xl border-2 border-emerald-400/35 bg-slate-950 shadow-2xl select-none"
          >
            {/* 100 numbered squares */}
            {boardTiles.map(({ num, row, col }) => {
              const isLadderStart = String(num) in ladders;
              const isSnakeHead = String(num) in snakes;
              const checker = (row + col) % 2 === 0;
              let fill = checker ? '#1E293B' : '#0F172A';
              if (num === 100) fill = '#D97706';
              else if (isLadderStart) fill = '#065F46';
              else if (isSnakeHead) fill = '#7F1D1D';

              return (
                <g key={num}>
                  <rect x={col} y={row} width={1} height={1} fill={fill} stroke="#334155" strokeWidth={0.03} />
                  <text
                    x={col + 0.12}
                    y={row + 0.28}
                    fontSize={0.22}
                    fontWeight={700}
                    fill={num === 100 ? '#FEF08A' : '#94A3B8'}
                  >
                    {num === 100 ? '🏆' : num}
                  </text>
                </g>
              );
            })}

            {/* Ladders overlay */}
            {Object.entries(ladders).map(([fromStr, toNum]) => {
              const [x1, y1] = tileToXY(Number(fromStr));
              const [x2, y2] = tileToXY(Number(toNum));
              return (
                <g key={`lad-${fromStr}`} opacity={0.85}>
                  <line x1={x1 - 0.08} y1={y1} x2={x2 - 0.08} y2={y2} stroke="#34D399" strokeWidth={0.08} strokeLinecap="round" />
                  <line x1={x1 + 0.08} y1={y1} x2={x2 + 0.08} y2={y2} stroke="#34D399" strokeWidth={0.08} strokeLinecap="round" />
                  <line
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke="#A7F3D0"
                    strokeWidth={0.14}
                    strokeDasharray="0.06 0.28"
                  />
                </g>
              );
            })}

            {/* Snakes overlay */}
            {Object.entries(snakes).map(([headStr, tailNum]) => {
              const [x1, y1] = tileToXY(Number(headStr));
              const [x2, y2] = tileToXY(Number(tailNum));
              const mx = (x1 + x2) / 2 + 0.45;
              const my = (y1 + y2) / 2;
              return (
                <g key={`snk-${headStr}`} opacity={0.88}>
                  <path
                    d={`M ${x1} ${y1} Q ${mx} ${my} ${x2} ${y2}`}
                    fill="none"
                    stroke="#F43F5E"
                    strokeWidth={0.13}
                    strokeLinecap="round"
                  />
                  <circle cx={x1} cy={y1} r={0.15} fill="#FB7185" />
                </g>
              );
            })}

            {/* Player avatar pins */}
            {Object.entries(playersByTile).map(([tileStr, plist]) => {
              const [bx, by] = tileToXY(Number(tileStr));
              return plist.slice(0, 4).map((p, idx) => {
                const dx = plist.length > 1 ? ((idx % 2 === 0 ? -1 : 1) * 0.2) : 0;
                const dy = plist.length > 2 ? (idx < 2 ? -0.15 : 0.18) : 0.1;
                const spec = getAvatar(p.avatar_id);
                const isTurn = p.id === currentTurnId;
                return (
                  <g key={p.id}>
                    <circle
                      cx={bx + dx}
                      cy={by + dy}
                      r={0.28}
                      fill={isTurn ? '#F59E0B' : '#0F172A'}
                      stroke={p.id === you.id ? '#38BDF8' : '#FFFFFF'}
                      strokeWidth={0.05}
                    />
                    <text
                      x={bx + dx}
                      y={by + dy + 0.12}
                      textAnchor="middle"
                      fontSize={0.32}
                    >
                      {spec.emoji}
                    </text>
                  </g>
                );
              });
            })}
          </svg>
        </div>

        {/* Dice + Live Race Leaderboard */}
        <div className="lg:col-span-5 space-y-4">
          <div className="glass-card rounded-3xl p-5 text-center space-y-4">
            {currentPlayer && (
              <div className="flex items-center justify-center gap-3">
                <PlayerAvatar avatarId={currentPlayer.avatar_id} size="md" highlight={isMyTurn} />
                <div className="text-left">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-400">
                    {isMyTurn ? pick('YOUR ROLL!', 'আপনার চাল!') : pick('NOW ROLLING', 'এখন ছক্কা চালছে')}
                  </div>
                  <div className="font-display text-xl font-bold">{currentPlayer.nickname}</div>
                </div>
              </div>
            )}

            <motion.div
              key={`${lastDice}-${currentTurnId}-${myPos}`}
              initial={{ scale: 0.75, rotate: -15 }}
              animate={{ scale: 1, rotate: 0 }}
              className="mx-auto flex h-24 w-24 items-center justify-center rounded-3xl border-2 border-emerald-400/50 bg-[var(--bg-canvas)] shadow-inner"
            >
              <span className="text-6xl leading-none select-none">
                {lastDice ? DICE_GLYPHS[lastDice] : '🎲'}
              </span>
            </motion.div>

            {isMyTurn || you.is_host ? (
              <PartyButton
                size="lg"
                variant="emerald"
                className="w-full"
                onClick={() => {
                  soundEngine.spinClick();
                  sendAction('roll_dice');
                }}
              >
                <Dices className="w-5 h-5" />
                {isMyTurn ? pick('Roll Dice!', 'ছক্কা চালুন!') : pick('Roll for Player (Host)', 'হোস্ট হয়ে চাল দিন')}
              </PartyButton>
            ) : (
              <div className="rounded-2xl bg-white/5 border border-[var(--border-subtle)] p-3 text-xs font-bold text-[var(--text-secondary)]">
                {pick(
                  `Waiting for ${currentPlayer?.nickname || '...'} to roll...`,
                  `${currentPlayer?.nickname || '...'} ছক্কা চালার অপেক্ষায়...`
                )}
              </div>
            )}
          </div>

          {/* Live Race Positions */}
          <div className="glass-card rounded-3xl p-4 space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
              <Trophy className="w-3.5 h-3.5 text-amber-400" />
              {pick('Race Leaderboard', 'দৌড়ের অবস্থান')}
            </div>
            <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
              {players
                .slice()
                .sort((a, b) => (positions[b.id] || 0) - (positions[a.id] || 0))
                .map((p) => {
                  const pos = positions[p.id] || 0;
                  return (
                    <div
                      key={p.id}
                      className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-bold ${
                        p.id === currentTurnId
                          ? 'border-amber-400 bg-amber-500/15'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <PlayerAvatar avatarId={p.avatar_id} size="xs" />
                        <span className="truncate">{p.nickname}</span>
                      </span>
                      <span className="font-display text-sm text-emerald-400 shrink-0">{pos}/100</span>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
