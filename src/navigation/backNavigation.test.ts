import test from 'node:test';
import assert from 'node:assert/strict';
import {
  consumePopStateTransition,
  isBackGuardHistoryState,
  isGameplayScreen,
  resolveBackGuardSync,
  resolvePlatformBackAction,
  shouldArmBackGuard,
  type BackGuardPhase,
} from './backNavigation';

test('dismisses topmost open modal before pausing or leaving current screen', () => {
  assert.deepEqual(
    resolvePlatformBackAction({
      screen: 'water_sort',
      returnScreen: 'main_menu',
      isPaused: false,
      hasOpenModal: true,
    }),
    { action: 'dismiss_modal' },
  );

  assert.deepEqual(
    resolvePlatformBackAction({
      screen: 'main_menu',
      returnScreen: 'main_menu',
      isPaused: false,
      hasOpenModal: true,
    }),
    { action: 'dismiss_modal' },
  );
});

test('pauses active gameplay on first Back press instead of discarding active puzzle', () => {
  assert.equal(isGameplayScreen('water_sort'), true);
  assert.equal(isGameplayScreen('ball_sort'), true);
  assert.equal(isGameplayScreen('daily_challenge'), true);
  assert.equal(isGameplayScreen('settings'), false);

  assert.deepEqual(
    resolvePlatformBackAction({
      screen: 'water_sort',
      returnScreen: 'main_menu',
      isPaused: false,
      hasOpenModal: false,
    }),
    { action: 'open_pause' },
  );

  assert.deepEqual(
    resolvePlatformBackAction({
      screen: 'daily_challenge',
      returnScreen: 'main_menu',
      isPaused: false,
      hasOpenModal: false,
    }),
    { action: 'open_pause' },
  );
});

test('returns from Settings back to active gameplay screen or Main Menu cleanly', () => {
  assert.deepEqual(
    resolvePlatformBackAction({
      screen: 'settings',
      returnScreen: 'ball_sort',
      isPaused: false,
      hasOpenModal: false,
    }),
    { action: 'navigate', target: 'ball_sort' },
  );

  assert.deepEqual(
    resolvePlatformBackAction({
      screen: 'settings',
      returnScreen: 'rewards',
      isPaused: false,
      hasOpenModal: false,
    }),
    { action: 'navigate', target: 'main_menu' },
  );
});

test('returns to Main Menu from paused gameplay or secondary screens, and allows exit only at idle Main Menu', () => {
  assert.deepEqual(
    resolvePlatformBackAction({
      screen: 'water_sort',
      returnScreen: 'main_menu',
      isPaused: true,
      hasOpenModal: false,
    }),
    { action: 'navigate', target: 'main_menu' },
  );

  assert.deepEqual(
    resolvePlatformBackAction({
      screen: 'level_select',
      returnScreen: 'main_menu',
      isPaused: false,
      hasOpenModal: false,
    }),
    { action: 'navigate', target: 'main_menu' },
  );

  assert.deepEqual(
    resolvePlatformBackAction({
      screen: 'main_menu',
      returnScreen: 'main_menu',
      isPaused: false,
      hasOpenModal: false,
    }),
    { action: 'allow_exit' },
  );
});

test('arms browser history Back guard whenever off Main Menu or displaying modal/pause overlay', () => {
  assert.equal(
    shouldArmBackGuard({ screen: 'main_menu', isPaused: false, hasOpenModal: false }),
    false,
  );
  assert.equal(
    shouldArmBackGuard({ screen: 'main_menu', isPaused: false, hasOpenModal: true }),
    true,
  );
  assert.equal(
    shouldArmBackGuard({ screen: 'water_sort', isPaused: false, hasOpenModal: false }),
    true,
  );
  assert.equal(
    shouldArmBackGuard({ screen: 'settings', isPaused: false, hasOpenModal: false }),
    true,
  );
});

test('M12.1: guard state machine avoids duplicate entries, re-arms nested modals, and disarms stale entries on Main Menu return', () => {
  assert.equal(isBackGuardHistoryState(null), false);
  assert.equal(isBackGuardHistoryState({ csgBackGuard: false }), false);
  assert.equal(isBackGuardHistoryState({ csgBackGuard: true }), true);

  // Entering gameplay pushes once; remaining armed skips duplicate push
  assert.deepEqual(
    resolveBackGuardSync({
      phase: 'idle',
      shouldArm: true,
      currentStateIsGuard: false,
    }),
    { type: 'push_guard' },
  );
  assert.deepEqual(
    resolveBackGuardSync({
      phase: 'armed',
      shouldArm: true,
      currentStateIsGuard: true,
    }),
    { type: 'none' },
  );

  // Reloading onto a pre-existing guard entry adopts it rather than pushing a duplicate
  assert.deepEqual(
    resolveBackGuardSync({
      phase: 'idle',
      shouldArm: true,
      currentStateIsGuard: true,
    }),
    { type: 'adopt_armed' },
  );

  // Nested modal Back #1 pops the guard and transitions phase -> idle; re-sync immediately pushes fresh guard for modal #1
  const pop1 = consumePopStateTransition('armed');
  assert.deepEqual(pop1, { kind: 'handle_back', nextPhase: 'idle' });
  assert.deepEqual(
    resolveBackGuardSync({
      phase: pop1.nextPhase,
      shouldArm: true,
      currentStateIsGuard: false,
    }),
    { type: 'push_guard' },
  );

  // Returning to idle Main Menu via UI button triggers history.back disarm, and the synthetic popstate is suppressed cleanly
  let phase: BackGuardPhase = 'armed';
  const disarmCmd = resolveBackGuardSync({
    phase,
    shouldArm: false,
    currentStateIsGuard: true,
  });
  assert.deepEqual(disarmCmd, { type: 'disarm_via_history_back' });
  phase = 'disarming';
  assert.deepEqual(
    resolveBackGuardSync({ phase, shouldArm: false, currentStateIsGuard: true }),
    { type: 'none' },
  );

  const syntheticPop = consumePopStateTransition(phase);
  assert.deepEqual(syntheticPop, { kind: 'suppressed_disarm', nextPhase: 'idle' });
  assert.deepEqual(
    resolveBackGuardSync({
      phase: syntheticPop.nextPhase,
      shouldArm: false,
      currentStateIsGuard: false,
    }),
    { type: 'none' },
  );
});

