import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canPurchaseBooster,
  consumeBooster,
  getBoosterCount,
  purchaseBooster,
} from './boosterService';
import { BOOSTER_PRICES, FIRST_CLEAR_COIN_REWARD } from './economyConfig';
import {
  awardCoins,
  getCoinBalance,
  spendCoins,
  validateEconomyAmount,
} from './economyService';
import {
  completeBallSortLevel,
  completeWaterSortLevel,
  createDefaultPlayerProfile,
} from '../systems/profileManager';

test('central economy service awards, spends, validates, and records traceable unique transactions', () => {
  let profile = createDefaultPlayerProfile('2026-12-13T10:00:00.000Z');
  assert.equal(getCoinBalance(profile), 250);

  // Reject invalid / non-finite / non-positive amounts
  for (const bad of [0, -10, NaN, Infinity, -Infinity, 12.5]) {
    assert.equal(validateEconomyAmount(bad).valid, false);
    const badAward = awardCoins(profile, { amount: bad, source: 'adjustment' });
    assert.equal(badAward.ok, false);
    assert.equal(getCoinBalance(badAward.profile), 250);

    const badSpend = spendCoins(profile, { amount: bad, source: 'adjustment' });
    assert.equal(badSpend.ok, false);
    assert.equal(getCoinBalance(badSpend.profile), 250);
  }

  // Earning coins records traceable transaction ID & metadata
  const earned = awardCoins(profile, {
    amount: 50,
    source: 'daily_reward',
    rewardId: 'daily_day_1',
    idempotencyKey: 'test_earn_1',
    nowIso: '2026-12-13T10:01:00.000Z',
  });
  assert.equal(earned.ok, true);
  assert.ok(earned.transaction?.id.startsWith('TXN-'));
  assert.equal(earned.transaction?.type, 'earning');
  assert.equal(earned.transaction?.amount, 50);
  assert.equal(earned.transaction?.rewardId, 'daily_day_1');
  assert.equal(getCoinBalance(earned.profile), 300);

  // Duplicate idempotencyKey prevents double reward
  const duplicateEarn = awardCoins(earned.profile, {
    amount: 50,
    source: 'daily_reward',
    rewardId: 'daily_day_1',
    idempotencyKey: 'test_earn_1',
  });
  assert.equal(duplicateEarn.ok, false);
  assert.equal(duplicateEarn.duplicate, true);
  assert.equal(getCoinBalance(duplicateEarn.profile), 300);

  // Spending more than balance fails cleanly without negative balance
  const overspend = spendCoins(earned.profile, {
    amount: 301,
    source: 'booster_purchase',
    boosterId: 'extra_bottle',
  });
  assert.equal(overspend.ok, false);
  assert.equal(getCoinBalance(overspend.profile), 300);

  // Valid spend produces unique second transaction ID
  const validSpend = spendCoins(earned.profile, {
    amount: 100,
    source: 'booster_purchase',
    boosterId: 'extra_bottle',
    nowIso: '2026-12-13T10:02:00.000Z',
  });
  assert.equal(validSpend.ok, true);
  assert.equal(getCoinBalance(validSpend.profile), 200);
  assert.ok(validSpend.transaction?.id.startsWith('TXN-'));
  assert.notEqual(validSpend.transaction?.id, earned.transaction?.id);
  assert.equal(validSpend.profile.economy.transactions.length, 2);
});

