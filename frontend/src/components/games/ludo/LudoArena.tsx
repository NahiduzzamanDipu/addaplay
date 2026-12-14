import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Dices, HelpCircle, Home, Shield, Sparkles, Trophy, Users, Volume2, VolumeX, Vibrate } from 'lucide-react';
import { TimerPill } from '../../ui/Primitives';
import { PlayerAvatar } from '../../../lib/avatars';
import { soundEngine } from '../../../lib/sound';
import { usePrefsStore, useT } from '../../../store/usePrefsStore';
import type { ActiveTimerInfo, RoomPlayer } from '../../../types';
import {
  FINISH_PROGRESS,
  FINISH_SLOTS,
  HOME_PATHS,
  OUTER_LOOP,
  SAFE_TRACK_INDEXES,
  START_OFFSET,
  YARD_SLOTS,
  stackOffsets,
  tokenBoardPoint,
  tokenMovePath,
  type HouseColor,
} from './ludoBoard';
import './LudoArena.css';

interface Props {
  publicState: Record<string, unknown>;
  privateState: Record<string, unknown>;
  players: RoomPlayer[];
  you: RoomPlayer;
  timer: ActiveTimerInfo | null;
  sendAction: (action: string, data?: Record<string, unknown>) => void;
}

const HOUSE_ORDER: HouseColor[] = ['red', 'green', 'yellow', 'blue'];
const HOUSE_STYLE: Record<HouseColor, { fill: string; light: string; en: string; bn: string }> = {
  red: { fill: '#E4474F', light: '#FF9A91', en: 'Red', bn: 'লাল' },
  green: { fill: '#168E69', light: '#70E0B3', en: 'Green', bn: 'সবুজ' },
  yellow: { fill: '#E6AD2F', light: '#FFE18A', en: 'Yellow', bn: 'হলুদ' },
  blue: { fill: '#3978D4', light: '#9BC7FF', en: 'Blue', bn: 'নীল' },
};

const DICE_PIPS: Record<number, Array<[number, number]>> = {
  1: [[50, 50]],
  2: [[28, 28], [72, 72]],
  3: [[28, 28], [50, 50], [72, 72]],
  4: [[28, 28], [72, 28], [28, 72], [72, 72]],
  5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]],
  6: [[28, 25], [72, 25], [28, 50], [72, 50], [28, 75], [72, 75]],
};

type TokenMap = Record<string, number[]>;
type TokenRenderItem = {
  color: HouseColor;
  index: number;
  progress: number;
  row: number;
  col: number;
  radius: number;
  hitRadius: number;
  playable: boolean;
  owner: string;
  previousProgress: number;
};

function cloneTokenMap(tokens: TokenMap): TokenMap {
  return Object.fromEntries(Object.entries(tokens).map(([color, values]) => [color, [...values]]));
}

function getTokenProgressSteps(from: number, to: number): number[] {
  if (from === to) return [to];
  if (from < 0 && to === 0) return [-1, 0];
  if (from >= 0 && to > from) return Array.from({ length: to - from + 1 }, (_, i) => from + i + 1);
  return [to];
}

function makeTokenItems({
  houses,
  activeHouses,
  tokens,
  previousTokens,
  currentHouse,
  step,
  canMove,
  movableIndices,
  playerMap,
}: {
  houses: Record<string, string[]>;
  activeHouses: HouseColor[];
  tokens: TokenMap;
  previousTokens: TokenMap;
  currentHouse: HouseColor;
  step: string;
  canMove: boolean;
  movableIndices: number[];
  playerMap: Record<string, RoomPlayer>;
}): TokenRenderItem[] {
  const buckets = new Map<string, Array<Omit<TokenRenderItem, 'row' | 'col' | 'radius' | 'hitRadius'>>>();
  for (const color of activeHouses) {
    const tokenProgresses = tokens[color] || [-1, -1, -1, -1];
    tokenProgresses.forEach((progress, index) => {
      const [row, col] = tokenBoardPoint(color, progress, index);
      const key = `${row.toFixed(3)},${col.toFixed(3)}`;
      const item = {
        color,
        index,
        progress,
        playable: color === currentHouse && canMove && step === 'MOVE' && movableIndices.includes(index),
        owner: playerMap[houses[color]?.[0] || '']?.nickname || HOUSE_STYLE[color].en,
        previousProgress: previousTokens[color]?.[index] ?? progress,
      };
      buckets.set(key, [...(buckets.get(key) || []), item]);
    });
  }

  const items: TokenRenderItem[] = [];
  for (const bucket of buckets.values()) {
    const first = bucket[0];
    const [baseRow, baseCol] = tokenBoardPoint(first.color, first.progress, first.index);
    const offsets = stackOffsets(bucket.length);
    bucket.forEach((item, index) => {
      const offset = offsets[index];
      items.push({
        ...item,
        row: baseRow + offset.y,
        col: baseCol + offset.x,
        radius: item.progress === FINISH_PROGRESS ? Math.min(offset.radius, 0.16) : offset.radius,
        hitRadius: bucket.length === 1 ? 0.46 : Math.max(0.12, offset.radius * 0.92),
      });
    });
  }
  // Keep a currently selectable piece above its stack mates without raising every token.
  return items.sort((a, b) => Number(a.playable) - Number(b.playable));
}

