import test from 'node:test';
import assert from 'node:assert/strict';
import { formatAchievementUnlockSummary } from '../game/shared/gameplayPolish';
import {
  backfillUnlockedAchievementRewards,
  completeBallSortLevel,
  completeWaterSortLevel,
  createDefaultPlayerProfile,
  recordActivePlayTime,
  selectModeLevel,
  setActiveGameMode,
  updatePlayerDisplayName,
  updatePlayerSettings,
} from './profileManager';

test('default profile initializes locally without registration', () => {
  const profile = createDefaultPlayerProfile('2026-12-12T00:00:00.000Z');
  assert.ok(profile.playerId.startsWith('CSG-'));
  assert.equal(profile.coinBalance, 250);
  assert.equal(profile.progression.water.currentLevel, 1);
  assert.equal(profile.progression.ball.currentLevel, 1);
});

test('updates settings, display name, active mode, and clamps unlocked level selection', () => {
  let profile = createDefaultPlayerProfile();
  profile = updatePlayerSettings(profile, { soundEnabled: false, colorblindLabels: true });
  assert.equal(profile.settings.soundEnabled, false);
  assert.equal(profile.settings.colorblindLabels, true);

  profile = updatePlayerDisplayName(profile, '  Astra  ');
  assert.equal(profile.displayName, 'Astra');

  profile = setActiveGameMode(profile, 'ball');
  assert.equal(profile.activeMode, 'ball');

  // Cannot jump past highestUnlockedLevel (which is 1 initially)
  profile = selectModeLevel(profile, 'ball', 99);
  assert.equal(profile.progression.ball.currentLevel, 1);
});

test('reports and pays newly unlocked achievements once with configured rewardCoins without duplicate payouts', () => {
  const startProfile = createDefaultPlayerProfile('2026-12-15T00:00:00.000Z');

  const waterFirst = completeWaterSortLevel(startProfile, 1, 5, 5, '2026-12-15T00:01:00.000Z');
  assert.equal(waterFirst.coinsAwarded, 35);
  assert.equal(waterFirst.firstClearCoinsAwarded, 25);
  assert.equal(waterFirst.starBonusCoinsAwarded, 10);
  assert.equal(waterFirst.achievementCoinsAwarded, 50);
  assert.equal(waterFirst.profile.coinBalance, 335);
  assert.deepEqual(
    waterFirst.newlyUnlockedAchievements?.map((a) => ({ id: a.id, rewardCoins: a.rewardCoins })),
    [{ id: 'first_pour', rewardCoins: 50 }],
  );
  assert.equal(
    formatAchievementUnlockSummary(waterFirst.newlyUnlockedAchievements ?? []),
    'First Ripple (+50 coins)',
  );

  const waterReplay = completeWaterSortLevel(waterFirst.profile, 1, 5, 5, '2026-12-15T00:02:00.000Z');
  assert.equal(waterReplay.coinsAwarded, 0);
  assert.equal(waterReplay.achievementCoinsAwarded, 0);
  assert.deepEqual(waterReplay.newlyUnlockedAchievements, []);
  assert.equal(waterReplay.profile.coinBalance, 335);

  const ballFirst = completeBallSortLevel(waterReplay.profile, 1, 5, 5, '2026-12-15T00:03:00.000Z');
  assert.equal(ballFirst.coinsAwarded, 35);
  assert.equal(ballFirst.achievementCoinsAwarded, 50);
  assert.equal(ballFirst.profile.coinBalance, 420);
  assert.deepEqual(
    ballFirst.newlyUnlockedAchievements?.map((a) => ({ id: a.id, rewardCoins: a.rewardCoins })),
    [{ id: 'first_drop', rewardCoins: 50 }],
  );
  assert.equal(
    formatAchievementUnlockSummary(ballFirst.newlyUnlockedAchievements ?? []),
    'Perfect Alignment (+50 coins)',
  );
  assert.equal(ballFirst.profile.economy.transactions.length, 6);
  assert.equal(
    ballFirst.profile.economy.processedRewardKeys.includes('achievement:first_pour'),
    true,
  );
  assert.equal(
    ballFirst.profile.economy.processedRewardKeys.includes('achievement:first_drop'),
    true,
  );
});

