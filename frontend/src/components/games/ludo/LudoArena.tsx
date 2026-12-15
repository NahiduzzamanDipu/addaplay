import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Dices, HelpCircle, Home, Shield, Sparkles, Trophy, Users, Volume2, VolumeX, Vibrate } from 'lucide-react';
import { TimerPill } from '../../ui/Primitives';
import { PlayerAvatar } from '../../../lib/avatars';
import { soundEngine } from '../../../lib/sound';
import { usePrefsStore, useT } from '../../../store/usePrefsStore';
import type { ActiveTimerInfo, RoomPlayer } from '../../../types';
import {
  getLudoBoard,
  stackOffsets,
  tokenBoardPoint,
  type HouseColor,
  type LudoBoardGeometry,
} from './ludoBoard';
import { buildMovementPlans, movementPlanDuration, type ConfirmedMovementEvent, type TokenMovementPlan } from './ludoMovement';
import './LudoArena.css';

interface Props {
  publicState: Record<string, unknown>;
  privateState: Record<string, unknown>;
  players: RoomPlayer[];
  you: RoomPlayer;
  timer: ActiveTimerInfo | null;
  sendAction: (action: string, data?: Record<string, unknown>) => void;
}

const HOUSE_ORDER: HouseColor[] = ['red', 'green', 'yellow', 'blue', 'orange', 'purple'];
const HOUSE_STYLE: Record<HouseColor, { fill: string; light: string; en: string; bn: string }> = {
  red: { fill: '#E4474F', light: '#FF9A91', en: 'Red', bn: 'লাল' },
  green: { fill: '#168E69', light: '#70E0B3', en: 'Green', bn: 'সবুজ' },
  yellow: { fill: '#E6AD2F', light: '#FFE18A', en: 'Yellow', bn: 'হলুদ' },
  blue: { fill: '#3978D4', light: '#9BC7FF', en: 'Blue', bn: 'নীল' },
  orange: { fill: '#E77736', light: '#FFC38A', en: 'Orange', bn: 'কমলা' },
  purple: { fill: '#8658C9', light: '#C6A7FF', en: 'Purple', bn: 'বেগুনি' },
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
};

