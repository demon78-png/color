import { createInitialAchievementsMap } from '../achievements/achievementDefinitions';
import {
  createInitialBoosterInventory,
  createInitialDailyChallengeState,
  createInitialDailyRewardsState,
  createInitialEconomyState,
  createInitialStarChestsState,
  MAX_PROCESSED_REWARD_KEYS,
  MAX_TRANSACTION_HISTORY,
} from '../economy/economyConfig';
import {
  createInitialModeProgression,
  TOTAL_BALL_LEVELS,
  TOTAL_WATER_LEVELS,
} from '../progression/levelCatalog';
import { isValidLocalDateKey } from '../rewards/dailyRewardsService';
import { sanitizeWeeklyChallengesState } from '../rewards/weeklyChallengeService';
import { sanitizeEndlessModeState } from '../endless/endlessService';
import { sanitizeLevelMasteryState } from '../profile/levelMastery';
import { sanitizeOnboardingState } from '../onboarding/onboardingConfig';
import {
  sanitizeXpProgression,
  syncProfileXpProgression,
} from '../profile/playerProgressionService';
import { sanitizeFavoriteLevelsState } from '../profile/favoriteLevels';
import {
  sanitizeRecentRecords,
  sanitizeRecordTimeSeconds,
} from '../profile/personalRecords';
import {
  resolveCustomizationWithUnlocks,
  sanitizeRawCustomization,
} from '../profile/profileCustomization';
import {
  backfillUnlockedAchievementRewards,
  createDefaultPlayerProfile,
  DEFAULT_PLAYER_SETTINGS,
} from '../systems/profileManager';
import type {
  BoosterId,
  DailyChallengeState,
  DailyRewardsState,
  EconomyState,
  EconomyTransaction,
  StarChestsState,
} from '../types/economy';
import type { GameMode } from '../types/game';
import type { LevelProgressRecord, LevelStarRating, ModeProgressionState } from '../types/level';
import type { PlayerProfile } from '../types/profile';
import {
  CURRENT_SAVE_VERSION,
  type AppMilestoneTag,
  type SaveEnvelopeV1,
  type StorageLoadResult,
  type StorageSaveResult,
} from '../types/save';
import { generateLocalPlayerId } from '../utils/id';

export const SAVE_STORAGE_KEY = 'color_sorting_game_save_v1';
export const SAVE_BACKUP_KEY = 'color_sorting_game_save_v1_backup';
export const CURRENT_APP_MILESTONE: AppMilestoneTag = 'M10';

export interface StorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface SaveWriteOptions {
  expectedRevision?: number;
  writerId?: string;
  forceOverwrite?: boolean;
  skipIfUnchanged?: boolean;
  nowIso?: string;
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

function sanitizeRevision(value: unknown, fallback: number = 0): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    return fallback;
  }
  return value;
}

function hasRecognizableProfileFields(record: Record<string, unknown>): boolean {
  const keys = [
    'playerId',
    'displayName',
    'coinBalance',
    'coins',
    'activeMode',
    'progression',
    'statistics',
    'settings',
    'boosters',
    'dailyRewards',
    'dailyChallenge',
    'starChests',
    'achievements',
    'economy',
    'xpProgression',
    'customization',
    'onboarding',
    'recentRecords',
    'favorites',
    'weeklyChallenges',
    'endless',
    'levelMastery',
  ];
  return keys.some((key) => key in record && record[key] !== undefined);
}

/**
 * Validates that a parsed JSON value represents a recoverable V1 or legacy V0 save payload
 * rather than an unrelated/corrupted object.
 */
