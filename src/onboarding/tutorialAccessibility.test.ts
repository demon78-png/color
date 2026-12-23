import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildTutorialStepAnnouncement,
  resolveTutorialKeyboardStepAction,
} from './tutorialAccessibility';
import { shouldClearAnimationToken } from '../game/shared/gameplayFeedback';
import {
  createSectionLoaderRegistry,
  resolveStartupPhase,
  shouldAnimateLoadingArtwork,
  shouldUseFullStartupFallback,
} from '../loading/loadingCoordinator';
import {
  resolveEffectiveReducedMotion,
  resolveEffectiveReducedMotionWithOverride,
} from '../utils/a11yPreferences';
import {
  computeBallTransferDurationMs,
  computeWaterPourDurationMs,
  computeWaterVictoryDelayMs,
} from '../game/shared/transferAnimation';
import {
  resolveDailyVictoryCelebration,
  resolveVictoryCelebration,
} from '../game/shared/victoryCelebrations';

test('M16.1 Phase 5: tutorial live-region announcements format step context and replay tags accurately', () => {
  assert.equal(
    buildTutorialStepAnnouncement({
      modeTitle: 'Water Sort Tutorial',
      stepIndex: 0,
      totalSteps: 4,
      stepTitle: 'Select a Bottle',
      stepDescription: 'Tap any bottle with liquid to select its top color.',
      isReplay: false,
    }),
    'Water Sort Tutorial, Step 1 of 4: Select a Bottle. Tap any bottle with liquid to select its top color.',
  );

  assert.equal(
    buildTutorialStepAnnouncement({
      modeTitle: 'Ball Sort Tutorial',
      stepIndex: 2,
      totalSteps: 3,
      stepTitle: 'Use Boosters',
      stepDescription: 'Undo, Hint, or add an Extra Tube whenever needed.',
      isReplay: true,
    }),
    'Ball Sort Tutorial (Replay), Step 3 of 3: Use Boosters. Undo, Hint, or add an Extra Tube whenever needed.',
  );

  // Clamps out-of-range indices safely
  assert.ok(
    buildTutorialStepAnnouncement({
      modeTitle: 'Water Sort Tutorial',
      stepIndex: 99,
      totalSteps: 3,
      stepTitle: 'Finish',
      stepDescription: 'Sort all bottles.',
    }).includes('Step 3 of 3'),
  );
  assert.ok(
    buildTutorialStepAnnouncement({
      modeTitle: 'Water Sort Tutorial',
      stepIndex: -4,
      totalSteps: 0,
      stepTitle: 'Start',
      stepDescription: 'Sort all bottles.',
    }).includes('Step 1 of 1'),
  );
});

test('M16.1 Phase 5: tutorial keyboard navigation handles ArrowLeft/ArrowRight safely', () => {
  assert.equal(
    resolveTutorialKeyboardStepAction({ key: 'ArrowRight', stepIndex: 0, totalSteps: 3 }),
    'next',
  );
  assert.equal(
    resolveTutorialKeyboardStepAction({ key: 'ArrowRight', stepIndex: 2, totalSteps: 3 }),
    'none',
  );
  assert.equal(
    resolveTutorialKeyboardStepAction({ key: 'ArrowLeft', stepIndex: 0, totalSteps: 3 }),
    'none',
  );
  assert.equal(
    resolveTutorialKeyboardStepAction({ key: 'ArrowLeft', stepIndex: 2, totalSteps: 3 }),
    'prev',
  );

  // Modified shortcuts and unrelated keys never steal focus or advance steps
  assert.equal(
    resolveTutorialKeyboardStepAction({
      key: 'ArrowRight',
      stepIndex: 0,
      totalSteps: 3,
      ctrlKey: true,
    }),
    'none',
  );
  assert.equal(
    resolveTutorialKeyboardStepAction({
      key: 'ArrowLeft',
      stepIndex: 1,
      totalSteps: 3,
      altKey: true,
    }),
    'none',
  );
  assert.equal(
    resolveTutorialKeyboardStepAction({ key: 'Enter', stepIndex: 0, totalSteps: 3 }),
    'none',
  );
});