test('level completion enforces 25 first-clear reward, incremental star bonuses, and zero duplicate payouts', () => {
  const base = createDefaultPlayerProfile('2026-12-13T08:00:00.000Z');

  // Water Level 1 finished at 1 star (movesUsed >> parMoves) -> +25 base + 0 star bonus = +25 level coins (+50 first_pour achievement)
  const w1OneStar = completeWaterSortLevel(base, 1, 40, 18, '2026-12-13T08:05:00.000Z');
  assert.equal(w1OneStar.starsEarned, 1);
  assert.equal(w1OneStar.firstClearCoinsAwarded, FIRST_CLEAR_COIN_REWARD);
  assert.equal(w1OneStar.starBonusCoinsAwarded, 0);
  assert.equal(w1OneStar.coinsAwarded, 25);
  assert.equal(w1OneStar.achievementCoinsAwarded, 50);
  assert.equal(w1OneStar.profile.coinBalance, 325);

  // Replaying Water Level 1 at 1 star yields 0 coins
  const w1RepeatOneStar = completeWaterSortLevel(w1OneStar.profile, 1, 38, 18, '2026-12-13T08:06:00.000Z');
  assert.equal(w1RepeatOneStar.coinsAwarded, 0);
  assert.equal(w1RepeatOneStar.achievementCoinsAwarded, 0);
  assert.equal(w1RepeatOneStar.profile.coinBalance, 325);

  // Upgrading Water Level 1 from 1 star -> 2 stars yields +5 star bonus only
  const w1TwoStar = completeWaterSortLevel(w1RepeatOneStar.profile, 1, 22, 18, '2026-12-13T08:07:00.000Z');
  assert.equal(w1TwoStar.starsEarned, 2);
  assert.equal(w1TwoStar.firstClearCoinsAwarded, 0);
  assert.equal(w1TwoStar.starBonusCoinsAwarded, 5);
  assert.equal(w1TwoStar.coinsAwarded, 5);
  assert.equal(w1TwoStar.achievementCoinsAwarded, 0);
  assert.equal(w1TwoStar.profile.coinBalance, 330);

  // Upgrading Water Level 1 from 2 stars -> 3 stars yields +5 additional star bonus
  const w1ThreeStar = completeWaterSortLevel(w1TwoStar.profile, 1, 16, 18, '2026-12-13T08:08:00.000Z');
  assert.equal(w1ThreeStar.starsEarned, 3);
  assert.equal(w1ThreeStar.firstClearCoinsAwarded, 0);
  assert.equal(w1ThreeStar.starBonusCoinsAwarded, 5);
  assert.equal(w1ThreeStar.coinsAwarded, 5);
  assert.equal(w1ThreeStar.achievementCoinsAwarded, 0);
  assert.equal(w1ThreeStar.profile.coinBalance, 335);

  // Repeating 3-star clear with lower moves updates bestMoves but grants 0 coins & preserves 3 stars
  const w1RepeatThree = completeWaterSortLevel(w1ThreeStar.profile, 1, 14, 18, '2026-12-13T08:09:00.000Z');
  assert.equal(w1RepeatThree.coinsAwarded, 0);
  assert.equal(w1RepeatThree.achievementCoinsAwarded, 0);
  assert.equal(w1RepeatThree.isNewBestMoves, true);
  assert.equal(w1RepeatThree.profile.coinBalance, 335);
  assert.equal(w1RepeatThree.profile.progression.water.records[1].stars, 3);

  // Ball Sort Level 1 directly at 3 stars awards exact same level total (25 first clear + 10 star bonus = 35, plus 50 first_drop achievement)
  const b1ThreeStar = completeBallSortLevel(base, 1, 17, 18, '2026-12-13T08:10:00.000Z');
  assert.equal(b1ThreeStar.firstClearCoinsAwarded, 25);
  assert.equal(b1ThreeStar.starBonusCoinsAwarded, 10);
  assert.equal(b1ThreeStar.coinsAwarded, 35);
  assert.equal(b1ThreeStar.achievementCoinsAwarded, 50);
  assert.equal(b1ThreeStar.profile.coinBalance, 335);

  // Replaying Ball Level 1 at worse (1-star) score keeps 3 stars and gives 0 coins
  const b1Worse = completeBallSortLevel(b1ThreeStar.profile, 1, 50, 18, '2026-12-13T08:11:00.000Z');
  assert.equal(b1Worse.starsEarned, 1);
  assert.equal(b1Worse.coinsAwarded, 0);
  assert.equal(b1Worse.achievementCoinsAwarded, 0);
  assert.equal(b1Worse.profile.progression.ball.records[1].stars, 3);
});

test('booster shop pricing, purchase balance guards, and consumption behave accurately', () => {
  assert.equal(BOOSTER_PRICES.undo, 20);
  assert.equal(BOOSTER_PRICES.hint, 30);
  assert.equal(BOOSTER_PRICES.extra_bottle, 100);
  assert.equal(BOOSTER_PRICES.extra_tube, 100);

  let profile = createDefaultPlayerProfile('2026-12-13T09:00:00.000Z');
  const startUndo = getBoosterCount(profile, 'undo');

  // Buy Undo (20 coins)
  const buyUndo = purchaseBooster(profile, 'undo', '2026-12-13T09:01:00.000Z');
  assert.equal(buyUndo.ok, true);
  assert.equal(buyUndo.price, 20);
  assert.equal(getCoinBalance(buyUndo.profile), 230);
  assert.equal(getBoosterCount(buyUndo.profile, 'undo'), startUndo + 1);
  assert.equal(buyUndo.transaction?.boosterId, 'undo');
  profile = buyUndo.profile;

  // Buy Extra Bottle (100 coins) & Extra Tube (100 coins) -> 30 coins remaining
  const buyBottle = purchaseBooster(profile, 'extra_bottle');
  assert.equal(buyBottle.ok, true);
  assert.equal(getCoinBalance(buyBottle.profile), 130);
  const buyTube = purchaseBooster(buyBottle.profile, 'extra_tube');
  assert.equal(buyTube.ok, true);
  assert.equal(getCoinBalance(buyTube.profile), 30);
  profile = buyTube.profile;

  // Insufficient coins for Extra Bottle (100 > 30) fails safely
  const checkExpensive = canPurchaseBooster(profile, 'extra_bottle');
  assert.equal(checkExpensive.canPurchase, false);
  assert.equal(checkExpensive.shortfall, 70);
  const failedBuy = purchaseBooster(profile, 'extra_bottle');
  assert.equal(failedBuy.ok, false);
  assert.equal(getCoinBalance(failedBuy.profile), 30);
  assert.equal(getBoosterCount(failedBuy.profile, 'extra_bottle'), getBoosterCount(profile, 'extra_bottle'));

  // Consume all Hint boosters down to 0 and verify consuming at 0 fails without going negative
  let current = profile;
  while (getBoosterCount(current, 'hint') > 0) {
    const res = consumeBooster(current, 'hint');
    assert.equal(res.ok, true);
    current = res.profile;
  }
  assert.equal(getBoosterCount(current, 'hint'), 0);
  const emptyConsume = consumeBooster(current, 'hint');
  assert.equal(emptyConsume.ok, false);
  assert.equal(getBoosterCount(emptyConsume.profile, 'hint'), 0);
});
