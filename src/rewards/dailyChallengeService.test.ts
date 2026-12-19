import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DAILY_CHALLENGE_COIN_REWARD } from '../economy/economyConfig';
import { validateGeneratedLevelConfiguration } from '../game/level-generation/levelValidator';
import { verifyPuzzleSolvability } from '../game/level-generation/solvabilitySolver';
import { createDefaultPlayerProfile } from '../systems/profileManager';
import {
  clearDailyChallengeCache,
  completeDailyChallengeInProfile,
  formatCountdownToMidnight,
  getDailyChallengeBoardProgress,
  getDailyChallengeDefinition,
  getDailyChallengeModeForDateKey,
  getDailyChallengeStatus,
  getMsUntilNextLocalMidnight,
  getSafeDailyChallengeState,
  parseLocalDateKeyAtNoon,
} from './dailyChallengeService';
import { diffLocalCalendarDays } from './dailyRewardsService';
import {
  clearActiveRun,
  loadActiveBallRun,
  loadActiveWaterRun,
  saveActiveBallRun,
  saveActiveWaterRun,
} from '../storage/activeRunStorage';
import { createInitialBallSortState } from '../game/ball-sort/ballSortEngine';
import { createInitialWaterSortState } from '../game/water-sort/waterSortEngine';
import { saveProfileToStorage } from '../storage/saveSystem';
import { XP_REWARDS } from '../profile/playerProgressionService';

interface TestStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

function createMemoryStorage(): TestStorage {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
  };
}