export function hasMinimumValidSaveStructure(parsed: unknown): boolean {
  if (!isPlainRecord(parsed)) {
    return false;
  }

  if (parsed.schemaVersion !== undefined) {
    if (
      typeof parsed.schemaVersion !== 'number' ||
      !Number.isInteger(parsed.schemaVersion) ||
      parsed.schemaVersion < 0 ||
      parsed.schemaVersion > CURRENT_SAVE_VERSION
    ) {
      return false;
    }
  }

  if (parsed.schemaVersion === 1) {
    return isPlainRecord(parsed.profile) && hasRecognizableProfileFields(parsed.profile);
  }

  if (isPlainRecord(parsed.profile)) {
    return hasRecognizableProfileFields(parsed.profile);
  }

  return hasRecognizableProfileFields(parsed);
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

      const bestTimeSeconds = sanitizeRecordTimeSeconds(entry.bestTimeSeconds);
      const completionCount =
        typeof entry.completionCount === 'number' &&
        Number.isInteger(entry.completionCount) &&
        entry.completionCount >= 1
          ? entry.completionCount
          : undefined;
      const baseRecord: LevelProgressRecord = {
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
      if (bestTimeSeconds !== null) {
        baseRecord.bestTimeSeconds = bestTimeSeconds;
      } else if (entry.bestTimeSeconds === null) {
        baseRecord.bestTimeSeconds = null;
      }
      if (typeof entry.bestMovesAchievedAtIso === 'string') {
        baseRecord.bestMovesAchievedAtIso = entry.bestMovesAchievedAtIso;
      }
      if (typeof entry.bestTimeAchievedAtIso === 'string') {
        baseRecord.bestTimeAchievedAtIso = entry.bestTimeAchievedAtIso;
      }
      if (completionCount !== undefined) {
        baseRecord.completionCount = completionCount;
      }
      if (typeof entry.lastCompletedAtIso === 'string') {
        baseRecord.lastCompletedAtIso = entry.lastCompletedAtIso;
      }
      if (baseRecord.completed && entry.perfect === true) {
        baseRecord.perfect = true;
        if (
          typeof entry.perfectAchievedAtIso === 'string' &&
          !Number.isNaN(Date.parse(entry.perfectAchievedAtIso))
        ) {
          baseRecord.perfectAchievedAtIso = entry.perfectAchievedAtIso;
        }
      }
      records[levelNum] = baseRecord;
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

function sanitizeBoosters(raw: unknown) {
  const baseline = createInitialBoosterInventory();
  if (!isPlainRecord(raw)) return baseline;
  return {
    undo: sanitizePositiveInt(raw.undo, baseline.undo),
    hint: sanitizePositiveInt(raw.hint, baseline.hint),
    extra_bottle: sanitizePositiveInt(raw.extra_bottle, baseline.extra_bottle),
    extra_tube: sanitizePositiveInt(raw.extra_tube, baseline.extra_tube),
  };
}

function sanitizeBoosterId(value: unknown): BoosterId | undefined {
  if (
    value === 'undo' ||
    value === 'hint' ||
    value === 'extra_bottle' ||
    value === 'extra_tube'
  ) {
    return value;
  }
  return undefined;
}

function sanitizeEconomy(
  raw: unknown,
  waterProg: ModeProgressionState,
  ballProg: ModeProgressionState,
  claimedChestIds: string[],
  dailyRewards: DailyRewardsState,
  dailyChallenge: DailyChallengeState,
): EconomyState {
  const baseline = createInitialEconomyState();
  const validTransactions: EconomyTransaction[] = [];
  const keySet = new Set<string>();

  if (isPlainRecord(raw)) {
    if (Array.isArray(raw.transactions)) {
      for (const item of raw.transactions) {
        if (!isPlainRecord(item)) continue;
        if (typeof item.id !== 'string' || item.id.length === 0) continue;
        if (item.type !== 'earning' && item.type !== 'spending') continue;
        if (typeof item.source !== 'string' || typeof item.timestampIso !== 'string') continue;
        if (typeof item.amount !== 'number' || !Number.isFinite(item.amount) || item.amount <= 0) {
          continue;
        }
        const txn: EconomyTransaction = {
          id: item.id,
          amount: Math.floor(item.amount),
          type: item.type,
          source: item.source as EconomyTransaction['source'],
          timestampIso: item.timestampIso,
          boosterId: sanitizeBoosterId(item.boosterId),
          rewardId: typeof item.rewardId === 'string' ? item.rewardId : undefined,
          idempotencyKey:
            typeof item.idempotencyKey === 'string' ? item.idempotencyKey : undefined,
        };
        if (
          isPlainRecord(item.relatedLevel) &&
          (item.relatedLevel.mode === 'water' || item.relatedLevel.mode === 'ball') &&
          typeof item.relatedLevel.levelNumber === 'number'
        ) {
          txn.relatedLevel = {
            mode: item.relatedLevel.mode,
            levelNumber: Math.max(1, Math.floor(item.relatedLevel.levelNumber)),
          };
        }
        validTransactions.push(txn);
        if (typeof txn.idempotencyKey === 'string' && txn.idempotencyKey.length > 0) {
          keySet.add(txn.idempotencyKey);
        }
        if (validTransactions.length >= MAX_TRANSACTION_HISTORY) break;
      }
    }

    if (Array.isArray(raw.processedRewardKeys)) {
      for (const key of raw.processedRewardKeys) {
        if (typeof key === 'string' && key.length > 0) {
          keySet.add(key);
        }
      }
    }
  }

  // Ensure completed levels, star chests, and claimed daily dates cannot grant duplicates
  for (const prog of [waterProg, ballProg]) {
    for (const rec of Object.values(prog.records)) {
      if (rec.completed) {
        keySet.add(`level_first_clear:${prog.mode}:${rec.levelNumber}`);
        if (rec.stars >= 2) {
          keySet.add(`level_star_bonus:${prog.mode}:${rec.levelNumber}:tier_2`);
        }
        if (rec.stars >= 3) {
          keySet.add(`level_star_bonus:${prog.mode}:${rec.levelNumber}:tier_3`);
        }
      }
    }
  }
  for (const chestId of claimedChestIds) {
    keySet.add(`star_chest:${chestId}`);
  }
  if (dailyRewards.lastClaimDateKey) {
    keySet.add(`daily_reward:${dailyRewards.lastClaimDateKey}`);
  }
  for (const completedDate of dailyChallenge.completedDateKeys) {
    keySet.add(`daily_challenge:${completedDate}`);
  }
  if (dailyChallenge.lastCompletedDateKey) {
    keySet.add(`daily_challenge:${dailyChallenge.lastCompletedDateKey}`);
  }

  return {
    transactions: validTransactions.length > 0 ? validTransactions : baseline.transactions,
    processedRewardKeys: Array.from(keySet).slice(-MAX_PROCESSED_REWARD_KEYS),
  };
}

function sanitizeDailyRewards(raw: unknown): DailyRewardsState {
  const baseline = createInitialDailyRewardsState();
  if (!isPlainRecord(raw)) return baseline;
  const cycleDayIndex = sanitizePositiveInt(raw.cycleDayIndex, baseline.cycleDayIndex) % 7;
  const lastClaimedCycleDay =
    typeof raw.lastClaimedCycleDay === 'number' &&
    Number.isInteger(raw.lastClaimedCycleDay) &&
    raw.lastClaimedCycleDay >= 1 &&
    raw.lastClaimedCycleDay <= 7
      ? raw.lastClaimedCycleDay
      : null;

  return {
    lastClaimDateKey: isValidLocalDateKey(raw.lastClaimDateKey)
      ? raw.lastClaimDateKey
      : null,
    streakCount: sanitizePositiveInt(raw.streakCount, baseline.streakCount),
    cycleDayIndex,
    totalClaims: sanitizePositiveInt(raw.totalClaims, baseline.totalClaims),
    lastClaimedCycleDay,
  };
}

function sanitizeDailyChallenge(raw: unknown): DailyChallengeState {
  const baseline = createInitialDailyChallengeState();
  if (!isPlainRecord(raw)) return baseline;
  const completedDateKeys = Array.isArray(raw.completedDateKeys)
    ? Array.from(
        new Set(raw.completedDateKeys.filter((k): k is string => isValidLocalDateKey(k))),
      ).slice(-90)
    : baseline.completedDateKeys;
  const lastCompletedDateKey = isValidLocalDateKey(raw.lastCompletedDateKey)
    ? raw.lastCompletedDateKey
    : completedDateKeys.length > 0
      ? completedDateKeys[completedDateKeys.length - 1]
      : null;
  const streakCount = sanitizePositiveInt(raw.streakCount, baseline.streakCount);
  const bestStreak = Math.max(
    streakCount,
    sanitizePositiveInt(raw.bestStreak, baseline.bestStreak),
  );
  const totalCompleted = Math.max(
    completedDateKeys.length,
    sanitizePositiveInt(raw.totalCompleted, baseline.totalCompleted),
  );

  return {
    lastCompletedDateKey,
    streakCount,
    bestStreak,
    totalCompleted,
    completedDateKeys,
  };
}

function sanitizeStarChests(raw: unknown): StarChestsState {
  const baseline = createInitialStarChestsState();
  if (!isPlainRecord(raw) || !Array.isArray(raw.claimedChestIds)) return baseline;
  const claimedChestIds = Array.from(
    new Set(
      raw.claimedChestIds.filter(
        (id): id is string => typeof id === 'string' && id.trim().length > 0,
      ),
    ),
  );
  return { claimedChestIds };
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
  const waterProg = sanitizeModeProgression(rawProg.water, 'water');
  const ballProg = sanitizeModeProgression(rawProg.ball, 'ball');
  const starChests = sanitizeStarChests(raw.starChests);
  const dailyRewards = sanitizeDailyRewards(raw.dailyRewards);
  const dailyChallenge = sanitizeDailyChallenge(raw.dailyChallenge);
  const boosters = sanitizeBoosters(raw.boosters);
  const economy = sanitizeEconomy(
    raw.economy,
    waterProg,
    ballProg,
    starChests.claimedChestIds,
    dailyRewards,
    dailyChallenge,
  );
  const xpProgression = sanitizeXpProgression(raw.xpProgression);
  const customization = sanitizeRawCustomization(raw.customization);
  const totalLevelsCompleted = sanitizePositiveInt(rawStats.totalLevelsCompleted, 0);
  const hasPriorProgress =
    waterProg.highestUnlockedLevel > 1 ||
    ballProg.highestUnlockedLevel > 1 ||
    totalLevelsCompleted > 0 ||
    dailyChallenge.totalCompleted > 0 ||
    xpProgression.totalXp > 0;
  const onboarding = sanitizeOnboardingState(raw.onboarding, hasPriorProgress);
  const recentRecords =
    raw.recentRecords !== undefined ? sanitizeRecentRecords(raw.recentRecords) : undefined;
  const favorites =
    raw.favorites !== undefined ? sanitizeFavoriteLevelsState(raw.favorites) : undefined;
  const weeklyChallenges =
    raw.weeklyChallenges !== undefined
      ? sanitizeWeeklyChallengesState(raw.weeklyChallenges)
      : undefined;
  const endless =
    raw.endless !== undefined ? sanitizeEndlessModeState(raw.endless) : undefined;
  const levelMastery =
    raw.levelMastery !== undefined
      ? sanitizeLevelMasteryState(raw.levelMastery)
      : undefined;

  const sanitizedProfile: PlayerProfile = {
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
      totalLevelsCompleted,
      waterLevelsCompleted: sanitizePositiveInt(rawStats.waterLevelsCompleted, 0),
      ballLevelsCompleted: sanitizePositiveInt(rawStats.ballLevelsCompleted, 0),
      totalStarsEarned: sanitizePositiveInt(rawStats.totalStarsEarned, 0),
      currentStreakDays: sanitizePositiveInt(rawStats.currentStreakDays, 0),
      totalPlayTimeSeconds: sanitizePositiveInt(rawStats.totalPlayTimeSeconds, 0),
    },
    settings: {
      masterMuted: sanitizeBoolean(rawSettings.masterMuted, DEFAULT_PLAYER_SETTINGS.masterMuted),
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
      water: waterProg,
      ball: ballProg,
    },
    achievements,
    boosters,
    economy,
    dailyRewards,
    starChests,
    dailyChallenge,
    xpProgression,
    customization,
    onboarding,
    ...(recentRecords !== undefined ? { recentRecords } : {}),
    ...(favorites !== undefined ? { favorites } : {}),
    ...(weeklyChallenges !== undefined ? { weeklyChallenges } : {}),
    ...(endless !== undefined ? { endless } : {}),
    ...(levelMastery !== undefined ? { levelMastery } : {}),
  };

  return sanitizedProfile;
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
        appMilestone: CURRENT_APP_MILESTONE,
        saveRevision: 0,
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
        appMilestone: CURRENT_APP_MILESTONE,
        saveRevision: sanitizeRevision(parsed.saveRevision, 0),
        lastWriterId: typeof parsed.lastWriterId === 'string' ? parsed.lastWriterId : undefined,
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
      appMilestone: CURRENT_APP_MILESTONE,
      saveRevision: sanitizeRevision(parsed.saveRevision, 0),
      lastWriterId: typeof parsed.lastWriterId === 'string' ? parsed.lastWriterId : undefined,
      profile: migratedProfile,
    },
  };
}

