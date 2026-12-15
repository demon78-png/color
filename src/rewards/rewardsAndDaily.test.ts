import test from 'node:test';
import assert from 'node:assert/strict';
import { getBoosterCount } from '../economy/boosterService';
import { getCoinBalance } from '../economy/economyService';
import {
  claimDailyReward,
  diffLocalCalendarDays,
  getDailyRewardStatus,
  getLocalDateKey,
} from './dailyRewardsService';
import { DAILY_REWARD_CYCLE, STAR_CHEST_DEFINITIONS } from './rewardDefinitions';
import { claimStarChest, getStarChestsOverview } from './starChestService';
import {
  completeWaterSortLevel,
  createDefaultPlayerProfile,
} from '../systems/profileManager';

test('daily rewards handle local dates, 7-day cycle wrap, streak progression, duplicate prevention, and missed-day resets', () => {
  let profile = createDefaultPlayerProfile('2026-12-01T09:00:00.000Z');
  assert.equal(DAILY_REWARD_CYCLE.length, 7);

  // Local date formatting stays on local calendar day (no UTC shift)
  const localMorning = new Date(2026, 11, 1, 0, 15, 0); // Dec 1 00:15 local
  assert.equal(getLocalDateKey(localMorning), '2026-12-01');
  assert.equal(diffLocalCalendarDays('2026-12-01', '2026-12-02'), 1);

  // Claim consecutive Days 1 through 7
  for (let dayOffset = 0; dayOffset < 7; dayOffset += 1) {
    const claimTime = new Date(2026, 11, 1 + dayOffset, 10, 0, 0);
    const beforeCoins = getCoinBalance(profile);
    const status = getDailyRewardStatus(profile, claimTime);
    assert.equal(status.canClaim, true);
    assert.equal(status.currentDayNumber, dayOffset + 1);

    const claim = claimDailyReward(profile, claimTime);
    assert.equal(claim.ok, true);
    assert.equal(claim.claimedDayNumber, dayOffset + 1);
    assert.equal(claim.streakCount, dayOffset + 1);
    assert.equal(getCoinBalance(claim.profile), beforeCoins + DAILY_REWARD_CYCLE[dayOffset].coins);

    // Same-day duplicate claim later that evening MUST be blocked
    const sameDayEvening = new Date(2026, 11, 1 + dayOffset, 22, 30, 0);
    const dup = claimDailyReward(claim.profile, sameDayEvening);
    assert.equal(dup.ok, false);
    assert.equal(getCoinBalance(dup.profile), getCoinBalance(claim.profile));

    // Clock rollback to earlier day MUST also be blocked
    const earlierDay = new Date(2026, 10, 30, 10, 0, 0);
    assert.equal(claimDailyReward(claim.profile, earlierDay).ok, false);

    profile = claim.profile;
  }

  // Day 8 wraps cleanly back to Cycle Day 1 while streak reaches 8
  const day8 = new Date(2026, 11, 8, 9, 0, 0);
  const status8 = getDailyRewardStatus(profile, day8);
  assert.equal(status8.canClaim, true);
  assert.equal(status8.currentDayNumber, 1);
  assert.equal(status8.effectiveStreakCount, 7);
  const claim8 = claimDailyReward(profile, day8);
  assert.equal(claim8.ok, true);
  assert.equal(claim8.claimedDayNumber, 1);
  assert.equal(claim8.streakCount, 8);
  assert.equal(claim8.profile.statistics.currentStreakDays, 8);
  profile = claim8.profile;

  // Missing a day (skip Dec 9 -> open on Dec 10) resets consecutive streak & cycle back to Day 1
  const skippedToDec10 = new Date(2026, 11, 10, 9, 0, 0);
  const missedStatus = getDailyRewardStatus(profile, skippedToDec10);
  assert.equal(missedStatus.canClaim, true);
  assert.equal(missedStatus.streakWasReset, true);
  assert.equal(missedStatus.effectiveStreakCount, 0);
  assert.equal(missedStatus.currentDayNumber, 1);

  const claimAfterMiss = claimDailyReward(profile, skippedToDec10);
  assert.equal(claimAfterMiss.ok, true);
  assert.equal(claimAfterMiss.streakCount, 1);
  assert.equal(claimAfterMiss.claimedDayNumber, 1);
});

test('star chests unlock via totalStarsEarned, award rewards once, and prevent duplicates', () => {
  let profile = createDefaultPlayerProfile('2026-12-13T00:00:00.000Z');
  const firstChest = STAR_CHEST_DEFINITIONS[0]; // 10 stars

  // Locked at 0 stars
  const initialOverview = getStarChestsOverview(profile);
  assert.equal(initialOverview.claimableCount, 0);
  assert.equal(initialOverview.items[0].status, 'locked');
  assert.equal(claimStarChest(profile, firstChest.id).ok, false);

  // Earn 12 stars (4 Water Sort levels at 3★ each)
  for (let lvl = 1; lvl <= 4; lvl += 1) {
    profile = completeWaterSortLevel(profile, lvl, 10, 20).profile;
  }
  assert.equal(profile.statistics.totalStarsEarned, 12);

  const unlockedOverview = getStarChestsOverview(profile);
  assert.equal(unlockedOverview.claimableCount, 1);
  assert.equal(unlockedOverview.items[0].status, 'claimable');

  const coinsBefore = getCoinBalance(profile);
  const undoBefore = getBoosterCount(profile, 'undo');
  const hintBefore = getBoosterCount(profile, 'hint');

  const claim = claimStarChest(profile, firstChest.id, '2026-12-13T12:00:00.000Z');
  assert.equal(claim.ok, true);
  assert.equal(claim.coinsAwarded, firstChest.coins);
  assert.equal(getCoinBalance(claim.profile), coinsBefore + firstChest.coins);
  assert.equal(getBoosterCount(claim.profile, 'undo'), undoBefore + (firstChest.boosters.undo ?? 0));
  assert.equal(getBoosterCount(claim.profile, 'hint'), hintBefore + (firstChest.boosters.hint ?? 0));
  assert.ok(claim.transaction?.id.startsWith('TXN-'));

  // Duplicate claim is blocked cleanly
  const dupClaim = claimStarChest(claim.profile, firstChest.id);
  assert.equal(dupClaim.ok, false);
  assert.equal(getCoinBalance(dupClaim.profile), getCoinBalance(claim.profile));

  // Overview now marks first chest as claimed
  const postOverview = getStarChestsOverview(claim.profile);
  assert.equal(postOverview.items[0].status, 'claimed');
  assert.equal(postOverview.claimableCount, 0);
});