function makeTokenItems({
  houses,
  activeHouses,
  tokens,
  currentHouse,
  step,
  canMove,
  movableIndices,
  playerMap,
  board,
  finishProgress,
}: {
  houses: Record<string, string[]>;
  activeHouses: HouseColor[];
  tokens: TokenMap;
  currentHouse: HouseColor;
  step: string;
  canMove: boolean;
  movableIndices: number[];
  playerMap: Record<string, RoomPlayer>;
  board: LudoBoardGeometry;
  finishProgress: number;
}): TokenRenderItem[] {
  const buckets = new Map<string, Array<Omit<TokenRenderItem, 'row' | 'col' | 'radius' | 'hitRadius'>>>();
  for (const color of activeHouses) {
    const tokenProgresses = tokens[color] || [-1, -1, -1, -1];
    tokenProgresses.forEach((progress, index) => {
      const [row, col] = tokenBoardPoint(color, progress, index, board);
      const key = `${row.toFixed(3)},${col.toFixed(3)}`;
      const item = {
        color,
        index,
        progress,
        playable: color === currentHouse && canMove && step === 'MOVE' && movableIndices.includes(index),
        owner: playerMap[houses[color]?.[0] || '']?.nickname || HOUSE_STYLE[color].en,
      };
      buckets.set(key, [...(buckets.get(key) || []), item]);
    });
  }

  const items: TokenRenderItem[] = [];
  for (const bucket of buckets.values()) {
    const first = bucket[0];
    const [baseRow, baseCol] = tokenBoardPoint(first.color, first.progress, first.index, board);
    const offsets = stackOffsets(bucket.length);
    bucket.forEach((item, index) => {
      const offset = offsets[index];
      items.push({
        ...item,
        row: baseRow + offset.y,
        col: baseCol + offset.x,
        radius: board.variant === 'six-player'
          ? Math.min(offset.radius, item.progress === finishProgress ? 0.12 : 0.2)
          : item.progress === finishProgress ? Math.min(offset.radius, 0.16) : offset.radius,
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
  const movementEvent = publicState.last_movement as ConfirmedMovementEvent | null;
  const [movementPlans, setMovementPlans] = useState<TokenMovementPlan[]>([]);
  const [captureToast, setCaptureToast] = useState(false);
  const seenMovementIdRef = useRef(movementEvent?.event_id || '');
  const movementTimersRef = useRef<Array<ReturnType<typeof window.setTimeout>>>([]);
  const rollPendingRef = useRef(false);
  const movePendingRef = useRef(false);
  const pendingTimersRef = useRef<Array<ReturnType<typeof window.setTimeout>>>([]);

  const step = String(publicState.step || 'ROLL');
  const phase = String(publicState.phase || 'PLAYING');
  const activeHouses = (publicState.active_houses as HouseColor[]) || ['red', 'yellow'];
  const board = getLudoBoard(publicState.board_variant);
  const finishProgress = Number(publicState.finish_progress || board.finishProgress);
  const houses = (publicState.houses as Record<string, string[]>) || {};
  const currentHouse = (publicState.current_house as HouseColor) || 'red';
  const currentPlayerId = String(publicState.current_player_id || '');
  const tokens = (publicState.tokens as TokenMap) || {};
  const finishedCounts = (publicState.finished_counts as Record<string, number>) || {};
  const settings = (publicState.settings as Record<string, unknown>) || {};
  const tokensToWin = Number(publicState.tokens_to_win || settings.tokens_to_win || 4);
  const lastDice = Number(publicState.last_dice || 0);
  const movableIndices = (publicState.movable_indices as number[]) || [];
  const safeSquares = (publicState.safe_global_squares as number[]) || board.safeTrackIndexes;
  const lastEn = String(publicState.last_action_en || '');
  const lastBn = String(publicState.last_action_bn || '');
  const myHouse = (privateState.my_house as HouseColor) || 'red';
  const isMyTurn = Boolean(privateState.is_my_turn) && currentPlayerId === you.id;
  const canRoll = Boolean(privateState.can_roll) && isMyTurn && step === 'ROLL';
  const canMove = Boolean(privateState.can_move) && isMyTurn && step === 'MOVE';
  const isTeamMode = Boolean(publicState.is_team_mode);
  const isReconnecting = you.connection_status !== 'connected';
  const reducedMotion = systemReducedMotion || (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true);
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

  // Reconcile only server-confirmed movement events. The event ID also prevents stale
  // animation replay when a client reconnects during or after the move.
  useEffect(() => {
    if (!movementEvent?.event_id || movementEvent.event_id === seenMovementIdRef.current) return;
    seenMovementIdRef.current = movementEvent.event_id;
    const speed = settings.animation_speed === 'fast' || settings.animation_speed === 'relaxed'
      ? settings.animation_speed
      : 'normal';
    const plans = buildMovementPlans(movementEvent, speed);
    setMovementPlans(reducedMotion ? [] : plans);
    setMoving(!reducedMotion && plans.length > 0);
    setCaptureToast(movementEvent.captures.length > 0);
    movementTimersRef.current.forEach(window.clearTimeout);
    movementTimersRef.current = [];
    movementTimersRef.current.push(window.setTimeout(() => {
      setMovementPlans([]);
      setMoving(false);
    }, reducedMotion ? 0 : movementPlanDuration(plans) + 140));
    if (movementEvent.captures.length) {
      movementTimersRef.current.push(window.setTimeout(() => setCaptureToast(false), reducedMotion ? 1300 : movementPlanDuration(plans) + 1200));
    }
  }, [movementEvent?.event_id, reducedMotion, settings.animation_speed]);

  useEffect(() => () => {
    pendingTimersRef.current.forEach(window.clearTimeout);
    movementTimersRef.current.forEach(window.clearTimeout);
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

  const houseCounts = useMemo(() => Object.fromEntries(activeHouses.map((color) => {
    const pieces = tokens[color] || [-1, -1, -1, -1];
    return [color, {
      base: pieces.filter((progress) => progress < 0).length,
      board: pieces.filter((progress) => progress >= 0 && progress < finishProgress).length,
      home: pieces.filter((progress) => progress === finishProgress).length,
    }];
  })), [tokenSignature, finishProgress]);

  const movementPlanMap = useMemo(() => Object.fromEntries(movementPlans.map((plan) => [plan.tokenId, plan])), [movementPlans]);
  const tokenItems = makeTokenItems({
    houses,
    activeHouses,
    tokens,
    currentHouse,
    step,
    canMove,
    movableIndices,
    playerMap,
    board,
    finishProgress,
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
    <main className="ludo-arena" data-reduced-motion={reducedMotion ? 'true' : 'false'} data-board-variant={board.variant} data-interaction-state={gameplayState}>
      <header className="ludo-header">
        <div className="ludo-brand-lockup">
          <span className="ludo-brand-mark"><Dices aria-hidden="true" /></span>
          <span><small>ADDAPLAY · GAME TABLE</small><strong>{pick('Ludo Adda', 'লুডু আড্ডা')}</strong></span>
        </div>
        <div className="ludo-header-status">
          <span className={`ludo-mode-pill ${isTeamMode ? 'is-team' : ''}`}>
            {isTeamMode ? pick('TEAM TABLE', 'টিম লুডু') : board.variant === 'six-player' ? pick('SIX-HOUSE', 'ছয় ঘর') : pick('CLASSIC', 'ক্লাসিক')}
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
          <small>{rollPending ? pick('Rolling… waiting for the server result', 'ছক্কা গড়াচ্ছে… সার্ভারের ফলাফলের অপেক্ষায়') : movePending || movementPlans.length > 0 ? pick('Moving along the track…', 'গুটি পথে এগোচ্ছে…') : pick(lastEn, lastBn)}</small>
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
            <svg className={`ludo-board-svg ${board.variant === 'six-player' ? 'is-six-player' : ''}`} viewBox={`0 0 ${board.size} ${board.size}`} role="group" aria-label={pick(board.variant === 'six-player' ? 'Six-house Ludo board. Select a highlighted token to move.' : 'Four-house Ludo board. Select a highlighted token to move.', board.variant === 'six-player' ? 'ছয় ঘরের লুডু বোর্ড। চাল দিতে উজ্জ্বল গুটি বেছে নিন।' : 'চার ঘরের লুডু বোর্ড। চাল দিতে উজ্জ্বল গুটি বেছে নিন।')}>
              <defs>
                <linearGradient id="ludo-board-surface" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#FFFDF6" /><stop offset="1" stopColor="#EAE5D9" /></linearGradient>
                <linearGradient id="ludo-token-red" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#FF9A91" /><stop offset=".5" stopColor="#E4474F" /><stop offset="1" stopColor="#A92835" /></linearGradient>
                <linearGradient id="ludo-token-green" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#83E8BB" /><stop offset=".5" stopColor="#168E69" /><stop offset="1" stopColor="#086146" /></linearGradient>
                <linearGradient id="ludo-token-yellow" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#FFF0A8" /><stop offset=".5" stopColor="#E6AD2F" /><stop offset="1" stopColor="#A97912" /></linearGradient>
                <linearGradient id="ludo-token-blue" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#A8D2FF" /><stop offset=".5" stopColor="#3978D4" /><stop offset="1" stopColor="#204E9D" /></linearGradient>
                <linearGradient id="ludo-token-orange" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#FFC38A" /><stop offset=".5" stopColor="#E77736" /><stop offset="1" stopColor="#A84C1A" /></linearGradient>
                <linearGradient id="ludo-token-purple" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#C6A7FF" /><stop offset=".5" stopColor="#8658C9" /><stop offset="1" stopColor="#57359A" /></linearGradient>
                <filter id="ludo-token-shadow" x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx="0.03" dy="0.08" stdDeviation="0.07" floodColor="#14211D" floodOpacity=".35" /></filter>
              </defs>
              <rect x="0" y="0" width={board.size} height={board.size} rx=".35" fill="url(#ludo-board-surface)" />
              {board.outerLoop.map(([row, col], index) => {
                const safe = safeSquares.includes(index);
                const startColor = HOUSE_ORDER.find((color) => board.startOffset[color] === index);
                const size = board.cellSize;
                const x = col + (1 - size) / 2;
                const y = row + (1 - size) / 2;
                return (
                  <g key={`track-${index}`}>
                    <rect className="ludo-track-cell" x={x} y={y} width={size} height={size} rx={board.variant === 'six-player' ? .08 : 0} fill={startColor ? HOUSE_STYLE[startColor].fill : safe ? '#E7DDBF' : '#FFFEFA'} />
                    {safe && <text className="ludo-safe-star" x={col + .5} y={row + .65} textAnchor="middle" aria-hidden="true">★</text>}
                    {startColor && <circle cx={col + .5} cy={row + .5} r={board.variant === 'six-player' ? .09 : .1} fill="#fff" opacity=".95" />}
                  </g>
                );
              })}

              {HOUSE_ORDER.filter((color) => board.homePaths[color]?.length).map((color) => board.homePaths[color]!.map(([row, col], index) => (
                <rect className="ludo-home-cell" key={`home-${color}-${index}`} x={col + (1 - board.cellSize) / 2} y={row + (1 - board.cellSize) / 2} width={board.cellSize} height={board.cellSize} fill={HOUSE_STYLE[color].fill} />
              )))}

              {HOUSE_ORDER.filter((color) => board.yardZones[color]).map((color) => {
                const zone = board.yardZones[color]!;
                return (
                  <g key={`yard-${color}`}>
                    <rect x={zone.x} y={zone.y} width={zone.width} height={zone.height} rx={board.variant === 'six-player' ? .24 : .18} fill={HOUSE_STYLE[color].fill} />
                    <rect className="ludo-yard-inner" x={zone.x + zone.width * .1} y={zone.y + zone.height * .1} width={zone.width * .8} height={zone.height * .8} rx={board.variant === 'six-player' ? .2 : .42} />
                    {board.yardSlots[color]?.map(([row, col], index) => <circle key={`pad-${color}-${index}`} cx={col + .5} cy={row + .5} r={board.variant === 'six-player' ? .32 : .43} fill={HOUSE_STYLE[color].fill} fillOpacity=".18" stroke={HOUSE_STYLE[color].fill} strokeWidth=".055" />)}
                  </g>
                );
              })}

              {board.variant === 'classic' ? <>
                <polygon points="6,6 7.5,7.5 6,9" fill={HOUSE_STYLE.red.fill} />
                <polygon points="6,6 9,6 7.5,7.5" fill={HOUSE_STYLE.green.fill} />
                <polygon points="9,6 9,9 7.5,7.5" fill={HOUSE_STYLE.yellow.fill} />
                <polygon points="6,9 9,9 7.5,7.5" fill={HOUSE_STYLE.blue.fill} />
                <circle cx="7.5" cy="7.5" r=".12" fill="#FFF7E7" stroke="#fff" strokeWidth=".04" />
              </> : <>
                {HOUSE_ORDER.map((color, index) => {
                  const startAngle = (Math.PI * 2 * index) / 6 - Math.PI / 2 - Math.PI / 6;
                  const endAngle = startAngle + Math.PI / 3;
                  const points = `11,11 ${11 + Math.cos(startAngle) * 1.38},${11 + Math.sin(startAngle) * 1.38} ${11 + Math.cos(endAngle) * 1.38},${11 + Math.sin(endAngle) * 1.38}`;
                  return <polygon key={`goal-${color}`} points={points} fill={HOUSE_STYLE[color].fill} />;
                })}
                <circle cx="11" cy="11" r=".15" fill="#FFF7E7" stroke="#fff" strokeWidth=".05" />
              </>}

              {tokenItems.map((token) => {
                const style = HOUSE_STYLE[token.color];
                const cx = token.col + .5;
                const cy = token.row + .5;
                const tokenKey = `${token.color}-${token.index}`;
                const tokenId = `${token.color}-${token.index}`;
                const plan = movementPlanMap[tokenId];
                const pathPoints = plan?.points.map((point) => ({ ...point })) || [];
                if (pathPoints.length) pathPoints[pathPoints.length - 1] = { x: cx, y: cy };
                const xFrames = pathPoints.map((point) => point.x);
                const yFrames = pathPoints.map((point) => point.y);
                const times = pathPoints.map((_, index) => pathPoints.length <= 1 ? 1 : index / (pathPoints.length - 1));
                const durationSeconds = (plan?.durationMs || 0) / 1000;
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
                    <motion.g
                      initial={false}
                      animate={plan ? { x: xFrames, y: yFrames } : { x: cx, y: cy }}
                      transition={plan ? {
                        x: { duration: durationSeconds, delay: plan.delayMs / 1000, times, ease: pathPoints.length > 2 ? Array(pathPoints.length - 1).fill([0.22, 0.72, 0.3, 1]) : [0.22, 0.72, 0.3, 1] },
                        y: { duration: durationSeconds, delay: plan.delayMs / 1000, times, ease: pathPoints.length > 2 ? Array(pathPoints.length - 1).fill([0.22, 0.72, 0.3, 1]) : [0.22, 0.72, 0.3, 1] },
                      } : { duration: 0 }}
                    >
                      <motion.circle className="ludo-token-shadow" cx="0" cy="0" r={token.radius + .03}
                        animate={plan && !reducedMotion ? { cy: [0, -.08, 0] } : { cy: 0 }}
                        transition={plan && !reducedMotion ? { duration: .14, delay: plan.delayMs / 1000 + durationSeconds - .12, times: [0, .55, 1], ease: 'easeOut' } : { duration: 0 }} />
                      <motion.circle className="ludo-token-piece" cx="0" cy="0" r={token.radius}
                        fill={`url(#ludo-token-${token.color})`} stroke="#FFFDF5" strokeWidth={token.radius > .25 ? .075 : .045}
                        animate={plan && !reducedMotion ? { cy: [0, -.11, .02, 0], scale: [1, 1.05, .985, 1] } : { cy: 0, scale: 1 }}
                        transition={plan && !reducedMotion ? { duration: .16, delay: plan.delayMs / 1000 + durationSeconds - .12, times: [0, .35, .72, 1], ease: 'easeOut' } : { duration: 0 }}
                        style={{ filter: 'url(#ludo-token-shadow)', transformBox: 'fill-box', transformOrigin: 'center' }} />
                      <circle className="ludo-token-gloss" cx={-token.radius * .22} cy={-token.radius * .25} r={Math.max(.035, token.radius * .2)} />
                      <text className="ludo-token-number" x="0" y={token.radius * .34}>{token.index + 1}</text>
                    </motion.g>
                  </g>
                );
              })}
            </svg>
          </div>
          <AnimatePresence>{captureToast && <motion.div className="ludo-capture-toast" role="status" initial={{ opacity: 0, y: 8, scale: .94 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: reducedMotion ? 0 : .18 }}>{pick('TOKEN CAPTURED!', 'গুটি কাটা হয়েছে!')}</motion.div>}</AnimatePresence>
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