export const LudoArena: React.FC<Props> = ({ publicState, privateState, players, you, timer, sendAction }) => {
  const { pick } = useT();
  const soundEnabled = usePrefsStore((state) => state.soundEnabled);
  const hapticsEnabled = usePrefsStore((state) => state.hapticsEnabled);
  const setSoundEnabled = usePrefsStore((state) => state.setSoundEnabled);
  const setHapticsEnabled = usePrefsStore((state) => state.setHapticsEnabled);
  const [systemReducedMotion, setSystemReducedMotion] = useState(false);
  const [rollPending, setRollPending] = useState(false);
  const [movePending, setMovePending] = useState(false);
  const [moving, setMoving] = useState(false);
  const [selectedToken, setSelectedToken] = useState<string | null>(null);
  const [displayTokens, setDisplayTokens] = useState<TokenMap>(() => cloneTokenMap((publicState.tokens as TokenMap) || {}));
  const displayTokensRef = useRef(displayTokens);
  const authoritativeTokensRef = useRef(cloneTokenMap((publicState.tokens as TokenMap) || {}));
  const movementTimersRef = useRef<Array<ReturnType<typeof window.setTimeout>>>([]);
  const rollPendingRef = useRef(false);
  const movePendingRef = useRef(false);
  const pendingTimersRef = useRef<Array<ReturnType<typeof window.setTimeout>>>([]);

  const step = String(publicState.step || 'ROLL');
  const phase = String(publicState.phase || 'PLAYING');
  const activeHouses = (publicState.active_houses as HouseColor[]) || ['red', 'yellow'];
  const houses = (publicState.houses as Record<string, string[]>) || {};
  const currentHouse = (publicState.current_house as HouseColor) || 'red';
  const currentPlayerId = String(publicState.current_player_id || '');
  const tokens = (publicState.tokens as TokenMap) || {};
  const finishedCounts = (publicState.finished_counts as Record<string, number>) || {};
  const settings = (publicState.settings as Record<string, unknown>) || {};
  const tokensToWin = Number(publicState.tokens_to_win || settings.tokens_to_win || 4);
  const lastDice = Number(publicState.last_dice || 0);
  const movableIndices = (publicState.movable_indices as number[]) || [];
  const safeSquares = (publicState.safe_global_squares as number[]) || SAFE_TRACK_INDEXES;
  const lastEn = String(publicState.last_action_en || '');
  const lastBn = String(publicState.last_action_bn || '');
  const myHouse = (privateState.my_house as HouseColor) || 'red';
  const isMyTurn = Boolean(privateState.is_my_turn) && currentPlayerId === you.id;
  const canRoll = Boolean(privateState.can_roll) && isMyTurn && step === 'ROLL';
  const canMove = Boolean(privateState.can_move) && isMyTurn && step === 'MOVE';
  const isTeamMode = Boolean(publicState.is_team_mode);
  const isReconnecting = you.connection_status !== 'connected';
  const reducedMotion = systemReducedMotion || (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true);
  const animationStepMs = settings.animation_speed === 'fast' ? 85 : settings.animation_speed === 'relaxed' ? 190 : 125;
  const tokenSignature = activeHouses.map((color) => `${color}:${(tokens[color] || []).join(',')}`).join('|');
  const playerMap = useMemo(() => Object.fromEntries(players.map((player) => [player.id, player])), [players]);
  const currentPlayer = playerMap[currentPlayerId];
  const myStyle = HOUSE_STYLE[myHouse] || HOUSE_STYLE.red;

  useEffect(() => {
    if (!window.matchMedia) return;
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setSystemReducedMotion(query.matches);
    update();
    query.addEventListener?.('change', update);
    return () => query.removeEventListener?.('change', update);
  }, []);

  // The server's token progress is the source of truth. Locally, replay each accepted
  // progress point in sequence so every client sees the same cell-by-cell route.
  useEffect(() => {
    movementTimersRef.current.forEach(window.clearTimeout);
    movementTimersRef.current = [];
    const nextTokens = cloneTokenMap(tokens);
    const sourceTokens = displayTokensRef.current;
    const moves = activeHouses.flatMap((color) => (nextTokens[color] || []).flatMap((target, index) => {
      const from = sourceTokens[color]?.[index] ?? target;
      return from === target ? [] : [{ color, index, from, target }];
    }));
    authoritativeTokensRef.current = nextTokens;
    if (moves.length === 0) {
      setMoving(false);
      return;
    }

    if (reducedMotion) {
      displayTokensRef.current = nextTokens;
      setDisplayTokens(nextTokens);
      setMoving(false);
      return;
    }

    setMoving(true);

    const setPieceProgress = (color: string, index: number, progress: number) => {
      const updated = cloneTokenMap(displayTokensRef.current);
      updated[color] = [...(updated[color] || [-1, -1, -1, -1])];
      updated[color][index] = progress;
      displayTokensRef.current = updated;
      setDisplayTokens(updated);
    };
    let longestMoveMs = 0;
    moves.forEach(({ color, index, from, target }) => {
      const progressSteps = getTokenProgressSteps(from, target);
      const isCapture = target === -1 && from >= 0;
      const stepDelay = isCapture ? Math.round(animationStepMs * 1.5) : animationStepMs;
      progressSteps.forEach((progress, stepIndex) => {
        if (stepIndex === 0) return;
        const delay = stepDelay * stepIndex;
        longestMoveMs = Math.max(longestMoveMs, delay);
        movementTimersRef.current.push(window.setTimeout(() => setPieceProgress(color, index, progress), delay));
      });
    });
    movementTimersRef.current.push(window.setTimeout(() => {
      displayTokensRef.current = nextTokens;
      setDisplayTokens(nextTokens);
      setMoving(false);
    }, longestMoveMs + 20));
    return () => movementTimersRef.current.forEach(window.clearTimeout);
  }, [tokenSignature, reducedMotion, animationStepMs]);

  useEffect(() => () => {
    movementTimersRef.current.forEach(window.clearTimeout);
    pendingTimersRef.current.forEach(window.clearTimeout);
  }, []);

  useEffect(() => {
    rollPendingRef.current = false;
    setRollPending(false);
    pendingTimersRef.current.forEach(window.clearTimeout);
    pendingTimersRef.current = [];
  }, [currentPlayerId, step, lastDice]);

  useEffect(() => {
    movePendingRef.current = false;
    setMovePending(false);
    setSelectedToken(null);
  }, [tokenSignature, currentPlayerId, step]);

  const houseCounts = useMemo(() => Object.fromEntries(HOUSE_ORDER.map((color) => {
    const pieces = tokens[color] || [-1, -1, -1, -1];
    return [color, {
      base: pieces.filter((progress) => progress < 0).length,
      board: pieces.filter((progress) => progress >= 0 && progress < FINISH_PROGRESS).length,
      home: pieces.filter((progress) => progress === FINISH_PROGRESS).length,
    }];
  })), [tokenSignature]);

  const previousTokens = authoritativeTokensRef.current;
  const tokenItems = makeTokenItems({
    houses,
    activeHouses,
    tokens: displayTokens,
    previousTokens,
    currentHouse,
    step,
    canMove,
    movableIndices,
    playerMap,
  });

  const requestRoll = () => {
    if (!canRoll || isReconnecting || rollPendingRef.current || movePendingRef.current) return;
    rollPendingRef.current = true;
    setRollPending(true);
    if (soundEnabled) soundEngine.spinClick();
    if (hapticsEnabled && typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate?.(12);
    sendAction('roll_dice');
    pendingTimersRef.current.push(window.setTimeout(() => {
      rollPendingRef.current = false;
      setRollPending(false);
    }, 8000));
  };

  const requestMove = (tokenColor: HouseColor, tokenIndex: number) => {
    if (tokenColor !== currentHouse || !canMove || isReconnecting || moving || movePendingRef.current || !movableIndices.includes(tokenIndex)) return;
    movePendingRef.current = true;
    setMovePending(true);
    setSelectedToken(`${tokenColor}-${tokenIndex}`);
    if (soundEnabled) soundEngine.pop();
    if (hapticsEnabled && typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate?.(16);
    sendAction('move_token', { token_index: tokenIndex });
    pendingTimersRef.current.push(window.setTimeout(() => {
      movePendingRef.current = false;
      setMovePending(false);
      setSelectedToken(null);
    }, 8000));
  };

  const diceValue = lastDice >= 1 && lastDice <= 6 ? lastDice : 0;
  const noValidMove = /no legal move|কোনো গুটি চালানো যাচ্ছে না/i.test(`${lastEn} ${lastBn}`);
  const extraTurn = isMyTurn && (/bonus roll|আবার চাল/i.test(`${lastEn} ${lastBn}`) || (noValidMove && canRoll));
  const diceInteractive = canRoll && !isReconnecting && !rollPending && !movePending && !moving && phase === 'PLAYING';
  const gameplayState = phase === 'FINISHED' ? 'GAME_OVER'
    : isReconnecting ? 'RECONNECTING'
      : moving || movePending ? 'MOVING_TOKEN'
        : rollPending ? 'ROLLING_DICE'
          : canMove ? 'TOKEN_SELECTION'
            : noValidMove && isMyTurn ? (canRoll ? 'EXTRA_TURN' : 'NO_VALID_MOVE')
              : extraTurn ? 'EXTRA_TURN'
                : diceInteractive ? 'WAITING_FOR_ROLL'
                  : 'TURN_TRANSITION';

  return (
    <main className="ludo-arena" data-reduced-motion={reducedMotion ? 'true' : 'false'} data-interaction-state={gameplayState}>
      <header className="ludo-header">
        <div className="ludo-brand-lockup">
          <span className="ludo-brand-mark"><Dices aria-hidden="true" /></span>
          <span><small>ADDAPLAY · GAME TABLE</small><strong>{pick('Ludo Adda', 'লুডু আড্ডা')}</strong></span>
        </div>
        <div className="ludo-header-status">
          <span className={`ludo-mode-pill ${isTeamMode ? 'is-team' : ''}`}>
            {isTeamMode ? pick('TEAM TABLE', 'টিম লুডু') : pick('CLASSIC', 'ক্লাসিক')}
          </span>
          <span className={`ludo-turn-pill ${isMyTurn ? 'is-yours' : ''}`} aria-live="polite">
            <i aria-hidden="true" />
            {isMyTurn ? pick('Your turn', 'আপনার চাল') : pick(`${currentPlayer?.nickname || 'Player'} plays`, `${currentPlayer?.nickname || 'খেলোয়াড়'} খেলছে`)}
          </span>
        </div>
      </header>

      <section className="ludo-status-banner" aria-live="polite">
        <span className="ludo-status-icon"><Sparkles aria-hidden="true" /></span>
        <span className="ludo-status-copy">
          <strong>{extraTurn ? pick('EXTRA TURN!', 'আবার আপনার চাল!') : canMove ? pick('SELECT A TOKEN', 'একটি গুটি বেছে নিন') : isMyTurn ? pick('YOUR TURN · ROLL THE DICE', 'আপনার চাল · ছক্কা দিন') : pick('THE TABLE IS MOVING', 'খেলা চলছে')}</strong>
          <small>{rollPending ? pick('Rolling… waiting for the server result', 'ছক্কা গড়াচ্ছে… সার্ভারের ফলাফলের অপেক্ষায়') : movePending || tokenItems.some((item) => item.progress !== item.previousProgress) ? pick('Moving along the track…', 'গুটি পথে এগোচ্ছে…') : pick(lastEn, lastBn)}</small>
        </span>
        <TimerPill timer={timer} />
      </section>

      <section className="ludo-score-strip" aria-label={pick('House progress', 'দলের অগ্রগতি')}>
        {activeHouses.map((color) => {
          const style = HOUSE_STYLE[color];
          const members = houses[color] || [];
          const counts = houseCounts[color] || { base: 4, board: 0, home: 0 };
          const active = currentHouse === color;
          const progressPercent = Math.round((counts.home / 4) * 100);
          return (
            <article className={`ludo-house-card ${active ? 'is-active' : ''}`} data-color={color} key={color} aria-current={active ? 'step' : undefined}>
              <div className="ludo-house-topline">
                <span className="ludo-house-name"><i style={{ background: style.fill }} />{pick(style.en, style.bn)}</span>
                <span className="ludo-house-count"><Trophy aria-hidden="true" />{counts.home}/{tokensToWin}</span>
              </div>
              <div className="ludo-house-members">
                {members.slice(0, 3).map((playerId) => playerMap[playerId]?.nickname).filter(Boolean).join(' · ') || pick('Waiting for player', 'খেলোয়াড়ের অপেক্ষা')}
                {members.length > 3 ? ` +${members.length - 3}` : ''}
              </div>
              <div className="ludo-house-progress" aria-label={`${counts.home} of 4 tokens home`}><span style={{ width: `${progressPercent}%`, background: style.fill }} /></div>
              <div className="ludo-house-stats"><span><Home aria-hidden="true" />{counts.base} {pick('base', 'ঘরে')}</span><span><Users aria-hidden="true" />{counts.board} {pick('track', 'পথে')}</span><span><Trophy aria-hidden="true" />{counts.home} {pick('home', 'ঘরে')}</span></div>
            </article>
          );
        })}
      </section>

      <div className="ludo-play-layout">
        <section className="ludo-board-panel" aria-label={pick('Ludo game board', 'লুডু বোর্ড')}>
          <div className="ludo-board-frame">
            <svg className="ludo-board-svg" viewBox="0 0 15 15" role="group" aria-label={pick('Four-house Ludo board. Select a highlighted token to move.', 'চার ঘরের লুডু বোর্ড। চাল দিতে উজ্জ্বল গুটি বেছে নিন।')}>
              <defs>
                <linearGradient id="ludo-board-surface" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#FFFDF6" /><stop offset="1" stopColor="#EAE5D9" /></linearGradient>
                <linearGradient id="ludo-token-red" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#FF9A91" /><stop offset=".5" stopColor="#E4474F" /><stop offset="1" stopColor="#A92835" /></linearGradient>
                <linearGradient id="ludo-token-green" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#83E8BB" /><stop offset=".5" stopColor="#168E69" /><stop offset="1" stopColor="#086146" /></linearGradient>
                <linearGradient id="ludo-token-yellow" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#FFF0A8" /><stop offset=".5" stopColor="#E6AD2F" /><stop offset="1" stopColor="#A97912" /></linearGradient>
                <linearGradient id="ludo-token-blue" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#A8D2FF" /><stop offset=".5" stopColor="#3978D4" /><stop offset="1" stopColor="#204E9D" /></linearGradient>
                <filter id="ludo-token-shadow" x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx="0.03" dy="0.08" stdDeviation="0.07" floodColor="#14211D" floodOpacity=".35" /></filter>
              </defs>
              <rect x="0" y="0" width="15" height="15" rx=".2" fill="url(#ludo-board-surface)" />

              {OUTER_LOOP.map(([row, col], index) => {
                const safe = safeSquares.includes(index);
                const startColor = HOUSE_ORDER.find((color) => START_OFFSET[color] === index);
                return (
                  <g key={`track-${index}`}>
                    <rect className="ludo-track-cell" x={col} y={row} width="1" height="1" fill={startColor ? HOUSE_STYLE[startColor].fill : safe ? '#E7DDBF' : '#FFFEFA'} />
                    {safe && <text className="ludo-safe-star" x={col + .5} y={row + .68} textAnchor="middle" aria-hidden="true">★</text>}
                    {startColor && <circle cx={col + .5} cy={row + .5} r=".1" fill="#fff" opacity=".95" />}
                  </g>
                );
              })}

              {(Object.keys(HOME_PATHS) as HouseColor[]).map((color) => HOME_PATHS[color].map(([row, col], index) => (
                <rect className="ludo-home-cell" key={`home-${color}-${index}`} x={col} y={row} width="1" height="1" fill={HOUSE_STYLE[color].fill} />
              )))}

              {HOUSE_ORDER.map((color) => {
                const [x, y] = color === 'red' ? [0, 0] : color === 'green' ? [9, 0] : color === 'yellow' ? [9, 9] : [0, 9];
                return (
                  <g key={`yard-${color}`}>
                    <rect x={x} y={y} width="6" height="6" rx=".18" fill={HOUSE_STYLE[color].fill} />
                    <rect className="ludo-yard-inner" x={x + .55} y={y + .55} width="4.9" height="4.9" rx=".42" />
                    {YARD_SLOTS[color].map(([row, col], index) => <circle key={`pad-${color}-${index}`} cx={col + .5} cy={row + .5} r=".43" fill={HOUSE_STYLE[color].fill} fillOpacity=".18" stroke={HOUSE_STYLE[color].fill} strokeWidth=".055" />)}
                  </g>
                );
              })}

              <polygon points="6,6 7.5,7.5 6,9" fill={HOUSE_STYLE.red.fill} />
              <polygon points="6,6 9,6 7.5,7.5" fill={HOUSE_STYLE.green.fill} />
              <polygon points="9,6 9,9 7.5,7.5" fill={HOUSE_STYLE.yellow.fill} />
              <polygon points="6,9 9,9 7.5,7.5" fill={HOUSE_STYLE.blue.fill} />
              <circle cx="7.5" cy="7.5" r=".12" fill="#FFF7E7" stroke="#fff" strokeWidth=".04" />

              {tokenItems.map((token) => {
                const style = HOUSE_STYLE[token.color];
                const cx = token.col + .5;
                const cy = token.row + .5;
                const tokenKey = `${token.color}-${token.index}`;
                const path = tokenMovePath(token.color, token.previousProgress, token.progress, token.index).map(([row, col]) => ({ x: col + .5, y: row + .5 }));
                const xFrames = path.map((point) => point.x + token.col - (tokenBoardPoint(token.color, token.progress, token.index)[1]));
                const yFrames = path.map((point) => point.y + token.row - (tokenBoardPoint(token.color, token.progress, token.index)[0]));
                const tokenId = `${token.color}-${token.index}`;
                const interactive = token.playable && !isReconnecting && !movePending && !moving;
                const selected = selectedToken === tokenId;
                const targetSize = token.playable ? .48 : token.radius;
                return (
                  <g
                    key={`token-${tokenKey}`}
                    className={`ludo-token-group ${token.playable ? 'is-eligible' : ''} ${interactive ? 'is-playable' : 'is-disabled'} ${selected ? 'is-selected' : ''}`}
                    role="button"
                    aria-label={pick(`${style.en} house, ${token.owner}, token ${token.index + 1}${token.playable ? ', selectable' : ''}`, `${style.bn} ঘর, ${token.owner}, গুটি ${token.index + 1}${token.playable ? ', বেছে নেওয়া যাবে' : ''}`)}
                    aria-pressed={selected}
                    aria-disabled={!interactive}
                    tabIndex={interactive ? 0 : -1}
                    onClick={() => requestMove(token.color, token.index)}
                    onKeyDown={(event) => {
                      if (interactive && (event.key === 'Enter' || event.key === ' ')) {
                        event.preventDefault();
                        requestMove(token.color, token.index);
                      }
                    }}
                  >
                    <circle className="ludo-token-hit-area" cx={cx} cy={cy} r={interactive ? token.hitRadius : 0} />
                    {(interactive || selected) && <circle className="ludo-token-select-ring" cx={cx} cy={cy} r={targetSize} />}
                    <motion.circle
                      className="ludo-token-shadow"
                      cx={cx} cy={cy} r={token.radius + .03}
                      animate={{ cx: xFrames, cy: yFrames }}
                      transition={{ duration: reducedMotion ? 0 : Math.max(.12, (path.length - 1) * animationStepMs / 1000), ease: 'linear' }}
                    />
                    <motion.circle
                      className="ludo-token-piece"
                      cx={cx} cy={cy} r={token.radius}
                      fill={`url(#ludo-token-${token.color})`}
                      stroke="#FFFDF5" strokeWidth={token.radius > .25 ? .075 : .045}
                      animate={{ cx: xFrames, cy: yFrames }}
                      transition={{ duration: reducedMotion ? 0 : Math.max(.12, (path.length - 1) * animationStepMs / 1000), ease: 'linear' }}
                      style={{ filter: 'url(#ludo-token-shadow)' }}
                    />
                    <motion.circle
                      className="ludo-token-gloss"
                      cx={cx - token.radius * .22} cy={cy - token.radius * .25} r={Math.max(.035, token.radius * .2)}
                      animate={{ cx: xFrames.map((x) => x - token.radius * .22), cy: yFrames.map((y) => y - token.radius * .25) }}
                      transition={{ duration: reducedMotion ? 0 : Math.max(.12, (path.length - 1) * animationStepMs / 1000), ease: 'linear' }}
                    />
                    <motion.text
                      className="ludo-token-number"
                      x={cx} y={cy + token.radius * .34}
                      animate={{ x: xFrames, y: yFrames.map((y) => y + token.radius * .34) }}
                      transition={{ duration: reducedMotion ? 0 : Math.max(.12, (path.length - 1) * animationStepMs / 1000), ease: 'linear' }}
                    >{token.index + 1}</motion.text>
                  </g>
                );
              })}
            </svg>
          </div>
          <div className="ludo-board-legend"><span><Shield aria-hidden="true" />{pick('Star squares are safe', 'স্টার ঘর নিরাপদ')}</span><span>{pick('Tap a glowing piece to move', 'চাল দিতে উজ্জ্বল গুটিতে ট্যাপ করুন')}</span></div>
        </section>

        <aside className="ludo-controls-panel" aria-label={pick('Dice and game controls', 'ছক্কা ও খেলার নিয়ন্ত্রণ')}>
          <section className="ludo-turn-card" data-color={currentHouse}>
            <div className="ludo-current-player">
              {currentPlayer && <PlayerAvatar avatarId={currentPlayer.avatar_id} size="md" highlight={isMyTurn} />}
              <div>
                <span className="ludo-overline">{isMyTurn ? pick('AT THE TABLE', 'আপনার চাল') : pick('CURRENT PLAYER', 'এখন খেলছে')}</span>
                <strong>{currentPlayer?.nickname || pick('Waiting…', 'অপেক্ষা…')}</strong>
                <small>{pick(myStyle.en, myStyle.bn)} {pick('house', 'ঘর')} · {membersLabel(houses[currentHouse] || [], playerMap)}</small>
              </div>
            </div>

            <motion.button
              type="button"
              key={`dice-${diceValue}-${step}`}
              className={`ludo-dice ${diceInteractive ? 'is-active' : ''} ${rollPending ? 'is-rolling' : ''}`}
              onClick={requestRoll}
              disabled={!diceInteractive}
              initial={reducedMotion ? false : { scale: .78, rotate: -14, y: 8 }}
              animate={rollPending && !reducedMotion ? { rotate: [0, 18, -18, 22, -12, 0], y: [0, -7, 0, -5, 0], scale: [1, 1.05, 1] } : { scale: 1, rotate: 0, y: 0 }}
              transition={rollPending && !reducedMotion ? { duration: .7, repeat: Infinity, ease: 'easeInOut' } : { type: 'spring', stiffness: 350, damping: 22 }}
              aria-label={diceInteractive
                ? pick('Your turn. Tap the dice to roll.', 'আপনার চাল। ছক্কায় ট্যাপ করে চাল দিন।')
                : rollPending
                  ? pick('Dice rolling. Please wait.', 'ছক্কা গড়াচ্ছে। একটু অপেক্ষা করুন।')
                  : diceValue
                    ? pick(`Dice result ${diceValue}`, `ছক্কার ফল ${diceValue}`)
                    : pick('Dice waiting for the active player.', 'সক্রিয় খেলোয়াড়ের চালের অপেক্ষায় ছক্কা।')}
              aria-describedby="ludo-turn-hint"
            >
              {diceValue ? DICE_PIPS[diceValue].map(([left, top], index) => <i key={index} style={{ left: `${left}%`, top: `${top}%` }} />) : <Dices aria-hidden="true" />}
            </motion.button>

            <p id="ludo-turn-hint" className="ludo-turn-hint" aria-live="polite">
              {rollPending ? pick('Rolling… waiting for the server dice', 'ছক্কা গড়াচ্ছে… সার্ভারের ফলের অপেক্ষা')
                : movePending ? pick('Move sent. Updating the table…', 'চাল পাঠানো হয়েছে… বোর্ড আপডেট হচ্ছে')
                  : canMove ? pick(`You rolled ${diceValue}. Choose one of ${movableIndices.length} glowing tokens.`, `${diceValue} উঠেছে। উজ্জ্বল ${movableIndices.length}টি গুটির একটি বেছে নিন।`)
                    : noValidMove && isMyTurn ? (canRoll
                      ? pick('No token can move. Your six earned another roll — tap the dice.', 'কোনো গুটি চালানো যাচ্ছে না। ছক্কায় আবার চাল পেয়েছেন — ট্যাপ করুন।')
                      : pick('No valid move. Your turn will pass automatically.', 'চাল দেওয়ার সুযোগ নেই। পালা নিজে থেকেই বদলাবে।'))
                      : extraTurn ? pick('Bonus roll unlocked. Tap the dice to roll again!', 'বোনাস চাল পেয়েছেন। আবার ছক্কায় ট্যাপ করুন!')
                        : isMyTurn ? pick('Your turn — tap the dice to roll!', 'আপনার চাল — ছক্কায় ট্যাপ করে চাল দিন!')
                          : pick(`Waiting for ${currentPlayer?.nickname || 'the next player'}…`, `${currentPlayer?.nickname || 'পরের খেলোয়াড়'}-এর অপেক্ষা…`)}
            </p>

            {moving && <div className="ludo-moving-note" role="status"><span />{pick('Token moving cell by cell', 'গুটি ঘর ধরে এগোচ্ছে')}</div>}
          </section>

          <section className="ludo-quick-controls" aria-label={pick('Personal game settings', 'ব্যক্তিগত খেলার সেটিংস')}>
            <button type="button" onClick={() => setSoundEnabled(!soundEnabled)} aria-pressed={soundEnabled}>
              {soundEnabled ? <Volume2 aria-hidden="true" /> : <VolumeX aria-hidden="true" />}{pick('Sound', 'শব্দ')}<span>{soundEnabled ? pick('On', 'চালু') : pick('Off', 'বন্ধ')}</span>
            </button>
            <button type="button" onClick={() => setHapticsEnabled(!hapticsEnabled)} aria-pressed={hapticsEnabled}>
              <Vibrate aria-hidden="true" />{pick('Haptics', 'কম্পন')}<span>{hapticsEnabled ? pick('On', 'চালু') : pick('Off', 'বন্ধ')}</span>
            </button>
          </section>

          <details className="ludo-rules">
            <summary><HelpCircle aria-hidden="true" />{pick('How to play', 'খেলার নিয়ম')}</summary>
            <ul>
              <li>{pick('Roll a six to launch a token from base.', 'ঘর থেকে গুটি বের করতে ৬ তুলুন।')}</li>
              <li>{pick('Move exactly to the center; an oversized roll is not allowed.', 'ঠিক সংখ্যায় কেন্দ্রে পৌঁছাতে হবে; বেশি উঠলে চাল হবে না।')}</li>
              <li>{pick('Stars are safe squares. Captures and extra turns follow the host settings.', 'স্টার নিরাপদ ঘর। গুটি কাটা ও বোনাস চাল হোস্টের নিয়মে চলে।')}</li>
              <li>{pick(`Finish ${tokensToWin} tokens to win this game.`, `জিততে ${tokensToWin}টি গুটি ঘরে নিন।`)}</li>
            </ul>
          </details>
        </aside>
      </div>

      <footer className="ludo-footer-note"><Shield aria-hidden="true" />{pick('Dice and moves are verified by the game server.', 'ছক্কা ও গুটির চাল গেম সার্ভার যাচাই করে।')}<span>{players.length} {pick('players at the table', 'জন খেলোয়াড়')}</span></footer>
    </main>
  );
};

function membersLabel(memberIds: string[], playerMap: Record<string, RoomPlayer>): string {
  return memberIds.map((id) => playerMap[id]?.nickname).filter(Boolean).join(' · ');
}
