import type { GameMode } from './game';

export type BoosterId = 'undo' | 'hint' | 'extra_bottle' | 'extra_tube';

export interface BoosterInventory {
  undo: number;
  hint: number;
  extra_bottle: number;
  extra_tube: number;
}

export type EconomyTransactionType = 'earning' | 'spending';

export type EconomyTransactionSource =
  | 'level_first_clear'
  | 'level_star_bonus'
  | 'daily_reward'
  | 'star_chest'
  | 'booster_purchase'
  | 'achievement_reward'
  | 'daily_challenge'
  | 'weekly_challenge'
  | 'level_mastery'
  | 'adjustment';

export interface EconomyTransaction {
  id: string;
  amount: number;
  type: EconomyTransactionType;
  source: EconomyTransactionSource;
  timestampIso: string;
  relatedLevel?: {
    mode: GameMode;
    levelNumber: number;
  };
  rewardId?: string;
  boosterId?: BoosterId;
  idempotencyKey?: string;
}

export interface EconomyState {
  transactions: EconomyTransaction[];
  processedRewardKeys: string[];
}

export interface DailyRewardsState {
  /** Local calendar date key YYYY-MM-DD of the most recent claim, or null if never claimed */
  lastClaimDateKey: string | null;
  /** Consecutive calendar days claimed */
  streakCount: number;
  /** Zero-based index (0..6) of the next unclaimed day in the 7-day cycle */
  cycleDayIndex: number;
  /** Total lifetime daily reward claims */
  totalClaims: number;
  /** One-based day number (1..7) most recently claimed, if any */
  lastClaimedCycleDay: number | null;
}

export interface DailyChallengeState {
  /** Local calendar date key YYYY-MM-DD of the most recently completed Daily Challenge */
  lastCompletedDateKey: string | null;
  /** Consecutive calendar days completed */
  streakCount: number;
  /** Highest daily challenge streak reached */
  bestStreak: number;
  /** Total lifetime Daily Challenges completed */
  totalCompleted: number;
  /** Recent completed YYYY-MM-DD keys for history and UI calendar display */
  completedDateKeys: string[];
}

export interface StarChestsState {
  claimedChestIds: string[];
}

export interface BoosterDefinition {
  id: BoosterId;
  name: string;
  shortName: string;
  description: string;
  priceCoins: number;
  applicableMode: GameMode | 'both';
}

export interface DailyRewardDayDefinition {
  dayNumber: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  title: string;
  coins: number;
  boosters: Partial<BoosterInventory>;
}

export interface StarChestDefinition {
  id: string;
  title: string;
  description: string;
  requiredStars: number;
  coins: number;
  boosters: Partial<BoosterInventory>;
}
