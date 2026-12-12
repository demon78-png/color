import type { GameMode, PuzzleColorId } from '../types/game';
import type {
  DifficultyCategory,
  LevelProgressRecord,
  LevelStarRating,
  ModeProgressionState,
  SeededLevelDefinition,
} from '../types/level';
import { CURATED_WATER_SORT_LEVELS } from './waterSortLevels';

export const TOTAL_WATER_LEVELS = 500;
export const TOTAL_BALL_LEVELS = 500;
export const CONTAINER_CAPACITY = 4;

/**
 * Curated Level 1 preview layout for Ball Sort (M1 visual board rendering).
 * Ball Sort gameplay engine and level generation arrive in M3/M4.
 */
const BALL_LEVEL_1_PREVIEW: PuzzleColorId[][] = [
  ['violet', 'teal', 'gold', 'coral'],
  ['coral', 'violet', 'teal', 'gold'],
  ['gold', 'coral', 'violet', 'teal'],
  ['teal', 'gold', 'coral', 'violet'],
  [],
  [],
];

export function getTotalLevelsForMode(mode: GameMode): number {
  return mode === 'water' ? TOTAL_WATER_LEVELS : TOTAL_BALL_LEVELS;
}

export function getDifficultyForLevel(levelNumber: number): DifficultyCategory {
  if (levelNumber <= 20) return 'beginner';
  if (levelNumber <= 80) return 'easy';
  if (levelNumber <= 180) return 'medium';
  if (levelNumber <= 320) return 'hard';
  if (levelNumber <= 430) return 'expert';
  return 'master';
}

export function buildDeterministicLevelSeed(mode: GameMode, levelNumber: number): string {
  const prefix = mode === 'water' ? 'WS' : 'BS';
  const padded = String(levelNumber).padStart(4, '0');
  // Deterministic 4-char hex checksum so seeds remain stable across platforms & versions
  let hash = mode === 'water' ? 0x4a7c : 0x9e3b;
  hash = ((hash * 31 + levelNumber * 17) ^ (levelNumber << 5)) >>> 0;
  const tag = (hash & 0xffff).toString(16).toUpperCase().padStart(4, '0');
  return `${prefix}-${padded}-${tag}`;
}

/**
 * Computes scalable level metadata on demand for any level from 1..500+
 * without pre-allocating 1,000 puzzle arrays in memory.
 */
export function getSeededLevelDefinition(
  mode: GameMode,
  levelNumber: number,
): SeededLevelDefinition {
  const maxLevels = getTotalLevelsForMode(mode);
  const clampedLevel = Math.max(1, Math.min(maxLevels, Math.floor(levelNumber)));
  const difficulty = getDifficultyForLevel(clampedLevel);

  const colorCountByDifficulty: Record<DifficultyCategory, number> = {
    beginner: 4,
    easy: 5,
    medium: 7,
    hard: 9,
    expert: 10,
    master: 12,
  };

  let colorCount = colorCountByDifficulty[difficulty];
  const emptyContainerCount = 2;
  let containerCount = colorCount + emptyContainerCount;

  let previewContainers: PuzzleColorId[][] | undefined;
  let hasPlayableConfiguration = false;

  if (mode === 'water') {
    const curated = CURATED_WATER_SORT_LEVELS[clampedLevel];
    if (curated) {
      previewContainers = curated.map((bottle) => [...bottle]);
      containerCount = curated.length;
      colorCount = Math.max(1, curated.filter((b) => b.length > 0).length);
      hasPlayableConfiguration = true;
    }
  } else if (clampedLevel === 1) {
    previewContainers = BALL_LEVEL_1_PREVIEW.map((tube) => [...tube]);
    containerCount = BALL_LEVEL_1_PREVIEW.length;
    colorCount = Math.max(1, BALL_LEVEL_1_PREVIEW.filter((t) => t.length > 0).length);
    hasPlayableConfiguration = true;
  }

  const parMoves = colorCount * 4 + (difficulty === 'beginner' ? 2 : 6);

  return {
    mode,
    levelNumber: clampedLevel,
    seed: buildDeterministicLevelSeed(mode, clampedLevel),
    difficulty,
    colorCount,
    containerCount,
    emptyContainerCount,
    capacity: CONTAINER_CAPACITY,
    parMoves,
    hasPlayableConfiguration,
    previewContainers,
  };
}

export function isLevelPlayable(mode: GameMode, levelNumber: number): boolean {
  return Boolean(getSeededLevelDefinition(mode, levelNumber).hasPlayableConfiguration);
}

