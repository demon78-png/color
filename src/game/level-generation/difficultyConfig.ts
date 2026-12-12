import type { GameMode } from '../../types/game';
import type { DifficultyCategory } from '../../types/level';

export interface ModeDifficultyConfig {
  mode: GameMode;
  levelNumber: number;
  tier: DifficultyCategory;
  capacity: number;
  colorCount: number;
  emptyContainerCount: number;
  containerCount: number;
  /** Maximum adjacent identical units allowed during stack construction. */
  maxAdjacentSameColor: number;
  /** Minimum distinct color runs required across filled containers. */
  minColorTransitions: number;
  /** Minimum number of moves expected from the solver so levels aren't trivial. */
  minSolverMoves: number;
  /** Expected par multiplier / buffer used to derive parMoves cleanly. */
  parSlackMoves: number;
  /** Number of mixing passes applied during deterministic stack construction. */
  mixingPasses: number;
}

export const LEVEL_DIFFICULTY_RANGES: Record<
  DifficultyCategory,
  { minLevel: number; maxLevel: number }
> = {
  beginner: { minLevel: 1, maxLevel: 20 },
  easy: { minLevel: 21, maxLevel: 80 },
  medium: { minLevel: 81, maxLevel: 180 },
  hard: { minLevel: 181, maxLevel: 320 },
  expert: { minLevel: 321, maxLevel: 430 },
  master: { minLevel: 431, maxLevel: 500 },
};

export function getDifficultyTierForLevel(levelNumber: number): DifficultyCategory {
  if (levelNumber <= 20) return 'beginner';
  if (levelNumber <= 80) return 'easy';
  if (levelNumber <= 180) return 'medium';
  if (levelNumber <= 320) return 'hard';
  if (levelNumber <= 430) return 'expert';
  return 'master';
}

function getTierProgress(levelNumber: number, tier: DifficultyCategory): number {
  const { minLevel, maxLevel } = LEVEL_DIFFICULTY_RANGES[tier];
  if (maxLevel === minLevel) return 1;
  return Math.max(0, Math.min(1, (levelNumber - minLevel) / (maxLevel - minLevel)));
}

/**
 * Computes gradual, progressive difficulty parameters for Water Sort (levels 1..500)
 * and Ball Sort (levels 1..500), scaling both container complexity AND mixing depth /
 * minimum verified solution length rather than color count alone.
 */
export function getDifficultyConfigForLevel(
  mode: GameMode,
  rawLevelNumber: number,
): ModeDifficultyConfig {
  const levelNumber = Math.max(1, Math.min(500, Math.floor(rawLevelNumber)));
  const tier = getDifficultyTierForLevel(levelNumber);
  const t = getTierProgress(levelNumber, tier);
  const capacity = 4;
  const emptyContainerCount = 2;

  let colorCount = 4;
  let maxAdjacentSameColor = 2;
  let minColorTransitions = 6;
  let minSolverMoves = 8;
  let parSlackMoves = 3;
  let mixingPasses = 2;

  switch (tier) {
    case 'beginner': {
      colorCount = levelNumber <= 12 ? 4 : 5;
      maxAdjacentSameColor = t < 0.5 ? 2 : 1;
      minColorTransitions = colorCount * 2;
      minSolverMoves = mode === 'water' ? Math.round(7 + t * 5) : Math.round(10 + t * 6);
      parSlackMoves = 3;
      mixingPasses = 2;
      break;
    }
    case 'easy': {
      colorCount = t < 0.55 ? 5 : 6;
      maxAdjacentSameColor = 2;
      minColorTransitions = colorCount * 2 + (t > 0.35 ? 1 : 0);
      minSolverMoves = mode === 'water' ? Math.round(12 + t * 5) : Math.round(15 + t * 7);
      parSlackMoves = 4;
      mixingPasses = 3;
      break;
    }
    case 'medium': {
      colorCount = t < 0.55 ? 7 : 8;
      maxAdjacentSameColor = 1;
      minColorTransitions = Math.round(colorCount * 2.4 + t * 2);
      minSolverMoves = mode === 'water' ? Math.round(17 + t * 6) : Math.round(21 + t * 7);
      parSlackMoves = 5;
      mixingPasses = 4;
      break;
    }
    case 'hard': {
      colorCount = t < 0.5 ? 9 : 10;
      maxAdjacentSameColor = 1;
      minColorTransitions = Math.round(colorCount * 2.6 + t * 2);
      minSolverMoves = mode === 'water' ? Math.round(22 + t * 6) : Math.round(27 + t * 7);
      parSlackMoves = 6;
      mixingPasses = 5;
      break;
    }
    case 'expert': {
      colorCount = t < 0.5 ? 10 : 11;
      maxAdjacentSameColor = 1;
      minColorTransitions = Math.round(colorCount * 2.75 + t * 2);
      minSolverMoves = mode === 'water' ? Math.round(26 + t * 6) : Math.round(31 + t * 7);
      parSlackMoves = 7;
      mixingPasses = 6;
      break;
    }
    case 'master': {
      colorCount = 12;
      maxAdjacentSameColor = 1;
      minColorTransitions = Math.round(colorCount * 2.85 + t * 2);
      minSolverMoves = mode === 'water' ? Math.round(30 + t * 6) : Math.round(36 + t * 8);
      parSlackMoves = 8;
      mixingPasses = 7;
      break;
    }
  }

  return {
    mode,
    levelNumber,
    tier,
    capacity,
    colorCount,
    emptyContainerCount,
    containerCount: colorCount + emptyContainerCount,
    maxAdjacentSameColor,
    minColorTransitions,
    minSolverMoves,
    parSlackMoves,
    mixingPasses,
  };
}
