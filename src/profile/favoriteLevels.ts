import { getTotalLevelsForMode } from '../progression/levelCatalog';
import type { GameMode } from '../types/game';
import type { FavoriteLevelsState, PlayerProfile } from '../types/profile';

/**
 * Sanitizes a mode-specific favorites list:
 * keeps only finite integer level numbers within [1, maxLevels],
 * deduplicates, and sorts ascending for deterministic persistence and display.
 */
export function sanitizeFavoriteLevelArray(
  raw: unknown,
  maxLevels: number,
): number[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const unique = new Set<number>();
  for (const item of raw) {
    if (
      typeof item === 'number' &&
      Number.isInteger(item) &&
      item >= 1 &&
      item <= maxLevels
    ) {
      unique.add(item);
    }
  }
  return Array.from(unique).sort((a, b) => a - b);
}

/**
 * Sanitizes a full favorites payload keeping Water Sort and Ball Sort strictly separate.
 */
export function sanitizeFavoriteLevelsState(raw: unknown): FavoriteLevelsState {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { water: [], ball: [] };
  }
  const record = raw as Record<string, unknown>;
  return {
    water: sanitizeFavoriteLevelArray(record.water, getTotalLevelsForMode('water')),
    ball: sanitizeFavoriteLevelArray(record.ball, getTotalLevelsForMode('ball')),
  };
}

/**
 * Returns the sanitized, sorted list of favorited level numbers for the requested mode.
 */
export function getFavoriteLevelsForMode(
  profile: Pick<PlayerProfile, 'favorites'>,
  mode: GameMode,
): number[] {
  const list = profile.favorites?.[mode];
  return sanitizeFavoriteLevelArray(list, getTotalLevelsForMode(mode));
}

/**
 * Checks whether a specific level in the given mode is favorited.
 */
export function isLevelFavorited(
  profile: Pick<PlayerProfile, 'favorites'>,
  mode: GameMode,
  levelNumber: number,
): boolean {
  if (!Number.isInteger(levelNumber) || levelNumber < 1) {
    return false;
  }
  const list = profile.favorites?.[mode];
  if (!Array.isArray(list)) {
    return false;
  }
  return list.includes(levelNumber);
}

/**
 * Returns total favorite level count for one mode or across both modes.
 */
export function getFavoriteLevelsCount(
  profile: Pick<PlayerProfile, 'favorites'>,
  mode?: GameMode,
): number {
  if (mode) {
    return getFavoriteLevelsForMode(profile, mode).length;
  }
  return (
    getFavoriteLevelsForMode(profile, 'water').length +
    getFavoriteLevelsForMode(profile, 'ball').length
  );
}

export interface ToggleFavoriteResult {
  profile: PlayerProfile;
  favorited: boolean;
  valid: boolean;
}

/**
 * Pure toggle operation for adding/removing a level from the player's favorites.
 * Strictly validates mode level range, deduplicates, keeps modes separate, and
 * never mutates the input profile or grants/alters coins/XP/records.
 */
export function toggleFavoriteLevelInProfile(
  profile: PlayerProfile,
  mode: GameMode,
  levelNumber: number,
): ToggleFavoriteResult {
  const maxLevels = getTotalLevelsForMode(mode);
  if (
    !Number.isInteger(levelNumber) ||
    levelNumber < 1 ||
    levelNumber > maxLevels
  ) {
    return {
      profile,
      favorited: false,
      valid: false,
    };
  }

  const current = sanitizeFavoriteLevelsState(profile.favorites);
  const modeList = current[mode];
  const exists = modeList.includes(levelNumber);

  const nextModeList = exists
    ? modeList.filter((num) => num !== levelNumber)
    : [...modeList, levelNumber].sort((a, b) => a - b);

  const nextFavorites: FavoriteLevelsState = {
    water: mode === 'water' ? nextModeList : current.water,
    ball: mode === 'ball' ? nextModeList : current.ball,
  };

  return {
    profile: {
      ...profile,
      favorites: nextFavorites,
    },
    favorited: !exists,
    valid: true,
  };
}
