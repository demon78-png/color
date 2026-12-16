import assert from 'node:assert/strict';
import test from 'node:test';
import { createDefaultPlayerProfile } from '../systems/profileManager';
import {
  attemptPwaUpdateWithFlush,
  flushPendingProfileSave,
} from './saveFlushCoordinator';
import {
  loadSavedProfile,
  SAVE_STORAGE_KEY,
  saveProfileToStorage,
  type StorageAdapter,
} from './saveSystem';

function createMemoryStorage(
  initial: Record<string, string> = {},
): StorageAdapter & { dump: () => Record<string, string> } {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
    removeItem: (key) => {
      store.delete(key);
    },
    dump: () => Object.fromEntries(store.entries()),
  };
}

test('M11.1: successful pending save flush permits PWA update reload and persists latest progress', async () => {
  const storage = createMemoryStorage();
  const base = createDefaultPlayerProfile('2026-12-16T00:00:00.000Z');
  const initialWrite = saveProfileToStorage(base, storage, {
    expectedRevision: 0,
    writerId: 'TAB-A',
  });
  assert.equal(initialWrite.ok, true);

  const modified = {
    ...base,
    coinBalance: 777,
    displayName: 'Updated Player',
  };

  let applyCalls = 0;
  const outcome = await attemptPwaUpdateWithFlush({
    flushPendingSave: () =>
      flushPendingProfileSave({
        profile: modified,
        pendingFlush: true,
        conflictActive: false,
        expectedRevision: initialWrite.saveRevision,
        writerId: 'TAB-A',
        adapter: storage,
      }),
    applyUpdate: () => {
      applyCalls += 1;
    },
  });

  assert.equal(outcome.reloaded, true);
  assert.equal(outcome.status, 'saved');
  assert.equal(outcome.flushResult?.ok, true);
  assert.equal(outcome.flushResult?.saveRevision, 2);
  assert.equal(applyCalls, 1);

  const reloaded = loadSavedProfile(storage);
  assert.equal(reloaded.ok, true);
  assert.equal(reloaded.profile.coinBalance, 777);
  assert.equal(reloaded.profile.displayName, 'Updated Player');
});

test('M11.1: failed storage write prevents PWA update reload and explains waiting state', async () => {
  const base = createDefaultPlayerProfile('2026-12-16T00:00:00.000Z');
  const failingStorage: StorageAdapter = {
    getItem: () => null,
    setItem: () => {
      throw new Error('QuotaExceededError: storage full');
    },
    removeItem: () => {},
  };

  let applyCalls = 0;
  const outcome = await attemptPwaUpdateWithFlush({
    flushPendingSave: () =>
      flushPendingProfileSave({
        profile: { ...base, coinBalance: 450 },
        pendingFlush: true,
        conflictActive: false,
        expectedRevision: 1,
        writerId: 'TAB-A',
        adapter: failingStorage,
      }),
    applyUpdate: () => {
      applyCalls += 1;
    },
  });

  assert.equal(outcome.reloaded, false);
  assert.equal(outcome.status, 'failed');
  assert.equal(outcome.blockedReason, 'failed');
  assert.equal(outcome.flushResult?.ok, false);
  assert.equal(applyCalls, 0);
  assert.ok(outcome.bannerMessage?.includes('Update is waiting'));
  assert.ok(outcome.bannerMessage?.includes('could not be safely saved'));
});

test('M11.1: active save conflict prevents PWA update reload and does not overwrite other tab save', async () => {
  const storage = createMemoryStorage();
  const base = createDefaultPlayerProfile('2026-12-16T00:00:00.000Z');

  // TAB-A loads at revision 1
  const rev1 = saveProfileToStorage(base, storage, {
    expectedRevision: 0,
    writerId: 'TAB-A',
  });
  assert.equal(rev1.ok, true);

  // TAB-B writes revision 2 with 999 coins
  const externalProfile = { ...base, coinBalance: 999, displayName: 'Tab B Winner' };
  const rev2 = saveProfileToStorage(externalProfile, storage, {
    expectedRevision: 1,
    writerId: 'TAB-B',
  });
  assert.equal(rev2.ok, true);

  const rawBefore = storage.getItem(SAVE_STORAGE_KEY);

  // 1) Explicit conflictActive flag blocks reload
  let applyCalls = 0;
  const blockedActive = await attemptPwaUpdateWithFlush({
    flushPendingSave: () =>
      flushPendingProfileSave({
        profile: { ...base, coinBalance: 333 },
        pendingFlush: true,
        conflictActive: true,
        expectedRevision: 1,
        writerId: 'TAB-A',
        adapter: storage,
      }),
    applyUpdate: () => {
      applyCalls += 1;
    },
  });

  assert.equal(blockedActive.reloaded, false);
  assert.equal(blockedActive.status, 'conflict');
  assert.equal(blockedActive.blockedReason, 'conflict');
  assert.equal(applyCalls, 0);
  assert.equal(storage.getItem(SAVE_STORAGE_KEY), rawBefore);
  assert.ok(blockedActive.bannerMessage?.includes('another browser tab updated your save'));

  // 2) Storage-detected revision race (even before storage event fired) also blocks reload without overwriting
  const blockedRace = await attemptPwaUpdateWithFlush({
    flushPendingSave: () =>
      flushPendingProfileSave({
        profile: { ...base, coinBalance: 333 },
        pendingFlush: true,
        conflictActive: false,
        expectedRevision: 1,
        writerId: 'TAB-A',
        adapter: storage,
      }),
    applyUpdate: () => {
      applyCalls += 1;
    },
  });

  assert.equal(blockedRace.reloaded, false);
  assert.equal(blockedRace.status, 'conflict');
  assert.equal(blockedRace.flushResult?.externalRevision, 2);
  assert.equal(applyCalls, 0);
  assert.equal(storage.getItem(SAVE_STORAGE_KEY), rawBefore);

  // 3) Even with pendingFlush=false, an unacknowledged newer revision from another tab blocks unsafe reload
  const blockedCleanTabRace = await attemptPwaUpdateWithFlush({
    flushPendingSave: () =>
      flushPendingProfileSave({
        profile: base,
        pendingFlush: false,
        conflictActive: false,
        expectedRevision: 1,
        writerId: 'TAB-A',
        adapter: storage,
      }),
    applyUpdate: () => {
      applyCalls += 1;
    },
  });

  assert.equal(blockedCleanTabRace.reloaded, false);
  assert.equal(blockedCleanTabRace.status, 'conflict');
  assert.equal(applyCalls, 0);
});

