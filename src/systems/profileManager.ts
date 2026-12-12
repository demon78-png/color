import { createInitialAchievementsMap } from '../achievements/achievementDefinitions';
import {
  createInitialModeProgression,
  getLevelProgress,
  getModeSummaryStats,
  isLevelPlayable,
  recordLevelCompletion,
} from '../progression/levelCatalog';
import type { GameMode } from '../types/game';
import type { LevelStarRating } from '../types/level';
import type { PlayerProfile, PlayerSettings } from '../types/profile';
import { generateLocalPlayerId } from '../utils/id';

export const DEFAULT_PLAYER_SETTINGS: PlayerSettings = {
  soundEnabled: true,
  musicEnabled: true,
  hapticsEnabled: true,
  colorblindLabels: false,
  reducedMotion: false,
};

export const FIRST_CLEAR_COIN_REWARD = 25;

export function createDefaultPlayerProfile(nowIso: string = new Date().toISOString()): PlayerProfile {
  return {
    playerId: generateLocalPlayerId(),
    displayName: 'Puzzle Explorer',
    createdAtIso: nowIso,
    lastActiveIso: nowIso,
    coinBalance: 250,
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

export function updatePlayerDisplayName(
  profile: PlayerProfile,
  rawName: string,
  nowIso: string = new Date().toISOString(),
): PlayerProfile {
  const cleaned = rawName.trim().slice(0, 24);
  return {
    ...profile,
    lastActiveIso: nowIso,
    displayName: cleaned.length > 0 ? cleaned : profile.displayName,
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
  isNewBestMoves: boolean;
  previousBestMoves: number | null;
}

export function completeWaterSortLevel(
  profile: PlayerProfile,
  levelNumber: number,
  movesUsed: number,
  parMoves: number,
  nowIso: string = new Date().toISOString(),
): WaterSortCompletionOutcome {
  const safeMoves = Math.max(1, Math.floor(movesUsed));
  const prevRecord = getLevelProgress(profile.progression.water, levelNumber);
  const starsEarned = calculateStarsForMoves(safeMoves, parMoves);
  const isFirstClear = !prevRecord.completed;
  const isNewBestMoves =
    prevRecord.bestMoves === null || safeMoves < prevRecord.bestMoves;

  const nextWater = recordLevelCompletion(
    profile.progression.water,
    levelNumber,
    safeMoves,
    starsEarned,
    nowIso,
  );

  const waterSummary = getModeSummaryStats(nextWater);
  const ballSummary = getModeSummaryStats(profile.progression.ball);

  const threeStarWaterCount = Object.values(nextWater.records).filter(
    (r) => r.completed && r.stars === 3,
  ).length;

  const nextAchievements = { ...profile.achievements };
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
    const unlocked = threeStarWaterCount >= nextAchievements.water_adept.target;
    nextAchievements.water_adept = {
      ...nextAchievements.water_adept,
      progress: Math.min(threeStarWaterCount, nextAchievements.water_adept.target),
      unlocked: nextAchievements.water_adept.unlocked || unlocked,
      unlockedAtIso:
        nextAchievements.water_adept.unlockedAtIso ?? (unlocked ? nowIso : null),
    };
  }

  const coinsAwarded = isFirstClear ? FIRST_CLEAR_COIN_REWARD : 0;

  return {
    starsEarned,
    coinsAwarded,
    isNewBestMoves,
    previousBestMoves: prevRecord.bestMoves,
    profile: {
      ...profile,
      lastActiveIso: nowIso,
      coinBalance: profile.coinBalance + coinsAwarded,
      statistics: {
        ...profile.statistics,
        totalMovesMade: profile.statistics.totalMovesMade + safeMoves,
        waterLevelsCompleted: waterSummary.completedCount,
        ballLevelsCompleted: ballSummary.completedCount,
        totalLevelsCompleted: waterSummary.completedCount + ballSummary.completedCount,
        totalStarsEarned: waterSummary.totalStars + ballSummary.totalStars,
      },
      progression: {
        ...profile.progression,
        water: nextWater,
      },
      achievements: nextAchievements,
    },
  };
}
