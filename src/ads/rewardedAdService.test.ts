import test from 'node:test';
import assert from 'node:assert/strict';
import { rewardedAdService } from './rewardedAdService';

test('rewarded ad service is cleanly disabled in M1 and never blocks gameplay', async () => {
  assert.equal(rewardedAdService.isMonetizationEnabled, false);

  const avail = rewardedAdService.getAvailability('extra_container');
  assert.equal(avail.enabled, false);
  assert.equal(avail.available, false);

  const result = await rewardedAdService.requestRewardedAd('hint_pack');
  assert.equal(result.granted, false);
  assert.equal(result.rewardAmount, 0);
});
