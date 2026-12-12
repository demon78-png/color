import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDefaultPlayerProfile,
  selectModeLevel,
  setActiveGameMode,
  updatePlayerDisplayName,
  updatePlayerSettings,
} from './profileManager';

test('default profile initializes locally without registration', () => {
  const profile = createDefaultPlayerProfile('2026-12-12T00:00:00.000Z');
  assert.ok(profile.playerId.startsWith('CSG-'));
  assert.equal(profile.coinBalance, 250);
  assert.equal(profile.progression.water.currentLevel, 1);
  assert.equal(profile.progression.ball.currentLevel, 1);
});

test('updates settings, display name, active mode, and clamps unlocked level selection', () => {
  let profile = createDefaultPlayerProfile();
  profile = updatePlayerSettings(profile, { soundEnabled: false, colorblindLabels: true });
  assert.equal(profile.settings.soundEnabled, false);
  assert.equal(profile.settings.colorblindLabels, true);

  profile = updatePlayerDisplayName(profile, '  Astra  ');
  assert.equal(profile.displayName, 'Astra');

  profile = setActiveGameMode(profile, 'ball');
  assert.equal(profile.activeMode, 'ball');

  // Cannot jump past highestUnlockedLevel (which is 1 initially)
  profile = selectModeLevel(profile, 'ball', 99);
  assert.equal(profile.progression.ball.currentLevel, 1);
});
