import assert from 'node:assert/strict';
import test from 'node:test';
import {
  filterPagedLevelNumbers,
  findNearestMatchingLevelPage,
} from '../game/shared/gameplayPolish';
import {
  importSaveToStorage,
  parseAndValidateImportedSave,
  serializeSaveExport,
} from '../storage/saveExportImport';
import {
  loadSavedProfile,
  migrateSavePayload,
  SAVE_STORAGE_KEY,
  saveProfileToStorage,
  validateAndSanitizeProfile,
  type StorageAdapter,
} from '../storage/saveSystem';
import {
  createDefaultPlayerProfile,
  toggleProfileFavoriteLevel,
} from '../systems/profileManager';
import {
  getFavoriteLevelsCount,
  getFavoriteLevelsForMode,
  isLevelFavorited,
  sanitizeFavoriteLevelArray,
  sanitizeFavoriteLevelsState,
  toggleFavoriteLevelInProfile,
} from './favoriteLevels';

class MemoryStorage implements StorageAdapter {
  private map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

test('toggleFavoriteLevelInProfile adds, sorts, removes, and preserves immutability', () => {
  const base = createDefaultPlayerProfile('2026-01-01T10:00:00.000Z');
  const add12 = toggleFavoriteLevelInProfile(base, 'water', 12);
  assert.equal(add12.valid, true);
  assert.equal(add12.favorited, true);
  assert.deepEqual(base.favorites, undefined);
  assert.deepEqual(getFavoriteLevelsForMode(add12.profile, 'water'), [12]);

  const add3 = toggleFavoriteLevelInProfile(add12.profile, 'water', 3);
  assert.equal(add3.valid, true);
  assert.equal(add3.favorited, true);
  assert.deepEqual(getFavoriteLevelsForMode(add3.profile, 'water'), [3, 12]);

  const remove12 = toggleFavoriteLevelInProfile(add3.profile, 'water', 12);
  assert.equal(remove12.valid, true);
  assert.equal(remove12.favorited, false);
  assert.deepEqual(getFavoriteLevelsForMode(remove12.profile, 'water'), [3]);
});

test('Water Sort and Ball Sort favorites remain strictly separate', () => {
  let profile = createDefaultPlayerProfile('2026-01-01T10:00:00.000Z');
  profile = toggleProfileFavoriteLevel(profile, 'water', 5).profile;
  profile = toggleProfileFavoriteLevel(profile, 'ball', 5).profile;
  profile = toggleProfileFavoriteLevel(profile, 'ball', 21).profile;

  assert.equal(isLevelFavorited(profile, 'water', 5), true);
  assert.equal(isLevelFavorited(profile, 'water', 21), false);
  assert.equal(isLevelFavorited(profile, 'ball', 5), true);
  assert.equal(isLevelFavorited(profile, 'ball', 21), true);
  assert.equal(getFavoriteLevelsCount(profile, 'water'), 1);
  assert.equal(getFavoriteLevelsCount(profile, 'ball'), 2);
  assert.equal(getFavoriteLevelsCount(profile), 3);

  // Removing Water #5 must not affect Ball #5
  profile = toggleProfileFavoriteLevel(profile, 'water', 5).profile;
  assert.equal(isLevelFavorited(profile, 'water', 5), false);
  assert.equal(isLevelFavorited(profile, 'ball', 5), true);
});

test('invalid favorite level numbers are rejected safely without modifying profile', () => {
  const base = createDefaultPlayerProfile('2026-01-01T10:00:00.000Z');
  for (const invalid of [0, -5, 501, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
    const res = toggleFavoriteLevelInProfile(base, 'water', invalid);
    assert.equal(res.valid, false);
    assert.equal(res.favorited, false);
    assert.equal(res.profile, base);
  }
});

test('sanitizeFavoriteLevelArray and sanitizeFavoriteLevelsState clean corrupted data', () => {
  assert.deepEqual(sanitizeFavoriteLevelArray(null, 500), []);
  assert.deepEqual(sanitizeFavoriteLevelArray('bad', 500), []);
  assert.deepEqual(
    sanitizeFavoriteLevelArray([42, 42, 0, -1, 501, 3.2, '7', 7, 1, null], 500),
    [1, 7, 42],
  );
  assert.deepEqual(
    sanitizeFavoriteLevelsState({
      water: [10, 2, 10, 999],
      ball: [8, 'invalid', -3, 8, 500],
    }),
    {
      water: [2, 10],
      ball: [8, 500],
    },
  );

  // Full profile sanitization
  const dirty = createDefaultPlayerProfile('2026-01-01T00:00:00.000Z');
  (dirty as unknown as Record<string, unknown>).favorites = {
    water: [5, 5, 1, 900],
    ball: 'not-an-array',
  };
  const clean = validateAndSanitizeProfile(dirty);
  assert.deepEqual(clean.favorites, { water: [1, 5], ball: [] });
});

test('level selection filter helpers support favorites across pages', () => {
  const profile = createDefaultPlayerProfile('2026-01-01T00:00:00.000Z');
  const page1 = Array.from({ length: 50 }, (_, i) => i + 1);
  const favorites = [4, 19, 125];

  assert.deepEqual(
    filterPagedLevelNumbers(page1, profile.progression.water, 'favorites', favorites),
    [4, 19],
  );
  const match = findNearestMatchingLevelPage(
    profile.progression.water,
    'favorites',
    1,
    50,
    500,
    favorites,
  );
  assert.equal(match.totalMatchingCount, 3);
  assert.equal(match.nearestPageIndex, 0);
  assert.equal(match.firstMatchLevelOnNearestPage, 4);
});

test('favorites persist cleanly in storage, migrate from V0/V1, and survive export/import', () => {
  const storage = new MemoryStorage();
  let profile = createDefaultPlayerProfile('2026-01-01T10:00:00.000Z');
  profile = toggleProfileFavoriteLevel(profile, 'water', 2).profile;
  profile = toggleProfileFavoriteLevel(profile, 'water', 14).profile;
  profile = toggleProfileFavoriteLevel(profile, 'ball', 7).profile;

  const saved = saveProfileToStorage(profile, storage);
  assert.equal(saved.ok, true);

  const loaded = loadSavedProfile(storage);
  assert.deepEqual(loaded.profile.favorites, { water: [2, 14], ball: [7] });

  // Export & import round-trip
  const exported = serializeSaveExport(loaded.profile, loaded.saveRevision, '2026-01-01T11:00:00.000Z');
  const parsed = parseAndValidateImportedSave(exported);
  assert.equal(parsed.ok, true);

  const targetStorage = new MemoryStorage();
  const imported = importSaveToStorage(exported, targetStorage);
  assert.equal(imported.ok, true);
  assert.deepEqual(loadSavedProfile(targetStorage).profile.favorites, {
    water: [2, 14],
    ball: [7],
  });

  // Legacy V0 migration without favorites
  const v0 = migrateSavePayload({
    playerId: 'legacy-v0',
    displayName: 'Oldie',
    coinBalance: 300,
  });
  assert.ok(v0.envelope);
  assert.deepEqual(getFavoriteLevelsForMode(v0.envelope.profile, 'water'), []);
  assert.deepEqual(getFavoriteLevelsForMode(v0.envelope.profile, 'ball'), []);

  // Legacy V1 save without favorites
  const v1Profile = createDefaultPlayerProfile('2025-12-01T00:00:00.000Z');
  delete v1Profile.favorites;
  const legacyStorage = new MemoryStorage();
  legacyStorage.setItem(
    SAVE_STORAGE_KEY,
    JSON.stringify({
      schemaVersion: 1,
      appMilestone: 'M10',
      savedAtIso: '2025-12-01T00:00:00.000Z',
      profile: v1Profile,
    }),
  );
  const legacyLoaded = loadSavedProfile(legacyStorage);
  assert.equal(legacyLoaded.profile.favorites, undefined);
  assert.equal(isLevelFavorited(legacyLoaded.profile, 'water', 1), false);
});

test('toggling favorites never modifies coins, XP, or progression statistics', () => {
  const base = createDefaultPlayerProfile('2026-01-01T10:00:00.000Z');
  const after = toggleProfileFavoriteLevel(base, 'water', 1).profile;

  assert.equal(after.coinBalance, base.coinBalance);
  assert.equal(after.xpProgression?.totalXp, base.xpProgression?.totalXp);
  assert.deepEqual(after.statistics, base.statistics);
  assert.deepEqual(after.progression, base.progression);
});
