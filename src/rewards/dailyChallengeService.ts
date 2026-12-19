import {
  ACHIEVEMENT_DEFINITIONS,
  type AchievementDefinition,
} from '../achievements/achievementDefinitions';
import {
  createInitialDailyChallengeState,
  DAILY_CHALLENGE_COIN_REWARD,
} from '../economy/economyConfig';
import { awardCoins, hasProcessedRewardKey } from '../economy/economyService';
import { isTubeCompleted } from '../game/ball-sort/ballSortEngine';
import { generateValidatedBallSortLevel } from '../game/level-generation/ballSortGenerator';
import { validateGeneratedLevelConfiguration } from '../game/level-generation/levelValidator';
import { createSeededRng, hashSeedToUint32 } from '../game/level-generation/seededRandom';
import { verifyPuzzleSolvability } from '../game/level-generation/solvabilitySolver';
import { generateValidatedWaterSortLevel } from '../game/level-generation/waterSortGenerator';
import { isBottleCompleted } from '../game/water-sort/waterSortEngine';
import { getSeededLevelDefinition } from '../progression/levelCatalog';
import {
  getAchievementXpReward,
  getPlayerLevelProgress,
  syncProfileXpProgression,
  XP_REWARDS,
} from '../profile/playerProgressionService';
import { resolveCustomizationWithUnlocks } from '../profile/profileCustomization';
import { payoutUnlockedAchievements } from '../systems/profileManager';
import type { DailyChallengeState } from '../types/economy';
import type { GameMode, PuzzleColorId } from '../types/game';
import type { DifficultyCategory } from '../types/level';
import type { PlayerProfile } from '../types/profile';
import {
  diffLocalCalendarDays,
  getLocalDateKey,
  isValidLocalDateKey,
} from './dailyRewardsService';

const EPOCH_DATE_KEY = '2026-01-01';
const MAX_CACHED_DAILY_BOARDS = 14;
const dailyBoardCache = new Map<string, DailyChallengeBoardDefinition>();

export interface DailyChallengeBoardDefinition {
  dateKey: string;
  mode: GameMode;
  seed: string;
  difficulty: DifficultyCategory;
  colorCount: number;
  containerCount: number;
  capacity: number;
  parMoves: number;
  rewardCoins: number;
  containers: PuzzleColorId[][];
}

export type DailyChallengeStreakState =
  | 'completed_today'
  | 'active_at_risk'
  | 'reset_after_gap'
  | 'fresh'
  | 'clock_mismatch';

export type DailyChallengeErrorCode =
  | 'invalid_date'
  | 'expired'
  | 'future_date'
  | 'clock_rollback'
  | 'save_conflict';

export interface DailyChallengeUpcomingDay {
  dateKey: string;
  weekdayShort: string;
  dayOfMonth: number;
  mode: GameMode;
  daysAhead: number;
}

export interface DailyChallengeStreakAchievementStatus {
  id: string;
  title: string;
  unlocked: boolean;
  progress: number;
  target: number;
  rewardCoins: number;
  rewardXp: number;
}

export interface DailyChallengeBoardProgress {
  completedContainers: number;
  totalColorContainers: number;
  filledUnits: number;
  totalUnits: number;
  percentComplete: number;
}

export interface DailyChallengeRecentDay {
  dateKey: string;
  weekdayShort: string;
  dayOfMonth: number;
  mode: GameMode;
  isToday: boolean;
  completed: boolean;
  missed: boolean;
}

export interface DailyChallengeStatus {
  todayKey: string;
  mode: GameMode;
  seed: string;
  completedToday: boolean;
  streakCount: number;
  bestStreak: number;
  totalCompleted: number;
  lastCompletedDateKey: string | null;
  rewardCoins: number;
  xpReward: number;
  streakState: DailyChallengeStreakState;
  clockMismatch: boolean;
  daysSinceLastCompletion: number | null;
  streakAchievement: DailyChallengeStreakAchievementStatus;
  recentDays: DailyChallengeRecentDay[];
  upcomingDays: DailyChallengeUpcomingDay[];
}

export interface DailyChallengeCompletionOutcome {
  ok: boolean;
  profile: PlayerProfile;
  dateKey: string;
  coinsAwarded: number;
  alreadyClaimedToday: boolean;
  streakCount: number;
  bestStreak: number;
  totalCompleted: number;
  achievementCoinsAwarded: number;
  newlyUnlockedAchievements: AchievementDefinition[];
  xpAwarded?: number;
  previousLevel?: number;
  currentLevel?: number;
  leveledUp?: boolean;
  error?: string;
  errorCode?: DailyChallengeErrorCode;
}