function inspectStoredJson(rawJson: string | null): {
  present: boolean;
  valid: boolean;
  rawMilestone?: string;
  envelope?: SaveEnvelopeV1;
  migratedFromVersion?: number;
} {
  if (rawJson === null) {
    return { present: false, valid: false };
  }
  try {
    const parsed: unknown = JSON.parse(rawJson);
    if (!hasMinimumValidSaveStructure(parsed)) {
      return { present: true, valid: false };
    }
    const rawMilestone =
      isPlainRecord(parsed) && typeof parsed.appMilestone === 'string'
        ? parsed.appMilestone
        : undefined;
    const { envelope, migratedFromVersion } = migrateSavePayload(parsed);
    return {
      present: true,
      valid: true,
      rawMilestone,
      envelope,
      migratedFromVersion,
    };
  } catch {
    return { present: true, valid: false };
  }
}

function areJsonValuesEqual(actual: unknown, expected: unknown): boolean {
  if (Object.is(actual, expected)) {
    return true;
  }

  if (
    typeof actual !== typeof expected ||
    actual === null ||
    expected === null
  ) {
    return false;
  }

  if (Array.isArray(actual) || Array.isArray(expected)) {
    if (!Array.isArray(actual) || !Array.isArray(expected)) {
      return false;
    }
    if (actual.length !== expected.length) {
      return false;
    }
    for (let i = 0; i < expected.length; i++) {
      if (!areJsonValuesEqual(actual[i], expected[i])) {
        return false;
      }
    }
    return true;
  }

  if (isPlainRecord(actual) && isPlainRecord(expected)) {
    const actualKeys = Object.keys(actual);
    const expectedKeys = Object.keys(expected);
    if (actualKeys.length !== expectedKeys.length) {
      return false;
    }
    for (const key of expectedKeys) {
      if (!Object.prototype.hasOwnProperty.call(actual, key)) {
        return false;
      }
      if (!areJsonValuesEqual(actual[key], expected[key])) {
        return false;
      }
    }
    return true;
  }

  return false;
}

