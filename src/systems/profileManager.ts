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
  applyCustomizationUpdate,
  createInitialCustomizationState,
  resolveCustomizationWithUnlocks,
  validateDisplayName,
} from '../profile/profileCustomization';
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
  newlyUnlockedAchievements?: AchievementDefinition[];
}

export type LevelCompletionOutcome = WaterSortCompletionOutcome;

function completeModeLevel(
  profile: PlayerProfile,
  mode: GameMode,
  levelNumber: number,
  movesUsed: number,
  parMoves: number,
  nowIso: string = new Date().toISOString(),
): LevelCompletionOutcome {
  const safeMoves = Math.max(1, Math.floor(movesUsed));
  const prevRecord = getLevelProgress(profile.progression[mode], levelNumber);
  const previousLevel = getPlayerLevelProgress(
    profile.xpProgression?.totalXp ?? 0,
  ).level;
  const starsEarned = calculateStarsForMoves(safeMoves, parMoves);
  const isFirstClear = !prevRecord.completed;
  const isNewBestMoves =
    prevRecord.bestMoves === null || safeMoves < prevRecord.bestMoves;

  const nextModeProg = recordLevelCompletion(
    profile.progression[mode],
    levelNumber,
    safeMoves,
    starsEarned,
    nowIso,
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
    isNewBestMoves,
    previousBestMoves: prevRecord.bestMoves,
    newlyUnlockedAchievements,
    profile: updatedProfile,
  };
}

export function completeWaterSortLevel(
  profile: PlayerProfile,
  levelNumber: number,
  movesUsed: number,
  parMoves: number,
  nowIso: string = new Date().toISOString(),
): WaterSortCompletionOutcome {
  return completeModeLevel(profile, 'water', levelNumber, movesUsed, parMoves, nowIso);
}

export function completeBallSortLevel(
  profile: PlayerProfile,
  levelNumber: number,
  movesUsed: number,
  parMoves: number,
  nowIso: string = new Date().toISOString(),
): LevelCompletionOutcome {
  return completeModeLevel(profile, 'ball', levelNumber, movesUsed, parMoves, nowIso);
}
