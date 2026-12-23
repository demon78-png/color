import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildActionDockAriaLabel,
  computeProgressBarMetrics,
  resolveEffectiveReducedMotion,
  resolveEffectiveReducedMotionWithOverride,
} from './a11yPreferences.ts';

test('resolveEffectiveReducedMotion honors both in-app setting and OS preference', () => {
  assert.equal(resolveEffectiveReducedMotion(false, false), false);
  assert.equal(resolveEffectiveReducedMotion(true, false), true);
  assert.equal(resolveEffectiveReducedMotion(false, true), true);
  assert.equal(resolveEffectiveReducedMotion(true, true), true);
});

test('resolveEffectiveReducedMotionWithOverride honors explicit opt-in while keeping in-app Reduced Motion highest priority', () => {
  assert.equal(resolveEffectiveReducedMotionWithOverride(false, false, false), false);
  assert.equal(resolveEffectiveReducedMotionWithOverride(false, true, false), true);
  assert.equal(resolveEffectiveReducedMotionWithOverride(false, true, true), false);
  // In-app Reduced Motion toggle always wins over override
  assert.equal(resolveEffectiveReducedMotionWithOverride(true, false, true), true);
  assert.equal(resolveEffectiveReducedMotionWithOverride(true, true, true), true);
});

test('computeProgressBarMetrics clamps values, guards invalid max, and trims valueText', () => {
  assert.deepEqual(computeProgressBarMetrics(4, 7, '  4 of 7 (57%)  '), {
    safeValue: 4,
    safeMax: 7,
    percent: 57,
    valueText: '4 of 7 (57%)',
  });

  assert.deepEqual(computeProgressBarMetrics(-5, 10, '   '), {
    safeValue: 0,
    safeMax: 10,
    percent: 0,
    valueText: undefined,
  });

  assert.deepEqual(computeProgressBarMetrics(250, 100), {
    safeValue: 100,
    safeMax: 100,
    percent: 100,
    valueText: undefined,
  });

  assert.deepEqual(computeProgressBarMetrics(Number.NaN, 0), {
    safeValue: 0,
    safeMax: 100,
    percent: 0,
    valueText: undefined,
  });
});

test('buildActionDockAriaLabel formats ownership, coin cost, free, disabled, and extra allowance states', () => {
  assert.equal(
    buildActionDockAriaLabel({
      label: 'Hint',
      ownedCount: 3,
      coinPrice: 50,
    }),
    'Hint (3 owned)',
  );

  assert.equal(
    buildActionDockAriaLabel({
      label: 'Undo',
      ownedCount: 0,
      coinPrice: 30,
    }),
    'Undo (Buy for 30 coins)',
  );

  assert.equal(
    buildActionDockAriaLabel({
      label: 'Undo',
      ownedCount: null,
      coinPrice: null,
    }),
    'Undo (Free)',
  );

  assert.equal(
    buildActionDockAriaLabel({
      label: 'Hint',
      ownedCount: 1,
      coinPrice: 50,
      disabledReason: '  Level completed  ',
    }),
    'Hint (1 owned) — unavailable: Level completed',
  );

  assert.equal(
    buildActionDockAriaLabel({
      label: 'Extra Bottle',
      ownedCount: 2,
      coinPrice: 120,
      extraAllowanceLabel: ' 1/2 left ',
      isExtraContainer: true,
    }),
    'Extra Bottle (2 owned), 1/2 left',
  );

  assert.equal(
    buildActionDockAriaLabel({
      label: 'Hint',
      ownedCount: 2,
      coinPrice: 50,
      extraAllowanceLabel: '1/2 left',
      isExtraContainer: false,
    }),
    'Hint (2 owned)',
  );
});
