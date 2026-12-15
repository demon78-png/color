import type { DailyRewardDayDefinition, DailyRewardsState, EconomyTransaction } from '../types/economy';
import type { PlayerProfile } from '../types/profile';
import { grantBoosters } from '../economy/boosterService';
import { createInitialDailyRewardsState } from '../economy/economyConfig';
import { awardCoins } from '../economy/economyService';
import { DAILY_REWARD_CYCLE } from './rewardDefinitions';

export type DailyDayCardState = 'claimed_cycle' | 'claimable' | 'upcoming' | 'next_up';

export interface DailyRewardDayStatus {
  definition: DailyRewardDayDefinition;
  state: DailyDayCardState;
}

export interface DailyRewardStatus {
  todayKey: string;
  canClaim: boolean;
  reason: 'claimable' | 'already_claimed_today' | 'clock_mismatch';
  currentDayIndex: number;
  currentDayNumber: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  effectiveStreakCount: number;
  streakWasReset: boolean;
  totalClaims: number;
  lastClaimDateKey: string | null;
  activeReward: DailyRewardDayDefinition;
  days: DailyRewardDayStatus[];
}

export interface DailyRewardClaimResult {
  ok: boolean;
  profile: PlayerProfile;
  claimedDayNumber?: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  coinsAwarded: number;
  boostersAwarded: Partial<Record<'undo' | 'hint' | 'extra_bottle' | 'extra_tube', number>>;
  streakCount: number;
  transaction?: EconomyTransaction;
  error?: string;
}

/**
 * Formats a Date into a local calendar key (YYYY-MM-DD) without UTC day-shift bugs.
 */
export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isValidLocalDateKey(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const probe = new Date(year, month - 1, day, 12, 0, 0, 0);
  return (
    probe.getFullYear() === year &&
    probe.getMonth() === month - 1 &&
    probe.getDate() === day
  );
}

/**
 * Computes whole local calendar days between two YYYY-MM-DD keys using local noon
 * so Daylight Saving Time transitions (23h / 25h days) never shift the day diff.
 */
export function diffLocalCalendarDays(fromKey: string, toKey: string): number {
  const [fy, fm, fd] = fromKey.split('-').map(Number);
  const [ty, tm, td] = toKey.split('-').map(Number);
  const fromUtcNoon = Date.UTC(fy, fm - 1, fd, 12, 0, 0, 0);
  const toUtcNoon = Date.UTC(ty, tm - 1, td, 12, 0, 0, 0);
  return Math.round((toUtcNoon - fromUtcNoon) / 86_400_000);
}

export function getSafeDailyRewardsState(profile: PlayerProfile): DailyRewardsState {
  const base = createInitialDailyRewardsState();
  if (!profile.dailyRewards) return base;
  const raw = profile.dailyRewards;
  const cycleDayIndex =
    typeof raw.cycleDayIndex === 'number' && Number.isInteger(raw.cycleDayIndex)
      ? ((raw.cycleDayIndex % DAILY_REWARD_CYCLE.length) + DAILY_REWARD_CYCLE.length) %
        DAILY_REWARD_CYCLE.length
      : 0;
  const streakCount =
    typeof raw.streakCount === 'number' && Number.isFinite(raw.streakCount)
      ? Math.max(0, Math.floor(raw.streakCount))
      : 0;
  const totalClaims =
    typeof raw.totalClaims === 'number' && Number.isFinite(raw.totalClaims)
      ? Math.max(0, Math.floor(raw.totalClaims))
      : 0;

  return {
    lastClaimDateKey: isValidLocalDateKey(raw.lastClaimDateKey)
      ? raw.lastClaimDateKey
      : null,
    streakCount,
    cycleDayIndex,
    totalClaims,
    lastClaimedCycleDay:
      typeof raw.lastClaimedCycleDay === 'number' &&
      raw.lastClaimedCycleDay >= 1 &&
      raw.lastClaimedCycleDay <= 7
        ? raw.lastClaimedCycleDay
        : null,
  };
}

