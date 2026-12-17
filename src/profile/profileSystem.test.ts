import test from 'node:test';
import assert from 'node:assert/strict';
import { getDailyChallengeStatus, completeDailyChallengeInProfile } from '../rewards/dailyChallengeService';
import {
  completeBallSortLevel,
  completeWaterSortLevel,
  createDefaultPlayerProfile,
  tryUpdatePlayerDisplayName,
  updateProfileCustomization,
} from '../systems/profileManager';
import {
  getPlayerLevelProgress,
  getTotalXpForLevelStart,
  getXpRequiredForNextLevel,
  syncProfileXpProgression,
} from './playerProgressionService';
import {
  getUnlockedCosmeticsSummary,
  resolveCustomizationWithUnlocks,
  validateDisplayName,
} from './profileCustomization';
import { computeProfileStatisticsSummary } from './profileStatistics';

test('M14: validateDisplayName enforces length, whitespace, punctuation, and safety rules', () => {
  assert.equal(validateDisplayName('  Nova_7  ').valid, true);
  assert.equal(validateDisplayName('  Nova   Prime ').normalized, 'Nova Prime');
  assert.equal(validateDisplayName("O'Connor-99.").valid, true);

  assert.equal(validateDisplayName('').valid, false);
  assert.equal(validateDisplayName('   ').valid, false);
  assert.equal(validateDisplayName('A').valid, false);
  assert.equal(validateDisplayName('---').valid, false);
  assert.equal(validateDisplayName('Player<script>').valid, false);
  assert.equal(validateDisplayName('A'.repeat(25)).valid, false);

  const profile = createDefaultPlayerProfile('2026-12-17T00:00:00.000Z');
  const invalidRes = tryUpdatePlayerDisplayName(profile, '<bad>');
  assert.equal(invalidRes.ok, false);
  assert.equal(invalidRes.profile.displayName, 'Puzzle Explorer');

  const validRes = tryUpdatePlayerDisplayName(profile, '  Prism  Ace ');
  assert.equal(validRes.ok, true);
  assert.equal(validRes.profile.displayName, 'Prism Ace');
});

test('M14: XP curve, level thresholds, and level-up transitions calculate monotonically', () => {
  const lvl1 = getPlayerLevelProgress(0);
  assert.equal(lvl1.level, 1);
  assert.equal(lvl1.xpIntoCurrentLevel, 0);
  assert.equal(lvl1.xpRequiredForNextLevel, getXpRequiredForNextLevel(1));
  assert.equal(lvl1.progressPercent, 0);

  const lvl2Start = getTotalXpForLevelStart(2);
  assert.equal(lvl2Start, 100);
  const atLvl2 = getPlayerLevelProgress(lvl2Start);
  assert.equal(atLvl2.level, 2);
  assert.equal(atLvl2.xpIntoCurrentLevel, 0);

  const atLvl5 = getPlayerLevelProgress(getTotalXpForLevelStart(5) + 25);
  assert.equal(atLvl5.level, 5);
  assert.equal(atLvl5.xpIntoCurrentLevel, 25);
});

test('M14: XP rewards are idempotent on replays, allow star upgrades once, and resist fabricated save XP', () => {
  const start = createDefaultPlayerProfile('2026-12-17T00:00:00.000Z');

  // 1-star clear on Water Level 1 -> +40 level clear + 60 first_pour = 100 XP -> Level 2
  const clear1Star = completeWaterSortLevel(start, 1, 28, 12, '2026-12-17T00:01:00.000Z');
  assert.equal(clear1Star.starsEarned, 1);
  assert.equal(clear1Star.xpAwarded, 100);
  assert.equal(clear1Star.previousLevel, 1);
  assert.equal(clear1Star.currentLevel, 2);
  assert.equal(clear1Star.leveledUp, true);

  // Replaying at 1 star gives 0 duplicate XP
  const replay1Star = completeWaterSortLevel(
    clear1Star.profile,
    1,
    28,
    12,
    '2026-12-17T00:02:00.000Z',
  );
  assert.equal(replay1Star.xpAwarded, 0);
  assert.equal(replay1Star.leveledUp, false);
  assert.equal(replay1Star.profile.xpProgression?.totalXp, 100);

  // Improving Water Level 1 to 3 stars grants only incremental star XP (+15 +25 = +40 XP)
  const upgrade3Star = completeWaterSortLevel(
    replay1Star.profile,
    1,
    10,
    12,
    '2026-12-17T00:03:00.000Z',
  );
  assert.equal(upgrade3Star.starsEarned, 3);
  assert.equal(upgrade3Star.xpAwarded, 40);
  assert.equal(upgrade3Star.profile.xpProgression?.totalXp, 140);

  // Replaying 3-star clear gives 0 XP
  const replay3Star = completeWaterSortLevel(
    upgrade3Star.profile,
    1,
    9,
    12,
    '2026-12-17T00:04:00.000Z',
  );
  assert.equal(replay3Star.xpAwarded, 0);
  assert.equal(replay3Star.profile.xpProgression?.totalXp, 140);

  // Fabricated XP / fake events in save state cannot inflate level
  const tampered = structuredClone(replay3Star.profile);
  tampered.xpProgression = {
    totalXp: 999999,
    awardedEventIds: ['xp:fake_cheat:999', 'xp:level_clear:water:1'],
  };
  const synced = syncProfileXpProgression(tampered);
  assert.equal(synced.profile.xpProgression?.totalXp, 140);
  assert.equal(synced.currentLevel, 2);
});