test('M10: unlocks and pays dual_master when both Water Sort and Ball Sort reach level 10 unlocked', () => {
  let profile = createDefaultPlayerProfile('2026-12-15T00:00:00.000Z');
  for (let lvl = 1; lvl <= 9; lvl += 1) {
    profile = completeWaterSortLevel(profile, lvl, 8, 8, `2026-12-15T00:0${lvl}:00.000Z`).profile;
  }
  assert.equal(profile.progression.water.highestUnlockedLevel, 10);
  assert.equal(profile.achievements.dual_master.progress, 1);
  assert.equal(profile.achievements.dual_master.unlocked, false);

  for (let lvl = 1; lvl <= 8; lvl += 1) {
    profile = completeBallSortLevel(profile, lvl, 8, 8, `2026-12-15T01:0${lvl}:00.000Z`).profile;
  }
  assert.equal(profile.achievements.dual_master.progress, 1);
  assert.equal(profile.achievements.dual_master.unlocked, false);

  const beforeBall9Coins = profile.coinBalance;
  const ball9Outcome = completeBallSortLevel(profile, 9, 8, 8, '2026-12-15T01:09:00.000Z');
  assert.equal(ball9Outcome.profile.progression.ball.highestUnlockedLevel, 10);
  assert.equal(ball9Outcome.profile.achievements.dual_master.progress, 2);
  assert.equal(ball9Outcome.profile.achievements.dual_master.unlocked, true);
  assert.equal(ball9Outcome.achievementCoinsAwarded, 300);
  assert.equal(ball9Outcome.profile.coinBalance, beforeBall9Coins + 35 + 300);
  assert.ok(ball9Outcome.newlyUnlockedAchievements?.some((a) => a.id === 'dual_master'));
});

test('M10: backfillUnlockedAchievementRewards pays unpaid legacy unlocks once and never double-pays', () => {
  const legacyProfile = createDefaultPlayerProfile('2026-12-10T00:00:00.000Z');
  legacyProfile.coinBalance = 500;
  legacyProfile.achievements.first_pour = {
    ...legacyProfile.achievements.first_pour,
    progress: 1,
    unlocked: true,
    unlockedAtIso: '2026-12-10T01:00:00.000Z',
  };
  legacyProfile.achievements.first_drop = {
    ...legacyProfile.achievements.first_drop,
    progress: 1,
    unlocked: true,
    unlockedAtIso: '2026-12-10T02:00:00.000Z',
  };

  const firstPass = backfillUnlockedAchievementRewards(legacyProfile, '2026-12-15T12:00:00.000Z');
  assert.equal(firstPass.backfilledCount, 2);
  assert.equal(firstPass.coinsAwarded, 100);
  assert.equal(firstPass.profile.coinBalance, 600);

  const secondPass = backfillUnlockedAchievementRewards(firstPass.profile, '2026-12-15T12:05:00.000Z');
  assert.equal(secondPass.backfilledCount, 0);
  assert.equal(secondPass.coinsAwarded, 0);
  assert.equal(secondPass.profile.coinBalance, 600);
});

test('M10: recordActivePlayTime accumulates whole active seconds safely', () => {
  let profile = createDefaultPlayerProfile('2026-12-15T00:00:00.000Z');
  profile = recordActivePlayTime(profile, 0);
  assert.equal(profile.statistics.totalPlayTimeSeconds, 0);
  profile = recordActivePlayTime(profile, -10);
  assert.equal(profile.statistics.totalPlayTimeSeconds, 0);
  profile = recordActivePlayTime(profile, 42.9, '2026-12-15T00:01:00.000Z');
  assert.equal(profile.statistics.totalPlayTimeSeconds, 42);
  profile = recordActivePlayTime(profile, 18, '2026-12-15T00:02:00.000Z');
  assert.equal(profile.statistics.totalPlayTimeSeconds, 60);
});

