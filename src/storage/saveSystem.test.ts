import test from 'node:test';
import assert from 'node:assert/strict';
import {
  loadSavedProfile,
  migrateSavePayload,
  SAVE_STORAGE_KEY,
  saveProfileToStorage,
  type StorageAdapter,
} from './saveSystem';
import { createDefaultPlayerProfile } from '../systems/profileManager';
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
