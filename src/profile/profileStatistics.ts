import { ACHIEVEMENT_DEFINITIONS } from '../achievements/achievementDefinitions';
import {
  getModeSummaryStats,
  TOTAL_BALL_LEVELS,
  TOTAL_WATER_LEVELS,
} from '../progression/levelCatalog';
import { getDailyChallengeStatus } from '../rewards/dailyChallengeService';
import type { PlayerProfile } from '../types/profile';
import { getPlayerLevelProgress } from './playerProgressionService';

export interface ProfileStatisticsSummary {
  totalLevelsAvailable: number;
  totalLevelsCompleted: number;
  overallCompletionPercent: number;
  waterLevelsCompleted: number;
  waterTotalLevels: number;
  waterCompletionPercent: number;
  waterStarsEarned: number;
  waterMaxStars: number;
  waterThreeStarClears: number;
  waterPerfectClears: number;
  ballLevelsCompleted: number;
  ballTotalLevels: number;
  ballCompletionPercent: number;
  ballStarsEarned: number;
  ballMaxStars: number;
  ballThreeStarClears: number;
  ballPerfectClears: number;
  totalStarsEarned: number;
  maxPossibleStars: number;
  totalThreeStarClears: number;
  totalPerfectClears: number;
  threeStarRatePercent: number | null;
  totalMovesMade: number;
  averageMovesPerCompletedLevel: number | null;
  totalPlayTimeSeconds: number;
  dailyChallengesCompleted: number;
  currentDailyStreak: number;
  bestDailyStreak: number;
  achievementsUnlocked: number;
  achievementsTotal: number;
  achievementCompletionPercent: number;
  playerLevel: number;
  totalXp: number;
}

export function computeProfileStatisticsSummary(
  profile: PlayerProfile,
  nowDate: Date = new Date(),
): ProfileStatisticsSummary {
  const waterSummary = getModeSummaryStats(profile.progression.water);
  const ballSummary = getModeSummaryStats(profile.progression.ball);

  const waterThreeStarClears = Object.values(
    profile.progression.water.records ?? {},
  ).filter((r) => r.completed && r.stars === 3).length;

  const waterPerfectClears = Object.values(
    profile.progression.water.records ?? {},
  ).filter((r) => r.completed && r.perfect === true).length;

  const ballThreeStarClears = Object.values(
    profile.progression.ball.records ?? {},
  ).filter((r) => r.completed && r.stars === 3).length;

  const ballPerfectClears = Object.values(
    profile.progression.ball.records ?? {},
  ).filter((r) => r.completed && r.perfect === true).length;

  const waterLevelsCompleted = waterSummary.completedCount;
  const ballLevelsCompleted = ballSummary.completedCount;
  const totalLevelsCompleted = waterLevelsCompleted + ballLevelsCompleted;
  const totalLevelsAvailable = TOTAL_WATER_LEVELS + TOTAL_BALL_LEVELS;

  const waterStarsEarned = waterSummary.totalStars;
  const ballStarsEarned = ballSummary.totalStars;
  const totalStarsEarned = waterStarsEarned + ballStarsEarned;
  const maxPossibleStars = totalLevelsAvailable * 3;
  const totalThreeStarClears = waterThreeStarClears + ballThreeStarClears;
  const totalPerfectClears = waterPerfectClears + ballPerfectClears;

  const totalMovesMade =
    typeof profile.statistics?.totalMovesMade === 'number' &&
    Number.isFinite(profile.statistics.totalMovesMade)
      ? Math.max(0, Math.floor(profile.statistics.totalMovesMade))
      : 0;

  const totalPlayTimeSeconds =
    typeof profile.statistics?.totalPlayTimeSeconds === 'number' &&
    Number.isFinite(profile.statistics.totalPlayTimeSeconds)
      ? Math.max(0, Math.floor(profile.statistics.totalPlayTimeSeconds))
      : 0;

  const dailyStatus = getDailyChallengeStatus(profile, nowDate);
  const achievementsTotal = ACHIEVEMENT_DEFINITIONS.length;
  const achievementsUnlocked = ACHIEVEMENT_DEFINITIONS.filter((def) =>
    Boolean(profile.achievements?.[def.id]?.unlocked),
  ).length;

  const levelProgress = getPlayerLevelProgress(profile.xpProgression?.totalXp ?? 0);

  return {
    totalLevelsAvailable,
    totalLevelsCompleted,
    overallCompletionPercent: Math.round(
      (totalLevelsCompleted / Math.max(1, totalLevelsAvailable)) * 100,
    ),
    waterLevelsCompleted,
    waterTotalLevels: TOTAL_WATER_LEVELS,
    waterCompletionPercent: Math.round(
      (waterLevelsCompleted / Math.max(1, TOTAL_WATER_LEVELS)) * 100,
    ),
    waterStarsEarned,
    waterMaxStars: TOTAL_WATER_LEVELS * 3,
    waterThreeStarClears,
    waterPerfectClears,
    ballLevelsCompleted,
    ballTotalLevels: TOTAL_BALL_LEVELS,
    ballCompletionPercent: Math.round(
      (ballLevelsCompleted / Math.max(1, TOTAL_BALL_LEVELS)) * 100,
    ),
    ballStarsEarned,
    ballMaxStars: TOTAL_BALL_LEVELS * 3,
    ballThreeStarClears,
    ballPerfectClears,
    totalStarsEarned,
    maxPossibleStars,
    totalThreeStarClears,
    totalPerfectClears,
    threeStarRatePercent:
      totalLevelsCompleted > 0
        ? Math.round((totalThreeStarClears / totalLevelsCompleted) * 100)
        : null,
    totalMovesMade,
    averageMovesPerCompletedLevel:
      totalLevelsCompleted > 0
        ? Math.round((totalMovesMade / totalLevelsCompleted) * 10) / 10
        : null,
    totalPlayTimeSeconds,
    dailyChallengesCompleted: dailyStatus.totalCompleted,
    currentDailyStreak: dailyStatus.streakCount,
    bestDailyStreak: dailyStatus.bestStreak,
    achievementsUnlocked,
    achievementsTotal,
    achievementCompletionPercent: Math.round(
      (achievementsUnlocked / Math.max(1, achievementsTotal)) * 100,
    ),
    playerLevel: levelProgress.level,
    totalXp: levelProgress.totalXp,
  };
}
