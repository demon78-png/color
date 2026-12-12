import test from 'node:test';
import assert from 'node:assert/strict';
import {
  loadSavedProfile,
  migrateSavePayload,
  SAVE_STORAGE_KEY,
  saveProfileToStorage,
  type StorageAdapter,
} from './saveSystem';
import {
  completeBallSortLevel,
  completeWaterSortLevel,
  createDefaultPlayerProfile,
  selectModeLevel,
  setActiveGameMode,
} from '../systems/profileManager';
import { CURRENT_SAVE_VERSION } from '../types/save';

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

test('creates and persists a fresh versioned save when storage is empty', () => {
  const storage = createMemoryStorage();
  const res = loadSavedProfile(storage);

  assert.equal(res.ok, true);
  assert.equal(res.source, 'fresh');
  assert.ok(res.profile.playerId.startsWith('CSG-'));

  const raw = storage.getItem(SAVE_STORAGE_KEY);
  assert.ok(raw !== null);
  const parsed = JSON.parse(raw);
  assert.equal(parsed.schemaVersion, CURRENT_SAVE_VERSION);
  assert.equal(parsed.profile.playerId, res.profile.playerId);
});

test('loads existing v1 save without overwriting user progress', () => {
  const profile = createDefaultPlayerProfile('2026-12-12T00:00:00.000Z');
  profile.coinBalance = 980;
  profile.progression.water.highestUnlockedLevel = 12;
  profile.progression.water.currentLevel = 12;

  const storage = createMemoryStorage();
  const write = saveProfileToStorage(profile, storage);
  assert.equal(write.ok, true);

  const loaded = loadSavedProfile(storage);
  assert.equal(loaded.ok, true);
  assert.equal(loaded.source, 'storage');
  assert.equal(loaded.profile.playerId, profile.playerId);
  assert.equal(loaded.profile.coinBalance, 980);
  assert.equal(loaded.profile.progression.water.highestUnlockedLevel, 12);
});

test('migrates legacy v0 payload to v1 without discarding existing user progress', () => {
  const legacySave = {
    playerId: 'CSG-LEG1-ACY2-0000',
    displayName: 'Veteran Sorter',
    coins: 740,
    activeMode: 'ball',
    progression: {
      ball: {
        currentLevel: 18,
        highestUnlockedLevel: 20,
      },
    },
  };

  const storage = createMemoryStorage({
    [SAVE_STORAGE_KEY]: JSON.stringify(legacySave),
  });

  const loaded = loadSavedProfile(storage);
  assert.equal(loaded.ok, true);
  assert.equal(loaded.source, 'migrated');
  assert.equal(loaded.migratedFromVersion, 0);
  assert.equal(loaded.profile.playerId, 'CSG-LEG1-ACY2-0000');
  assert.equal(loaded.profile.displayName, 'Veteran Sorter');
  assert.equal(loaded.profile.coinBalance, 740);
  assert.equal(loaded.profile.activeMode, 'ball');
  assert.equal(loaded.profile.progression.ball.highestUnlockedLevel, 20);
  assert.equal(loaded.profile.progression.ball.currentLevel, 18);

  const migratedEnvelope = migrateSavePayload(legacySave);
  assert.equal(migratedEnvelope.envelope.schemaVersion, 1);
});

test('handles corrupted JSON and storage write errors safely without throwing', () => {
  const corruptStorage = createMemoryStorage({
    [SAVE_STORAGE_KEY]: '{not-valid-json',
  });
  const recovered = loadSavedProfile(corruptStorage);
  assert.equal(recovered.ok, false);
  assert.equal(recovered.source, 'recovered');
  assert.ok(recovered.warning && recovered.warning.length > 0);

  const throwingStorage: StorageAdapter = {
    getItem: () => {
      throw new Error('Quota or security error');
    },
    setItem: () => {
      throw new Error('QuotaExceededError');
    },
    removeItem: () => {},
  };

  const loadErr = loadSavedProfile(throwingStorage);
  assert.equal(loadErr.ok, false);
  assert.equal(loadErr.source, 'recovered');

  const saveErr = saveProfileToStorage(createDefaultPlayerProfile(), throwingStorage);
  assert.equal(saveErr.ok, false);
  assert.match(saveErr.error ?? '', /QuotaExceededError/);
});

