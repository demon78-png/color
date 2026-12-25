import {
  ACHIEVEMENT_DEFINITIONS,
  createInitialAchievementsMap,
  type AchievementDefinition,
} from '../achievements/achievementDefinitions';
import {
  createInitialBoosterInventory,
  createInitialDailyChallengeState,
  createInitialDailyRewardsState,
  createInitialEconomyState,
  createInitialStarChestsState,
  CUMULATIVE_STAR_BONUS_COINS,
  FIRST_CLEAR_COIN_REWARD,
  INITIAL_COIN_BALANCE,
} from '../economy/economyConfig';
import { awardCoins, hasProcessedRewardKey } from '../economy/economyService';
import { recordWeeklyProgressForLevelClear } from '../rewards/weeklyChallengeService';
import {
  createInitialModeProgression,
  getLevelProgress,
  getModeSummaryStats,
  isLevelPlayable,
  recordLevelCompletion,
} from '../progression/levelCatalog';
import {
  createInitialXpProgressionState,
  getPlayerLevelProgress,
  syncProfileXpProgression,
} from '../profile/playerProgressionService';
import {
  createInitialOnboardingState,
  markModeTutorialCompleted,
  markWelcomeDismissed,
  resetOnboardingPrompts,
} from '../onboarding/onboardingConfig';
import {
  toggleFavoriteLevelInProfile,
  type ToggleFavoriteResult,
} from '../profile/favoriteLevels';
import {
  evaluatePerfectLevelUpdate,
  isLevelPerfect,
  type RunIntegrityFlags,
} from '../profile/perfectLevels';
import {
  appendPersonalRecordEntry,
  evaluatePersonalRecordUpdate,
  sanitizeRecentRecords,
} from '../profile/personalRecords';
import {
  applyCustomizationUpdate,
  createInitialCustomizationState,
  resolveCustomizationWithUnlocks,
  validateDisplayName,
} from '../profile/profileCustomization';
import {
  evaluateLevelMasteryCompletion,
  getLevelMasteryObjectiveId,
  getLevelMasteryRewardKey,
  markLevelMasteryTiersClaimed,
} from '../profile/levelMastery';
import {
  LEVEL_MASTERY_REWARDS,
  LEVEL_MASTERY_TIERS,
  type LevelMasteryCompletionOutcome,
  type LevelMasteryTier,
} from '../types/levelMastery';
import type { GameMode } from '../types/game';
import type { LevelStarRating } from '../types/level';
import type {
  OnboardingState,
  PlayerProfile,
  PlayerSettings,
  ProfileCustomizationState,
} from '../types/profile';
import { generateLocalPlayerId } from '../utils/id';

export const DEFAULT_PLAYER_SETTINGS: PlayerSettings = {
  masterMuted: false,
  soundEnabled: true,
  musicEnabled: true,
  hapticsEnabled: true,
  colorblindLabels: false,
  reducedMotion: false,
};

export { FIRST_CLEAR_COIN_REWARD };

export function getAchievementRewardKey(achievementId: string): string {
  return `achievement:${achievementId}`;
}

function hasAchievementPayoutRecorded(
  profile: PlayerProfile,
  achievementId: string,
): boolean {
  const key = getAchievementRewardKey(achievementId);
  if (hasProcessedRewardKey(profile, key)) {
    return true;
  }
  const transactions = Array.isArray(profile.economy?.transactions)
    ? profile.economy.transactions
    : [];
  return transactions.some(
    (txn) => txn.source === 'achievement_reward' && txn.rewardId === achievementId,
  );
}