describe('dailyChallengeService', () => {
  it('deterministically generates solvable alternating Water and Ball puzzles offline', () => {
    clearDailyChallengeCache();
    const dayA = '2026-08-14';
    const dayB = '2026-08-15';

    const defA1 = getDailyChallengeDefinition(dayA);
    clearDailyChallengeCache();
    const defA2 = getDailyChallengeDefinition(dayA);
    const defB = getDailyChallengeDefinition(dayB);

    assert.equal(defA1.seed, defA2.seed);
    assert.deepEqual(defA1.containers, defA2.containers);
    assert.notEqual(
      getDailyChallengeModeForDateKey(dayA),
      getDailyChallengeModeForDateKey(dayB),
    );
    assert.equal(defA1.rewardCoins, DAILY_CHALLENGE_COIN_REWARD);

    for (const def of [defA1, defB]) {
      const validation = validateGeneratedLevelConfiguration(def.containers, {
        mode: def.mode,
        capacity: def.capacity,
      });
      assert.equal(validation.valid, true, validation.reason);
      const solvable = verifyPuzzleSolvability(def.mode, def.containers, def.capacity, {
        maxVisitedStates: 20000,
        maxTimeMs: 300,
      });
      assert.equal(solvable.status, 'solvable');
    }
  });

  it('awards +50 coins and +75 XP once per local date and never duplicates on same-day replay', () => {
    const profile = createDefaultPlayerProfile('2026-08-15T10:00:00.000Z');
    const startingCoins = profile.coinBalance;

    const first = completeDailyChallengeInProfile(
      profile,
      '2026-08-15',
      22,
      '2026-08-15T10:05:00.000Z',
    );
    assert.equal(first.ok, true);
    assert.equal(first.alreadyClaimedToday, false);
    assert.equal(first.coinsAwarded, 50);
    assert.equal(first.xpAwarded, XP_REWARDS.DAILY_CHALLENGE_CLEAR);
    assert.equal(first.streakCount, 1);
    assert.equal(first.totalCompleted, 1);
    assert.equal(first.profile.coinBalance, startingCoins + 50);
    assert.equal(
      first.profile.xpProgression?.totalXp,
      XP_REWARDS.DAILY_CHALLENGE_CLEAR,
    );

    // Same-day replay awards 0 duplicate coins, 0 duplicate XP, and keeps streak/totalCompleted unchanged
    const replay = completeDailyChallengeInProfile(
      first.profile,
      '2026-08-15',
      18,
      '2026-08-15T12:00:00.000Z',
    );
    assert.equal(replay.ok, true);
    assert.equal(replay.alreadyClaimedToday, true);
    assert.equal(replay.coinsAwarded, 0);
    assert.equal(replay.xpAwarded, 0);
    assert.equal(replay.streakCount, 1);
    assert.equal(replay.totalCompleted, 1);
    assert.equal(replay.profile.coinBalance, startingCoins + 50);
    assert.equal(
      replay.profile.xpProgression?.totalXp,
      XP_REWARDS.DAILY_CHALLENGE_CLEAR,
    );
  });

  it('tracks consecutive calendar streaks, resets on gap, and pays daily_streak_7 (+400 coins & +300 XP) once at 7 days', () => {
    let profile = createDefaultPlayerProfile('2026-08-01T10:00:00.000Z');
    const startingCoins = profile.coinBalance;

    const days = [
      '2026-08-01',
      '2026-08-02',
      '2026-08-03',
      '2026-08-04',
      '2026-08-05',
      '2026-08-06',
      '2026-08-07',
    ];

    for (let i = 0; i < days.length; i += 1) {
      const res = completeDailyChallengeInProfile(
        profile,
        days[i],
        20,
        `${days[i]}T10:00:00.000Z`,
      );
      profile = res.profile;
      assert.equal(res.streakCount, i + 1);
      if (i < 6) {
        assert.equal(res.achievementCoinsAwarded, 0);
        assert.equal(res.xpAwarded, XP_REWARDS.DAILY_CHALLENGE_CLEAR);
        assert.equal(profile.achievements.daily_streak_7.unlocked, false);
      } else {
        assert.equal(res.achievementCoinsAwarded, 400);
        assert.equal(res.xpAwarded, XP_REWARDS.DAILY_CHALLENGE_CLEAR + 300);
        assert.equal(profile.achievements.daily_streak_7.unlocked, true);
        assert.equal(res.newlyUnlockedAchievements[0]?.id, 'daily_streak_7');
      }
    }

    assert.equal(profile.coinBalance, startingCoins + 7 * 50 + 400);
    assert.equal(
      profile.xpProgression?.totalXp,
      7 * XP_REWARDS.DAILY_CHALLENGE_CLEAR + 300,
    );
    // Daily Login Rewards streak stays completely independent
    assert.equal(profile.dailyRewards.streakCount, 0);

    // Gap day status clearly indicates missed day & reset_after_gap while preserving bestStreak = 7
    const gapStatusBefore = getDailyChallengeStatus(
      profile,
      new Date(2026, 7, 9, 9, 0, 0),
    );
    assert.equal(gapStatusBefore.streakState, 'reset_after_gap');
    assert.equal(gapStatusBefore.streakCount, 0);
    assert.equal(gapStatusBefore.bestStreak, 7);
    assert.equal(gapStatusBefore.streakAchievement.unlocked, true);
    const missedDay = gapStatusBefore.recentDays.find((d) => d.dateKey === '2026-08-08');
    assert.equal(missedDay?.missed, true);

    // Skipping a day resets current streak to 1 while preserving bestStreak = 7 and not re-paying achievement
    const afterGap = completeDailyChallengeInProfile(
      profile,
      '2026-08-09',
      19,
      '2026-08-09T10:00:00.000Z',
    );
    assert.equal(afterGap.streakCount, 1);
    assert.equal(afterGap.bestStreak, 7);
    assert.equal(afterGap.achievementCoinsAwarded, 0);
    assert.equal(afterGap.xpAwarded, XP_REWARDS.DAILY_CHALLENGE_CLEAR);
    assert.equal(afterGap.profile.coinBalance, startingCoins + 7 * 50 + 400 + 50);

    const status = getDailyChallengeStatus(
      afterGap.profile,
      new Date(2026, 7, 9, 14, 0, 0),
    );
    assert.equal(status.completedToday, true);
    assert.equal(status.streakState, 'completed_today');
    assert.equal(status.streakCount, 1);
    assert.equal(status.bestStreak, 7);
    assert.equal(status.recentDays.length, 7);
    assert.equal(status.recentDays[6]?.completed, true);
    assert.equal(status.upcomingDays.length, 3);
    assert.notEqual(status.mode, status.upcomingDays[0]?.mode);
  });

  it('rejects device clock rollbacks earlier than lastCompletedDateKey without corrupting streak or coins', () => {
    let profile = createDefaultPlayerProfile('2026-08-10T10:00:00.000Z');
    for (const key of ['2026-08-10', '2026-08-11', '2026-08-12']) {
      profile = completeDailyChallengeInProfile(
        profile,
        key,
        20,
        `${key}T12:00:00.000Z`,
        key,
      ).profile;
    }
    const coinsBefore = profile.coinBalance;
    const xpBefore = profile.xpProgression?.totalXp ?? 0;

    // Device clock rolled back to 2026-08-09 (earlier than lastCompletedDateKey = 2026-08-12)
    const rollbackStatus = getDailyChallengeStatus(
      profile,
      new Date(2026, 7, 9, 12, 0, 0),
    );
    assert.equal(rollbackStatus.clockMismatch, true);
    assert.equal(rollbackStatus.streakState, 'clock_mismatch');
    assert.equal(rollbackStatus.streakCount, 3);
    assert.equal(rollbackStatus.bestStreak, 3);

    const rollbackClaim = completeDailyChallengeInProfile(
      profile,
      '2026-08-09',
      15,
      '2026-08-09T12:00:00.000Z',
      '2026-08-09',
    );
    assert.equal(rollbackClaim.ok, false);
    assert.equal(rollbackClaim.errorCode, 'clock_rollback');
    assert.equal(rollbackClaim.coinsAwarded, 0);
    assert.equal(rollbackClaim.xpAwarded, 0);
    assert.equal(rollbackClaim.streakCount, 3);
    assert.equal(rollbackClaim.bestStreak, 3);
    assert.equal(rollbackClaim.profile.coinBalance, coinsBefore);
    assert.equal(rollbackClaim.profile.xpProgression?.totalXp ?? 0, xpBefore);
  });

  it('rejects stale/expired and future challenge date keys after local midnight rollover while preserving prior history', () => {
    const profile = createDefaultPlayerProfile('2026-08-15T10:00:00.000Z');
    const day1 = completeDailyChallengeInProfile(
      profile,
      '2026-08-15',
      21,
      '2026-08-15T23:50:00.000Z',
      '2026-08-15',
    );
    assert.equal(day1.ok, true);
    const coinsAfterDay1 = day1.profile.coinBalance;

    // Attempting to credit yesterday's board after local midnight rolled to 2026-08-16 must fail cleanly
    const expired = completeDailyChallengeInProfile(
      day1.profile,
      '2026-08-15',
      18,
      '2026-08-16T00:02:00.000Z',
      '2026-08-16',
    );
    assert.equal(expired.ok, false);
    assert.equal(expired.errorCode, 'expired');
    assert.equal(expired.coinsAwarded, 0);
    assert.equal(expired.profile.coinBalance, coinsAfterDay1);
    assert.match(expired.error ?? '', /expired at local midnight/i);

    // Attempting to claim tomorrow's board early must also fail cleanly
    const future = completeDailyChallengeInProfile(
      day1.profile,
      '2026-08-17',
      15,
      '2026-08-16T10:00:00.000Z',
      '2026-08-16',
    );
    assert.equal(future.ok, false);
    assert.equal(future.errorCode, 'future_date');
    assert.equal(future.coinsAwarded, 0);
    assert.equal(future.profile.coinBalance, coinsAfterDay1);
    assert.match(future.error ?? '', /future local date/i);

    // Completing today's rolled-over board still continues streak = 2 and keeps previous day intact
    const day2StatusBefore = getDailyChallengeStatus(
      day1.profile,
      new Date(2026, 7, 16, 0, 5, 0),
    );
    assert.equal(day2StatusBefore.todayKey, '2026-08-16');
    assert.equal(day2StatusBefore.completedToday, false);
    assert.equal(day2StatusBefore.streakState, 'active_at_risk');
    assert.equal(day2StatusBefore.streakCount, 1);

    const day2 = completeDailyChallengeInProfile(
      day1.profile,
      '2026-08-16',
      20,
      '2026-08-16T00:10:00.000Z',
      '2026-08-16',
    );
    assert.equal(day2.ok, true);
    assert.equal(day2.coinsAwarded, 50);
    assert.equal(day2.streakCount, 2);
    assert.equal(day2.totalCompleted, 2);
    assert.deepEqual(day2.profile.dailyChallenge?.completedDateKeys, [
      '2026-08-15',
      '2026-08-16',
    ]);
  });

  it('handles DST spring-forward and fall-back calendar dates consistently', () => {
    // US spring-forward (23h day) & fall-back (25h day)
    assert.equal(diffLocalCalendarDays('2026-03-07', '2026-03-08'), 1);
    assert.equal(diffLocalCalendarDays('2026-03-08', '2026-03-09'), 1);
    assert.equal(diffLocalCalendarDays('2026-10-31', '2026-11-01'), 1);
    assert.equal(diffLocalCalendarDays('2026-11-01', '2026-11-02'), 1);

    let profile = createDefaultPlayerProfile('2026-03-07T10:00:00.000Z');
    for (const dateKey of ['2026-03-07', '2026-03-08', '2026-03-09']) {
      const outcome = completeDailyChallengeInProfile(
        profile,
        dateKey,
        20,
        `${dateKey}T12:00:00.000Z`,
        dateKey,
      );
      assert.equal(outcome.ok, true);
      profile = outcome.profile;
    }
    assert.equal(profile.dailyChallenge?.streakCount, 3);
    assert.equal(profile.dailyChallenge?.bestStreak, 3);
  });

  it('prevents duplicate payout when reward idempotency key already exists in save history', () => {
    const base = createDefaultPlayerProfile('2026-08-20T10:00:00.000Z');
    const preClaimed = {
      ...base,
      economy: {
        ...base.economy,
        processedRewardKeys: [
          ...base.economy.processedRewardKeys,
          'daily_challenge:2026-08-20',
        ],
      },
    };
    const coinsBefore = preClaimed.coinBalance;
    const attempt = completeDailyChallengeInProfile(
      preClaimed,
      '2026-08-20',
      17,
      '2026-08-20T12:00:00.000Z',
      '2026-08-20',
    );
    assert.equal(attempt.ok, true);
    assert.equal(attempt.alreadyClaimedToday, true);
    assert.equal(attempt.coinsAwarded, 0);
    assert.equal(attempt.xpAwarded, 0);
    assert.equal(attempt.profile.coinBalance, coinsBefore);
  });

  it('sanitizes partial or legacy V0/V1 dailyChallenge saves safely while preserving bestStreak', () => {
    const base = createDefaultPlayerProfile('2026-08-20T10:00:00.000Z');
    const legacyMissing = {
      ...base,
      dailyChallenge: undefined,
    };
    const safeMissing = getSafeDailyChallengeState(legacyMissing);
    assert.equal(safeMissing.streakCount, 0);
    assert.equal(safeMissing.bestStreak, 0);
    assert.deepEqual(safeMissing.completedDateKeys, []);

    const partial = {
      ...base,
      dailyChallenge: {
        lastCompletedDateKey: 'bad-date',
        streakCount: 2,
        bestStreak: 9,
        totalCompleted: 1,
        completedDateKeys: ['2026-08-19', 'invalid', '2026-08-19'],
      },
    };
    const safePartial = getSafeDailyChallengeState(partial);
    assert.equal(safePartial.bestStreak, 9);
    assert.equal(safePartial.lastCompletedDateKey, '2026-08-19');
    assert.deepEqual(safePartial.completedDateKeys, ['2026-08-19']);
    assert.equal(safePartial.totalCompleted, 1);
  });

  it('blocks stale multi-tab Daily Challenge save overwrites via revision conflict protection', () => {
    const storage = createMemoryStorage();
    const base = createDefaultPlayerProfile('2026-08-21T10:00:00.000Z');
    const initial = saveProfileToStorage(base, storage, {
      writerId: 'TAB-A',
      expectedRevision: 0,
    });
    assert.equal(initial.ok, true);

    // Tab B claims today's Daily Challenge and advances saveRevision to 2
    const tabBOutcome = completeDailyChallengeInProfile(
      base,
      '2026-08-21',
      18,
      '2026-08-21T11:00:00.000Z',
      '2026-08-21',
    );
    const tabBSave = saveProfileToStorage(tabBOutcome.profile, storage, {
      writerId: 'TAB-B',
      expectedRevision: initial.saveRevision,
    });
    assert.equal(tabBSave.ok, true);

    // Tab A still holds stale expectedRevision and tries to claim again -> conflict detected!
    const tabAOutcome = completeDailyChallengeInProfile(
      base,
      '2026-08-21',
      22,
      '2026-08-21T11:05:00.000Z',
      '2026-08-21',
    );
    const tabASave = saveProfileToStorage(tabAOutcome.profile, storage, {
      writerId: 'TAB-A',
      expectedRevision: initial.saveRevision,
    });
    assert.equal(tabASave.ok, false);
    assert.equal(tabASave.conflictDetected, true);
  });

  it('restores active daily challenge runs strictly matching dateKey, seed, and playerId', () => {
    const storage = createMemoryStorage();
    const waterDef = getDailyChallengeDefinition('2026-08-14'); // water
    const ballDef = getDailyChallengeDefinition('2026-08-15'); // ball
    const waterState = {
      ...createInitialWaterSortState({
        levelNumber: 1,
        capacity: waterDef.capacity,
        bottles: waterDef.containers,
      }),
      moves: 3,
    };

    saveActiveWaterRun(
      {
        playerId: 'P-TEST',
        slot: 'daily_challenge',
        seed: waterDef.seed,
        dateKey: waterDef.dateKey,
        state: waterState,
      },
      storage,
    );

    const restored = loadActiveWaterRun(
      {
        playerId: 'P-TEST',
        slot: 'daily_challenge',
        levelNumber: 1,
        seed: waterDef.seed,
        dateKey: waterDef.dateKey,
        capacity: waterDef.capacity,
        expectedStartingBottles: waterDef.containers,
      },
      storage,
    );
    assert.ok(restored);
    assert.equal(restored.moves, 3);

    // Wrong dateKey must reject restoration cleanly
    const wrongDate = loadActiveWaterRun(
      {
        playerId: 'P-TEST',
        slot: 'daily_challenge',
        levelNumber: 1,
        seed: waterDef.seed,
        dateKey: '2026-08-16',
        capacity: waterDef.capacity,
        expectedStartingBottles: waterDef.containers,
      },
      storage,
    );
    assert.equal(wrongDate, null);

    // Ball run slot check as well
    const ballState = {
      ...createInitialBallSortState({
        levelNumber: 1,
        capacity: ballDef.capacity,
        tubes: ballDef.containers,
      }),
      moves: 2,
    };
    saveActiveBallRun(
      {
        playerId: 'P-TEST',
        slot: 'daily_challenge',
        seed: ballDef.seed,
        dateKey: ballDef.dateKey,
        state: ballState,
      },
      storage,
    );
    const restoredBall = loadActiveBallRun(
      {
        playerId: 'P-TEST',
        slot: 'daily_challenge',
        levelNumber: 1,
        seed: ballDef.seed,
        dateKey: ballDef.dateKey,
        capacity: ballDef.capacity,
        expectedStartingTubes: ballDef.containers,
      },
      storage,
    );
    assert.ok(restoredBall);
    assert.equal(restoredBall.moves, 2);
    clearActiveRun('daily_challenge', storage);
  });

  it('computes board completion progress and midnight countdown labels accurately', () => {
    const waterProgress = getDailyChallengeBoardProgress(
      'water',
      [
        ['crimson', 'crimson', 'crimson', 'crimson'],
        ['azure', 'emerald', 'azure', 'emerald'],
        ['emerald', 'azure', 'emerald', 'azure'],
        [],
      ],
      4,
    );
    assert.equal(waterProgress.completedContainers, 1);
    assert.equal(waterProgress.totalColorContainers, 3);
    assert.equal(waterProgress.percentComplete, 33);

    assert.equal(formatCountdownToMidnight(5 * 3_600_000 + 8 * 60_000), '5h 08m');
    assert.equal(formatCountdownToMidnight(12 * 60_000 + 4_000), '12m 04s');
    assert.equal(formatCountdownToMidnight(9_000), '9s');
    assert.equal(formatCountdownToMidnight(-100), '0s');
  });

  it('computes accurate local-midnight rollover delays and validates date-key parsing', () => {
    const justBeforeMidnight = new Date(2026, 7, 15, 23, 59, 45, 500);
    assert.equal(getMsUntilNextLocalMidnight(justBeforeMidnight), 14_500);

    const parsed = parseLocalDateKeyAtNoon('2026-08-15');
    assert.ok(parsed);
    assert.equal(parsed.getFullYear(), 2026);
    assert.equal(parsed.getMonth(), 7);
    assert.equal(parsed.getDate(), 15);
    assert.equal(parsed.getHours(), 12);

    assert.equal(parseLocalDateKeyAtNoon('2026-02-30'), null);
    assert.equal(parseLocalDateKeyAtNoon('bad-date'), null);
  });
});