export function verifyPersistedPrimarySave(
  adapter: StorageAdapter,
  expected: SaveEnvelopeV1,
): boolean {
  try {
    const readBack = adapter.getItem(SAVE_STORAGE_KEY);
    if (!readBack) return false;
    const parsed: unknown = JSON.parse(readBack);
    if (
      !isPlainRecord(parsed) ||
      parsed.schemaVersion !== CURRENT_SAVE_VERSION ||
      parsed.schemaVersion !== expected.schemaVersion ||
      !isPlainRecord(parsed.profile)
    ) {
      return false;
    }

    const expectedRevision = sanitizeRevision(expected.saveRevision, 0);
    const actualRevision = sanitizeRevision(parsed.saveRevision, -1);
    if (actualRevision !== expectedRevision) {
      return false;
    }

    const profile = parsed.profile;
    if (
      profile.playerId !== expected.profile.playerId ||
      profile.coinBalance !== expected.profile.coinBalance
    ) {
      return false;
    }

    if (
      !isPlainRecord(profile.progression) ||
      !isPlainRecord(profile.progression.water) ||
      !isPlainRecord(profile.progression.water.records) ||
      !isPlainRecord(profile.progression.ball) ||
      !isPlainRecord(profile.progression.ball.records) ||
      !isPlainRecord(profile.economy) ||
      !Array.isArray(profile.economy.transactions) ||
      !Array.isArray(profile.economy.processedRewardKeys) ||
      !isPlainRecord(profile.boosters) ||
      !isPlainRecord(profile.dailyRewards) ||
      !isPlainRecord(profile.starChests) ||
      !Array.isArray(profile.starChests.claimedChestIds) ||
      !isPlainRecord(profile.achievements) ||
      !isPlainRecord(profile.statistics) ||
      !isPlainRecord(profile.settings) ||
      (expected.profile.dailyChallenge !== undefined &&
        (!isPlainRecord(profile.dailyChallenge) ||
          !Array.isArray(profile.dailyChallenge.completedDateKeys))) ||
      (expected.profile.xpProgression !== undefined &&
        (!isPlainRecord(profile.xpProgression) ||
          typeof profile.xpProgression.totalXp !== 'number' ||
          !Array.isArray(profile.xpProgression.awardedEventIds))) ||
      (expected.profile.customization !== undefined &&
        (!isPlainRecord(profile.customization) ||
          typeof profile.customization.avatarId !== 'string' ||
          !Array.isArray(profile.customization.equippedBadgeIds))) ||
      (expected.profile.onboarding !== undefined &&
        (!isPlainRecord(profile.onboarding) ||
          typeof profile.onboarding.welcomeCompleted !== 'boolean' ||
          typeof profile.onboarding.welcomeSkipped !== 'boolean' ||
          typeof profile.onboarding.waterTutorialCompleted !== 'boolean' ||
          typeof profile.onboarding.ballTutorialCompleted !== 'boolean')) ||
      (expected.profile.recentRecords !== undefined &&
        !Array.isArray(profile.recentRecords)) ||
      (expected.profile.favorites !== undefined &&
        (!isPlainRecord(profile.favorites) ||
          !Array.isArray(profile.favorites.water) ||
          !Array.isArray(profile.favorites.ball))) ||
      (expected.profile.weeklyChallenges !== undefined &&
        (!isPlainRecord(profile.weeklyChallenges) ||
          !isPlainRecord(profile.weeklyChallenges.progressByObjective) ||
          !isPlainRecord(profile.weeklyChallenges.countedKeysByObjective) ||
          !Array.isArray(profile.weeklyChallenges.claimedObjectiveIds) ||
          typeof profile.weeklyChallenges.allClearBonusClaimed !== 'boolean' ||
          !Array.isArray(profile.weeklyChallenges.recentWeeks))) ||
      (expected.profile.endless !== undefined &&
        (!isPlainRecord(profile.endless) ||
          !isPlainRecord(profile.endless.water) ||
          !isPlainRecord(profile.endless.ball) ||
          !Array.isArray(profile.endless.water.recentCompletions) ||
          !Array.isArray(profile.endless.ball.recentCompletions))) ||
      (expected.profile.levelMastery !== undefined &&
        (!isPlainRecord(profile.levelMastery) ||
          !isPlainRecord(profile.levelMastery.water) ||
          !isPlainRecord(profile.levelMastery.ball) ||
          typeof profile.levelMastery.totalBronze !== 'number' ||
          typeof profile.levelMastery.totalSilver !== 'number' ||
          typeof profile.levelMastery.totalGold !== 'number'))
    ) {
      return false;
    }

    const expectedJsonProfile: unknown = JSON.parse(JSON.stringify(expected.profile));
    return areJsonValuesEqual(profile, expectedJsonProfile);
  } catch {
    return false;
  }
}