export function payoutUnlockedAchievements(
  profile: PlayerProfile,
  nowIso: string = new Date().toISOString(),
  options: { onlyBackfillUnpaid?: boolean } = {},
): {
  profile: PlayerProfile;
  coinsAwarded: number;
  paidAchievements: AchievementDefinition[];
} {
  let updatedProfile = profile;
  let coinsAwarded = 0;
  const paidAchievements: AchievementDefinition[] = [];

  for (const def of ACHIEVEMENT_DEFINITIONS) {
    const progress = updatedProfile.achievements[def.id];
    if (!progress?.unlocked) continue;
    if (hasAchievementPayoutRecorded(updatedProfile, def.id)) continue;

    const rewardResult = awardCoins(updatedProfile, {
      amount: def.rewardCoins,
      source: 'achievement_reward',
      rewardId: def.id,
      idempotencyKey: getAchievementRewardKey(def.id),
      nowIso: options.onlyBackfillUnpaid
        ? nowIso
        : progress.unlockedAtIso ?? nowIso,
    });

    if (rewardResult.ok) {
      updatedProfile = rewardResult.profile;
      coinsAwarded += def.rewardCoins;
      paidAchievements.push(def);
    }
  }

  return {
    profile: updatedProfile,
    coinsAwarded,
    paidAchievements,
  };
}

/**
 * Controlled one-time backfill for existing pre-M10 saves where an achievement
 * already has `unlocked === true` but no payout transaction or processed key exists yet.
 */
export function backfillUnlockedAchievementRewards(
  profile: PlayerProfile,
  nowIso: string = new Date().toISOString(),
): {
  profile: PlayerProfile;
  backfilledCount: number;
  coinsAwarded: number;
} {
  const res = payoutUnlockedAchievements(profile, nowIso, {
    onlyBackfillUnpaid: true,
  });
  return {
    profile: res.profile,
    backfilledCount: res.paidAchievements.length,
    coinsAwarded: res.coinsAwarded,
  };
}

export function createDefaultPlayerProfile(nowIso: string = new Date().toISOString()): PlayerProfile {
  return {
    playerId: generateLocalPlayerId(),
    displayName: 'Puzzle Explorer',
    createdAtIso: nowIso,
    lastActiveIso: nowIso,
    coinBalance: INITIAL_COIN_BALANCE,
    activeMode: 'water',
    statistics: {
      totalMovesMade: 0,
      totalLevelsCompleted: 0,
      waterLevelsCompleted: 0,
      ballLevelsCompleted: 0,
      totalStarsEarned: 0,
      currentStreakDays: 0,
      totalPlayTimeSeconds: 0,
    },
    settings: { ...DEFAULT_PLAYER_SETTINGS },
    progression: {
      water: createInitialModeProgression('water'),
      ball: createInitialModeProgression('ball'),
    },
    achievements: createInitialAchievementsMap(),
    boosters: createInitialBoosterInventory(),
    economy: createInitialEconomyState(),
    dailyRewards: createInitialDailyRewardsState(),
    starChests: createInitialStarChestsState(),
    dailyChallenge: createInitialDailyChallengeState(),
    xpProgression: createInitialXpProgressionState(),
    customization: createInitialCustomizationState(),
    onboarding: createInitialOnboardingState(),
  };
}

export function updatePlayerSettings(
  profile: PlayerProfile,
  patch: Partial<PlayerSettings>,
  nowIso: string = new Date().toISOString(),
): PlayerProfile {
  return {
    ...profile,
    lastActiveIso: nowIso,
    settings: {
      ...profile.settings,
      ...patch,
    },
  };
}

export function tryUpdatePlayerDisplayName(
  profile: PlayerProfile,
  rawName: string,
  nowIso: string = new Date().toISOString(),
): {
  ok: boolean;
  profile: PlayerProfile;
  normalized: string;
  error?: string;
} {
  const validation = validateDisplayName(rawName);
  if (!validation.valid) {
    return {
      ok: false,
      profile,
      normalized: validation.normalized,
      error: validation.error,
    };
  }
  return {
    ok: true,
    normalized: validation.normalized,
    profile: {
      ...profile,
      lastActiveIso: nowIso,
      displayName: validation.normalized,
    },
  };
}

