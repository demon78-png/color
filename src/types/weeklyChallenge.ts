import type { BoosterInventory } from './economy';
import type { GameMode } from './game';

export type WeeklyChallengeTier = 'standard' | 'skill';

export type WeeklyChallengeObjectiveType =
  | 'water_clears'
  | 'ball_clears'
  | 'mixed_clears'
  | 'earn_stars'
  | 'no_hint_clears'
  | 'no_undo_clears'
  | 'perfect_clears';

export interface WeeklyChallengeObjectiveDefinition {
  /** Stable identifier scoped to the week cycle: `${weekStartKey}:${slotKey}` */
  id: string;
  /** Deterministic slot identifier within the week cycle (e.g. `std_water_clears`) */
  slotKey: string;
  tier: WeeklyChallengeTier;
  type: WeeklyChallengeObjectiveType;
  title: string;
  description: string;
  modeScope: GameMode | 'both';
  target: number;
  rewardCoins: number;
  rewardXp: number;
}

export interface WeeklyChallengeAllClearReward {
  coins: number;
  xp: number;
  boosters: Partial<BoosterInventory>;
}

export interface WeeklyChallengeDefinition {
  weekStartKey: string;
  weekEndKey: string;
  seed: string;
  title: string;
  objectives: WeeklyChallengeObjectiveDefinition[];
  allClearReward: WeeklyChallengeAllClearReward;
  maxWeeklyReward: {
    coins: number;
    xp: number;
    boosterCount: number;
  };
}

export interface WeeklyChallengeRecentSummary {
  weekStartKey: string;
  weekEndKey: string;
  completedObjectives: number;
  totalObjectives: number;
  claimedObjectives: number;
  allClearClaimed: boolean;
}

/**
 * Additive optional save slice inside schemaVersion: 1 for Weekly Challenges.
 * Stores active week progress, unique per-objective `mode:level` keys to block
 * repeat-clear farming, exact-once claim flags, and bounded historical summaries.
 */
export interface WeeklyChallengesState {
  currentWeekKey: string | null;
  lastSeenWeekKey: string | null;
  progressByObjective: Record<string, number>;
  countedKeysByObjective: Record<string, string[]>;
  claimedObjectiveIds: string[];
  allClearBonusClaimed: boolean;
  completedObjectivesTotal: number;
  standardObjectivesClaimedTotal: number;
  skillObjectivesClaimedTotal: number;
  allClearBonusesClaimedTotal: number;
  completedWeeksCount: number;
  recentWeeks: WeeklyChallengeRecentSummary[];
}

export const WEEKLY_CHALLENGE_OBJECTIVES_PER_WEEK = 4;
export const MAX_WEEKLY_RECENT_SUMMARIES = 8;
export const MAX_WEEKLY_COUNTED_KEYS_PER_OBJECTIVE = 30;

export const WEEKLY_CHALLENGE_REWARDS = {
  STANDARD_COINS: 60,
  STANDARD_XP: 80,
  SKILL_COINS: 85,
  SKILL_XP: 110,
  ALL_CLEAR_COINS: 150,
  ALL_CLEAR_XP: 200,
  ALL_CLEAR_BOOSTERS: {
    hint: 1,
    undo: 1,
  } as const,
} as const;

export const WEEKLY_CHALLENGE_MAX_REWARD = {
  coins:
    WEEKLY_CHALLENGE_REWARDS.STANDARD_COINS * 2 +
    WEEKLY_CHALLENGE_REWARDS.SKILL_COINS * 2 +
    WEEKLY_CHALLENGE_REWARDS.ALL_CLEAR_COINS,
  xp:
    WEEKLY_CHALLENGE_REWARDS.STANDARD_XP * 2 +
    WEEKLY_CHALLENGE_REWARDS.SKILL_XP * 2 +
    WEEKLY_CHALLENGE_REWARDS.ALL_CLEAR_XP,
  boosterCount:
    WEEKLY_CHALLENGE_REWARDS.ALL_CLEAR_BOOSTERS.hint +
    WEEKLY_CHALLENGE_REWARDS.ALL_CLEAR_BOOSTERS.undo,
} as const;
