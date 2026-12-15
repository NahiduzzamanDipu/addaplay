export type HouseColor = 'red' | 'green' | 'yellow' | 'blue' | 'orange' | 'purple';
export type BoardPoint = readonly [row: number, col: number];
export type StackOffset = { x: number; y: number; radius: number };
export type YardZone = { x: number; y: number; width: number; height: number };

export type LudoBoardGeometry = {
  variant: 'classic' | 'six-player';
  size: number;
  trackLength: number;
  finishProgress: number;
  outerLoop: BoardPoint[];
  startOffset: Record<string, number>;
  safeTrackIndexes: number[];
  homePaths: Partial<Record<HouseColor, BoardPoint[]>>;
  yardSlots: Partial<Record<HouseColor, BoardPoint[]>>;
  finishSlots: Partial<Record<HouseColor, BoardPoint[]>>;
  yardZones: Partial<Record<HouseColor, YardZone>>;
  cellSize: number;
};

// Clockwise 52-cell track on a 15×15 board. Entry squares are 0, 13, 26, 39.
export const OUTER_LOOP: BoardPoint[] = [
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

export const START_OFFSET: Record<'red' | 'green' | 'yellow' | 'blue', number> = {
  red: 0, green: 13, yellow: 26, blue: 39,
};

export const SAFE_TRACK_INDEXES = [0, 8, 13, 21, 26, 34, 39, 47];
export const START_TRACK_INDEXES = [0, 13, 26, 39] as const;

export const HOME_PATHS: Record<HouseColor, BoardPoint[]> = {
  red: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]],
  green: [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]],
  yellow: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]],
  blue: [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]],
  orange: [], purple: [],
};

export const YARD_SLOTS: Record<HouseColor, BoardPoint[]> = {
  red: [[1.7, 1.7], [1.7, 3.7], [3.7, 1.7], [3.7, 3.7]],
  green: [[1.7, 10.7], [1.7, 12.7], [3.7, 10.7], [3.7, 12.7]],
  yellow: [[10.7, 10.7], [10.7, 12.7], [12.7, 10.7], [12.7, 12.7]],
  blue: [[10.7, 1.7], [10.7, 3.7], [12.7, 1.7], [12.7, 3.7]],
  orange: [], purple: [],
};

export const FINISH_SLOTS: Record<HouseColor, BoardPoint[]> = {
  red: [[6.6, 6.2], [7.0, 6.2], [7.4, 6.2], [7.0, 6.5]],
  green: [[6.2, 6.6], [6.2, 7.0], [6.2, 7.4], [6.5, 7.0]],
  yellow: [[6.6, 7.8], [7.0, 7.8], [7.4, 7.8], [7.0, 7.5]],
  blue: [[7.8, 6.6], [7.8, 7.0], [7.8, 7.4], [7.5, 7.0]],
  orange: [], purple: [],
};

const CLASSIC_YARD_ZONES: Record<string, YardZone> = {
  red: { x: 0, y: 0, width: 6, height: 6 },
  green: { x: 9, y: 0, width: 6, height: 6 },
  yellow: { x: 9, y: 9, width: 6, height: 6 },
  blue: { x: 0, y: 9, width: 6, height: 6 },
};

export const FINISH_PROGRESS = 56;

/** A true six-house board: a 60-cell axial hexagon, six radial home lanes and six yards. */
const SIX_START_OFFSET: Record<string, number> = {
  red: 0, orange: 10, yellow: 20, green: 30, blue: 40, purple: 50,
};
const AXIAL_DIRECTIONS: Array<readonly [number, number]> = [
  [-1, 1], [-1, 0], [0, -1], [1, -1], [1, 0], [0, 1],
];
const AXIAL_CELL_SIZE = 0.45;
const axialToCenter = (q: number, r: number): readonly [number, number] => [11 + r * AXIAL_CELL_SIZE * Math.sqrt(3) / 2, 11 + (q + r / 2) * AXIAL_CELL_SIZE];
const axialToPoint = (q: number, r: number): BoardPoint => {
  const [row, col] = axialToCenter(q, r);
  return [row - 0.5, col - 0.5];
};