export function updatePlayerDisplayName(
  profile: PlayerProfile,
  rawName: string,
  nowIso: string = new Date().toISOString(),
): PlayerProfile {
  return tryUpdatePlayerDisplayName(profile, rawName, nowIso).profile;
}

export function updateProfileCustomization(
  profile: PlayerProfile,
  patch: Partial<ProfileCustomizationState>,
  nowIso: string = new Date().toISOString(),
) {
  return applyCustomizationUpdate(profile, patch, nowIso);
}

export function updateProfileOnboarding(
  profile: PlayerProfile,
  patch: Partial<OnboardingState>,
  nowIso: string = new Date().toISOString(),
): PlayerProfile {
  const current = profile.onboarding ?? createInitialOnboardingState();
  return {
    ...profile,
    lastActiveIso: nowIso,
    onboarding: {
      ...current,
      ...patch,
    },
  };
}

export function dismissProfileWelcomeOnboarding(
  profile: PlayerProfile,
  options: { skipped?: boolean } = {},
  nowIso: string = new Date().toISOString(),
): PlayerProfile {
  return {
    ...profile,
    lastActiveIso: nowIso,
    onboarding: markWelcomeDismissed(profile.onboarding, options),
  };
}

export function completeProfileModeTutorial(
  profile: PlayerProfile,
  mode: GameMode,
  nowIso: string = new Date().toISOString(),
): PlayerProfile {
  return {
    ...profile,
    lastActiveIso: nowIso,
    onboarding: markModeTutorialCompleted(profile.onboarding, mode),
  };
}

export function resetProfileOnboarding(
  profile: PlayerProfile,
  nowIso: string = new Date().toISOString(),
): PlayerProfile {
  return {
    ...profile,
    lastActiveIso: nowIso,
    onboarding: resetOnboardingPrompts(),
  };
}

export function recordActivePlayTime(
  profile: PlayerProfile,
  deltaSeconds: number,
  nowIso: string = new Date().toISOString(),
): PlayerProfile {
  if (typeof deltaSeconds !== 'number' || !Number.isFinite(deltaSeconds)) {
    return profile;
  }
  const safeDelta = Math.max(0, Math.floor(deltaSeconds));
  if (safeDelta <= 0) {
    return profile;
  }
  return {
    ...profile,
    lastActiveIso: nowIso,
    statistics: {
      ...profile.statistics,
      totalPlayTimeSeconds: profile.statistics.totalPlayTimeSeconds + safeDelta,
    },
  };
}

export function setActiveGameMode(
  profile: PlayerProfile,
  mode: GameMode,
  nowIso: string = new Date().toISOString(),
): PlayerProfile {
  return {
    ...profile,
    lastActiveIso: nowIso,
    activeMode: mode,
  };
}

export function selectModeLevel(
  profile: PlayerProfile,
  mode: GameMode,
  levelNumber: number,
  nowIso: string = new Date().toISOString(),
): PlayerProfile {
  const modeState = profile.progression[mode];
  const clamped = Math.max(1, Math.min(modeState.highestUnlockedLevel, Math.floor(levelNumber)));
  if (!isLevelPlayable(mode, clamped)) {
    return profile;
  }
  return {
    ...profile,
    lastActiveIso: nowIso,
    activeMode: mode,
    progression: {
      ...profile.progression,
      [mode]: {
        ...modeState,
        currentLevel: clamped,
      },
    },
  };
}

export function calculateStarsForMoves(
  movesUsed: number,
  parMoves: number,
): LevelStarRating {
  if (movesUsed <= parMoves) return 3;
  if (movesUsed <= Math.ceil(parMoves * 1.35)) return 2;
  return 1;
}

