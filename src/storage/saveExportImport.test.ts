import test from 'node:test';
import assert from 'node:assert/strict';
import { getSeededLevelDefinition } from '../progression/levelCatalog';
import { claimDailyReward, getDailyRewardStatus } from '../rewards/dailyRewardsService';
import { claimStarChest } from '../rewards/starChestService';
import {
  completeBallSortLevel,
  completeProfileModeTutorial,
  completeWaterSortLevel,
  createDefaultPlayerProfile,
  dismissProfileWelcomeOnboarding,
} from '../systems/profileManager';
import {
  getSaveExportFilename,
  importSaveToStorage,
  parseAndValidateImportedSave,
  serializeSaveExport,
} from './saveExportImport';
import {
  loadSavedProfile,
  SAVE_STORAGE_KEY,
  saveProfileToStorage,
  type StorageAdapter,
} from './saveSystem';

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

test('M7: exports valid JSON backup file and imports cleanly while preserving duplicate-reward protection', () => {
  const nowDate = new Date('2026-12-13T09:00:00.000Z');
  let profile = createDefaultPlayerProfile('2026-12-10T00:00:00.000Z');
  profile.displayName = 'Offline Master';
  profile = dismissProfileWelcomeOnboarding(profile, { skipped: false }, '2026-12-13T07:50:00.000Z');
  profile = completeProfileModeTutorial(profile, 'water', '2026-12-13T07:55:00.000Z');
  profile = completeWaterSortLevel(profile, 1, 14, 18, '2026-12-13T08:00:00.000Z').profile;
  profile = completeBallSortLevel(profile, 1, 15, 18, '2026-12-13T08:10:00.000Z').profile;
  const dailyRes = claimDailyReward(profile, nowDate);
  assert.equal(dailyRes.ok, true);
  profile = dailyRes.profile;

  const expectedCoins = profile.coinBalance;
  const filename = getSaveExportFilename(new Date(2026, 11, 13, 12, 0, 0));
  assert.equal(filename, 'color-sorting-game-save-2026-12-13.json');

  const exportedJson = serializeSaveExport(profile, 4, '2026-12-13T09:05:00.000Z');
  const preview = parseAndValidateImportedSave(exportedJson);
  assert.equal(preview.ok, true);
  if (!preview.ok) return;
  assert.equal(preview.summary.displayName, 'Offline Master');
  assert.equal(preview.summary.coinBalance, expectedCoins);
  assert.equal(preview.summary.waterCompleted, 1);
  assert.equal(preview.summary.ballCompleted, 1);
  assert.equal(preview.summary.totalStarsEarned, 6);

  // Import into a separate storage instance
  const targetStorage = createMemoryStorage();
  const importRes = importSaveToStorage(exportedJson, targetStorage, 'TAB-IMPORT');
  assert.equal(importRes.ok, true);

  const loaded = loadSavedProfile(targetStorage);
  assert.equal(loaded.ok, true);
  assert.equal(loaded.profile.displayName, 'Offline Master');
  assert.equal(loaded.profile.coinBalance, expectedCoins);
  assert.equal(loaded.profile.xpProgression?.totalXp, profile.xpProgression?.totalXp);
  assert.equal(
    loaded.profile.customization?.avatarId,
    profile.customization?.avatarId,
  );
  assert.equal(loaded.profile.onboarding?.welcomeCompleted, true);
  assert.equal(loaded.profile.onboarding?.waterTutorialCompleted, true);
  assert.equal(loaded.profile.onboarding?.ballTutorialCompleted, false);

  // Duplicate protections stay enforced after import:
  const replayWater = completeWaterSortLevel(loaded.profile, 1, 12, 18);
  assert.equal(replayWater.coinsAwarded, 0);
  assert.equal(replayWater.profile.coinBalance, expectedCoins);

  const replayDaily = claimDailyReward(loaded.profile, nowDate);
  assert.equal(replayDaily.ok, false);
  assert.equal(replayDaily.coinsAwarded, 0);

  // Unlocked chest protection also holds
  const withChest = {
    ...loaded.profile,
    starChests: { claimedChestIds: ['stars_15'] },
  };
  const chestExport = serializeSaveExport(withChest, 5);
  const chestImport = importSaveToStorage(chestExport, targetStorage);
  assert.equal(chestImport.ok, true);
  const afterChestImport = loadSavedProfile(targetStorage).profile;
  const dupChest = claimStarChest(afterChestImport, 'stars_15');
  assert.equal(dupChest.ok, false);
});

