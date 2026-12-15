import { getLudoBoard, tokenMovePath, type HouseColor, type LudoBoardGeometry } from './ludoBoard';

export type ConfirmedTokenMove = {
  token_id: string;
  player_id: string;
  house: HouseColor;
  token_index: number;
  from_progress: number;
  to_progress: number;
  progress_path: number[];
  steps: number;
};

export type ConfirmedMovementEvent = {
  event_id: string;
  player_id: string;
  house: HouseColor;
  token_index: number;
  variant: 'classic' | 'six-player';
  track_length: number;
  moves: ConfirmedTokenMove[];
  captures: string[];
};

export type TokenMovementPlan = {
  eventId: string;
  tokenId: string;
  playerId: string;
  house: HouseColor;
  tokenIndex: number;
  fromProgress: number;
  toProgress: number;
  steps: number;
  durationMs: number;
  delayMs: number;
  points: Array<{ x: number; y: number }>;
  status: 'queued' | 'moving' | 'settled';
};

/** Build deterministic, board-space keyframes from a backend-confirmed event. */
export function buildMovementPlans(
  event: ConfirmedMovementEvent,
  speed: 'fast' | 'normal' | 'relaxed',
): TokenMovementPlan[] {
  const board: LudoBoardGeometry = getLudoBoard(event.variant);
  const stepDuration = speed === 'fast' ? 105 : speed === 'relaxed' ? 180 : 140;
  const attackMoves = event.moves.filter((move) => !event.captures.includes(move.token_id));
  const capturedMoves = event.moves.filter((move) => event.captures.includes(move.token_id));
  const attackDuration = Math.max(0, ...attackMoves.map((move) => Math.max(1, move.steps) * stepDuration));
  const makePlan = (move: ConfirmedTokenMove, index: number, isCapture: boolean): TokenMovementPlan => {
    const progressPath = move.progress_path?.length > 1
      ? move.progress_path
      : move.to_progress > move.from_progress
        ? Array.from({ length: move.to_progress - move.from_progress + 1 }, (_, i) => move.from_progress + i + 1)
        : [move.from_progress, move.to_progress];
    const geometryPath = progressPath.length > 1
      ? [
          tokenMovePath(move.house, progressPath[0], progressPath[1], move.token_index, board)[0],
          ...progressPath.slice(1).map((progress) => tokenMovePath(move.house, progress, progress, move.token_index, board)[0]),
        ]
      : tokenMovePath(move.house, move.from_progress, move.to_progress, move.token_index, board);
    const points = geometryPath.map(([row, col]) => ({ x: col + 0.5, y: row + 0.5 }));
    const steps = Math.max(1, move.steps || points.length - 1);
    return {
      eventId: event.event_id,
      tokenId: move.token_id,
      playerId: move.player_id,
      house: move.house,
      tokenIndex: move.token_index,
      fromProgress: move.from_progress,
      toProgress: move.to_progress,
      steps,
      durationMs: steps * stepDuration,
      delayMs: isCapture ? attackDuration + 110 + index * 35 : 0,
      points,
      status: isCapture ? 'queued' : 'moving',
    };
  };
  return [
    ...attackMoves.map((move, index) => makePlan(move, index, false)),
    ...capturedMoves.map((move, index) => makePlan(move, index, true)),
  ];
}

export function movementPlanDuration(plans: TokenMovementPlan[]): number {
  return Math.max(0, ...plans.map((plan) => plan.delayMs + plan.durationMs));
}