const sixLoop: BoardPoint[] = [];
const sixLoopAxial: Array<readonly [number, number]> = [];
let q = 10;
let r = 0;
for (const [dq, dr] of AXIAL_DIRECTIONS) {
  for (let cell = 0; cell < 10; cell += 1) {
    sixLoopAxial.push([q, r]);
    sixLoop.push(axialToPoint(q, r));
    q += dq;
    r += dr;
  }
}

const SIX_HOME_PATHS: Partial<Record<HouseColor, BoardPoint[]>> = {};
const SIX_YARD_SLOTS: Partial<Record<HouseColor, BoardPoint[]>> = {};
const SIX_FINISH_SLOTS: Partial<Record<HouseColor, BoardPoint[]>> = {};
const SIX_YARD_ZONES: Partial<Record<HouseColor, YardZone>> = {};
const SIX_START_COLORS: HouseColor[] = ['red', 'orange', 'yellow', 'green', 'blue', 'purple'];
const hexDistance = (x: number, y: number): number => Math.max(Math.abs(x), Math.abs(y), Math.abs(x + y));
for (const color of SIX_START_COLORS) {
  const houseIndex = SIX_START_COLORS.indexOf(color);
  const startIndex = SIX_START_OFFSET[color];
  // Home lanes enter from the last outer-track cell and follow true adjacent
  // axial hex cells toward the center, rather than interpolated screen offsets.
  const [entryQ, entryR] = sixLoopAxial[(startIndex + 58) % 60];
  let laneQ = entryQ;
  let laneR = entryR;
  const homePath = Array.from({ length: 9 }, () => {
    const inward = AXIAL_DIRECTIONS.find(([dq, dr]) => hexDistance(laneQ + dq, laneR + dr) < hexDistance(laneQ, laneR));
    laneQ += inward?.[0] || 0;
    laneR += inward?.[1] || 0;
    return axialToPoint(laneQ, laneR);
  });
  SIX_HOME_PATHS[color] = homePath;

  const [cornerQ, cornerR] = sixLoopAxial[startIndex];
  const [centerRowAtCorner, centerColAtCorner] = axialToCenter(cornerQ, cornerR);
  const radialRow = (centerRowAtCorner - 11) / 7.8;
  const radialCol = (centerColAtCorner - 11) / 7.8;
  const yardCenterRow = 11 + radialRow * 9.35;
  const yardCenterCol = 11 + radialCol * 9.35;
  const offsets = [[-0.55, -0.55], [-0.55, 0.55], [0.55, -0.55], [0.55, 0.55]];
  SIX_YARD_SLOTS[color] = offsets.map(([dy, dx]) => [yardCenterRow + dy - 0.5, yardCenterCol + dx - 0.5]);
  SIX_YARD_ZONES[color] = { x: yardCenterCol - 1.05, y: yardCenterRow - 1.05, width: 2.1, height: 2.1 };

  const angle = (Math.PI * 2 * houseIndex) / 6 - Math.PI / 2;
  const finishCenterRow = 11 + Math.sin(angle) * 0.58;
  const finishCenterCol = 11 + Math.cos(angle) * 0.58;
  SIX_FINISH_SLOTS[color] = offsets.map(([dy, dx]) => [finishCenterRow + dy * 0.22 - 0.5, finishCenterCol + dx * 0.22 - 0.5]);
}

export const CLASSIC_BOARD: LudoBoardGeometry = {
  variant: 'classic', size: 15, trackLength: 52, finishProgress: 56,
  outerLoop: OUTER_LOOP, startOffset: START_OFFSET, safeTrackIndexes: SAFE_TRACK_INDEXES,
  homePaths: HOME_PATHS, yardSlots: YARD_SLOTS, finishSlots: FINISH_SLOTS,
  yardZones: CLASSIC_YARD_ZONES, cellSize: 1,
};

