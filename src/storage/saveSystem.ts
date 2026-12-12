import { createInitialAchievementsMap } from '../achievements/achievementDefinitions';
import {
  createInitialModeProgression,
  TOTAL_BALL_LEVELS,
  TOTAL_WATER_LEVELS,
} from '../progression/levelCatalog';
import { createDefaultPlayerProfile, DEFAULT_PLAYER_SETTINGS } from '../systems/profileManager';
import type { GameMode } from '../types/game';
import type { LevelProgressRecord, LevelStarRating, ModeProgressionState } from '../types/level';
import type { PlayerProfile } from '../types/profile';
import {
  CURRENT_SAVE_VERSION,
  type SaveEnvelopeV1,
  type StorageLoadResult,
  type StorageSaveResult,
} from '../types/save';
import { generateLocalPlayerId } from '../utils/id';

export const SAVE_STORAGE_KEY = 'color_sorting_game_save_v1';

export interface StorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getBrowserStorageAdapter(): StorageAdapter | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sanitizePositiveInt(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.floor(value));
}

function sanitizeBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function sanitizeStars(value: unknown): LevelStarRating {
  if (value === 1 || value === 2 || value === 3) return value;
  return 0;
}

function sanitizeModeProgression(
  raw: unknown,
  mode: GameMode,
): ModeProgressionState {
  const baseline = createInitialModeProgression(mode);
  const maxLevels = mode === 'water' ? TOTAL_WATER_LEVELS : TOTAL_BALL_LEVELS;
  if (!isPlainRecord(raw)) return baseline;

  const highestUnlockedLevel = Math.max(
    1,
    Math.min(maxLevels, sanitizePositiveInt(raw.highestUnlockedLevel, baseline.highestUnlockedLevel)),
  );
  const currentLevel = Math.max(
    1,
    Math.min(highestUnlockedLevel, sanitizePositiveInt(raw.currentLevel, baseline.currentLevel)),
  );

  const records: Record<number, LevelProgressRecord> = { ...baseline.records };
  if (isPlainRecord(raw.records)) {
    for (const [key, entry] of Object.entries(raw.records)) {
      const levelNum = Number(key);
      if (!Number.isInteger(levelNum) || levelNum < 1 || levelNum > maxLevels) continue;
      if (!isPlainRecord(entry)) continue;

      records[levelNum] = {
        levelNumber: levelNum,
        unlocked: sanitizeBoolean(entry.unlocked, levelNum <= highestUnlockedLevel),
        completed: sanitizeBoolean(entry.completed, false),
        stars: sanitizeStars(entry.stars),
        bestMoves:
          typeof entry.bestMoves === 'number' && Number.isFinite(entry.bestMoves)
            ? Math.max(1, Math.floor(entry.bestMoves))
            : null,
        completedAtIso: typeof entry.completedAtIso === 'string' ? entry.completedAtIso : null,
      };
    }
  }

  return {
    mode,
    totalConfiguredLevels: maxLevels,
    currentLevel,
    highestUnlockedLevel,
    records,
  };
}

export function validateAndSanitizeProfile(raw: unknown): PlayerProfile {
  const fallback = createDefaultPlayerProfile();
  if (!isPlainRecord(raw)) return fallback;

  const rawStats = isPlainRecord(raw.statistics) ? raw.statistics : {};
  const rawSettings = isPlainRecord(raw.settings) ? raw.settings : {};
  const rawProg = isPlainRecord(raw.progression) ? raw.progression : {};
  const rawAch = isPlainRecord(raw.achievements) ? raw.achievements : {};

  const achievements = createInitialAchievementsMap();
  for (const [id, item] of Object.entries(rawAch)) {
    if (!isPlainRecord(item) || !achievements[id]) continue;
    achievements[id] = {
      achievementId: id,
      progress: sanitizePositiveInt(item.progress, 0),
      target: achievements[id].target,
      unlocked: sanitizeBoolean(item.unlocked, false),
      unlockedAtIso: typeof item.unlockedAtIso === 'string' ? item.unlockedAtIso : null,
    };
  }

  const activeMode: GameMode = raw.activeMode === 'ball' ? 'ball' : 'water';

  return {
    playerId:
      typeof raw.playerId === 'string' && raw.playerId.trim().length > 0
        ? raw.playerId.trim()
        : generateLocalPlayerId(),
    displayName:
      typeof raw.displayName === 'string' && raw.displayName.trim().length > 0
        ? raw.displayName.trim().slice(0, 24)
        : fallback.displayName,
    createdAtIso: typeof raw.createdAtIso === 'string' ? raw.createdAtIso : fallback.createdAtIso,
    lastActiveIso: typeof raw.lastActiveIso === 'string' ? raw.lastActiveIso : fallback.lastActiveIso,
    coinBalance: sanitizePositiveInt(raw.coinBalance, fallback.coinBalance),
    activeMode,
    statistics: {
      totalMovesMade: sanitizePositiveInt(rawStats.totalMovesMade, 0),
      totalLevelsCompleted: sanitizePositiveInt(rawStats.totalLevelsCompleted, 0),
      waterLevelsCompleted: sanitizePositiveInt(rawStats.waterLevelsCompleted, 0),
      ballLevelsCompleted: sanitizePositiveInt(rawStats.ballLevelsCompleted, 0),
      totalStarsEarned: sanitizePositiveInt(rawStats.totalStarsEarned, 0),
      currentStreakDays: sanitizePositiveInt(rawStats.currentStreakDays, 0),
      totalPlayTimeSeconds: sanitizePositiveInt(rawStats.totalPlayTimeSeconds, 0),
    },
    settings: {
      soundEnabled: sanitizeBoolean(rawSettings.soundEnabled, DEFAULT_PLAYER_SETTINGS.soundEnabled),
      musicEnabled: sanitizeBoolean(rawSettings.musicEnabled, DEFAULT_PLAYER_SETTINGS.musicEnabled),
      hapticsEnabled: sanitizeBoolean(rawSettings.hapticsEnabled, DEFAULT_PLAYER_SETTINGS.hapticsEnabled),
      colorblindLabels: sanitizeBoolean(
        rawSettings.colorblindLabels,
        DEFAULT_PLAYER_SETTINGS.colorblindLabels,
      ),
      reducedMotion: sanitizeBoolean(rawSettings.reducedMotion, DEFAULT_PLAYER_SETTINGS.reducedMotion),
    },
    progression: {
      water: sanitizeModeProgression(rawProg.water, 'water'),
      ball: sanitizeModeProgression(rawProg.ball, 'ball'),
    },
    achievements,
  };
}