test('M16.1 Phase 5: full OS/in-game reduced-motion matrix stays consistent without delaying gameplay', () => {
  // Default resolver (no override)
  assert.equal(resolveEffectiveReducedMotion(false, false), false);
  assert.equal(resolveEffectiveReducedMotion(true, false), true);
  assert.equal(resolveEffectiveReducedMotion(false, true), true);
  assert.equal(resolveEffectiveReducedMotion(true, true), true);

  // Override resolver: explicit opt-in only overrides OS preference, never in-app toggle
  assert.equal(resolveEffectiveReducedMotionWithOverride(false, true, false), true);
  assert.equal(resolveEffectiveReducedMotionWithOverride(false, true, true), false);
  assert.equal(resolveEffectiveReducedMotionWithOverride(true, true, true), true);
  assert.equal(resolveEffectiveReducedMotionWithOverride(true, false, true), true);

  // Reduced motion collapses victory delay and confetti immediately while preserving copy
  assert.equal(computeWaterVictoryDelayMs(1100, true), 20);
  const waterPlan = resolveVictoryCelebration({
    mode: 'water',
    starsEarned: 3,
    reducedMotion: true,
  });
  assert.equal(waterPlan.enableAnimations, false);
  assert.equal(waterPlan.confettiCount, 0);
  assert.ok(waterPlan.ariaSummary.includes('3 out of 3 stars'));

  const dailyPlan = resolveDailyVictoryCelebration({
    mode: 'ball',
    ok: true,
    starsEarned: 3,
    coinsAwarded: 50,
    xpAwarded: 75,
    reducedMotion: true,
  });
  assert.equal(dailyPlan.enableAnimations, false);
  assert.equal(dailyPlan.confettiCount, 0);
  assert.ok(dailyPlan.ariaSummary.includes('50 coins'));
});

test('M16.1 Phase 5: Daily Challenge stale timer token sequence rejects superseded callbacks', () => {
  let invalidToken = 0;
  let completeToken = 0;
  let victoryToken = 0;

  // Simulate move 1 invalid shake + move 2 complete pulse + victory timer queued
  const tInvalid1 = (invalidToken += 1);
  const tComplete1 = (completeToken += 1);
  const tVictory1 = (victoryToken += 1);

  // Simulate restart / dashboard navigation / rollover clearing all tokens
  invalidToken += 1;
  completeToken += 1;
  victoryToken += 1;

  assert.equal(shouldClearAnimationToken(invalidToken, tInvalid1), false);
  assert.equal(shouldClearAnimationToken(completeToken, tComplete1), false);
  assert.equal(shouldClearAnimationToken(victoryToken, tVictory1), false);

  // New timer after restart fires cleanly
  const tVictory2 = (victoryToken += 1);
  assert.equal(shouldClearAnimationToken(victoryToken, tVictory2), true);
  assert.equal(shouldClearAnimationToken(victoryToken, tVictory1), false);
});

test('M16.1 Phase 5: loading-to-screen handoff cancels stale loads and preserves retry/cleanup', async () => {
  // Cold load uses startup loader only while screen is not ready
  assert.equal(shouldUseFullStartupFallback('water_sort', true, false), true);
  assert.equal(shouldUseFullStartupFallback('water_sort', true, true), false);
  assert.equal(shouldUseFullStartupFallback('main_menu', true, false), false);
  assert.equal(shouldUseFullStartupFallback('settings', false, false), false);

  assert.equal(shouldAnimateLoadingArtwork(false, false), true);
  assert.equal(shouldAnimateLoadingArtwork(true, false), false);
  assert.equal(shouldAnimateLoadingArtwork(false, true), false);

  assert.equal(
    resolveStartupPhase({ saveRestored: true, initialScreen: 'water_sort', screenReady: true })
      .shouldShowLoader,
    false,
  );

  // Async navigation/reset cancels stale in-flight resolution safely
  const registry = createSectionLoaderRegistry<string>();
  let resolveStale!: (v: string) => void;
  const stalePromise = registry.load(
    'daily_challenge',
    () =>
      new Promise<string>((resolve) => {
        resolveStale = resolve;
      }),
  );
  registry.reset('daily_challenge');
  resolveStale('stale-chunk');
  const staleResult = await stalePromise;
  assert.equal(staleResult.status, 'cancelled');
  assert.equal(registry.isReady('daily_challenge'), false);

  // Dispose cancels cleanly without leaving in-flight entries
  let resolveDispose!: (v: string) => void;
  const disposePromise = registry.load(
    'ball_sort',
    () =>
      new Promise<string>((resolve) => {
        resolveDispose = resolve;
      }),
  );
  registry.dispose();
  assert.equal(registry.getInFlightCount(), 0);
  resolveDispose('after-dispose');
  assert.equal((await disposePromise).status, 'cancelled');
});

test('M16.1 Phase 5: desktop and mobile transfer animation timings remain preserved', () => {
  // Phase 2 Ball Sort geometry-driven duration bounds
  const shortMove = computeBallTransferDurationMs(90);
  const longMove = computeBallTransferDurationMs(620);
  assert.ok(shortMove >= 320 && shortMove < longMove);
  assert.ok(longMove <= 620);

  // Phase 3 Water Sort duration scales smoothly with pour units (no premature 760ms cap)
  const pour1 = computeWaterPourDurationMs(1);
  const pour3 = computeWaterPourDurationMs(3);
  const pour4 = computeWaterPourDurationMs(4);
  assert.ok(pour1 < pour3 && pour3 < pour4);
  assert.ok(computeWaterVictoryDelayMs(pour4, false) >= pour4);
});