export interface WaterSortCompletionOutcome {
  profile: PlayerProfile;
  starsEarned: LevelStarRating;
  coinsAwarded: number;
  firstClearCoinsAwarded: number;
  starBonusCoinsAwarded: number;
  achievementCoinsAwarded: number;
  xpAwarded: number;
  previousLevel: number;
  currentLevel: number;
  leveledUp: boolean;
  isNewBestMoves: boolean;
  previousBestMoves: number | null;
  completionTimeSeconds?: number | null;
  isNewBestTime?: boolean;
  previousBestTimeSeconds?: number | null;
  isFirstRecord?: boolean;
  newlyUnlockedAchievements?: AchievementDefinition[];
  perfectEarnedThisRun?: boolean;
  isNewlyPerfect?: boolean;
  alreadyPerfect?: boolean;
  perfectMissedReasons?: string[];
  masteryCoinsAwarded?: number;
  masteryOutcome?: LevelMasteryCompletionOutcome;
}

export type LevelCompletionOutcome = WaterSortCompletionOutcome;

function completeModeLevel(
  profile: PlayerProfile,
  mode: GameMode,
  levelNumber: number,
  movesUsed: number,
  parMoves: number,
  nowIso: string = new Date().toISOString(),
  completionTimeSeconds?: number | null,
  runIntegrity?: Partial<RunIntegrityFlags> | null,
  extraContainersAdded: number = 0,
): LevelCompletionOutcome {
  const safeMoves = Math.max(1, Math.floor(movesUsed));
  const prevRecord = getLevelProgress(profile.progression[mode], levelNumber);
  const previousLevel = getPlayerLevelProgress(
    profile.xpProgression?.totalXp ?? 0,
  ).level;
  const starsEarned = calculateStarsForMoves(safeMoves, parMoves);
  const isFirstClear = !prevRecord.completed;
  const recordEval = evaluatePersonalRecordUpdate(
    prevRecord,
    safeMoves,
    completionTimeSeconds,
  );
  const perfectEval = evaluatePerfectLevelUpdate(
    prevRecord,
    {
      starsEarned,
      movesUsed: safeMoves,
      parMoves,
      flags: runIntegrity,
      extraContainersAdded,
    },
    nowIso,
  );

  const nextModeProg = recordLevelCompletion(
    profile.progression[mode],
    levelNumber,
    safeMoves,
    starsEarned,
    nowIso,
    recordEval.nextBestTimeSeconds !== null && recordEval.isNewBestTime
      ? recordEval.nextBestTimeSeconds
      : completionTimeSeconds,
    perfectEval.nextPerfect
      ? {
          perfect: true,
          perfectAchievedAtIso: perfectEval.nextPerfectAchievedAtIso,
        }
      : undefined,
  );

  const nextProgression = {
    ...profile.progression,
    [mode]: nextModeProg,
  };

  const waterSummary = getModeSummaryStats(nextProgression.water);
  const ballSummary = getModeSummaryStats(nextProgression.ball);

  const threeStarCount = Object.values(nextModeProg.records).filter(
    (r) => r.completed && r.stars === 3,
  ).length;

  const nextAchievements = { ...profile.achievements };
  if (mode === 'water') {
    if (nextAchievements.first_pour) {
      const unlocked = waterSummary.completedCount >= nextAchievements.first_pour.target;
      nextAchievements.first_pour = {
        ...nextAchievements.first_pour,
        progress: Math.min(waterSummary.completedCount, nextAchievements.first_pour.target),
        unlocked: nextAchievements.first_pour.unlocked || unlocked,
        unlockedAtIso:
          nextAchievements.first_pour.unlockedAtIso ?? (unlocked ? nowIso : null),
      };
    }
    if (nextAchievements.water_adept) {
      const unlocked = threeStarCount >= nextAchievements.water_adept.target;
      nextAchievements.water_adept = {
        ...nextAchievements.water_adept,
        progress: Math.min(threeStarCount, nextAchievements.water_adept.target),
        unlocked: nextAchievements.water_adept.unlocked || unlocked,
        unlockedAtIso:
          nextAchievements.water_adept.unlockedAtIso ?? (unlocked ? nowIso : null),
      };
    }
  } else {
    if (nextAchievements.first_drop) {
      const unlocked = ballSummary.completedCount >= nextAchievements.first_drop.target;
      nextAchievements.first_drop = {
        ...nextAchievements.first_drop,
        progress: Math.min(ballSummary.completedCount, nextAchievements.first_drop.target),
        unlocked: nextAchievements.first_drop.unlocked || unlocked,
        unlockedAtIso:
          nextAchievements.first_drop.unlockedAtIso ?? (unlocked ? nowIso : null),
      };
    }
    if (nextAchievements.ball_adept) {
      const unlocked = threeStarCount >= nextAchievements.ball_adept.target;
      nextAchievements.ball_adept = {
        ...nextAchievements.ball_adept,
        progress: Math.min(threeStarCount, nextAchievements.ball_adept.target),
        unlocked: nextAchievements.ball_adept.unlocked || unlocked,
        unlockedAtIso:
          nextAchievements.ball_adept.unlockedAtIso ?? (unlocked ? nowIso : null),
      };
    }
  }

  if (nextAchievements.dual_master) {
    const waterReached10 = nextProgression.water.highestUnlockedLevel >= 10 ? 1 : 0;
    const ballReached10 = nextProgression.ball.highestUnlockedLevel >= 10 ? 1 : 0;
    const dualProgress = Math.min(
      nextAchievements.dual_master.target,
      waterReached10 + ballReached10,
    );
    const unlocked = dualProgress >= nextAchievements.dual_master.target;
    nextAchievements.dual_master = {
      ...nextAchievements.dual_master,
      progress: nextAchievements.dual_master.unlocked
        ? nextAchievements.dual_master.target
        : dualProgress,
      unlocked: nextAchievements.dual_master.unlocked || unlocked,
      unlockedAtIso:
        nextAchievements.dual_master.unlockedAtIso ?? (unlocked ? nowIso : null),
    };
  }

  const waterPerfectCount = Object.values(nextProgression.water.records).filter((r) =>
    isLevelPerfect(r),
  ).length;
  const ballPerfectCount = Object.values(nextProgression.ball.records).filter((r) =>
    isLevelPerfect(r),
  ).length;
  const totalPerfectCount = waterPerfectCount + ballPerfectCount;

  if (nextAchievements.perfect_first) {
    const unlocked = totalPerfectCount >= nextAchievements.perfect_first.target;
    nextAchievements.perfect_first = {
      ...nextAchievements.perfect_first,
      progress: Math.min(totalPerfectCount, nextAchievements.perfect_first.target),
      unlocked: nextAchievements.perfect_first.unlocked || unlocked,
      unlockedAtIso:
        nextAchievements.perfect_first.unlockedAtIso ?? (unlocked ? nowIso : null),
    };
  }
  if (mode === 'water' && nextAchievements.perfect_water_10) {
    const unlocked = waterPerfectCount >= nextAchievements.perfect_water_10.target;
    nextAchievements.perfect_water_10 = {
      ...nextAchievements.perfect_water_10,
      progress: Math.min(waterPerfectCount, nextAchievements.perfect_water_10.target),
      unlocked: nextAchievements.perfect_water_10.unlocked || unlocked,
      unlockedAtIso:
        nextAchievements.perfect_water_10.unlockedAtIso ?? (unlocked ? nowIso : null),
    };
  }
  if (mode === 'ball' && nextAchievements.perfect_ball_10) {
    const unlocked = ballPerfectCount >= nextAchievements.perfect_ball_10.target;
    nextAchievements.perfect_ball_10 = {
      ...nextAchievements.perfect_ball_10,
      progress: Math.min(ballPerfectCount, nextAchievements.perfect_ball_10.target),
      unlocked: nextAchievements.perfect_ball_10.unlocked || unlocked,
      unlockedAtIso:
        nextAchievements.perfect_ball_10.unlockedAtIso ?? (unlocked ? nowIso : null),
    };
  }

  const nextRecentRecords = recordEval.metric
    ? appendPersonalRecordEntry(sanitizeRecentRecords(profile.recentRecords), {
        id: `${mode}:${levelNumber}:${recordEval.metric}:${nowIso}`,
        mode,
        levelNumber,
        metric: recordEval.metric,
        moves: safeMoves,
        timeSeconds: recordEval.isNewBestTime
          ? recordEval.nextBestTimeSeconds
          : recordEval.nextBestTimeSeconds ?? null,
        stars: (Math.max(1, starsEarned) as 1 | 2 | 3),
        achievedAtIso: nowIso,
        isFirstRecord: recordEval.isFirstRecord,
      })
    : profile.recentRecords;

  let updatedProfile: PlayerProfile = {
    ...profile,
    lastActiveIso: nowIso,
    statistics: {
      ...profile.statistics,
      totalMovesMade: profile.statistics.totalMovesMade + safeMoves,
      waterLevelsCompleted: waterSummary.completedCount,
      ballLevelsCompleted: ballSummary.completedCount,
      totalLevelsCompleted: waterSummary.completedCount + ballSummary.completedCount,
      totalStarsEarned: waterSummary.totalStars + ballSummary.totalStars,
    },
    progression: nextProgression,
    achievements: nextAchievements,
    ...(nextRecentRecords !== undefined ? { recentRecords: nextRecentRecords } : {}),
  };

  let firstClearCoinsAwarded = 0;
  let starBonusCoinsAwarded = 0;

  if (isFirstClear) {
    const firstClearResult = awardCoins(updatedProfile, {
      amount: FIRST_CLEAR_COIN_REWARD,
      source: 'level_first_clear',
      idempotencyKey: `level_first_clear:${mode}:${levelNumber}`,
      relatedLevel: { mode, levelNumber },
      nowIso,
    });
    if (firstClearResult.ok) {
      updatedProfile = firstClearResult.profile;
      firstClearCoinsAwarded = FIRST_CLEAR_COIN_REWARD;
    }
  }

  // Incremental star-based bonus (5 coins for 2★, +5 more for 3★, awarded once per tier per level)
  const prevBestStars = prevRecord.stars;
  const incrementalStarBonus = Math.max(
    0,
    CUMULATIVE_STAR_BONUS_COINS[starsEarned] - CUMULATIVE_STAR_BONUS_COINS[prevBestStars],
  );

  if (incrementalStarBonus > 0) {
    const starBonusResult = awardCoins(updatedProfile, {
      amount: incrementalStarBonus,
      source: 'level_star_bonus',
      idempotencyKey: `level_star_bonus:${mode}:${levelNumber}:tier_${starsEarned}`,
      relatedLevel: { mode, levelNumber },
      nowIso,
    });
    if (starBonusResult.ok) {
      updatedProfile = starBonusResult.profile;
      starBonusCoinsAwarded = incrementalStarBonus;
    }
  }

  const newlyUnlockedAchievements = ACHIEVEMENT_DEFINITIONS.filter((def) => {
    const wasUnlocked = Boolean(profile.achievements[def.id]?.unlocked);
    const isNowUnlocked = Boolean(updatedProfile.achievements[def.id]?.unlocked);
    return !wasUnlocked && isNowUnlocked;
  });

  const achievementPayout = payoutUnlockedAchievements(updatedProfile, nowIso);
  updatedProfile = achievementPayout.profile;
  const achievementCoinsAwarded = achievementPayout.coinsAwarded;

  const parsedCompletionDate = new Date(nowIso);
  const completionDate = Number.isNaN(parsedCompletionDate.getTime())
    ? new Date()
    : parsedCompletionDate;
  updatedProfile = recordWeeklyProgressForLevelClear(updatedProfile, {
    mode,
    levelNumber,
    starsEarned,
    prevBestStars,
    hasRunIntegrity: runIntegrity !== undefined && runIntegrity !== null,
    usedHint: Boolean(runIntegrity?.usedHint),
    usedUndo: Boolean(runIntegrity?.usedUndo),
    isPerfect: perfectEval.achievedThisRun,
    nowDate: completionDate,
  });

  // M17 Phase 4: Evaluate Bronze / Silver / Gold Level Mastery strictly from tracked run integrity.
  // Tiers unlock immediately and preserve existing stars, records, and Perfect Badge payouts untouched.
  // Coins and XP are claimed explicitly (exact-once) via claimProfileLevelMasteryTier / Claim All.
  const masteryEval = evaluateLevelMasteryCompletion(
    updatedProfile.levelMastery,
    mode,
    levelNumber,
    {
      movesUsed: safeMoves,
      starsEarned,
      flags: runIntegrity,
      extraContainersAdded,
    },
    nowIso,
  );
  if (
    masteryEval.outcome.newlyAchievedTiers.length > 0 ||
    updatedProfile.levelMastery !== undefined
  ) {
    updatedProfile = {
      ...updatedProfile,
      levelMastery: masteryEval.nextState,
    };
  }

  const masteryCoinsAwarded = 0;

  const xpSync = syncProfileXpProgression(updatedProfile);
  updatedProfile = {
    ...xpSync.profile,
    customization: resolveCustomizationWithUnlocks(
      xpSync.profile,
      xpSync.profile.customization,
    ),
  };

  const coinsAwarded = firstClearCoinsAwarded + starBonusCoinsAwarded;
  const currentLevel = xpSync.currentLevel;

  return {
    starsEarned,
    coinsAwarded,
    firstClearCoinsAwarded,
    starBonusCoinsAwarded,
    achievementCoinsAwarded,
    xpAwarded: xpSync.xpAwarded,
    previousLevel,
    currentLevel,
    leveledUp: currentLevel > previousLevel,
    isNewBestMoves: recordEval.isNewBestMoves,
    previousBestMoves: recordEval.previousBestMoves,
    completionTimeSeconds:
      typeof completionTimeSeconds === 'number' &&
      Number.isFinite(completionTimeSeconds) &&
      completionTimeSeconds >= 1
        ? Math.floor(completionTimeSeconds)
        : null,
    isNewBestTime: recordEval.isNewBestTime,
    previousBestTimeSeconds: recordEval.previousBestTimeSeconds,
    isFirstRecord: recordEval.isFirstRecord,
    newlyUnlockedAchievements,
    perfectEarnedThisRun: perfectEval.achievedThisRun,
    isNewlyPerfect: perfectEval.isNewlyPerfect,
    alreadyPerfect: perfectEval.alreadyPerfect,
    perfectMissedReasons: perfectEval.missedReasons,
    masteryCoinsAwarded,
    masteryOutcome: masteryEval.outcome,
    profile: updatedProfile,
  };
}