export function getDailyRewardStatus(
  profile: PlayerProfile,
  nowDate: Date = new Date(),
): DailyRewardStatus {
  const todayKey = getLocalDateKey(nowDate);
  const state = getSafeDailyRewardsState(profile);

  let canClaim = true;
  let reason: DailyRewardStatus['reason'] = 'claimable';
  let currentDayIndex = state.cycleDayIndex;
  let effectiveStreakCount = state.streakCount;
  let streakWasReset = false;

  if (state.lastClaimDateKey) {
    const dayDiff = diffLocalCalendarDays(state.lastClaimDateKey, todayKey);
    if (dayDiff === 0) {
      canClaim = false;
      reason = 'already_claimed_today';
    } else if (dayDiff < 0) {
      canClaim = false;
      reason = 'clock_mismatch';
    } else if (dayDiff > 1) {
      // Missed one or more calendar days: reset consecutive streak and cycle back to Day 1
      effectiveStreakCount = 0;
      currentDayIndex = 0;
      streakWasReset = true;
    }
  }

  const activeReward = DAILY_REWARD_CYCLE[currentDayIndex];
  const days: DailyRewardDayStatus[] = DAILY_REWARD_CYCLE.map((definition, idx) => {
    let cardState: DailyDayCardState = 'upcoming';
    if (canClaim) {
      if (idx < currentDayIndex) cardState = 'claimed_cycle';
      else if (idx === currentDayIndex) cardState = 'claimable';
    } else {
      // Already claimed today: cycleDayIndex points to tomorrow's reward unless just wrapped to 0
      const completedWithinCurrentCycle =
        state.lastClaimedCycleDay !== null && state.lastClaimedCycleDay === 7
          ? 7
          : currentDayIndex;
      if (idx < completedWithinCurrentCycle) cardState = 'claimed_cycle';
      else if (
        state.lastClaimedCycleDay !== 7 &&
        idx === currentDayIndex
      ) {
        cardState = 'next_up';
      }
    }
    return {
      definition,
      state: cardState,
    };
  });

  return {
    todayKey,
    canClaim,
    reason,
    currentDayIndex,
    currentDayNumber: activeReward.dayNumber,
    effectiveStreakCount,
    streakWasReset,
    totalClaims: state.totalClaims,
    lastClaimDateKey: state.lastClaimDateKey,
    activeReward,
    days,
  };
}

export function claimDailyReward(
  profile: PlayerProfile,
  nowDate: Date = new Date(),
): DailyRewardClaimResult {
  const status = getDailyRewardStatus(profile, nowDate);
  const nowIso = nowDate.toISOString();

  if (!status.canClaim) {
    return {
      ok: false,
      profile,
      coinsAwarded: 0,
      boostersAwarded: {},
      streakCount: status.effectiveStreakCount,
      error:
        status.reason === 'already_claimed_today'
          ? 'Daily reward has already been claimed today.'
          : 'Device date precedes your previous claim date.',
    };
  }

  const reward = status.activeReward;
  const idempotencyKey = `daily_reward:${status.todayKey}`;

  const coinResult = awardCoins(profile, {
    amount: reward.coins,
    source: 'daily_reward',
    rewardId: `daily_day_${reward.dayNumber}`,
    idempotencyKey,
    nowIso,
  });

  if (!coinResult.ok) {
    return {
      ok: false,
      profile,
      coinsAwarded: 0,
      boostersAwarded: {},
      streakCount: status.effectiveStreakCount,
      error: coinResult.error ?? 'Daily reward already claimed.',
    };
  }

  const withBoosters = grantBoosters(coinResult.profile, reward.boosters, nowIso);
  const nextStreak = status.effectiveStreakCount + 1;
  const nextCycleIndex = (status.currentDayIndex + 1) % DAILY_REWARD_CYCLE.length;
  const currentState = getSafeDailyRewardsState(profile);

  const updatedProfile: PlayerProfile = {
    ...withBoosters,
    lastActiveIso: nowIso,
    statistics: {
      ...withBoosters.statistics,
      currentStreakDays: nextStreak,
    },
    dailyRewards: {
      lastClaimDateKey: status.todayKey,
      streakCount: nextStreak,
      cycleDayIndex: nextCycleIndex,
      totalClaims: currentState.totalClaims + 1,
      lastClaimedCycleDay: reward.dayNumber,
    },
  };

  return {
    ok: true,
    profile: updatedProfile,
    claimedDayNumber: reward.dayNumber,
    coinsAwarded: reward.coins,
    boostersAwarded: { ...reward.boosters },
    streakCount: nextStreak,
    transaction: coinResult.transaction,
  };
}