test('14, 15 & 16. Water Sort completion updates progression/stats while keeping M1 saves and Ball Sort intact', () => {
  // Simulate an M1 save payload loaded from localStorage with pre-existing Ball Sort progress
  const m1Profile = createDefaultPlayerProfile('2026-12-10T00:00:00.000Z');
  m1Profile.coinBalance = 400;
  m1Profile.displayName = 'M1 Sorter';
  m1Profile.settings.reducedMotion = true;
  m1Profile.progression.ball.highestUnlockedLevel = 7;
  m1Profile.progression.ball.currentLevel = 5;
  m1Profile.progression.ball.records[1] = {
    levelNumber: 1,
    unlocked: true,
    completed: true,
    stars: 3,
    bestMoves: 11,
    completedAtIso: '2026-12-10T01:00:00.000Z',
  };

  const storage = createMemoryStorage();
  saveProfileToStorage(m1Profile, storage);
  const loaded = loadSavedProfile(storage);
  assert.equal(loaded.ok, true);

  // Complete Water Sort Level 1 in 15 moves (par 18 -> 3 stars)
  const afterWin1 = completeWaterSortLevel(loaded.profile, 1, 15, 18, '2026-12-12T10:00:00.000Z');
  assert.equal(afterWin1.starsEarned, 3);
  assert.equal(afterWin1.coinsAwarded, 25);
  assert.equal(afterWin1.profile.progression.water.highestUnlockedLevel, 2);
  assert.equal(afterWin1.profile.progression.water.currentLevel, 2);
  assert.equal(afterWin1.profile.progression.water.records[1].completed, true);
  assert.equal(afterWin1.profile.progression.water.records[1].bestMoves, 15);
  assert.equal(afterWin1.profile.progression.water.records[2].unlocked, true);
  assert.equal(afterWin1.profile.statistics.waterLevelsCompleted, 1);

  // Ball Sort progression, settings, and identity remain completely untouched
  assert.equal(afterWin1.profile.displayName, 'M1 Sorter');
  assert.equal(afterWin1.profile.settings.reducedMotion, true);
  assert.equal(afterWin1.profile.progression.ball.highestUnlockedLevel, 7);
  assert.equal(afterWin1.profile.progression.ball.currentLevel, 5);
  assert.equal(afterWin1.profile.progression.ball.records[1].bestMoves, 11);

  // Persist and reload from storage
  saveProfileToStorage(afterWin1.profile, storage);
  const reloaded = loadSavedProfile(storage);
  assert.equal(reloaded.ok, true);
  assert.equal(reloaded.profile.progression.water.highestUnlockedLevel, 2);
  assert.equal(reloaded.profile.progression.water.records[1].bestMoves, 15);
  assert.equal(reloaded.profile.progression.ball.highestUnlockedLevel, 7);

  // Ball Sort mode & level selection navigation still operate independently
  const switchedToBall = setActiveGameMode(reloaded.profile, 'ball');
  const selectedBallLevel = selectModeLevel(switchedToBall, 'ball', 1);
  assert.equal(selectedBallLevel.activeMode, 'ball');
  assert.equal(selectedBallLevel.progression.ball.currentLevel, 1);
  assert.equal(selectedBallLevel.progression.water.currentLevel, 2);
});

test('21. Ball Sort completion awards coins once, unlocks first_drop, persists, and keeps Water Sort intact', () => {
  const baseProfile = createDefaultPlayerProfile('2026-12-12T00:00:00.000Z');
  const afterWater = completeWaterSortLevel(
    baseProfile,
    1,
    16,
    18,
    '2026-12-12T01:00:00.000Z',
  ).profile;
  const startingCoins = afterWater.coinBalance; // 275

  // First clear of Ball Sort Level 1 in 17 moves (par 18 -> 3 stars, +25 coins)
  const firstClear = completeBallSortLevel(
    afterWater,
    1,
    17,
    18,
    '2026-12-12T02:00:00.000Z',
  );
  assert.equal(firstClear.starsEarned, 3);
  assert.equal(firstClear.coinsAwarded, 25);
  assert.equal(firstClear.profile.coinBalance, startingCoins + 25);
  assert.equal(firstClear.profile.statistics.ballLevelsCompleted, 1);
  assert.equal(firstClear.profile.statistics.waterLevelsCompleted, 1);
  assert.equal(firstClear.profile.statistics.totalLevelsCompleted, 2);
  assert.equal(firstClear.profile.achievements.first_drop.unlocked, true);
  assert.equal(firstClear.profile.progression.ball.highestUnlockedLevel, 2);
  assert.equal(firstClear.profile.progression.ball.currentLevel, 1);
  assert.equal(firstClear.profile.progression.water.highestUnlockedLevel, 2);
  assert.equal(firstClear.profile.progression.water.records[1].bestMoves, 16);

  // Replaying Ball Sort Level 1 improves bestMoves but gives 0 duplicate coins
  const replay = completeBallSortLevel(
    firstClear.profile,
    1,
    15,
    18,
    '2026-12-12T03:00:00.000Z',
  );
  assert.equal(replay.coinsAwarded, 0);
  assert.equal(replay.isNewBestMoves, true);
  assert.equal(replay.profile.coinBalance, startingCoins + 25);
  assert.equal(replay.profile.progression.ball.records[1].bestMoves, 15);

  const storage = createMemoryStorage();
  saveProfileToStorage(replay.profile, storage);
  const reloaded = loadSavedProfile(storage);
  assert.equal(reloaded.ok, true);
  assert.equal(reloaded.profile.progression.ball.records[1].completed, true);
  assert.equal(reloaded.profile.progression.ball.records[1].bestMoves, 15);
  assert.equal(reloaded.profile.progression.water.records[1].bestMoves, 16);
});

