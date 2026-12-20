import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createSectionLoaderRegistry,
  formatLoadingErrorMessage,
  resolveStartupPhase,
  SCREEN_LOADING_META,
  shouldAnimateLoadingArtwork,
  shouldUseFullStartupFallback,
} from './loadingCoordinator.ts';

test('resolveStartupPhase maps save restoration, screen prep, ready, and error states honestly', () => {
  assert.deepEqual(
    resolveStartupPhase({
      saveRestored: false,
      initialScreen: 'main_menu',
      screenReady: false,
    }),
    {
      phase: 'restoring',
      message: 'Restoring your progress…',
      shouldShowLoader: true,
    },
  );

  assert.deepEqual(
    resolveStartupPhase({
      saveRestored: true,
      initialScreen: 'water_sort',
      screenReady: false,
    }),
    {
      phase: 'preparing',
      message: SCREEN_LOADING_META.water_sort.message,
      shouldShowLoader: true,
    },
  );

  assert.deepEqual(
    resolveStartupPhase({
      saveRestored: true,
      initialScreen: 'main_menu',
      screenReady: true,
    }),
    {
      phase: 'ready',
      message: 'Almost ready…',
      shouldShowLoader: false,
    },
  );

  assert.deepEqual(
    resolveStartupPhase({
      saveRestored: false,
      initialScreen: 'daily_challenge',
      screenReady: false,
      errorMessage: '  Chunk failed to fetch  ',
    }),
    {
      phase: 'error',
      message: 'Chunk failed to fetch',
      shouldShowLoader: true,
    },
  );
});

test('major section metadata provides tailored accessible descriptions and respects reduced motion', () => {
  for (const screen of ['water_sort', 'ball_sort', 'level_select', 'daily_challenge'] as const) {
    const meta = SCREEN_LOADING_META[screen];
    assert.equal(meta.isMajorSection, true);
    assert.ok(meta.title.length > 0);
    assert.ok(meta.message.length > 0);
    assert.ok(meta.announcement.length > 0);
  }

  assert.equal(shouldAnimateLoadingArtwork(false, false), true);
  assert.equal(shouldAnimateLoadingArtwork(true, false), false);
  assert.equal(shouldAnimateLoadingArtwork(false, true), false);
  assert.equal(shouldAnimateLoadingArtwork(true, true), false);
});

test('shouldUseFullStartupFallback shows startup screen only for cold uncached non-menu loads', () => {
  assert.equal(shouldUseFullStartupFallback('water_sort', true, false), true);
  assert.equal(shouldUseFullStartupFallback('daily_challenge', true, false), true);
  assert.equal(shouldUseFullStartupFallback('water_sort', true, true), false);
  assert.equal(shouldUseFullStartupFallback('water_sort', false, false), false);
  assert.equal(shouldUseFullStartupFallback('main_menu', true, false), false);
});

test('section loader registry skips loading when cached and deduplicates concurrent requests', async () => {
  const registry = createSectionLoaderRegistry<string>();
  let factoryCalls = 0;
  let resolveLoad!: (value: string) => void;

  const factory = () => {
    factoryCalls += 1;
    return new Promise<string>((resolve) => {
      resolveLoad = resolve;
    });
  };

  const p1 = registry.load('water_sort', factory);
  const p2 = registry.load('water_sort', factory);
  assert.equal(factoryCalls, 1);
  assert.equal(registry.getInFlightCount(), 1);

  resolveLoad('WaterModule');
  const [r1, r2] = await Promise.all([p1, p2]);
  assert.deepEqual(r1, { status: 'ready', value: 'WaterModule' });
  assert.deepEqual(r2, { status: 'ready', value: 'WaterModule' });
  assert.equal(registry.isReady('water_sort'), true);
  assert.equal(registry.getInFlightCount(), 0);

  // Subsequent visit resolves immediately from cache without invoking factory
  const r3 = await registry.load('water_sort', factory);
  assert.deepEqual(r3, { status: 'ready', value: 'WaterModule' });
  assert.equal(factoryCalls, 1);
});

test('section loader registry supports retry after failure and failed retry safely', async () => {
  const registry = createSectionLoaderRegistry<string>();
  let attempt = 0;

  const flakyFactory = async () => {
    attempt += 1;
    if (attempt <= 2) {
      throw new Error(`Network failure #${attempt}`);
    }
    return 'DailyModule';
  };

  const first = await registry.load('daily_challenge', flakyFactory);
  assert.deepEqual(first, { status: 'error', error: 'Network failure #1' });
  assert.equal(registry.isReady('daily_challenge'), false);
  assert.equal(registry.getError('daily_challenge'), 'Network failure #1');

  // Failed retry stays safely in error state without poisoning ready cache
  registry.reset('daily_challenge');
  const second = await registry.load('daily_challenge', flakyFactory);
  assert.deepEqual(second, { status: 'error', error: 'Network failure #2' });
  assert.equal(registry.isReady('daily_challenge'), false);

  // Successful retry clears error and caches ready module
  registry.reset('daily_challenge');
  const third = await registry.load('daily_challenge', flakyFactory);
  assert.deepEqual(third, { status: 'ready', value: 'DailyModule' });
  assert.equal(registry.isReady('daily_challenge'), true);
  assert.equal(registry.getError('daily_challenge'), null);
});

test('section loader registry cancels stale operations on reset and dispose', async () => {
  const registry = createSectionLoaderRegistry<string>();
  let resolveStale!: (value: string) => void;

  const stalePromise = registry.load(
    'ball_sort',
    () =>
      new Promise<string>((resolve) => {
        resolveStale = resolve;
      }),
  );

  registry.reset('ball_sort');
  const fresh = await registry.load('ball_sort', async () => 'FreshBallModule');
  assert.deepEqual(fresh, { status: 'ready', value: 'FreshBallModule' });

  resolveStale('StaleBallModule');
  const staleResult = await stalePromise;
  assert.equal(staleResult.status, 'cancelled');
  assert.equal(registry.getCached('ball_sort'), 'FreshBallModule');

  // Dispose prevents subsequent late resolutions from committing
  let resolveAfterDispose!: (value: string) => void;
  const latePromise = registry.load(
    'level_select',
    () =>
      new Promise<string>((resolve) => {
        resolveAfterDispose = resolve;
      }),
  );
  registry.dispose();
  resolveAfterDispose('LateModule');
  const lateResult = await latePromise;
  assert.equal(lateResult.status, 'cancelled');
  assert.equal(registry.isReady('level_select'), false);
});

test('formatLoadingErrorMessage sanitizes raw dynamic-import URLs for players', () => {
  assert.equal(
    formatLoadingErrorMessage(
      'Failed to fetch dynamically imported module: http://localhost:3000/src/screens/DailyChallengeScreen.tsx',
      'Daily Challenge',
    ),
    'A network or cache interruption stopped this screen from loading. Check your connection and tap Retry.',
  );
  assert.equal(
    formatLoadingErrorMessage('   ', 'Water Sort'),
    'Water Sort could not finish loading. Please check your connection and try again.',
  );
  assert.equal(
    formatLoadingErrorMessage('Temporary storage lock.', 'Settings'),
    'Temporary storage lock.',
  );
});
