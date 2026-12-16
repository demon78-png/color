import type {
  BoosterDefinition,
  BoosterId,
  BoosterInventory,
  DailyChallengeState,
  DailyRewardsState,
  EconomyState,
  StarChestsState,
} from '../types/economy';
import type { LevelStarRating } from '../types/level';

export const INITIAL_COIN_BALANCE = 250;
export const FIRST_CLEAR_COIN_REWARD = 25;
export const DAILY_CHALLENGE_COIN_REWARD = 50;

/**
 * Cumulative star-tier bonus coins per level (awarded at most once per tier per level).
 * Tier 1 = +0 coins (base 25 on first clear), Tier 2 = +5 coins, Tier 3 = +10 coins total.
 */
export const CUMULATIVE_STAR_BONUS_COINS: Record<LevelStarRating, number> = {
  0: 0,
  1: 0,
  2: 5,
  3: 10,
};

export const BOOSTER_PRICES: Record<BoosterId, number> = {
  undo: 20,
  hint: 30,
  extra_bottle: 100,
  extra_tube: 100,
};

export const INITIAL_BOOSTER_INVENTORY: BoosterInventory = {
  undo: 3,
  hint: 2,
  extra_bottle: 1,
  extra_tube: 1,
};

export const MAX_TRANSACTION_HISTORY = 100;
export const MAX_PROCESSED_REWARD_KEYS = 2500;

export const BOOSTER_DEFINITIONS: Record<BoosterId, BoosterDefinition> = {
  undo: {
    id: 'undo',
    name: 'Undo Move',
    shortName: 'Undo',
    description: 'Rewind your last pour or ball move cleanly.',
    priceCoins: BOOSTER_PRICES.undo,
    applicableMode: 'both',
  },
  hint: {
    id: 'hint',
    name: 'Smart Hint',
    shortName: 'Hint',
    description: 'Highlights a helpful valid move toward solving the puzzle.',
    priceCoins: BOOSTER_PRICES.hint,
    applicableMode: 'both',
  },
  extra_bottle: {
    id: 'extra_bottle',
    name: 'Extra Bottle',
    shortName: 'Extra Bottle',
    description: 'Adds an empty bottle to give extra pouring room in Water Sort.',
    priceCoins: BOOSTER_PRICES.extra_bottle,
    applicableMode: 'water',
  },
  extra_tube: {
    id: 'extra_tube',
    name: 'Extra Tube',
    shortName: 'Extra Tube',
    description: 'Adds an empty tube to create extra maneuvering room in Ball Sort.',
    priceCoins: BOOSTER_PRICES.extra_tube,
    applicableMode: 'ball',
  },
};

export const BOOSTER_LIST: BoosterDefinition[] = [
  BOOSTER_DEFINITIONS.undo,
  BOOSTER_DEFINITIONS.hint,
  BOOSTER_DEFINITIONS.extra_bottle,
  BOOSTER_DEFINITIONS.extra_tube,
];

export function createInitialBoosterInventory(): BoosterInventory {
  return { ...INITIAL_BOOSTER_INVENTORY };
}

export function createInitialEconomyState(): EconomyState {
  return {
    transactions: [],
    processedRewardKeys: [],
  };
}

export function createInitialDailyRewardsState(): DailyRewardsState {
  return {
    lastClaimDateKey: null,
    streakCount: 0,
    cycleDayIndex: 0,
    totalClaims: 0,
    lastClaimedCycleDay: null,
  };
}

export function createInitialDailyChallengeState(): DailyChallengeState {
  return {
    lastCompletedDateKey: null,
    streakCount: 0,
    bestStreak: 0,
    totalCompleted: 0,
    completedDateKeys: [],
  };
}

export function createInitialStarChestsState(): StarChestsState {
  return {
    claimedChestIds: [],
  };
}