export const SIX_PLAYER_BOARD: LudoBoardGeometry = {
  variant: 'six-player', size: 22, trackLength: 60, finishProgress: 68,
  outerLoop: sixLoop, startOffset: SIX_START_OFFSET,
  safeTrackIndexes: Object.values(SIX_START_OFFSET).flatMap((start) => [start, (start + 5) % 60]), homePaths: SIX_HOME_PATHS,
  yardSlots: SIX_YARD_SLOTS, finishSlots: SIX_FINISH_SLOTS,
  yardZones: SIX_YARD_ZONES, cellSize: 0.42,
};

export function getLudoBoard(variant: unknown): LudoBoardGeometry {
  return variant === 'six-player' ? SIX_PLAYER_BOARD : CLASSIC_BOARD;
}

export function globalTrackIndex(color: HouseColor, progress: number, board: LudoBoardGeometry = CLASSIC_BOARD): number | null {
  const start = board.startOffset[color];
  if (start === undefined || progress < 0 || progress > board.trackLength - 2) return null;
  return (start + progress) % board.trackLength;
}

export function tokenBoardPoint(color: HouseColor, progress: number, tokenIndex: number, board: LudoBoardGeometry = CLASSIC_BOARD): BoardPoint {
  if (progress < 0) return board.yardSlots[color]?.[tokenIndex] || [0, 0];
  if (progress <= board.trackLength - 2) return board.outerLoop[globalTrackIndex(color, progress, board)!];
  if (progress < board.finishProgress) return board.homePaths[color]?.[progress - (board.trackLength - 1)] || [0, 0];
  return board.finishSlots[color]?.[tokenIndex] || [board.size / 2 - 0.5, board.size / 2 - 0.5];
}

/** Stable offsets keep every piece distinct when several tokens share a cell. */
export function stackOffsets(count: number): StackOffset[] {
  if (count <= 1) return [{ x: 0, y: 0, radius: 0.34 }];
  if (count === 2) return [
    { x: -0.23, y: 0, radius: 0.21 },
    { x: 0.23, y: 0, radius: 0.21 },
  ];
  if (count === 3) return [
    { x: -0.22, y: -0.16, radius: 0.19 },
    { x: 0.22, y: -0.16, radius: 0.19 },
    { x: 0, y: 0.22, radius: 0.19 },
  ];

  const columns = Math.ceil(Math.sqrt(count));
  const rows = Math.ceil(count / columns);
  const spacing = Math.min(0.44, 0.88 / Math.max(columns, rows));
  const radius = Math.min(0.19, spacing * 0.44);
  return Array.from({ length: count }, (_, index) => {
    const row = Math.floor(index / columns);
    const col = index % columns;
    return {
      x: (col - (columns - 1) / 2) * spacing,
      y: (row - (rows - 1) / 2) * spacing,
      radius,
    };
  });
}

/** Progress waypoints for a confirmed backend move, including launch and capture-to-base. */
export function tokenMovePath(
  color: HouseColor,
  fromProgress: number,
  toProgress: number,
  tokenIndex: number,
  board: LudoBoardGeometry = CLASSIC_BOARD,
): BoardPoint[] {
  if (fromProgress === toProgress) return [tokenBoardPoint(color, toProgress, tokenIndex, board)];
  if (fromProgress < 0 && toProgress === 0) {
    return [tokenBoardPoint(color, fromProgress, tokenIndex, board), tokenBoardPoint(color, toProgress, tokenIndex, board)];
  }
  if (fromProgress >= 0 && toProgress > fromProgress) {
    return Array.from({ length: toProgress - fromProgress + 1 }, (_, step) =>
      tokenBoardPoint(color, fromProgress + step, tokenIndex, board),
    );
  }
  return [tokenBoardPoint(color, fromProgress, tokenIndex, board), tokenBoardPoint(color, toProgress, tokenIndex, board)];
}