export function completeWaterSortLevel(
  profile: PlayerProfile,
  levelNumber: number,
  movesUsed: number,
  parMoves: number,
  nowIso: string = new Date().toISOString(),
  completionTimeSeconds?: number | null,
  runIntegrity?: Partial<RunIntegrityFlags> | null,
  extraContainersAdded: number = 0,
): WaterSortCompletionOutcome {
  return completeModeLevel(
    profile,
    'water',
    levelNumber,
    movesUsed,
    parMoves,
    nowIso,
    completionTimeSeconds,
    runIntegrity,
    extraContainersAdded,
  );
}

export function completeBallSortLevel(
  profile: PlayerProfile,
  levelNumber: number,
  movesUsed: number,
  parMoves: number,
  nowIso: string = new Date().toISOString(),
  completionTimeSeconds?: number | null,
  runIntegrity?: Partial<RunIntegrityFlags> | null,
  extraContainersAdded: number = 0,
): LevelCompletionOutcome {
  return completeModeLevel(
    profile,
    'ball',
    levelNumber,
    movesUsed,
    parMoves,
    nowIso,
    completionTimeSeconds,
    runIntegrity,
    extraContainersAdded,
  );
}

export function toggleProfileFavoriteLevel(
  profile: PlayerProfile,
  mode: GameMode,
  levelNumber: number,
): ToggleFavoriteResult {
  return toggleFavoriteLevelInProfile(profile, mode, levelNumber);
}