export function getDailyChallengeModeForDateKey(dateKey: string): GameMode {
  const safeKey = isValidLocalDateKey(dateKey) ? dateKey : getLocalDateKey();
  const daysSinceEpoch = Math.abs(diffLocalCalendarDays(EPOCH_DATE_KEY, safeKey));
  return daysSinceEpoch % 2 === 0 ? 'water' : 'ball';
}

export function buildDailyChallengeSeed(dateKey: string, mode: GameMode): string {
  return `DC-${dateKey}-${mode === 'water' ? 'W' : 'B'}`;
}

function addLocalDaysToDateKey(dateKey: string, deltaDays: number): string {
  const [year, month, day] = dateKey.split('-').map(Number);
  const date = new Date(year, month - 1, day + deltaDays, 12, 0, 0, 0);
  return getLocalDateKey(date);
}

const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

function getWeekdayShort(dateKey: string): string {
  const [year, month, day] = dateKey.split('-').map(Number);
  const date = new Date(year, month - 1, day, 12, 0, 0, 0);
  return WEEKDAY_NAMES[date.getDay()];
}

export function parseLocalDateKeyAtNoon(dateKey: string): Date | null {
  if (!isValidLocalDateKey(dateKey)) return null;
  const [year, month, day] = dateKey.split('-').map(Number);
  return new Date(year, month - 1, day, 12, 0, 0, 0);
}

export function getMsUntilNextLocalMidnight(now: Date = new Date()): number {
  const nextMidnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
    0,
    0,
    0,
    0,
  );
  return Math.max(0, nextMidnight.getTime() - now.getTime());
}

/**
 * Formats a millisecond countdown into a calm, compact clock label suitable
 * for the Daily Challenge dashboard (e.g. "5h 18m", "42m", "0m 15s").
 */