/**
 * Migrates older or unversioned save payloads forward to schemaVersion 1
 * without discarding existing player progress, coins, or settings.
 */
export function migrateSavePayload(parsed: unknown): {
  envelope: SaveEnvelopeV1;
  migratedFromVersion?: number;
} {
  if (!isPlainRecord(parsed)) {
    return {
      envelope: {
        schemaVersion: CURRENT_SAVE_VERSION,
        savedAtIso: new Date().toISOString(),
        appMilestone: 'M1',
        profile: createDefaultPlayerProfile(),
      },
    };
  }

  // Already v1 envelope
  if (parsed.schemaVersion === 1 && isPlainRecord(parsed.profile)) {
    return {
      envelope: {
        schemaVersion: 1,
        savedAtIso: typeof parsed.savedAtIso === 'string' ? parsed.savedAtIso : new Date().toISOString(),
        appMilestone: 'M1',
        profile: validateAndSanitizeProfile(parsed.profile),
      },
    };
  }

  // Legacy v0 / flat profile shape migration
  const detectedVersion =
    typeof parsed.schemaVersion === 'number' ? parsed.schemaVersion : 0;

  const legacySource = isPlainRecord(parsed.profile) ? parsed.profile : parsed;
  const migratedProfile = validateAndSanitizeProfile(legacySource);

  // Preserve legacy flat coin field names if present in v0 saves
  if (typeof legacySource.coins === 'number' && Number.isFinite(legacySource.coins)) {
    migratedProfile.coinBalance = Math.max(0, Math.floor(legacySource.coins));
  }

  return {
    migratedFromVersion: detectedVersion,
    envelope: {
      schemaVersion: 1,
      savedAtIso: new Date().toISOString(),
      appMilestone: 'M1',
      profile: migratedProfile,
    },
  };
}

export function loadSavedProfile(
  adapter: StorageAdapter | null = getBrowserStorageAdapter(),
): StorageLoadResult {
  if (!adapter) {
    return {
      ok: false,
      source: 'fresh',
      profile: createDefaultPlayerProfile(),
      warning: 'Local storage is unavailable in this environment; running with in-memory profile.',
    };
  }

  let rawJson: string | null = null;
  try {
    rawJson = adapter.getItem(SAVE_STORAGE_KEY);
  } catch {
    return {
      ok: false,
      source: 'recovered',
      profile: createDefaultPlayerProfile(),
      warning: 'Unable to read local storage; initialized a clean session profile.',
    };
  }

  if (!rawJson) {
    const freshProfile = createDefaultPlayerProfile();
    saveProfileToStorage(freshProfile, adapter);
    return {
      ok: true,
      source: 'fresh',
      profile: freshProfile,
    };
  }

  try {
    const parsed: unknown = JSON.parse(rawJson);
    const { envelope, migratedFromVersion } = migrateSavePayload(parsed);

    if (migratedFromVersion !== undefined) {
      saveProfileToStorage(envelope.profile, adapter);
      return {
        ok: true,
        source: 'migrated',
        migratedFromVersion,
        profile: envelope.profile,
      };
    }

    return {
      ok: true,
      source: 'storage',
      profile: envelope.profile,
    };
  } catch {
    const recoveredProfile = createDefaultPlayerProfile();
    return {
      ok: false,
      source: 'recovered',
      profile: recoveredProfile,
      warning: 'Saved data could not be parsed; a fresh profile was prepared safely.',
    };
  }
}

export function saveProfileToStorage(
  profile: PlayerProfile,
  adapter: StorageAdapter | null = getBrowserStorageAdapter(),
): StorageSaveResult {
  if (!adapter) {
    return { ok: false, error: 'Local storage is unavailable.' };
  }

  const envelope: SaveEnvelopeV1 = {
    schemaVersion: CURRENT_SAVE_VERSION,
    savedAtIso: new Date().toISOString(),
    appMilestone: 'M1',
    profile,
  };

  try {
    adapter.setItem(SAVE_STORAGE_KEY, JSON.stringify(envelope));
    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to write local save.';
    return { ok: false, error: message };
  }
}