export function readSaveEnvelopeFromStorage(
  adapter: StorageAdapter | null = getBrowserStorageAdapter(),
): {
  ok: boolean;
  envelope?: SaveEnvelopeV1;
} {
  if (!adapter) return { ok: false };
  try {
    const raw = adapter.getItem(SAVE_STORAGE_KEY);
    const inspected = inspectStoredJson(raw);
    if (inspected.valid && inspected.envelope) {
      return { ok: true, envelope: inspected.envelope };
    }
    return { ok: false };
  } catch {
    return { ok: false };
  }
}

export function loadSavedProfile(
  adapter: StorageAdapter | null = getBrowserStorageAdapter(),
): StorageLoadResult {
  if (!adapter) {
    return {
      ok: false,
      source: 'fresh',
      profile: createDefaultPlayerProfile(),
      saveRevision: 0,
      hasValidBackup: false,
      warning: 'Local storage is unavailable in this environment; running with in-memory profile.',
    };
  }

  let primaryRaw: string | null = null;
  let backupRaw: string | null = null;
  try {
    primaryRaw = adapter.getItem(SAVE_STORAGE_KEY);
    backupRaw = adapter.getItem(SAVE_BACKUP_KEY);
  } catch {
    return {
      ok: false,
      source: 'recovered',
      profile: createDefaultPlayerProfile(),
      saveRevision: 0,
      hasValidBackup: false,
      warning: 'Unable to read local storage; initialized a clean session profile.',
    };
  }

  const primary = inspectStoredJson(primaryRaw);
  const backup = inspectStoredJson(backupRaw);

  if (primary.valid && primary.envelope) {
    const env = primary.envelope;
    const rev = sanitizeRevision(env.saveRevision, 0);
    const backfillRes = backfillUnlockedAchievementRewards(env.profile);
    const xpSync = syncProfileXpProgression(backfillRes.profile);
    const hydratedProfile: PlayerProfile = {
      ...xpSync.profile,
      customization: resolveCustomizationWithUnlocks(
        xpSync.profile,
        xpSync.profile.customization,
      ),
    };
    const needsPersist =
      primary.migratedFromVersion !== undefined ||
      backfillRes.backfilledCount > 0 ||
      xpSync.profile !== backfillRes.profile;

    if (needsPersist) {
      const saveRes = saveProfileToStorage(hydratedProfile, adapter, {
        forceOverwrite: true,
      });
      return {
        ok: true,
        source: primary.migratedFromVersion !== undefined ? 'migrated' : 'storage',
        migratedFromVersion: primary.migratedFromVersion,
        profile: hydratedProfile,
        saveRevision: saveRes.ok ? saveRes.saveRevision : rev,
        savedAtIso: saveRes.savedAtIso ?? env.savedAtIso,
        lastWriterId: env.lastWriterId,
        hasValidBackup: backup.valid || Boolean(saveRes.backupWritten),
        backupSavedAtIso: backup.envelope?.savedAtIso ?? saveRes.savedAtIso,
      };
    }

    // Seed backup lazily if a valid pre-M7 primary exists without a backup yet
    let hasValidBackup = backup.valid;
    let backupSavedAtIso = backup.envelope?.savedAtIso;
    if (!hasValidBackup) {
      try {
        adapter.setItem(SAVE_BACKUP_KEY, JSON.stringify(env));
        hasValidBackup = true;
        backupSavedAtIso = env.savedAtIso;
      } catch {
        // Non-fatal if backup quota is constrained
      }
    }

    return {
      ok: true,
      source: 'storage',
      profile: hydratedProfile,
      saveRevision: rev,
      savedAtIso: env.savedAtIso,
      lastWriterId: env.lastWriterId,
      hasValidBackup,
      backupSavedAtIso,
    };
  }

  // Primary missing or corrupted: attempt single-pass recovery from valid local backup
  if (backup.valid && backup.envelope) {
    const recoveredBackfill = backfillUnlockedAchievementRewards(backup.envelope.profile).profile;
    const recoveredXp = syncProfileXpProgression(recoveredBackfill).profile;
    const recoveredProfile: PlayerProfile = {
      ...recoveredXp,
      customization: resolveCustomizationWithUnlocks(recoveredXp, recoveredXp.customization),
    };
    const writeRes = saveProfileToStorage(recoveredProfile, adapter, {
      forceOverwrite: true,
    });
    const rev = writeRes.ok
      ? writeRes.saveRevision
      : sanitizeRevision(backup.envelope.saveRevision, 0);

    return {
      ok: true,
      source: 'backup_recovered',
      profile: recoveredProfile,
      saveRevision: rev,
      savedAtIso: writeRes.savedAtIso ?? backup.envelope.savedAtIso,
      lastWriterId: backup.envelope.lastWriterId,
      hasValidBackup: true,
      backupSavedAtIso: backup.envelope.savedAtIso,
      warning: primary.present
        ? 'Primary local save was corrupted; restored your most recent valid local backup.'
        : 'Primary local save was missing; restored your most recent valid local backup.',
    };
  }

  // Truly fresh install (neither primary nor backup present)
  if (!primary.present && !backup.present) {
    const freshProfile = createDefaultPlayerProfile();
    const saveRes = saveProfileToStorage(freshProfile, adapter, {
      forceOverwrite: true,
    });
    return {
      ok: true,
      source: 'fresh',
      profile: freshProfile,
      saveRevision: saveRes.ok ? saveRes.saveRevision : 1,
      savedAtIso: saveRes.savedAtIso ?? freshProfile.createdAtIso,
      hasValidBackup: Boolean(saveRes.backupWritten),
      backupSavedAtIso: saveRes.backupWritten ? saveRes.savedAtIso : undefined,
    };
  }

  // Both primary and backup are invalid/corrupted — warn clearly without clobbering raw storage
  const recoveredProfile = createDefaultPlayerProfile();
  return {
    ok: false,
    source: 'recovered',
    profile: recoveredProfile,
    saveRevision: 0,
    hasValidBackup: false,
    warning: backup.present
      ? 'Saved data and local backup could not be validated; started a clean session without overwriting existing storage.'
      : 'Saved data could not be parsed; a fresh profile was prepared safely.',
  };
}