export interface MasteryClaimOutcome {
  ok: boolean;
  claimedCount: number;
  coinsAwarded: number;
  xpAwarded: number;
  profile: PlayerProfile;
  reason?: string;
}

export function claimProfileLevelMasteryTiers(
  profile: PlayerProfile,
  mode: GameMode,
  levelNumber: number,
  tiers: readonly LevelMasteryTier[] = LEVEL_MASTERY_TIERS,
  nowIso: string = new Date().toISOString(),
): MasteryClaimOutcome {
  const marked = markLevelMasteryTiersClaimed(
    profile.levelMastery,
    mode,
    levelNumber,
    tiers,
  );
  if (marked.newlyClaimed.length === 0) {
    return {
      ok: false,
      claimedCount: 0,
      coinsAwarded: 0,
      xpAwarded: 0,
      profile,
      reason: 'No unclaimed mastery rewards for this level.',
    };
  }

  let updatedProfile: PlayerProfile = {
    ...profile,
    lastActiveIso: nowIso,
    levelMastery: marked.nextState,
  };

  let coinsAwarded = 0;
  for (const tier of marked.newlyClaimed) {
    const rewardRes = awardCoins(updatedProfile, {
      amount: LEVEL_MASTERY_REWARDS[tier].coins,
      source: 'level_mastery',
      rewardId: getLevelMasteryObjectiveId(mode, levelNumber, tier),
      idempotencyKey: getLevelMasteryRewardKey(mode, levelNumber, tier),
      relatedLevel: { mode, levelNumber },
      nowIso,
    });
    if (rewardRes.ok) {
      updatedProfile = rewardRes.profile;
      coinsAwarded += LEVEL_MASTERY_REWARDS[tier].coins;
    }
  }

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
    claimedCount: marked.newlyClaimed.length,
    coinsAwarded,
    xpAwarded: xpSync.xpAwarded,
    profile: updatedProfile,
  };
}

