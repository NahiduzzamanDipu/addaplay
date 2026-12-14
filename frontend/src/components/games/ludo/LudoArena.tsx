import React from 'react';
import { motion } from 'framer-motion';
import { Dices, Star, Trophy, Users } from 'lucide-react';
import { PartyButton, TimerPill } from '../../ui/Primitives';
import { PlayerAvatar } from '../../../lib/avatars';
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

type HouseColor = 'red' | 'green' | 'yellow' | 'blue';

// Exact 52-cell clockwise outer loop on a 15x15 Ludo board: [row, col]
const OUTER_LOOP: Array<[number, number]> = [
  [6, 1], [6, 2], [6, 3], [6, 4], [6, 5],
  [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6],
  [0, 7], [0, 8],
  [1, 8], [2, 8], [3, 8], [4, 8], [5, 8],
  [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14],
  [7, 14], [8, 14],
  [8, 13], [8, 12], [8, 11], [8, 10], [8, 9],
  [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8],
  [14, 7], [14, 6],
  [13, 6], [12, 6], [11, 6], [10, 6], [9, 6],
  [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0],
  [7, 0], [6, 0],
];

const START_OFFSET: Record<HouseColor, number> = { red: 0, green: 13, yellow: 26, blue: 39 };
const STAR_INDICES = new Set([0, 8, 13, 21, 26, 34, 39, 47]);

const HOME_STRETCH: Record<HouseColor, Array<[number, number]>> = {
  red: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]],
  green: [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]],
  yellow: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]],
  blue: [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]],
};

const YARD_SLOTS: Record<HouseColor, Array<[number, number]>> = {
  red: [[1.7, 1.7], [1.7, 3.7], [3.7, 1.7], [3.7, 3.7]],
  green: [[1.7, 10.7], [1.7, 12.7], [3.7, 10.7], [3.7, 12.7]],
  yellow: [[10.7, 10.7], [10.7, 12.7], [12.7, 10.7], [12.7, 12.7]],
  blue: [[10.7, 1.7], [10.7, 3.7], [12.7, 1.7], [12.7, 3.7]],
};

const FINISH_SLOTS: Record<HouseColor, Array<[number, number]>> = {
  red: [[6.6, 6.2], [7.0, 6.2], [7.4, 6.2], [7.0, 6.5]],
  green: [[6.2, 6.6], [6.2, 7.0], [6.2, 7.4], [6.5, 7.0]],
  yellow: [[6.6, 7.8], [7.0, 7.8], [7.4, 7.8], [7.0, 7.5]],
  blue: [[7.8, 6.6], [7.8, 7.0], [7.8, 7.4], [7.5, 7.0]],
};

const HOUSE_STYLE: Record<
  HouseColor,
  { fill: string; light: string; border: string; badge: string; en: string; bn: string }
> = {
  red: {
    fill: '#EF4444',
    light: '#FCA5A5',
    border: 'border-red-500',
    badge: 'bg-red-500/20 text-red-300 border-red-400/50',
    en: 'Red',
    bn: 'লাল',
  },
  green: {
    fill: '#10B981',
    light: '#6EE7B7',
    border: 'border-emerald-500',
    badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/50',
    en: 'Green',
    bn: 'সবুজ',
  },
  yellow: {
    fill: '#F59E0B',
    light: '#FDE68A',
    border: 'border-amber-400',
    badge: 'bg-amber-500/20 text-amber-300 border-amber-400/50',
    en: 'Yellow',
    bn: 'হলুদ',
  },
  blue: {
    fill: '#3B82F6',
    light: '#93C5FD',
    border: 'border-blue-500',
    badge: 'bg-blue-500/20 text-blue-300 border-blue-400/50',
    en: 'Blue',
    bn: 'নীল',
  },
};

const DICE_GLYPHS = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];

function tokenCoords(color: HouseColor, progress: number, tokenIdx: number): [number, number] {
  if (progress < 0) return YARD_SLOTS[color][tokenIdx];
  if (progress <= 50) {
    const g = (START_OFFSET[color] + progress) % 52;
    return OUTER_LOOP[g];
  }
  if (progress <= 55) return HOME_STRETCH[color][progress - 51];
  return FINISH_SLOTS[color][tokenIdx];
}

