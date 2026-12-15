import { getLevelProgress } from '../../progression/levelCatalog';
import { calculateStarsForMoves } from '../../systems/profileManager';
import type { LevelStarRating, ModeProgressionState } from '../../types/level';

export type GameplayShortcutAction =
  | { type: 'container'; index: number }
  | { type: 'undo' }
  | { type: 'hint' }
  | { type: 'restart' };

export type LevelListFilter = 'all' | 'remaining' | 'three_star';

export interface LiveStarPaceInfo {
  projectedStars: LevelStarRating;
  threeStarLimit: number;
  twoStarLimit: number;
  label: string;
}

/**
 * Maps desktop keyboard presses to non-intrusive gameplay controls.
 * Keys `1`–`9` select containers 0–8; `0` selects container 9 (when present).
 * `Z` triggers Undo, `H` triggers Hint, and `R` triggers Restart.
 */
export function parseGameplayShortcut(
  event: {
    key: string;
    metaKey?: boolean;
    ctrlKey?: boolean;
    altKey?: boolean;
  },
  containerCount: number,
): GameplayShortcutAction | null {
  if (event.metaKey || event.ctrlKey || event.altKey) {
    return null;
  }

  const key = event.key;
  if (key >= '1' && key <= '9') {
    const index = Number(key) - 1;
    return index < containerCount ? { type: 'container', index } : null;
  }
  if (key === '0') {
    return 9 < containerCount ? { type: 'container', index: 9 } : null;
  }

  const lower = key.toLowerCase();
  if (lower === 'z') {
    return { type: 'undo' };
  }
  if (lower === 'h') {
    return { type: 'hint' };
  }
  if (lower === 'r') {
    return { type: 'restart' };
  }

  return null;
}

/**
 * Computes live projected star rating and thresholds matching profileManager star rules.
 */
export function getLiveStarPace(movesUsed: number, parMoves: number): LiveStarPaceInfo {
  const safePar = Math.max(1, Math.floor(parMoves));
  const threeStarLimit = safePar;
  const twoStarLimit = Math.ceil(safePar * 1.35);
  const projectedStars = calculateStarsForMoves(Math.max(1, movesUsed), safePar);

  const label =
    projectedStars === 3
      ? `3★ pace (≤ ${threeStarLimit})`
      : projectedStars === 2
        ? `2★ pace (≤ ${twoStarLimit})`
        : '1★ clear';

  return {
    projectedStars,
    threeStarLimit,
    twoStarLimit,
    label,
  };
}

/**
 * Filters a page slice of level numbers without altering level identities or unlock state.
 */
export function filterPagedLevelNumbers(
  levelNumbers: readonly number[],
  progression: ModeProgressionState,
  filter: LevelListFilter,
): number[] {
  if (filter === 'all') {
    return [...levelNumbers];
  }

  return levelNumbers.filter((num) => {
    const record = getLevelProgress(progression, num);
    if (filter === 'remaining') {
      return !record.completed;
    }
    if (filter === 'three_star') {
      return record.completed && record.stars === 3;
    }
    return true;
  });
}