export function claimAllProfileLevelMasteryRewards(
  profile: PlayerProfile,
  nowIso: string = new Date().toISOString(),
): MasteryClaimOutcome {
  const mastery = profile.levelMastery;
  if (!mastery) {
    return {
      ok: false,
      claimedCount: 0,
      coinsAwarded: 0,
      xpAwarded: 0,
      profile,
      reason: 'No unclaimed mastery rewards available.',
    };
  }

  let updatedProfile = profile;
  let claimedCount = 0;
  let coinsAwarded = 0;
  let xpAwarded = 0;

  for (const mode of ['water', 'ball'] as const) {
    const records = mastery[mode];
    if (!records) continue;
    const levels = Object.keys(records)
      .map((k) => Number(k))
      .filter((n) => Number.isInteger(n) && n >= 1 && n <= 500)
      .sort((a, b) => a - b);
    for (const lvl of levels) {
      const rec = records[lvl];
      if (!rec) continue;
      const unclaimed = LEVEL_MASTERY_TIERS.filter(
        (t) => rec[t] && !rec.claimedTiers.includes(t),
      );
      if (unclaimed.length === 0) continue;
      const res = claimProfileLevelMasteryTiers(
        updatedProfile,
        mode,
        lvl,
        unclaimed,
        nowIso,
      );
      if (res.ok) {
        updatedProfile = res.profile;
        claimedCount += res.claimedCount;
        coinsAwarded += res.coinsAwarded;
        xpAwarded += res.xpAwarded;
      }
    }
  }

  if (claimedCount === 0) {
    return {
      ok: false,
      claimedCount: 0,
      coinsAwarded: 0,
      xpAwarded: 0,
      profile,
      reason: 'No unclaimed mastery rewards available.',
    };
  }

  return {
    ok: true,
    claimedCount,
    coinsAwarded,
    xpAwarded,
    profile: updatedProfile,
  };
}