export const LudoArena: React.FC<Props> = ({
  publicState,
  privateState,
  players,
  you,
  timer,
  sendAction,
}) => {
  const { pick } = useT();

  const step = String(publicState.step || 'ROLL');
  const isTeamMode = Boolean(publicState.is_team_mode);
  const activeHouses = ((publicState.active_houses as HouseColor[]) || ['red', 'yellow']);
  const houses = (publicState.houses as Record<HouseColor, string[]>) || {};
  const currentHouse = (publicState.current_house as HouseColor) || 'red';
  const currentPlayerId = String(publicState.current_player_id || '');
  const tokens = (publicState.tokens as Record<HouseColor, number[]>) || {};
  const finishedCounts = (publicState.finished_counts as Record<HouseColor, number>) || {};
  const tokensToWin = Number(publicState.tokens_to_win || 2);
  const lastDice = publicState.last_dice as number | null;
  const movableIndices = (publicState.movable_indices as number[]) || [];
  const lastEn = String(publicState.last_action_en || '');
  const lastBn = String(publicState.last_action_bn || '');

  const myHouse = (privateState.my_house as HouseColor) || 'red';
  const isMyTurn = Boolean(privateState.is_my_turn);
  const canRoll = Boolean(privateState.can_roll);
  const canMove = Boolean(privateState.can_move);

  const playerMap = Object.fromEntries(players.map((p) => [p.id, p]));
  const currentPlayer = playerMap[currentPlayerId];
  const curStyle = HOUSE_STYLE[currentHouse] || HOUSE_STYLE.red;

  // Group tokens occupying same cell so we can slightly offset overlapping pins
  const allTokenRenderItems: Array<{
    color: HouseColor;
    idx: number;
    row: number;
    col: number;
    progress: number;
    clickable: boolean;
  }> = [];

  const cellBuckets: Record<string, number> = {};
  for (const color of activeHouses) {
    const tlist = tokens[color] || [-1, -1, -1, -1];
    tlist.forEach((prog, idx) => {
      const [r, c] = tokenCoords(color, prog, idx);
      const key = `${r.toFixed(1)},${c.toFixed(1)}`;
      const seen = cellBuckets[key] || 0;
      cellBuckets[key] = seen + 1;
      const offsetX = seen > 0 ? ((seen % 2 === 1 ? 1 : -1) * 0.14) : 0;
      const offsetY = seen > 1 ? 0.14 : 0;
      const clickable =
        color === currentHouse &&
        step === 'MOVE' &&
        (canMove || you.is_host) &&
        movableIndices.includes(idx);
      allTokenRenderItems.push({
        color,
        idx,
        row: r + offsetY,
        col: c + offsetX,
        progress: prog,
        clickable,
      });
    });
  }

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div className="rounded-2xl sm:rounded-3xl border border-amber-400/35 bg-gradient-to-r from-red-950 via-slate-950 to-blue-950 p-3.5 sm:p-4 text-white flex flex-wrap items-center justify-between gap-2 shadow-xl">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-widest text-amber-300">
            <Dices className="w-4 h-4" />
            <span>
              {pick('LUDO ADDA', 'লুডু আড্ডা')} · {isTeamMode ? pick('4-Team Mode', 'টিম লুডু') : pick('Classic', 'ক্লাসিক')}
            </span>
          </div>
          <div className="text-xs text-slate-200 mt-1">{pick(lastEn, lastBn)}</div>
        </div>
        <div className="flex items-center gap-2">
          <span className={`rounded-full border px-2.5 py-1 text-[11px] font-extrabold ${HOUSE_STYLE[myHouse].badge}`}>
            {pick('Your House:', 'আপনার দল:')} {pick(HOUSE_STYLE[myHouse].en, HOUSE_STYLE[myHouse].bn)}
          </span>
          <TimerPill timer={timer} />
        </div>
      </div>

      {/* House Score Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {activeHouses.map((color) => {
          const st = HOUSE_STYLE[color];
          const isTurn = color === currentHouse;
          const mems = houses[color] || [];
          const done = finishedCounts[color] || 0;
          return (
            <div
              key={color}
              className={`rounded-2xl border-2 p-2.5 transition-all ${
                isTurn ? `${st.border} bg-white/10 shadow-lg` : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] opacity-85'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold">
                  <span className="h-3 w-3 rounded-full" style={{ backgroundColor: st.fill }} />
                  {pick(st.en, st.bn)}
                </span>
                <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-amber-400">
                  <Trophy className="w-3 h-3" />
                  {done}/{tokensToWin}
                </span>
              </div>
              <div className="mt-1.5 flex items-center gap-1 text-[10px] text-[var(--text-secondary)] truncate">
                <Users className="w-3 h-3 shrink-0" />
                <span className="truncate">
                  {mems.map((pid) => playerMap[pid]?.nickname).filter(Boolean).join(', ')}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Main Board + Controls Grid */}
      <div className="grid gap-4 lg:grid-cols-12 items-start">
        {/* Interactive 15x15 SVG Ludo Board */}
        <div className="lg:col-span-7 glass-card rounded-3xl p-2.5 sm:p-4">
          <svg
            viewBox="0 0 15 15"
            className="w-full max-w-[480px] mx-auto rounded-2xl border-2 border-white/20 bg-slate-950 shadow-2xl select-none"
          >
            {/* Base cells for track */}
            {OUTER_LOOP.map(([r, c], idx) => {
              let fill = '#1E293B';
              if (idx === 0) fill = HOUSE_STYLE.red.fill;
              else if (idx === 13) fill = HOUSE_STYLE.green.fill;
              else if (idx === 26) fill = HOUSE_STYLE.yellow.fill;
              else if (idx === 39) fill = HOUSE_STYLE.blue.fill;
              else if (STAR_INDICES.has(idx)) fill = '#334155';
              return (
                <g key={`track-${idx}`}>
                  <rect x={c} y={r} width={1} height={1} fill={fill} stroke="#0F172A" strokeWidth={0.05} />
                  {STAR_INDICES.has(idx) && (
                    <text
                      x={c + 0.5}
                      y={r + 0.68}
                      textAnchor="middle"
                      fontSize={0.55}
                      fill="#FDE047"
                      opacity={0.95}
                    >
                      ★
                    </text>
                  )}
                </g>
              );
            })}

            {/* Colored Home Stretches */}
            {(Object.keys(HOME_STRETCH) as HouseColor[]).map((color) =>
              HOME_STRETCH[color].map(([r, c], i) => (
                <rect
                  key={`hs-${color}-${i}`}
                  x={c}
                  y={r}
                  width={1}
                  height={1}
                  fill={HOUSE_STYLE[color].fill}
                  fillOpacity={0.78}
                  stroke="#0F172A"
                  strokeWidth={0.05}
                />
              ))
            )}

            {/* 4 Corner Home Yards */}
            <g>
              <rect x={0} y={0} width={6} height={6} fill={HOUSE_STYLE.red.fill} fillOpacity={0.85} stroke="#0F172A" strokeWidth={0.08} />
              <rect x={0.75} y={0.75} width={4.5} height={4.5} rx={0.45} fill="#0F172A" fillOpacity={0.82} />

              <rect x={9} y={0} width={6} height={6} fill={HOUSE_STYLE.green.fill} fillOpacity={0.85} stroke="#0F172A" strokeWidth={0.08} />
              <rect x={9.75} y={0.75} width={4.5} height={4.5} rx={0.45} fill="#0F172A" fillOpacity={0.82} />

              <rect x={9} y={9} width={6} height={6} fill={HOUSE_STYLE.yellow.fill} fillOpacity={0.85} stroke="#0F172A" strokeWidth={0.08} />
              <rect x={9.75} y={9.75} width={4.5} height={4.5} rx={0.45} fill="#0F172A" fillOpacity={0.82} />

              <rect x={0} y={9} width={6} height={6} fill={HOUSE_STYLE.blue.fill} fillOpacity={0.85} stroke="#0F172A" strokeWidth={0.08} />
              <rect x={0.75} y={9.75} width={4.5} height={4.5} rx={0.45} fill="#0F172A" fillOpacity={0.82} />
            </g>

            {/* Yard Pad Circles */}
            {(Object.keys(YARD_SLOTS) as HouseColor[]).map((color) =>
              YARD_SLOTS[color].map(([r, c], i) => (
                <circle
                  key={`pad-${color}-${i}`}
                  cx={c + 0.5}
                  cy={r + 0.5}
                  r={0.44}
                  fill={HOUSE_STYLE[color].fill}
                  fillOpacity={0.22}
                  stroke={HOUSE_STYLE[color].fill}
                  strokeWidth={0.07}
                />
              ))
            )}

            {/* Center 4 Home Triangles */}
            <polygon points="6,6 7.5,7.5 6,9" fill={HOUSE_STYLE.red.fill} stroke="#0F172A" strokeWidth={0.06} />
            <polygon points="6,6 9,6 7.5,7.5" fill={HOUSE_STYLE.green.fill} stroke="#0F172A" strokeWidth={0.06} />
            <polygon points="9,6 9,9 7.5,7.5" fill={HOUSE_STYLE.yellow.fill} stroke="#0F172A" strokeWidth={0.06} />
            <polygon points="6,9 9,9 7.5,7.5" fill={HOUSE_STYLE.blue.fill} stroke="#0F172A" strokeWidth={0.06} />
            <text x={7.5} y={7.7} textAnchor="middle" fontSize={0.7} fill="#FFF">
              👑
            </text>

            {/* Live Tokens */}
            {allTokenRenderItems.map((tok) => {
              const st = HOUSE_STYLE[tok.color];
              const cx = tok.col + 0.5;
              const cy = tok.row + 0.5;
              return (
                <g
                  key={`tok-${tok.color}-${tok.idx}`}
                  onClick={() => {
                    if (!tok.clickable) return;
                    soundEngine.pop();
                    sendAction('move_token', { token_index: tok.idx });
                  }}
                  style={{ cursor: tok.clickable ? 'pointer' : 'default' }}
                >
                  {tok.clickable && (
                    <circle
                      cx={cx}
                      cy={cy}
                      r={0.48}
                      fill="none"
                      stroke="#FDE047"
                      strokeWidth={0.12}
                      opacity={0.95}
                    />
                  )}
                  <circle
                    cx={cx}
                    cy={cy}
                    r={0.34}
                    fill={st.fill}
                    stroke="#FFFFFF"
                    strokeWidth={0.08}
                  />
                  <text
                    x={cx}
                    y={cy + 0.13}
                    textAnchor="middle"
                    fontSize={0.35}
                    fontWeight={800}
                    fill="#FFFFFF"
                  >
                    {tok.idx + 1}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Turn & Dice Control Card */}
        <div className="lg:col-span-5 space-y-3">
          <div className={`glass-card rounded-3xl p-5 text-center space-y-4 border-2 ${curStyle.border}`}>
            {currentPlayer && (
              <div className="flex items-center justify-center gap-3">
                <PlayerAvatar avatarId={currentPlayer.avatar_id} size="md" highlight={isMyTurn} />
                <div className="text-left">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-400">
                    {isMyTurn ? pick('YOUR TURN!', 'আপনার চাল!') : pick('ACTIVE ROLLER', 'এখন খেলছে')}
                  </div>
                  <div className="font-display text-xl font-bold">{currentPlayer.nickname}</div>
                  <div className="text-xs text-[var(--text-secondary)]">
                    {pick(curStyle.en, curStyle.bn)} {pick('House', 'দল')}
                  </div>
                </div>
              </div>
            )}

            {/* Animated Dice Display */}
            <motion.div
              key={`${lastDice}-${step}`}
              initial={{ scale: 0.75, rotate: -18 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: 'spring', stiffness: 320, damping: 18 }}
              className="mx-auto flex h-24 w-24 items-center justify-center rounded-3xl border-2 border-amber-400/50 bg-[var(--bg-canvas)] shadow-inner"
            >
              <span className="text-6xl leading-none select-none">
                {lastDice ? DICE_GLYPHS[lastDice] : '🎲'}
              </span>
            </motion.div>

            {step === 'ROLL' ? (
              canRoll || you.is_host ? (
                <PartyButton
                  size="lg"
                  variant="coral"
                  className="w-full"
                  onClick={() => {
                    soundEngine.spinClick();
                    sendAction('roll_dice');
                  }}
                >
                  <Dices className="w-5 h-5" />
                  {canRoll
                    ? pick('Roll Dice!', 'ছক্কা চালুন!')
                    : pick(`Roll for ${currentPlayer?.nickname || 'Player'} (Host)`, 'হোস্ট হয়ে চাল দিন')}
                </PartyButton>
              ) : (
                <div className="rounded-2xl bg-white/5 border border-[var(--border-subtle)] p-3 text-xs font-bold text-[var(--text-secondary)]">
                  {pick(
                    `Waiting for ${currentPlayer?.nickname || '...'} to roll...`,
                    `${currentPlayer?.nickname || '...'} ছক্কা চালার অপেক্ষায়...`
                  )}
                </div>
              )
            ) : (
              <div className="space-y-2.5">
                <div className="text-xs font-bold text-amber-300">
                  {pick(
                    `Rolled ${lastDice}! Tap a glowing token on the board or pick below:`,
                    `${lastDice} উঠেছে! বোর্ডে উজ্জ্বল গুটিতে ট্যাপ করুন অথবা নিচে বেছে নিন:`
                  )}
                </div>
                {(canMove || you.is_host) && (
                  <div className="grid grid-cols-2 gap-2">
                    {movableIndices.map((idx) => {
                      const prog = (tokens[currentHouse] || [])[idx] ?? -1;
                      return (
                        <PartyButton
                          key={idx}
                          size="sm"
                          variant="emerald"
                          onClick={() => {
                            soundEngine.pop();
                            sendAction('move_token', { token_index: idx });
                          }}
                        >
                          {pick(`Token #${idx + 1}`, `গুটি #${idx + 1}`)}{' '}
                          <span className="opacity-80 text-[11px]">
                            ({prog === -1 ? pick('Launch', 'বের করুন') : `${prog}/56`})
                          </span>
                        </PartyButton>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center justify-center gap-1.5 text-[11px] text-[var(--text-secondary)] pt-1">
              <Star className="w-3.5 h-3.5 text-amber-400" />
              <span>
                {pick('★ Star squares are safe from capture!', '★ স্টার ঘরে কোনো গুটি কাটা যাবে না!')}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