test('M14: Daily Challenge completion grants idempotent XP and updates authoritative statistics', () => {
  let profile = createDefaultPlayerProfile('2026-12-17T08:00:00.000Z');
  profile = completeBallSortLevel(profile, 1, 10, 12, '2026-12-17T08:05:00.000Z').profile;

  const daily = completeDailyChallengeInProfile(
    profile,
    '2026-12-17',
    14,
    '2026-12-17T08:10:00.000Z',
    '2026-12-17',
  );
  assert.equal(daily.ok, true);
  assert.equal(daily.xpAwarded, 75);
  assert.equal(daily.profile.xpProgression?.totalXp, 140 + 75);

  const replayDaily = completeDailyChallengeInProfile(
    daily.profile,
    '2026-12-17',
    12,
    '2026-12-17T08:15:00.000Z',
    '2026-12-17',
  );
  assert.equal(replayDaily.ok, true);
  assert.equal(replayDaily.alreadyClaimedToday, true);
  assert.equal(replayDaily.profile.xpProgression?.totalXp, 215);

  // Check authoritative stats aggregator + streak status
  const stats = computeProfileStatisticsSummary(
    replayDaily.profile,
    new Date(2026, 11, 17, 12, 0, 0),
  );
  assert.equal(stats.totalLevelsCompleted, 1);
  assert.equal(stats.ballLevelsCompleted, 1);
  assert.equal(stats.waterLevelsCompleted, 0);
  assert.equal(stats.totalThreeStarClears, 1);
  assert.equal(stats.dailyChallengesCompleted, 1);
  assert.equal(stats.currentDailyStreak, 1);
  assert.equal(stats.bestDailyStreak, 1);

  // Streak resets cleanly when checking days later without modifying bestStreak
  const laterStatus = getDailyChallengeStatus(
    replayDaily.profile,
    new Date(2026, 11, 22, 12, 0, 0),
  );
  assert.equal(laterStatus.streakCount, 0);
  assert.equal(laterStatus.bestStreak, 1);
});

test('M14: cosmetic unlock rules block locked cosmetics and persist valid equip/unequip updates', () => {
  let profile = createDefaultPlayerProfile('2026-12-17T00:00:00.000Z');
  const starterUnlocked = getUnlockedCosmeticsSummary(profile);
  assert.equal(starterUnlocked.unlockedAvatarIds.includes('prism_drop'), true);
  assert.equal(starterUnlocked.unlockedAvatarIds.includes('amber_flame'), false);

  // Cannot equip locked Level-2 avatar yet
  const lockedAttempt = updateProfileCustomization(profile, {
    avatarId: 'amber_flame',
  });
  assert.equal(lockedAttempt.ok, false);
  assert.equal(profile.customization?.avatarId, 'prism_drop');

  // Clear Water Level 1 (3★) -> unlocks Level 2 (amber_flame avatar + cyan_aqua theme) + first_pour achievement (badge_first_ripple + emerald_orbit avatar)
  profile = completeWaterSortLevel(
    profile,
    1,
    10,
    12,
    '2026-12-17T01:00:00.000Z',
  ).profile;

  const afterWinUnlocked = getUnlockedCosmeticsSummary(profile);
  assert.equal(afterWinUnlocked.unlockedAvatarIds.includes('amber_flame'), true);
  assert.equal(afterWinUnlocked.unlockedAvatarIds.includes('emerald_orbit'), true);
  assert.equal(afterWinUnlocked.unlockedThemeIds.includes('cyan_aqua'), true);
  assert.equal(
    afterWinUnlocked.unlockedBadgeIds.includes('badge_first_ripple'),
    true,
  );

  // Equip unlocked items + unequip title
  const equippedRes = updateProfileCustomization(profile, {
    avatarId: 'amber_flame',
    themeId: 'cyan_aqua',
    titleId: null,
    equippedBadgeIds: ['badge_first_ripple'],
  });
  assert.equal(equippedRes.ok, true);
  assert.equal(equippedRes.profile.customization?.avatarId, 'amber_flame');
  assert.equal(equippedRes.profile.customization?.themeId, 'cyan_aqua');
  assert.equal(equippedRes.profile.customization?.titleId, null);
  assert.deepEqual(equippedRes.profile.customization?.equippedBadgeIds, [
    'badge_first_ripple',
  ]);

  // Sanitization drops tampered/locked cosmetics back to safe defaults
  const tamperedCosmetics = resolveCustomizationWithUnlocks(profile, {
    avatarId: 'aurora_prism', // locked (requires 25 levels)
    frameId: 'celestial_gold', // locked
    equippedBadgeIds: ['badge_first_ripple', 'badge_dual_master'], // second is locked
  });
  assert.equal(tamperedCosmetics.avatarId, 'prism_drop');
  assert.equal(tamperedCosmetics.frameId, 'classic_glass');
  assert.deepEqual(tamperedCosmetics.equippedBadgeIds, ['badge_first_ripple']);
});