export function saveProfileToStorage(
  profile: PlayerProfile,
  adapter: StorageAdapter | null = getBrowserStorageAdapter(),
  options: SaveWriteOptions = {},
): StorageSaveResult {
  if (!adapter) {
    return { ok: false, saveRevision: options.expectedRevision ?? 0, error: 'Local storage is unavailable.' };
  }

  let existingRaw: string | null = null;
  try {
    existingRaw = adapter.getItem(SAVE_STORAGE_KEY);
  } catch {
    existingRaw = null;
  }

  const existing = inspectStoredJson(existingRaw);
  const existingRevision = existing.valid && existing.envelope
    ? sanitizeRevision(existing.envelope.saveRevision, 0)
    : 0;

  if (
    !options.forceOverwrite &&
    options.expectedRevision !== undefined &&
    existing.valid &&
    existing.envelope &&
    existingRevision > options.expectedRevision
  ) {
    return {
      ok: false,
      conflictDetected: true,
      externalRevision: existingRevision,
      externalSavedAtIso: existing.envelope.savedAtIso,
      saveRevision: existingRevision,
      error: 'A newer save was written in another tab or session.',
    };
  }

  if (
    options.skipIfUnchanged &&
    !options.forceOverwrite &&
    existing.valid &&
    existing.envelope &&
    existing.rawMilestone === CURRENT_APP_MILESTONE &&
    JSON.stringify(existing.envelope.profile) === JSON.stringify(profile)
  ) {
    return {
      ok: true,
      skipped: true,
      verified: true,
      saveRevision: existingRevision,
      savedAtIso: existing.envelope.savedAtIso,
    };
  }

  const baseRevision =
    options.expectedRevision !== undefined
      ? Math.max(options.expectedRevision, existingRevision)
      : existingRevision;
  const nextRevision = baseRevision + 1;
  const nowIso = options.nowIso ?? new Date().toISOString();

  const envelope: SaveEnvelopeV1 = {
    schemaVersion: CURRENT_SAVE_VERSION,
    savedAtIso: nowIso,
    appMilestone: CURRENT_APP_MILESTONE,
    saveRevision: nextRevision,
    lastWriterId: options.writerId,
    profile,
  };

  let serialized: string;
  try {
    serialized = JSON.stringify(envelope);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to serialize save profile.';
    return { ok: false, saveRevision: existingRevision, error: message };
  }

  try {
    adapter.setItem(SAVE_STORAGE_KEY, serialized);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to write local save.';
    return { ok: false, saveRevision: existingRevision, error: message };
  }

  const verified = verifyPersistedPrimarySave(adapter, envelope);
  if (!verified) {
    return {
      ok: false,
      verified: false,
      saveRevision: existingRevision,
      error: 'Primary save could not be verified after writing.',
    };
  }

  // Only update local backup after verified primary write succeeds
  let backupWritten = false;
  try {
    adapter.setItem(SAVE_BACKUP_KEY, serialized);
    backupWritten = true;
  } catch {
    backupWritten = false;
  }

  return {
    ok: true,
    verified: true,
    backupWritten,
    saveRevision: nextRevision,
    savedAtIso: nowIso,
  };
}
