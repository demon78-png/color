import test from 'node:test';
import assert from 'node:assert/strict';
import { BOOSTER_DEFINITIONS } from '../economy/economyConfig';
import {
  loadSavedProfile,
  SAVE_BACKUP_KEY,
  SAVE_STORAGE_KEY,
  saveProfileToStorage,
  type StorageAdapter,
} from '../storage/saveSystem';
import {
  completeProfileModeTutorial,
  completeWaterSortLevel,
  createDefaultPlayerProfile,
  dismissProfileWelcomeOnboarding,
  resetProfileOnboarding,
} from '../systems/profileManager';
import {
  BOOSTER_QUICK_GUIDES,
  createInitialOnboardingState,
  hasExistingGameplayProgress,
  MODE_TUTORIALS,
  shouldAutoOpenModeTutorial,
  shouldShowWelcomeOnboarding,
} from './onboardingConfig';

function createMemoryStorage(initial: Record<string, string> = {}): StorageAdapter {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

test('new player receives welcome experience and both mode tutorials before completion', () => {
  const profile = createDefaultPlayerProfile('2026-12-18T00:00:00.000Z');
  assert.deepEqual(profile.onboarding, createInitialOnboardingState());
  assert.equal(hasExistingGameplayProgress(profile), false);
  assert.equal(shouldShowWelcomeOnboarding(profile), true);
  assert.equal(shouldShowWelcomeOnboarding(profile, { autostart: true }), false);
  assert.equal(shouldAutoOpenModeTutorial(profile, 'water'), true);
  assert.equal(shouldAutoOpenModeTutorial(profile, 'ball'), true);
  assert.equal(shouldAutoOpenModeTutorial(profile, 'water', { autostart: true }), false);
});

test('returning player who completed welcome is not interrupted again across save reload', () => {
  const storage = createMemoryStorage();
  const initial = loadSavedProfile(storage);
  assert.equal(shouldShowWelcomeOnboarding(initial.profile), true);

  const dismissed = dismissProfileWelcomeOnboarding(
    initial.profile,
    { skipped: false },
    '2026-12-18T00:01:00.000Z',
  );
  assert.equal(shouldShowWelcomeOnboarding(dismissed), false);
  saveProfileToStorage(dismissed, storage);

  const reloaded = loadSavedProfile(storage);
  assert.equal(reloaded.ok, true);
  assert.equal(reloaded.profile.onboarding?.welcomeCompleted, true);
  assert.equal(reloaded.profile.onboarding?.welcomeSkipped, false);
  assert.equal(shouldShowWelcomeOnboarding(reloaded.profile), false);
  assert.equal(shouldAutoOpenModeTutorial(reloaded.profile, 'water'), true);
});

test('skipping onboarding persists cleanly and prevents repeated welcome or auto-tutorial prompts', () => {
  const storage = createMemoryStorage();
  const fresh = createDefaultPlayerProfile('2026-12-18T00:00:00.000Z');
  const skipped = dismissProfileWelcomeOnboarding(
    fresh,
    { skipped: true },
    '2026-12-18T00:02:00.000Z',
  );

  saveProfileToStorage(skipped, storage);
  const reloaded = loadSavedProfile(storage);
  assert.equal(reloaded.ok, true);
  assert.equal(reloaded.profile.onboarding?.welcomeSkipped, true);
  assert.equal(shouldShowWelcomeOnboarding(reloaded.profile), false);
  assert.equal(shouldAutoOpenModeTutorial(reloaded.profile, 'water'), false);
  assert.equal(shouldAutoOpenModeTutorial(reloaded.profile, 'ball'), false);
});

test('Water Sort and Ball Sort tutorial completion track independently', () => {
  const initial = createDefaultPlayerProfile('2026-12-18T00:00:00.000Z');
  const afterWater = completeProfileModeTutorial(
    initial,
    'water',
    '2026-12-18T00:03:00.000Z',
  );

  assert.equal(afterWater.onboarding?.waterTutorialCompleted, true);
  assert.equal(afterWater.onboarding?.ballTutorialCompleted, false);
  assert.equal(shouldAutoOpenModeTutorial(afterWater, 'water'), false);
  assert.equal(shouldAutoOpenModeTutorial(afterWater, 'ball'), true);

  const afterBall = completeProfileModeTutorial(
    afterWater,
    'ball',
    '2026-12-18T00:04:00.000Z',
  );
  assert.equal(afterBall.onboarding?.waterTutorialCompleted, true);
  assert.equal(afterBall.onboarding?.ballTutorialCompleted, true);
  assert.equal(shouldAutoOpenModeTutorial(afterBall, 'water'), false);
  assert.equal(shouldAutoOpenModeTutorial(afterBall, 'ball'), false);
});

test('onboarding dismissal, tutorial completion, and reset never grant coins, XP, or alter progression', () => {
  const played = completeWaterSortLevel(
    createDefaultPlayerProfile('2026-12-18T00:00:00.000Z'),
    1,
    10,
    12,
    '2026-12-18T00:01:00.000Z',
  ).profile;

  const coinBefore = played.coinBalance;
  const xpBefore = played.xpProgression?.totalXp ?? 0;
  const txBefore = played.economy.transactions.length;
  const highestWaterBefore = played.progression.water.highestUnlockedLevel;

  const afterWelcome = dismissProfileWelcomeOnboarding(played, { skipped: false });
  const afterWaterTut = completeProfileModeTutorial(afterWelcome, 'water');
  const afterBallTut = completeProfileModeTutorial(afterWaterTut, 'ball');
  const afterReplayReset = resetProfileOnboarding(afterBallTut);

  for (const state of [afterWelcome, afterWaterTut, afterBallTut, afterReplayReset]) {
    assert.equal(state.coinBalance, coinBefore);
    assert.equal(state.xpProgression?.totalXp ?? 0, xpBefore);
    assert.equal(state.economy.transactions.length, txBefore);
    assert.equal(state.progression.water.highestUnlockedLevel, highestWaterBefore);
  }

  assert.equal(shouldShowWelcomeOnboarding(afterReplayReset), true);
  assert.equal(afterReplayReset.onboarding?.waterTutorialCompleted, false);
  assert.equal(afterReplayReset.onboarding?.ballTutorialCompleted, false);
});

test('existing saves without onboarding fields migrate safely without losing progress or interrupting veterans', () => {
  const legacyProfile = createDefaultPlayerProfile('2026-12-10T00:00:00.000Z');
  legacyProfile.displayName = 'Veteran Sorter';
  legacyProfile.coinBalance = 640;
  legacyProfile.progression.water.highestUnlockedLevel = 9;
  legacyProfile.progression.water.currentLevel = 8;
  legacyProfile.statistics.waterLevelsCompleted = 8;
  legacyProfile.statistics.totalLevelsCompleted = 8;
  delete legacyProfile.onboarding;

  const storage = createMemoryStorage({
    [SAVE_STORAGE_KEY]: JSON.stringify({
      schemaVersion: 1,
      savedAtIso: '2026-12-15T00:00:00.000Z',
      appMilestone: 'M10',
      saveRevision: 5,
      profile: legacyProfile,
    }),
  });

  const loaded = loadSavedProfile(storage);
  assert.equal(loaded.ok, true);
  assert.equal(loaded.profile.displayName, 'Veteran Sorter');
  assert.equal(loaded.profile.coinBalance, 640);
  assert.equal(loaded.profile.progression.water.highestUnlockedLevel, 9);
  assert.equal(loaded.profile.onboarding?.welcomeCompleted, true);
  assert.equal(shouldShowWelcomeOnboarding(loaded.profile), false);
});

test('backup recovery preserves onboarding state when primary save is corrupted', () => {
  let profile = createDefaultPlayerProfile('2026-12-18T00:00:00.000Z');
  profile = dismissProfileWelcomeOnboarding(profile, { skipped: false });
  profile = completeProfileModeTutorial(profile, 'water');

  const storage = createMemoryStorage();
  const saved = saveProfileToStorage(profile, storage);
  assert.equal(saved.ok, true);
  assert.ok(storage.getItem(SAVE_BACKUP_KEY));

  // Corrupt primary save while keeping valid backup
  storage.setItem(SAVE_STORAGE_KEY, '{corrupt');
  const recovered = loadSavedProfile(storage);
  assert.equal(recovered.ok, true);
  assert.equal(recovered.source, 'backup_recovered');
  assert.equal(recovered.profile.onboarding?.welcomeCompleted, true);
  assert.equal(recovered.profile.onboarding?.waterTutorialCompleted, true);
  assert.equal(recovered.profile.onboarding?.ballTutorialCompleted, false);
});

test('tutorial step definitions accurately reflect Water Sort, Ball Sort, and existing booster names', () => {
  assert.equal(MODE_TUTORIALS.water.steps.length, 5);
  assert.equal(MODE_TUTORIALS.ball.steps.length, 5);

  const waterText = MODE_TUTORIALS.water.steps.map((s) => `${s.title} ${s.description}`).join(' ');
  const ballText = MODE_TUTORIALS.ball.steps.map((s) => `${s.title} ${s.description}`).join(' ');

  assert.match(waterText, /Undo Move/);
  assert.match(waterText, /Smart Hint/);
  assert.match(waterText, /Extra Bottle/);
  assert.match(waterText, /Restart/);

  assert.match(ballText, /Undo Move/);
  assert.match(ballText, /Smart Hint/);
  assert.match(ballText, /Extra Tube/);
  assert.match(ballText, /one ball/i);

  assert.deepEqual(
    BOOSTER_QUICK_GUIDES.map((g) => g.name),
    [
      BOOSTER_DEFINITIONS.undo.name,
      BOOSTER_DEFINITIONS.hint.name,
      BOOSTER_DEFINITIONS.extra_bottle.name,
      BOOSTER_DEFINITIONS.extra_tube.name,
    ],
  );
});
