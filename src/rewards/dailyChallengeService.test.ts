import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DAILY_CHALLENGE_COIN_REWARD } from '../economy/economyConfig';
import { validateGeneratedLevelConfiguration } from '../game/level-generation/levelValidator';
import { verifyPuzzleSolvability } from '../game/level-generation/solvabilitySolver';
import { createDefaultPlayerProfile } from '../systems/profileManager';
import {
  clearDailyChallengeCache,
  completeDailyChallengeInProfile,
  getDailyChallengeDefinition,
  getDailyChallengeModeForDateKey,
  getDailyChallengeStatus,
  getMsUntilNextLocalMidnight,
  parseLocalDateKeyAtNoon,
} from './dailyChallengeService';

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

  it('awards +50 coins once per local date and never duplicates on same-day replay', () => {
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
    assert.equal(first.streakCount, 1);
    assert.equal(first.totalCompleted, 1);
    assert.equal(first.profile.coinBalance, startingCoins + 50);

    // Same-day replay awards 0 duplicate coins and keeps streak/totalCompleted unchanged
    const replay = completeDailyChallengeInProfile(
      first.profile,
      '2026-08-15',
      18,
      '2026-08-15T12:00:00.000Z',
    );
    assert.equal(replay.ok, true);
    assert.equal(replay.alreadyClaimedToday, true);
    assert.equal(replay.coinsAwarded, 0);
    assert.equal(replay.streakCount, 1);
    assert.equal(replay.totalCompleted, 1);
    assert.equal(replay.profile.coinBalance, startingCoins + 50);
  });

  it('tracks consecutive calendar streaks, resets on gap, and pays daily_streak_7 (+400) once at 7 days', () => {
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
        assert.equal(profile.achievements.daily_streak_7.unlocked, false);
      } else {
        assert.equal(res.achievementCoinsAwarded, 400);
        assert.equal(profile.achievements.daily_streak_7.unlocked, true);
        assert.equal(res.newlyUnlockedAchievements[0]?.id, 'daily_streak_7');
      }
    }

    assert.equal(profile.coinBalance, startingCoins + 7 * 50 + 400);
    // Daily Login Rewards streak stays completely independent
    assert.equal(profile.dailyRewards.streakCount, 0);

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
    assert.equal(afterGap.profile.coinBalance, startingCoins + 7 * 50 + 400 + 50);

    const status = getDailyChallengeStatus(
      afterGap.profile,
      new Date(2026, 7, 9, 14, 0, 0),
    );
    assert.equal(status.completedToday, true);
    assert.equal(status.streakCount, 1);
    assert.equal(status.bestStreak, 7);
    assert.equal(status.recentDays.length, 7);
    assert.equal(status.recentDays[6]?.completed, true);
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