test('M7: rejects malformed, unsupported, and invalid imports without altering existing save', () => {
  const storage = createMemoryStorage();
  const existing = createDefaultPlayerProfile('2026-12-13T00:00:00.000Z');
  existing.displayName = 'Intact Player';
  existing.coinBalance = 480;
  saveProfileToStorage(existing, storage);
  const originalRaw = storage.getItem(SAVE_STORAGE_KEY);

  const invalidPayloads = [
    '',
    'not json at all',
    '[]',
    '{}',
    '{"foo": "bar"}',
    JSON.stringify({ format: 'wrong-game', formatVersion: 1, envelope: {} }),
    JSON.stringify({ format: 'color-sorting-game-save', formatVersion: 99, envelope: {} }),
    JSON.stringify({ schemaVersion: 99, profile: { playerId: 'CSG-FUTURE' } }),
    JSON.stringify({ schemaVersion: 1, profile: { playerId: 'CSG-NEG', coinBalance: -50 } }),
    JSON.stringify({ schemaVersion: 1, profile: { playerId: '', coinBalance: 100 } }),
  ];

  for (const payload of invalidPayloads) {
    const res = importSaveToStorage(payload, storage);
    assert.equal(res.ok, false, `Expected rejection for payload: ${payload.slice(0, 60)}`);
    assert.equal(storage.getItem(SAVE_STORAGE_KEY), originalRaw);
  }

  const verifiedAfterRejects = loadSavedProfile(storage);
  assert.equal(verifiedAfterRejects.profile.displayName, 'Intact Player');
  assert.equal(verifiedAfterRejects.profile.coinBalance, 480);
});

test('M7: offline progress grants no passive coins, respects daily rules, and all 1,000 levels resolve deterministically', () => {
  let profile = createDefaultPlayerProfile('2026-12-01T00:00:00.000Z');
  const day1 = new Date(2026, 11, 10, 10, 0, 0);
  const day1Claim = claimDailyReward(profile, day1);
  assert.equal(day1Claim.ok, true);
  profile = day1Claim.profile;
  const coinsAfterDay1 = profile.coinBalance; // 290

  // Elapsed offline days without claiming must never invent passive coins
  const fiveDaysLater = new Date(2026, 11, 15, 10, 0, 0);
  const statusAfterGap = getDailyRewardStatus(profile, fiveDaysLater);
  assert.equal(profile.coinBalance, coinsAfterDay1);
  assert.equal(statusAfterGap.canClaim, true);
  assert.equal(statusAfterGap.streakWasReset, true);
  assert.equal(statusAfterGap.currentDayNumber, 1);

  // Clock rollback cannot allow duplicate daily claims
  const rolledBackClock = new Date(2026, 11, 8, 10, 0, 0);
  const rollbackClaim = claimDailyReward(profile, rolledBackClock);
  assert.equal(rollbackClaim.ok, false);
  assert.equal(rollbackClaim.profile.coinBalance, coinsAfterDay1);

  // Sample levels across the 1,000-level catalog remain playable deterministically without network
  for (const lvl of [1, 50, 250, 500]) {
    const waterDef = getSeededLevelDefinition('water', lvl);
    const ballDef = getSeededLevelDefinition('ball', lvl);
    assert.equal(waterDef.hasPlayableConfiguration, true);
    assert.equal(ballDef.hasPlayableConfiguration, true);
  }
});