export function formatCountdownToMidnight(msRemaining: number): string {
  const safeMs = Number.isFinite(msRemaining) ? Math.max(0, Math.floor(msRemaining)) : 0;
  const totalSeconds = Math.floor(safeMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${hours}h ${String(minutes).padStart(2, '0')}m`;
  }
  if (minutes > 0) {
    return `${minutes}m ${String(seconds).padStart(2, '0')}s`;
  }
  return `${seconds}s`;
}

/**
 * Computes authoritative completion progress for either a Water Sort or Ball
 * Sort Daily Challenge board directly from engine container arrays.
 */
export function getDailyChallengeBoardProgress(
  mode: GameMode,
  containers: readonly (readonly PuzzleColorId[])[],
  capacity: number,
): DailyChallengeBoardProgress {
  const safeCapacity = Math.max(1, Math.floor(capacity));
  let filledUnits = 0;
  let completedContainers = 0;

  for (const container of containers) {
    filledUnits += container.length;
    const isDone =
      mode === 'water'
        ? isBottleCompleted(container as PuzzleColorId[], safeCapacity)
        : isTubeCompleted(container as PuzzleColorId[], safeCapacity);
    if (isDone) {
      completedContainers += 1;
    }
  }

  const totalColorContainers = Math.max(
    1,
    Math.round(filledUnits / safeCapacity),
  );
  const clampedCompleted = Math.min(totalColorContainers, completedContainers);
  const percentComplete = Math.round(
    (clampedCompleted / totalColorContainers) * 100,
  );

  return {
    completedContainers: clampedCompleted,
    totalColorContainers,
    filledUnits,
    totalUnits: totalColorContainers * safeCapacity,
    percentComplete,
  };
}

export function getSafeDailyChallengeState(profile: PlayerProfile): DailyChallengeState {
  const base = createInitialDailyChallengeState();
  const raw = profile.dailyChallenge;
  if (!raw) return base;

  const completedDateKeys = Array.isArray(raw.completedDateKeys)
    ? Array.from(new Set(raw.completedDateKeys.filter((k) => isValidLocalDateKey(k)))).slice(-90)
    : [];
  const lastCompletedDateKey = isValidLocalDateKey(raw.lastCompletedDateKey)
    ? raw.lastCompletedDateKey
    : completedDateKeys.length > 0
      ? completedDateKeys[completedDateKeys.length - 1]
      : null;
  const streakCount =
    typeof raw.streakCount === 'number' && Number.isFinite(raw.streakCount)
      ? Math.max(0, Math.floor(raw.streakCount))
      : 0;
  const bestStreak = Math.max(
    streakCount,
    typeof raw.bestStreak === 'number' && Number.isFinite(raw.bestStreak)
      ? Math.max(0, Math.floor(raw.bestStreak))
      : 0,
  );
  const totalCompleted = Math.max(
    completedDateKeys.length,
    typeof raw.totalCompleted === 'number' && Number.isFinite(raw.totalCompleted)
      ? Math.max(0, Math.floor(raw.totalCompleted))
      : 0,
  );

  return {
    lastCompletedDateKey,
    streakCount,
    bestStreak,
    totalCompleted,
    completedDateKeys,
  };
}

function cloneBoardDefinition(def: DailyChallengeBoardDefinition): DailyChallengeBoardDefinition {
  return {
    ...def,
    containers: def.containers.map((c) => [...c]),
  };
}

/**
 * Deterministically builds and caches a guaranteed-solvable daily challenge
 * puzzle for the given local calendar date key (YYYY-MM-DD), offline with zero network.
 */
export function getDailyChallengeDefinition(
  rawDateKey: string = getLocalDateKey(),
): DailyChallengeBoardDefinition {
  const dateKey = isValidLocalDateKey(rawDateKey) ? rawDateKey : getLocalDateKey();
  const cached = dailyBoardCache.get(dateKey);
  if (cached) {
    return cloneBoardDefinition(cached);
  }

  const mode = getDailyChallengeModeForDateKey(dateKey);
  const seed = buildDailyChallengeSeed(dateKey, mode);
  const rng = createSeededRng(seed);
  // Deterministic medium-to-hard target tier (levels 90..220)
  const targetVirtualLevel = 90 + rng.nextInt(0, 130);

  let boardDef: DailyChallengeBoardDefinition | null = null;

  const generated =
    mode === 'water'
      ? generateValidatedWaterSortLevel(targetVirtualLevel, seed, {
          maxAttempts: 24,
          solverOptions: { maxVisitedStates: 16000, maxTimeMs: 120 },
        })
      : generateValidatedBallSortLevel(targetVirtualLevel, seed, {
          maxAttempts: 24,
          solverOptions: { maxVisitedStates: 16000, maxTimeMs: 120 },
        });

  if (generated.ok && generated.containers) {
    const validation = validateGeneratedLevelConfiguration(generated.containers, {
      mode,
      capacity: generated.difficultyConfig.capacity,
    });
    if (validation.valid) {
      boardDef = {
        dateKey,
        mode,
        seed,
        difficulty: generated.difficultyConfig.tier,
        colorCount: generated.difficultyConfig.colorCount,
        containerCount: generated.containers.length,
        capacity: generated.difficultyConfig.capacity,
        parMoves: generated.parMoves,
        rewardCoins: DAILY_CHALLENGE_COIN_REWARD,
        containers: generated.containers.map((c) => [...c]),
      };
    }
  }

  if (!boardDef) {
    // Deterministic fallback to pre-validated manifest level in the medium/hard bracket
    const fallbackLevel = 90 + (hashSeedToUint32(seed) % 130);
    const fallbackDef = getSeededLevelDefinition(mode, fallbackLevel);
    const fallbackContainers = fallbackDef.previewContainers ?? [];
    const fallbackSolvable =
      fallbackContainers.length > 0 &&
      verifyPuzzleSolvability(mode, fallbackContainers, fallbackDef.capacity, {
        maxVisitedStates: 12000,
        maxTimeMs: 100,
      }).status === 'solvable';

    if (fallbackSolvable) {
      boardDef = {
        dateKey,
        mode,
        seed,
        difficulty: fallbackDef.difficulty,
        colorCount: fallbackDef.colorCount,
        containerCount: fallbackContainers.length,
        capacity: fallbackDef.capacity,
        parMoves: fallbackDef.parMoves,
        rewardCoins: DAILY_CHALLENGE_COIN_REWARD,
        containers: fallbackContainers.map((c) => [...c]),
      };
    } else {
      const level1Def = getSeededLevelDefinition(mode, 1);
      boardDef = {
        dateKey,
        mode,
        seed,
        difficulty: 'medium',
        colorCount: level1Def.colorCount,
        containerCount: level1Def.previewContainers?.length ?? level1Def.containerCount,
        capacity: level1Def.capacity,
        parMoves: level1Def.parMoves,
        rewardCoins: DAILY_CHALLENGE_COIN_REWARD,
        containers: (level1Def.previewContainers ?? []).map((c) => [...c]),
      };
    }
  }

  if (dailyBoardCache.size >= MAX_CACHED_DAILY_BOARDS) {
    const oldestKey = dailyBoardCache.keys().next().value;
    if (oldestKey !== undefined) {
      dailyBoardCache.delete(oldestKey);
    }
  }
  dailyBoardCache.set(dateKey, boardDef);
  return cloneBoardDefinition(boardDef);
}

export function clearDailyChallengeCache(): void {
  dailyBoardCache.clear();
}

export function getDailyChallengeStatus(
  profile: PlayerProfile,
  nowDate: Date = new Date(),
): DailyChallengeStatus {
  const todayKey = getLocalDateKey(nowDate);
  const mode = getDailyChallengeModeForDateKey(todayKey);
  const seed = buildDailyChallengeSeed(todayKey, mode);
  const state = getSafeDailyChallengeState(profile);
  const completedSet = new Set(state.completedDateKeys);
  if (state.lastCompletedDateKey) {
    completedSet.add(state.lastCompletedDateKey);
  }

  const daysSinceLastCompletion = state.lastCompletedDateKey
    ? diffLocalCalendarDays(state.lastCompletedDateKey, todayKey)
    : null;
  const clockMismatch =
    daysSinceLastCompletion !== null && daysSinceLastCompletion < 0;

  const completedToday = completedSet.has(todayKey);
  let effectiveStreak = 0;
  let streakState: DailyChallengeStreakState;

  if (clockMismatch) {
    effectiveStreak = state.streakCount;
    streakState = 'clock_mismatch';
  } else if (completedToday) {
    effectiveStreak = Math.max(1, state.streakCount);
    streakState = 'completed_today';
  } else if (daysSinceLastCompletion === 1 && state.streakCount > 0) {
    effectiveStreak = state.streakCount;
    streakState = 'active_at_risk';
  } else if (state.totalCompleted > 0 || state.lastCompletedDateKey !== null) {
    effectiveStreak = 0;
    streakState = 'reset_after_gap';
  } else {
    effectiveStreak = 0;
    streakState = 'fresh';
  }

  const earliestCompletedKey =
    state.completedDateKeys.length > 0
      ? [...state.completedDateKeys].sort()[0]
      : state.lastCompletedDateKey;

  const recentDays: DailyChallengeRecentDay[] = [];
  for (let offset = -6; offset <= 0; offset += 1) {
    const dateKey = addLocalDaysToDateKey(todayKey, offset);
    const dayMode = getDailyChallengeModeForDateKey(dateKey);
    const dayOfMonth = Number(dateKey.split('-')[2]);
    const completed = completedSet.has(dateKey);
    const missed =
      !completed &&
      offset < 0 &&
      earliestCompletedKey !== null &&
      diffLocalCalendarDays(earliestCompletedKey, dateKey) > 0;
    recentDays.push({
      dateKey,
      weekdayShort: getWeekdayShort(dateKey),
      dayOfMonth,
      mode: dayMode,
      isToday: offset === 0,
      completed,
      missed,
    });
  }

  const upcomingDays: DailyChallengeUpcomingDay[] = [];
  for (let daysAhead = 1; daysAhead <= 3; daysAhead += 1) {
    const dateKey = addLocalDaysToDateKey(todayKey, daysAhead);
    upcomingDays.push({
      dateKey,
      weekdayShort: getWeekdayShort(dateKey),
      dayOfMonth: Number(dateKey.split('-')[2]),
      mode: getDailyChallengeModeForDateKey(dateKey),
      daysAhead,
    });
  }

  const weeklyDef = ACHIEVEMENT_DEFINITIONS.find((d) => d.id === 'daily_streak_7');
  const weeklyProgress = profile.achievements.daily_streak_7;
  const weeklyTarget = weeklyDef?.target ?? 7;
  const weeklyUnlocked = Boolean(weeklyProgress?.unlocked);

  return {
    todayKey,
    mode,
    seed,
    completedToday,
    streakCount: effectiveStreak,
    bestStreak: Math.max(state.bestStreak, effectiveStreak),
    totalCompleted: state.totalCompleted,
    lastCompletedDateKey: state.lastCompletedDateKey,
    rewardCoins: DAILY_CHALLENGE_COIN_REWARD,
    xpReward: XP_REWARDS.DAILY_CHALLENGE_CLEAR,
    streakState,
    clockMismatch,
    daysSinceLastCompletion,
    streakAchievement: {
      id: 'daily_streak_7',
      title: weeklyDef?.title ?? 'Weekly Ritual',
      unlocked: weeklyUnlocked,
      progress: weeklyUnlocked
        ? weeklyTarget
        : Math.min(weeklyTarget, Math.max(weeklyProgress?.progress ?? 0, effectiveStreak)),
      target: weeklyTarget,
      rewardCoins: weeklyDef?.rewardCoins ?? 400,
      rewardXp: getAchievementXpReward('daily_streak_7'),
    },
    recentDays,
    upcomingDays,
  };
}

export function completeDailyChallengeInProfile(
  profile: PlayerProfile,
  dateKey: string,
  movesUsed: number,
  nowIso?: string,
  expectedTodayDateKey?: string,
): DailyChallengeCompletionOutcome {
  const safeState = getSafeDailyChallengeState(profile);
  if (!isValidLocalDateKey(dateKey)) {
    return {
      ok: false,
      profile,
      dateKey,
      coinsAwarded: 0,
      alreadyClaimedToday: false,
      streakCount: safeState.streakCount,
      bestStreak: safeState.bestStreak,
      totalCompleted: safeState.totalCompleted,
      achievementCoinsAwarded: 0,
      newlyUnlockedAchievements: [],
      error: 'Invalid daily challenge date key.',
      errorCode: 'invalid_date',
    };
  }

  const effectiveNowIso = nowIso ?? new Date().toISOString();
  let activeTodayKey: string;
  if (expectedTodayDateKey !== undefined) {
    if (!isValidLocalDateKey(expectedTodayDateKey)) {
      return {
        ok: false,
        profile,
        dateKey,
        coinsAwarded: 0,
        alreadyClaimedToday: false,
        streakCount: safeState.streakCount,
        bestStreak: safeState.bestStreak,
        totalCompleted: safeState.totalCompleted,
        achievementCoinsAwarded: 0,
        newlyUnlockedAchievements: [],
        error: 'Invalid active calendar date key.',
        errorCode: 'invalid_date',
      };
    }
    activeTodayKey = expectedTodayDateKey;
  } else if (nowIso !== undefined) {
    const parsedNow = new Date(nowIso);
    activeTodayKey = Number.isNaN(parsedNow.getTime())
      ? getLocalDateKey()
      : getLocalDateKey(parsedNow);
  } else {
    activeTodayKey = getLocalDateKey();
  }

  if (dateKey !== activeTodayKey) {
    const dayDiff = diffLocalCalendarDays(dateKey, activeTodayKey);
    return {
      ok: false,
      profile,
      dateKey,
      coinsAwarded: 0,
      alreadyClaimedToday: false,
      streakCount: safeState.streakCount,
      bestStreak: safeState.bestStreak,
      totalCompleted: safeState.totalCompleted,
      achievementCoinsAwarded: 0,
      newlyUnlockedAchievements: [],
      error:
        dayDiff > 0
          ? 'This Daily Challenge expired at local midnight and can no longer be credited for today.'
          : 'This Daily Challenge is for a future local date and cannot be claimed early.',
      errorCode: dayDiff > 0 ? 'expired' : 'future_date',
    };
  }

  const safeMoves = Math.max(1, Math.floor(movesUsed));
  const currentState = safeState;
  const idempotencyKey = `daily_challenge:${dateKey}`;
  const alreadyCompleted =
    currentState.lastCompletedDateKey === dateKey ||
    currentState.completedDateKeys.includes(dateKey) ||
    hasProcessedRewardKey(profile, idempotencyKey);

  if (alreadyCompleted) {
    const updatedReplayProfile: PlayerProfile = {
      ...profile,
      lastActiveIso: effectiveNowIso,
      statistics: {
        ...profile.statistics,
        totalMovesMade: profile.statistics.totalMovesMade + safeMoves,
      },
    };
    return {
      ok: true,
      profile: updatedReplayProfile,
      dateKey,
      coinsAwarded: 0,
      alreadyClaimedToday: true,
      streakCount: currentState.streakCount,
      bestStreak: currentState.bestStreak,
      totalCompleted: currentState.totalCompleted,
      achievementCoinsAwarded: 0,
      newlyUnlockedAchievements: [],
      xpAwarded: 0,
    };
  }

  // Guard against device clock rollback earlier than lastCompletedDateKey so
  // streaks and rewards can neither be backdated nor silently overwritten down to 1.
  if (
    currentState.lastCompletedDateKey !== null &&
    diffLocalCalendarDays(dateKey, currentState.lastCompletedDateKey) > 0
  ) {
    return {
      ok: false,
      profile,
      dateKey,
      coinsAwarded: 0,
      alreadyClaimedToday: false,
      streakCount: currentState.streakCount,
      bestStreak: currentState.bestStreak,
      totalCompleted: currentState.totalCompleted,
      achievementCoinsAwarded: 0,
      newlyUnlockedAchievements: [],
      xpAwarded: 0,
      error:
        'Your device date appears earlier than your last completed Daily Challenge. Restore the correct local date to protect your streak.',
      errorCode: 'clock_rollback',
    };
  }

  const isConsecutive =
    currentState.lastCompletedDateKey !== null &&
    diffLocalCalendarDays(currentState.lastCompletedDateKey, dateKey) === 1;
  const nextStreak = isConsecutive ? currentState.streakCount + 1 : 1;
  const nextBestStreak = Math.max(currentState.bestStreak, nextStreak);
  const nextTotalCompleted = currentState.totalCompleted + 1;
  const nextCompletedKeys = Array.from(
    new Set([...currentState.completedDateKeys, dateKey]),
  )
    .sort()
    .slice(-90);
  const nextLastCompletedDateKey = dateKey;

  const nextAchievements = { ...profile.achievements };
  const wasWeeklyUnlocked = Boolean(nextAchievements.daily_streak_7?.unlocked);
  if (nextAchievements.daily_streak_7) {
    const target = nextAchievements.daily_streak_7.target;
    const unlocked = wasWeeklyUnlocked || nextStreak >= target;
    nextAchievements.daily_streak_7 = {
      ...nextAchievements.daily_streak_7,
      progress: unlocked
        ? target
        : Math.min(target, Math.max(nextAchievements.daily_streak_7.progress, nextStreak)),
      unlocked,
      unlockedAtIso:
        nextAchievements.daily_streak_7.unlockedAtIso ?? (unlocked ? effectiveNowIso : null),
    };
  }

  let updatedProfile: PlayerProfile = {
    ...profile,
    lastActiveIso: effectiveNowIso,
    statistics: {
      ...profile.statistics,
      totalMovesMade: profile.statistics.totalMovesMade + safeMoves,
    },
    achievements: nextAchievements,
    dailyChallenge: {
      lastCompletedDateKey: nextLastCompletedDateKey,
      streakCount: nextStreak,
      bestStreak: nextBestStreak,
      totalCompleted: nextTotalCompleted,
      completedDateKeys: nextCompletedKeys,
    },
  };

  let coinsAwarded = 0;
  const coinResult = awardCoins(updatedProfile, {
    amount: DAILY_CHALLENGE_COIN_REWARD,
    source: 'daily_challenge',
    rewardId: dateKey,
    idempotencyKey,
    nowIso: effectiveNowIso,
  });
  if (coinResult.ok) {
    updatedProfile = coinResult.profile;
    coinsAwarded = DAILY_CHALLENGE_COIN_REWARD;
  }

  const achPayout = payoutUnlockedAchievements(updatedProfile, effectiveNowIso);
  updatedProfile = achPayout.profile;

  const previousLevel = getPlayerLevelProgress(
    profile.xpProgression?.totalXp ?? 0,
  ).level;
  const xpSync = syncProfileXpProgression(updatedProfile);
  updatedProfile = {
    ...xpSync.profile,
    customization: resolveCustomizationWithUnlocks(
      xpSync.profile,
      xpSync.profile.customization,
    ),
  };

  return {
    ok: true,
    profile: updatedProfile,
    dateKey,
    coinsAwarded,
    alreadyClaimedToday: false,
    streakCount: nextStreak,
    bestStreak: nextBestStreak,
    totalCompleted: nextTotalCompleted,
    achievementCoinsAwarded: achPayout.coinsAwarded,
    newlyUnlockedAchievements: achPayout.paidAchievements,
    xpAwarded: xpSync.xpAwarded,
    previousLevel,
    currentLevel: xpSync.currentLevel,
    leveledUp: xpSync.currentLevel > previousLevel,
  };
}