export function resolvePlayableLevel(mode: GameMode, requestedLevel: number): number {
  const maxLevels = getTotalLevelsForMode(mode);
  const clamped = Math.max(1, Math.min(maxLevels, Math.floor(requestedLevel)));
  if (isLevelPlayable(mode, clamped)) {
    return clamped;
  }
  for (let lvl = clamped; lvl >= 1; lvl -= 1) {
    if (isLevelPlayable(mode, lvl)) {
      return lvl;
    }
  }
  return 1;
}

export function resolvePlayableWaterLevel(requestedLevel: number): number {
  return resolvePlayableLevel('water', requestedLevel);
}

export function resolvePlayableBallLevel(requestedLevel: number): number {
  return resolvePlayableLevel('ball', requestedLevel);
}

export function getPlayableCountForMode(mode: GameMode): number {
  const maxLevels = getTotalLevelsForMode(mode);
  let count = 0;
  for (let lvl = 1; lvl <= maxLevels; lvl += 1) {
    if (isLevelPlayable(mode, lvl)) {
      count += 1;
    }
  }
  return count;
}

export function getWaterPlayableCount(): number {
  return getPlayableCountForMode('water');
}

export function createInitialModeProgression(mode: GameMode): ModeProgressionState {
  const totalConfiguredLevels = getTotalLevelsForMode(mode);
  return {
    mode,
    totalConfiguredLevels,
    currentLevel: 1,
    highestUnlockedLevel: 1,
    records: {
      1: {
        levelNumber: 1,
        unlocked: true,
        completed: false,
        stars: 0,
        bestMoves: null,
        completedAtIso: null,
      },
    },
  };
}

export function getLevelProgress(
  progression: ModeProgressionState,
  levelNumber: number,
): LevelProgressRecord {
  const existing = progression.records[levelNumber];
  if (existing) {
    return existing;
  }
  const unlocked = levelNumber <= progression.highestUnlockedLevel;
  return {
    levelNumber,
    unlocked,
    completed: false,
    stars: 0,
    bestMoves: null,
    completedAtIso: null,
  };
}

export function recordLevelCompletion(
  progression: ModeProgressionState,
  levelNumber: number,
  movesUsed: number,
  starsEarned: LevelStarRating,
  completedAtIso: string = new Date().toISOString(),
): ModeProgressionState {
  if (levelNumber < 1 || levelNumber > progression.totalConfiguredLevels) {
    return progression;
  }

  const prev = getLevelProgress(progression, levelNumber);
  const nextStars = Math.max(prev.stars, starsEarned) as LevelStarRating;
  const nextBestMoves =
    prev.bestMoves === null ? movesUsed : Math.min(prev.bestMoves, movesUsed);

  const nextHighest = Math.min(
    progression.totalConfiguredLevels,
    Math.max(progression.highestUnlockedLevel, levelNumber + 1),
  );

  const nextRecords: Record<number, LevelProgressRecord> = {
    ...progression.records,
    [levelNumber]: {
      levelNumber,
      unlocked: true,
      completed: true,
      stars: nextStars,
      bestMoves: nextBestMoves,
      completedAtIso: prev.completedAtIso ?? completedAtIso,
    },
  };

  if (levelNumber + 1 <= progression.totalConfiguredLevels && !nextRecords[levelNumber + 1]) {
    nextRecords[levelNumber + 1] = {
      levelNumber: levelNumber + 1,
      unlocked: true,
      completed: false,
      stars: 0,
      bestMoves: null,
      completedAtIso: null,
    };
  }

  const candidateCurrent = Math.min(progression.totalConfiguredLevels, levelNumber + 1);
  const nextCurrent = resolvePlayableLevel(progression.mode, candidateCurrent);

  return {
    ...progression,
    currentLevel: nextCurrent,
    highestUnlockedLevel: nextHighest,
    records: nextRecords,
  };
}

export function getModeSummaryStats(progression: ModeProgressionState): {
  completedCount: number;
  totalStars: number;
  maxStars: number;
  completionPercent: number;
} {
  let completedCount = 0;
  let totalStars = 0;

  for (const record of Object.values(progression.records)) {
    if (record.completed) {
      completedCount += 1;
    }
    totalStars += record.stars;
  }

  const maxStars = progression.totalConfiguredLevels * 3;
  const completionPercent =
    progression.totalConfiguredLevels > 0
      ? Math.round((completedCount / progression.totalConfiguredLevels) * 100)
      : 0;

  return {
    completedCount,
    totalStars,
    maxStars,
    completionPercent,
  };
}
