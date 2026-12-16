import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isGameplayScreen,
  resolvePlatformBackAction,
  shouldArmBackGuard,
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
