import type { GameMode } from './game';
import type { DifficultyCategory } from './level';

export type LevelMasteryTier = 'bronze' | 'silver' | 'gold';

export const LEVEL_MASTERY_TIERS: readonly LevelMasteryTier[] = [
  'bronze',
  'silver',
  'gold',
] as const;

/**
 * Approved M17 Phase 4 Level Mastery rewards (exact-once per mode, level, and tier).
 * Conservative values kept distinct from existing star, daily, and weekly rewards.
 */
export const LEVEL_MASTERY_REWARDS: Readonly<
  Record<LevelMasteryTier, { coins: number; xp: number }>
> = {
  bronze: { coins: 10, xp: 15 },
  silver: { coins: 20, xp: 25 },
  gold: { coins: 35, xp: 40 },
};

export const LEVEL_MASTERY_MAX_PER_LEVEL = {
  coins:
    LEVEL_MASTERY_REWARDS.bronze.coins +
    LEVEL_MASTERY_REWARDS.silver.coins +
    LEVEL_MASTERY_REWARDS.gold.coins,
  xp:
    LEVEL_MASTERY_REWARDS.bronze.xp +
    LEVEL_MASTERY_REWARDS.silver.xp +
    LEVEL_MASTERY_REWARDS.gold.xp,
} as const;

export type LevelMasteryObjectiveType =
  | 'move_threshold'
  | 'no_undo'
  | 'no_hint'
  | 'no_extra_container'
  | 'no_boosters'
  | 'perfect_clear'
  | 'move_threshold_no_boosters';

export interface LevelMasteryObjectiveDefinition {
  /** Stable deterministic identifier: `${mode}:${levelNumber}:${tier}` */
  id: string;
  tier: LevelMasteryTier;
  type: LevelMasteryObjectiveType;
  title: string;
  description: string;
  shortLabel: string;
  /** When move-based, guaranteed >= verified solverMoves */
  targetMoves?: number;
  requiresNoUndo: boolean;
  requiresNoHint: boolean;
  requiresNoExtra: boolean;
  requiresThreeStars: boolean;
  solverMoves: number;
  parMoves: number;
  rewardCoins: number;
  rewardXp: number;
}

export interface LevelMasteryDefinition {
  mode: GameMode;
  levelNumber: number;
  difficulty: DifficultyCategory;
  solverMoves: number;
  parMoves: number;
  /** True when the verified solver solution length is <= parMoves */
  solverMeetsPar: boolean;
  objectives: {
    bronze: LevelMasteryObjectiveDefinition;
    silver: LevelMasteryObjectiveDefinition;
    gold: LevelMasteryObjectiveDefinition;
  };
}

/**
 * Sparse per-level mastery record stored inside schemaVersion: 1.
 * Completed tiers are permanent and never revoked on later replays.
 */
export interface LevelMasteryRecord {
  bronze: boolean;
  silver: boolean;
  gold: boolean;
  bronzeAchievedAtIso?: string | null;
  silverAchievedAtIso?: string | null;
  goldAchievedAtIso?: string | null;
  /** Exact-once reward claim ledger for this level */
  claimedTiers: LevelMasteryTier[];
}

export interface LevelMasteryState {
  water: Record<number, LevelMasteryRecord>;
  ball: Record<number, LevelMasteryRecord>;
  totalBronze: number;
  totalSilver: number;
  totalGold: number;
  totalCoinsEarned: number;
  totalXpEarned: number;
}

export interface LevelMasteryTierResult {
  tier: LevelMasteryTier;
  id: string;
  achievedThisRun: boolean;
  alreadyAchieved: boolean;
  newlyAchieved: boolean;
  coinsAwarded: number;
  xpAwarded: number;
  missedReasons: string[];
}

export interface LevelMasteryCompletionOutcome {
  mode: GameMode;
  levelNumber: number;
  /** True when run integrity flags were unavailable so mastery could not be evaluated */
  skippedUntracked: boolean;
  tiers: {
    bronze: LevelMasteryTierResult;
    silver: LevelMasteryTierResult;
    gold: LevelMasteryTierResult;
  };
  newlyAchievedTiers: LevelMasteryTier[];
  coinsAwarded: number;
  xpAwarded: number;
}

export interface LiveMasteryObjectiveStatus {
  tier: LevelMasteryTier;
  shortLabel: string;
  description: string;
  alreadyAchieved: boolean;
  /** Whether the current in-progress attempt can still achieve this tier */
  stillEligible: boolean;
  /** Optional concise reason why the current attempt broke eligibility */
  statusText: string;
}

export interface LevelMasteryModeSummary {
  bronzeCount: number;
  silverCount: number;
  goldCount: number;
  levelsWithAnyMastery: number;
  levelsFullyMastered: number;
  totalTiersEarned: number;
  totalTiersPossible: number;
  totalLevels: number;
}

export interface LevelMasteryOverallSummary {
  water: LevelMasteryModeSummary;
  ball: LevelMasteryModeSummary;
  totalBronze: number;
  totalSilver: number;
  totalGold: number;
  totalTiersEarned: number;
  totalTiersPossible: number;
  totalCoinsEarned: number;
  totalXpEarned: number;
}
