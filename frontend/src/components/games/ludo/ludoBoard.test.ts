import { describe, expect, it } from 'vitest';
import {
  FINISH_PROGRESS,
  HOME_PATHS,
  OUTER_LOOP,
  SAFE_TRACK_INDEXES,
  SIX_PLAYER_BOARD,
  START_OFFSET,
  YARD_SLOTS,
  globalTrackIndex,
  stackOffsets,
  tokenBoardPoint,
  tokenMovePath,
  type HouseColor,
} from './ludoBoard';

describe('Ludo board geometry', () => {
  it('defines a unique 52-cell loop with correctly offset house starts', () => {
    expect(OUTER_LOOP).toHaveLength(52);
    expect(new Set(OUTER_LOOP.map(([row, col]) => `${row},${col}`)).size).toBe(52);
    for (const color of Object.keys(START_OFFSET) as Array<keyof typeof START_OFFSET>) {
      expect(globalTrackIndex(color, 0)).toBe(START_OFFSET[color]);
      expect(tokenBoardPoint(color, 0, 0)).toEqual(OUTER_LOOP[START_OFFSET[color]]);
      expect(tokenBoardPoint(color, -1, 0)).toEqual(YARD_SLOTS[color][0]);
      expect(HOME_PATHS[color]).toHaveLength(5);
      expect(tokenBoardPoint(color, FINISH_PROGRESS, 0)).toBeDefined();
    }
    expect(SAFE_TRACK_INDEXES).toEqual([0, 8, 13, 21, 26, 34, 39, 47]);
  });

  it('routes token entry and every legal progress point cell by cell', () => {
    expect(tokenMovePath('red', -1, 0, 0)).toEqual([YARD_SLOTS.red[0], OUTER_LOOP[0]]);
    const path = tokenMovePath('blue', 48, 54, 2);
    expect(path).toHaveLength(7);
    expect(path[0]).toEqual(tokenBoardPoint('blue', 48, 2));
    expect(path.at(-1)).toEqual(tokenBoardPoint('blue', 54, 2));
    expect(tokenMovePath('yellow', 55, 56, 3)).toHaveLength(2);
  });

  it('keeps two, three, and four stacked pieces separated inside their cell', () => {
    for (const count of [1, 2, 3, 4]) {
      const offsets = stackOffsets(count);
      expect(offsets).toHaveLength(count);
      expect(new Set(offsets.map(({ x, y }) => `${x},${y}`)).size).toBe(count);
      expect(offsets.every(({ x, y, radius }) => Math.abs(x) < 0.5 && Math.abs(y) < 0.5 && radius > 0)).toBe(true);
    }
  });

  it('defines a symmetric 60-cell six-house board with individual lanes and yards', () => {
    expect(SIX_PLAYER_BOARD.outerLoop).toHaveLength(60);
    expect(new Set(SIX_PLAYER_BOARD.outerLoop.map(([row, col]) => `${row.toFixed(4)},${col.toFixed(4)}`)).size).toBe(60);
    expect(Object.keys(SIX_PLAYER_BOARD.startOffset)).toHaveLength(6);
    expect(Object.keys(SIX_PLAYER_BOARD.homePaths)).toHaveLength(6);
    expect(Object.keys(SIX_PLAYER_BOARD.yardSlots)).toHaveLength(6);
    expect(Object.values(SIX_PLAYER_BOARD.homePaths).every((path) => path?.length === 9)).toBe(true);
    expect(SIX_PLAYER_BOARD.safeTrackIndexes).toHaveLength(12);
    expect(globalTrackIndex('purple', 0, SIX_PLAYER_BOARD)).toBe(50);
    expect(tokenMovePath('purple', 58, 67, 2, SIX_PLAYER_BOARD)).toHaveLength(10);
    expect(tokenBoardPoint('orange', 68, 3, SIX_PLAYER_BOARD)).toEqual(SIX_PLAYER_BOARD.finishSlots.orange?.[3]);
    for (const color of Object.keys(SIX_PLAYER_BOARD.startOffset) as HouseColor[]) {
      const path = tokenMovePath(color, 58, 67, 0, SIX_PLAYER_BOARD);
      const distances = path.slice(1).map(([row, col], index) => Math.hypot(row - path[index][0], col - path[index][1]));
      expect(distances.every((distance) => Math.abs(distance - 0.45) < 0.0001)).toBe(true);
      expect(Math.hypot(path.at(-1)![0] + 0.5 - 11, path.at(-1)![1] + 0.5 - 11)).toBeLessThan(1.1);
    }
  });
});