test('M11.1: retrying PWA update after storage recovery or conflict resolution permits reload', async () => {
  const backingStorage = createMemoryStorage();
  const base = createDefaultPlayerProfile('2026-12-16T00:00:00.000Z');
  const rev1 = saveProfileToStorage(base, backingStorage, {
    expectedRevision: 0,
    writerId: 'TAB-A',
  });
  assert.equal(rev1.ok, true);

  let writeShouldFail = true;
  const flakyStorage: StorageAdapter = {
    getItem: (k) => backingStorage.getItem(k),
    setItem: (k, v) => {
      if (writeShouldFail) {
        throw new Error('QuotaExceededError');
      }
      backingStorage.setItem(k, v);
    },
    removeItem: (k) => backingStorage.removeItem(k),
  };

  const pendingProfile = { ...base, coinBalance: 605 };
  let applyCalls = 0;

  // Attempt 1 fails due to storage error -> reload prevented
  const firstAttempt = await attemptPwaUpdateWithFlush({
    flushPendingSave: () =>
      flushPendingProfileSave({
        profile: pendingProfile,
        pendingFlush: true,
        conflictActive: false,
        expectedRevision: rev1.saveRevision,
        writerId: 'TAB-A',
        adapter: flakyStorage,
      }),
    applyUpdate: () => {
      applyCalls += 1;
    },
  });
  assert.equal(firstAttempt.reloaded, false);
  assert.equal(applyCalls, 0);

  // Storage recovers, user retries update -> flushes pending save and reloads
  writeShouldFail = false;
  const retryAfterStorageFix = await attemptPwaUpdateWithFlush({
    flushPendingSave: () =>
      flushPendingProfileSave({
        profile: pendingProfile,
        pendingFlush: true,
        conflictActive: false,
        expectedRevision: rev1.saveRevision,
        writerId: 'TAB-A',
        adapter: flakyStorage,
      }),
    applyUpdate: () => {
      applyCalls += 1;
    },
  });
  assert.equal(retryAfterStorageFix.reloaded, true);
  assert.equal(retryAfterStorageFix.status, 'saved');
  assert.equal(applyCalls, 1);
  assert.equal(loadSavedProfile(backingStorage).profile.coinBalance, 605);

  // Now simulate conflict recovery: TAB-B advances revision -> blocked until conflict is resolved
  const rev3 = saveProfileToStorage(
    { ...base, coinBalance: 888 },
    backingStorage,
    { expectedRevision: 2, writerId: 'TAB-B' },
  );
  assert.equal(rev3.ok, true);

  const blockedByConflict = await attemptPwaUpdateWithFlush({
    flushPendingSave: () =>
      flushPendingProfileSave({
        profile: pendingProfile,
        pendingFlush: true,
        conflictActive: true,
        expectedRevision: 2,
        writerId: 'TAB-A',
        adapter: backingStorage,
      }),
    applyUpdate: () => {
      applyCalls += 1;
    },
  });
  assert.equal(blockedByConflict.reloaded, false);
  assert.equal(applyCalls, 1);

  // User chooses "Reload Newer Save" in Settings (clears pendingFlush & conflictActive, updates revision=3)
  const resolved = loadSavedProfile(backingStorage);
  assert.equal(resolved.profile.coinBalance, 888);

  const retryAfterConflictResolved = await attemptPwaUpdateWithFlush({
    flushPendingSave: () =>
      flushPendingProfileSave({
        profile: resolved.profile,
        pendingFlush: false,
        conflictActive: false,
        expectedRevision: resolved.saveRevision,
        writerId: 'TAB-A',
        adapter: backingStorage,
      }),
    applyUpdate: () => {
      applyCalls += 1;
    },
  });
  assert.equal(retryAfterConflictResolved.reloaded, true);
  assert.equal(retryAfterConflictResolved.status, 'no_pending_changes');
  assert.equal(applyCalls, 2);
});

test('M11.1: no pending changes does not unnecessarily block PWA update even if storage is unavailable', async () => {
  const base = createDefaultPlayerProfile('2026-12-16T00:00:00.000Z');
  let applyCalls = 0;

  const outcome = await attemptPwaUpdateWithFlush({
    flushPendingSave: () =>
      flushPendingProfileSave({
        profile: base,
        pendingFlush: false,
        conflictActive: false,
        expectedRevision: 1,
        writerId: 'TAB-A',
        adapter: null,
      }),
    applyUpdate: () => {
      applyCalls += 1;
    },
  });

  assert.equal(outcome.reloaded, true);
  assert.equal(outcome.status, 'no_pending_changes');
  assert.equal(outcome.flushResult?.ok, true);
  assert.equal(applyCalls, 1);
});
