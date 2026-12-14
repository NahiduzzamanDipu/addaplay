export type HouseColor = 'red' | 'green' | 'yellow' | 'blue';
export type BoardPoint = readonly [row: number, col: number];
export type StackOffset = { x: number; y: number; radius: number };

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

export const START_OFFSET: Record<HouseColor, number> = {
  red: 0,
  green: 13,
  yellow: 26,
  blue: 39,
};

export const SAFE_TRACK_INDEXES = [0, 8, 13, 21, 26, 34, 39, 47] as const;
export const START_TRACK_INDEXES = [0, 13, 26, 39] as const;

export const HOME_PATHS: Record<HouseColor, BoardPoint[]> = {
  red: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]],
  green: [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]],
  yellow: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]],
  blue: [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]],
};

export const YARD_SLOTS: Record<HouseColor, BoardPoint[]> = {
  red: [[1.7, 1.7], [1.7, 3.7], [3.7, 1.7], [3.7, 3.7]],
  green: [[1.7, 10.7], [1.7, 12.7], [3.7, 10.7], [3.7, 12.7]],
  yellow: [[10.7, 10.7], [10.7, 12.7], [12.7, 10.7], [12.7, 12.7]],
  blue: [[10.7, 1.7], [10.7, 3.7], [12.7, 1.7], [12.7, 3.7]],
};

export const FINISH_SLOTS: Record<HouseColor, BoardPoint[]> = {
  red: [[6.6, 6.2], [7.0, 6.2], [7.4, 6.2], [7.0, 6.5]],
  green: [[6.2, 6.6], [6.2, 7.0], [6.2, 7.4], [6.5, 7.0]],
  yellow: [[6.6, 7.8], [7.0, 7.8], [7.4, 7.8], [7.0, 7.5]],
  blue: [[7.8, 6.6], [7.8, 7.0], [7.8, 7.4], [7.5, 7.0]],
};

export const FINISH_PROGRESS = 56;

export function globalTrackIndex(color: HouseColor, progress: number): number | null {
  return progress >= 0 && progress <= 50 ? (START_OFFSET[color] + progress) % 52 : null;
}

export function tokenBoardPoint(color: HouseColor, progress: number, tokenIndex: number): BoardPoint {
  if (progress < 0) return YARD_SLOTS[color][tokenIndex];
  if (progress <= 50) return OUTER_LOOP[globalTrackIndex(color, progress)!];
  if (progress <= 55) return HOME_PATHS[color][progress - 51];
  return FINISH_SLOTS[color][tokenIndex];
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

/** Board-space waypoints for server-authoritative token progress changes. */
export function tokenMovePath(
  color: HouseColor,
  fromProgress: number,
  toProgress: number,
  tokenIndex: number,
): BoardPoint[] {
  if (fromProgress === toProgress) return [tokenBoardPoint(color, toProgress, tokenIndex)];
  if (fromProgress < 0 && toProgress === 0) {
    return [tokenBoardPoint(color, fromProgress, tokenIndex), tokenBoardPoint(color, toProgress, tokenIndex)];
  }
  if (fromProgress >= 0 && toProgress > fromProgress) {
    return Array.from({ length: toProgress - fromProgress + 1 }, (_, step) =>
      tokenBoardPoint(color, fromProgress + step, tokenIndex),
    );
  }
  return [tokenBoardPoint(color, fromProgress, tokenIndex), tokenBoardPoint(color, toProgress, tokenIndex)];
}
