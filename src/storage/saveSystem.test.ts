import test from 'node:test';
import assert from 'node:assert/strict';
import {
  loadSavedProfile,
  migrateSavePayload,
  SAVE_BACKUP_KEY,
  SAVE_STORAGE_KEY,
  saveProfileToStorage,
  verifyPersistedPrimarySave,
  type StorageAdapter,
} from './saveSystem';
import {
  completeBallSortLevel,
  completeWaterSortLevel,
  createDefaultPlayerProfile,
  selectModeLevel,
  setActiveGameMode,
} from '../systems/profileManager';
import type { PlayerProfile } from '../types/profile';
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

  // Complete Water Sort Level 1 in 15 moves (par 18 -> 3 stars: 25 first-clear + 10 star bonus)
  const afterWin1 = completeWaterSortLevel(loaded.profile, 1, 15, 18, '2026-12-12T10:00:00.000Z');
  assert.equal(afterWin1.starsEarned, 3);
  assert.equal(afterWin1.firstClearCoinsAwarded, 25);
  assert.equal(afterWin1.starBonusCoinsAwarded, 10);
  assert.equal(afterWin1.coinsAwarded, 35);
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
  const startingCoins = afterWater.coinBalance; // 285

  // First clear of Ball Sort Level 1 in 17 moves (par 18 -> 3 stars, +25 first clear +10 star bonus +50 first_drop achievement)
  const firstClear = completeBallSortLevel(
    afterWater,
    1,
    17,
    18,
    '2026-12-12T02:00:00.000Z',
  );
  assert.equal(firstClear.starsEarned, 3);
  assert.equal(firstClear.firstClearCoinsAwarded, 25);
  assert.equal(firstClear.starBonusCoinsAwarded, 10);
  assert.equal(firstClear.coinsAwarded, 35);
  assert.equal(firstClear.achievementCoinsAwarded, 50);
  assert.equal(firstClear.profile.coinBalance, startingCoins + 35 + 50);
  assert.equal(firstClear.profile.statistics.ballLevelsCompleted, 1);
  assert.equal(firstClear.profile.statistics.waterLevelsCompleted, 1);
  assert.equal(firstClear.profile.statistics.totalLevelsCompleted, 2);
  assert.equal(firstClear.profile.achievements.first_drop.unlocked, true);
  assert.equal(firstClear.profile.progression.ball.highestUnlockedLevel, 2);
  assert.equal(firstClear.profile.progression.ball.currentLevel, 2);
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
  assert.equal(replay.achievementCoinsAwarded, 0);
  assert.equal(replay.isNewBestMoves, true);
  assert.equal(replay.profile.coinBalance, startingCoins + 35 + 50);
  assert.equal(replay.profile.progression.ball.records[1].bestMoves, 15);

  const storage = createMemoryStorage();
  saveProfileToStorage(replay.profile, storage);
  const reloaded = loadSavedProfile(storage);
  assert.equal(reloaded.ok, true);
  assert.equal(reloaded.profile.progression.ball.records[1].completed, true);
  assert.equal(reloaded.profile.progression.ball.records[1].bestMoves, 15);
  assert.equal(reloaded.profile.progression.water.records[1].bestMoves, 16);
});

test('M5: loads pre-M5 v1 saves cleanly, preserves progress/coins, and initializes boosters & rewards without granting duplicates', () => {
  const preM5Envelope = {
    schemaVersion: 1,
    savedAtIso: '2026-12-10T00:00:00.000Z',
    appMilestone: 'M1',
    profile: {
      playerId: 'CSG-M400-SAVE-TEST',
      displayName: 'M4 Veteran',
      createdAtIso: '2026-12-01T00:00:00.000Z',
      lastActiveIso: '2026-12-10T00:00:00.000Z',
      coinBalance: 640,
      activeMode: 'water',
      statistics: {
        totalMovesMade: 45,
        totalLevelsCompleted: 1,
        waterLevelsCompleted: 1,
        ballLevelsCompleted: 0,
        totalStarsEarned: 3,
        currentStreakDays: 0,
        totalPlayTimeSeconds: 120,
      },
      settings: {
        soundEnabled: false,
        musicEnabled: true,
        hapticsEnabled: true,
        colorblindLabels: true,
        reducedMotion: false,
      },
      progression: {
        water: {
          mode: 'water',
          currentLevel: 2,
          highestUnlockedLevel: 2,
          records: {
            1: {
              levelNumber: 1,
              unlocked: true,
              completed: true,
              stars: 3,
              bestMoves: 14,
              completedAtIso: '2026-12-10T00:00:00.000Z',
            },
          },
        },
      },
    },
  };

  const storage = createMemoryStorage({
    [SAVE_STORAGE_KEY]: JSON.stringify(preM5Envelope),
  });
  const loaded = loadSavedProfile(storage);
  assert.equal(loaded.ok, true);
  assert.equal(loaded.profile.coinBalance, 640);
  assert.equal(loaded.profile.displayName, 'M4 Veteran');
  assert.equal(loaded.profile.settings.colorblindLabels, true);
  assert.equal(loaded.profile.boosters.undo, 3);
  assert.equal(loaded.profile.boosters.hint, 2);
  assert.equal(loaded.profile.boosters.extra_bottle, 1);
  assert.equal(loaded.profile.boosters.extra_tube, 1);
  assert.equal(loaded.profile.dailyRewards.streakCount, 0);
  assert.deepEqual(loaded.profile.starChests.claimedChestIds, []);

  // Replaying already-completed Water Level 1 grants 0 duplicate level coins;
  // pre-M5 save had no achievements object so first_pour unlocks once (+50 achievement coins), then 0 on subsequent replay
  const replay = completeWaterSortLevel(loaded.profile, 1, 12, 18);
  assert.equal(replay.coinsAwarded, 0);
  assert.equal(replay.achievementCoinsAwarded, 50);
  assert.equal(replay.profile.coinBalance, 690);
  const secondReplay = completeWaterSortLevel(replay.profile, 1, 11, 18);
  assert.equal(secondReplay.coinsAwarded, 0);
  assert.equal(secondReplay.achievementCoinsAwarded, 0);
  assert.equal(secondReplay.profile.coinBalance, 690);
  assert.equal(loaded.profile.settings.masterMuted, false);
});

test('M6/M10: writes appMilestone M10 on V1 envelope and persists masterMuted cleanly', () => {
  const storage = createMemoryStorage();
  const profile = createDefaultPlayerProfile('2026-12-13T00:00:00.000Z');
  profile.settings.masterMuted = true;
  profile.settings.reducedMotion = true;

  const writeRes = saveProfileToStorage(profile, storage);
  assert.equal(writeRes.ok, true);
  assert.equal(writeRes.verified, true);
  assert.equal(writeRes.backupWritten, true);

  const raw = storage.getItem(SAVE_STORAGE_KEY);
  assert.ok(raw !== null);
  const envelope = JSON.parse(raw);
  assert.equal(envelope.schemaVersion, 1);
  assert.equal(envelope.appMilestone, 'M10');

  const reloaded = loadSavedProfile(storage);
  assert.equal(reloaded.ok, true);
  assert.equal(reloaded.profile.settings.masterMuted, true);
  assert.equal(reloaded.profile.settings.reducedMotion, true);
  assert.equal(reloaded.hasValidBackup, true);
});

test('M6/M7: preserves M5 and M6 V1 saves without losing coins, progression, rewards, boosters, or settings', () => {
  for (const milestone of ['M5', 'M6'] as const) {
    const oldEnvelope = {
      schemaVersion: 1,
      savedAtIso: '2026-12-12T12:00:00.000Z',
      appMilestone: milestone,
      profile: {
        playerId: `CSG-${milestone}00-SAVE-TEST`,
        displayName: `${milestone} Champion`,
        createdAtIso: '2026-12-01T00:00:00.000Z',
        lastActiveIso: '2026-12-12T12:00:00.000Z',
        coinBalance: 815,
        activeMode: 'ball',
        statistics: {
          totalMovesMade: 120,
          totalLevelsCompleted: 5,
          waterLevelsCompleted: 3,
          ballLevelsCompleted: 2,
          totalStarsEarned: 14,
          currentStreakDays: 3,
          totalPlayTimeSeconds: 640,
        },
        settings: {
          soundEnabled: true,
          musicEnabled: false,
          hapticsEnabled: false,
          colorblindLabels: true,
          reducedMotion: true,
        },
        progression: {
          water: {
            mode: 'water',
            currentLevel: 4,
            highestUnlockedLevel: 4,
            records: {
              1: { levelNumber: 1, unlocked: true, completed: true, stars: 3, bestMoves: 14, completedAtIso: '2026-12-11T00:00:00.000Z' },
            },
          },
          ball: {
            mode: 'ball',
            currentLevel: 3,
            highestUnlockedLevel: 3,
            records: {
              1: { levelNumber: 1, unlocked: true, completed: true, stars: 3, bestMoves: 13, completedAtIso: '2026-12-11T01:00:00.000Z' },
            },
          },
        },
        boosters: {
          undo: 5,
          hint: 4,
          extra_bottle: 2,
          extra_tube: 3,
        },
        dailyRewards: {
          lastClaimDateKey: '2026-12-12',
          streakCount: 3,
          cycleDayIndex: 3,
          totalClaims: 3,
          lastClaimedCycleDay: 3,
        },
        starChests: {
          claimedChestIds: ['stars_15'],
        },
      },
    };

    const storage = createMemoryStorage({
      [SAVE_STORAGE_KEY]: JSON.stringify(oldEnvelope),
    });
    const loaded = loadSavedProfile(storage);

    assert.equal(loaded.ok, true);
    assert.equal(loaded.source, 'storage');
    assert.equal(loaded.profile.coinBalance, 815);
    assert.equal(loaded.profile.progression.water.highestUnlockedLevel, 4);
    assert.equal(loaded.profile.progression.ball.highestUnlockedLevel, 3);
    assert.equal(loaded.profile.boosters.undo, 5);
    assert.equal(loaded.profile.boosters.hint, 4);
    assert.equal(loaded.profile.boosters.extra_bottle, 2);
    assert.equal(loaded.profile.boosters.extra_tube, 3);
    assert.equal(loaded.profile.dailyRewards.streakCount, 3);
    assert.equal(loaded.profile.dailyRewards.lastClaimDateKey, '2026-12-12');
    assert.deepEqual(loaded.profile.starChests.claimedChestIds, ['stars_15']);
    assert.equal(loaded.profile.settings.masterMuted, false);
    assert.equal(loaded.profile.settings.soundEnabled, true);
    assert.equal(loaded.profile.settings.musicEnabled, false);
    assert.equal(loaded.profile.settings.hapticsEnabled, false);
    assert.equal(loaded.profile.settings.colorblindLabels, true);
    assert.equal(loaded.profile.settings.reducedMotion, true);
  }
});

test('M7: maintains separate local backup and recovers automatically when primary save is corrupted or structurally invalid', () => {
  const storage = createMemoryStorage();
  const profile = createDefaultPlayerProfile('2026-12-13T00:00:00.000Z');
  profile.displayName = 'Backup Hero';
  profile.coinBalance = 910;
  profile.progression.water.highestUnlockedLevel = 9;
  profile.progression.water.currentLevel = 9;

  const saved = saveProfileToStorage(profile, storage, { expectedRevision: 0, writerId: 'TAB-A' });
  assert.equal(saved.ok, true);
  assert.equal(saved.backupWritten, true);

  // Corrupt primary save JSON
  storage.setItem(SAVE_STORAGE_KEY, '{corrupt_json!!');
  const recoveredFromCorrupt = loadSavedProfile(storage);
  assert.equal(recoveredFromCorrupt.ok, true);
  assert.equal(recoveredFromCorrupt.source, 'backup_recovered');
  assert.equal(recoveredFromCorrupt.profile.displayName, 'Backup Hero');
  assert.equal(recoveredFromCorrupt.profile.coinBalance, 910);
  assert.equal(recoveredFromCorrupt.profile.progression.water.highestUnlockedLevel, 9);
  assert.match(recoveredFromCorrupt.warning ?? '', /restored/i);

  // Also recover when primary contains structurally invalid JSON object (e.g. {})
  storage.setItem(SAVE_STORAGE_KEY, '{"unrelated": true}');
  const recoveredFromInvalidStruct = loadSavedProfile(storage);
  assert.equal(recoveredFromInvalidStruct.ok, true);
  assert.equal(recoveredFromInvalidStruct.source, 'backup_recovered');
  assert.equal(recoveredFromInvalidStruct.profile.displayName, 'Backup Hero');
});

test('M7: warns safely without loop or overwriting when both primary and backup are invalid', () => {
  const storage = createMemoryStorage({
    [SAVE_STORAGE_KEY]: '{broken_primary',
    color_sorting_game_save_v1_backup: '{broken_backup',
  });

  const loaded = loadSavedProfile(storage);
  assert.equal(loaded.ok, false);
  assert.equal(loaded.source, 'recovered');
  assert.equal(loaded.hasValidBackup, false);
  assert.match(loaded.warning ?? '', /backup/i);
  // Raw primary is not silently wiped
  assert.equal(storage.getItem(SAVE_STORAGE_KEY), '{broken_primary');
});

test('M7: handles rapid consecutive saves, preserves write ordering, and rejects stale writes', () => {
  const storage = createMemoryStorage();
  let current = createDefaultPlayerProfile('2026-12-13T00:00:00.000Z');
  let rev = 0;

  for (let i = 1; i <= 5; i++) {
    current = { ...current, coinBalance: 250 + i * 25 };
    const res = saveProfileToStorage(current, storage, {
      expectedRevision: rev,
      writerId: 'TAB-MAIN',
    });
    assert.equal(res.ok, true);
    assert.equal(res.saveRevision, rev + 1);
    rev = res.saveRevision;
  }

  // Attempt stale write from an older revision / another tab
  const staleProfile = { ...current, coinBalance: 99999 };
  const staleWrite = saveProfileToStorage(staleProfile, storage, {
    expectedRevision: 2,
    writerId: 'TAB-STALE',
  });
  assert.equal(staleWrite.ok, false);
  assert.equal(staleWrite.conflictDetected, true);
  assert.equal(staleWrite.externalRevision, 5);

  const loaded = loadSavedProfile(storage);
  assert.equal(loaded.profile.coinBalance, 375);
});

test('M7: preserves existing valid backup when primary write fails verification or quota', () => {
  const inner = new Map<string, string>();
  const goodProfile = createDefaultPlayerProfile('2026-12-13T00:00:00.000Z');
  goodProfile.coinBalance = 555;

  const normalAdapter = createMemoryStorage();
  const initialWrite = saveProfileToStorage(goodProfile, normalAdapter);
  assert.equal(initialWrite.ok, true);

  const rawGood = normalAdapter.getItem(SAVE_STORAGE_KEY)!;
  const rawBackup = normalAdapter.getItem('color_sorting_game_save_v1_backup')!;
  inner.set(SAVE_STORAGE_KEY, rawGood);
  inner.set('color_sorting_game_save_v1_backup', rawBackup);

  // Storage adapter that silently drops primary writes (fails read-back verification)
  const flakyAdapter: StorageAdapter = {
    getItem: (k) => inner.get(k) ?? null,
    setItem: (k, v) => {
      if (k === SAVE_STORAGE_KEY) {
        // Pretend write happened without persisting new value -> read-back detects mismatch
        return;
      }
      inner.set(k, v);
    },
    removeItem: (k) => inner.delete(k),
  };

  const mutated = { ...goodProfile, coinBalance: 777 };
  const writeAttempt = saveProfileToStorage(mutated, flakyAdapter, { expectedRevision: 1 });
  assert.equal(writeAttempt.ok, false);
  assert.equal(writeAttempt.verified, false);
  // Existing valid backup must NOT have been overwritten with unverified state
  const preservedBackup = JSON.parse(inner.get('color_sorting_game_save_v1_backup')!);
  assert.equal(preservedBackup.profile.coinBalance, 555);
});

test('M7: invalid profile fields sanitize safely without crashing', () => {
  const corruptedFieldsPayload = {
    schemaVersion: 1,
    savedAtIso: '2026-12-13T00:00:00.000Z',
    profile: {
      playerId: 'CSG-SANITIZE-01',
      coinBalance: -500,
      activeMode: 'invalid_mode',
      settings: {
        masterMuted: 'yes',
        soundEnabled: 123,
      },
      boosters: {
        undo: -3,
        hint: 'bad',
      },
      progression: {
        water: {
          highestUnlockedLevel: 999999,
          currentLevel: -5,
        },
      },
    },
  };

  const storage = createMemoryStorage({
    [SAVE_STORAGE_KEY]: JSON.stringify(corruptedFieldsPayload),
  });
  const loaded = loadSavedProfile(storage);
  assert.equal(loaded.ok, true);
  assert.equal(loaded.profile.playerId, 'CSG-SANITIZE-01');
  assert.equal(loaded.profile.coinBalance, 0);
  assert.equal(loaded.profile.activeMode, 'water');
  assert.equal(loaded.profile.settings.masterMuted, false);
  assert.equal(loaded.profile.settings.soundEnabled, true);
  assert.equal(loaded.profile.boosters.undo, 0);
  assert.equal(loaded.profile.boosters.hint, 2);
  assert.equal(loaded.profile.progression.water.highestUnlockedLevel, 500);
  assert.equal(loaded.profile.progression.water.currentLevel, 1);
});

test('M7: verifyPersistedPrimarySave fails when storage alters any profile section while preserving playerId, coinBalance, and revision', () => {
  const baseProfile = completeBallSortLevel(
    completeWaterSortLevel(
      createDefaultPlayerProfile('2026-12-13T00:00:00.000Z'),
      1,
      15,
      18,
      '2026-12-13T01:00:00.000Z',
    ).profile,
    1,
    14,
    18,
    '2026-12-13T02:00:00.000Z',
  ).profile;

  baseProfile.boosters.hint = 7;
  baseProfile.dailyRewards = {
    lastClaimDateKey: '2026-12-13',
    streakCount: 3,
    cycleDayIndex: 3,
    totalClaims: 3,
    lastClaimedCycleDay: 3,
  };
  baseProfile.starChests.claimedChestIds = ['stars_15'];
  baseProfile.settings.masterMuted = true;
  baseProfile.settings.colorblindLabels = true;
  baseProfile.statistics.totalMovesMade = 42;
  baseProfile.economy.transactions.push({
    id: 'txn-optional-undefined-test',
    amount: 50,
    type: 'earning',
    source: 'daily_reward',
    timestampIso: '2026-12-13T02:30:00.000Z',
    boosterId: undefined,
    rewardId: undefined,
  });

  // Ordinary successful save with full profile sections must pass verification
  const cleanStorage = createMemoryStorage();
  const cleanWrite = saveProfileToStorage(baseProfile, cleanStorage, {
    expectedRevision: 0,
    writerId: 'TAB-MAIN',
  });
  assert.equal(cleanWrite.ok, true);
  assert.equal(cleanWrite.verified, true);
  assert.equal(cleanWrite.backupWritten, true);

  const baselineRaw = cleanStorage.getItem(SAVE_STORAGE_KEY)!;
  const baselineBackupRaw = cleanStorage.getItem(SAVE_BACKUP_KEY)!;

  const mutations: Array<{ name: string; mutate: (p: PlayerProfile) => void }> = [
    {
      name: 'water progression and level records',
      mutate: (p) => {
        p.progression.water.records[1].stars = 1;
      },
    },
    {
      name: 'ball progression and level records',
      mutate: (p) => {
        p.progression.ball.highestUnlockedLevel = 99;
      },
    },
    {
      name: 'economy transactions',
      mutate: (p) => {
        p.economy.transactions.pop();
      },
    },
    {
      name: 'processed reward keys',
      mutate: (p) => {
        p.economy.processedRewardKeys.pop();
      },
    },
    {
      name: 'booster inventory',
      mutate: (p) => {
        p.boosters.hint = 99;
      },
    },
    {
      name: 'daily rewards',
      mutate: (p) => {
        p.dailyRewards.streakCount = 1;
      },
    },
    {
      name: 'star chests',
      mutate: (p) => {
        p.starChests.claimedChestIds = [];
      },
    },
    {
      name: 'achievements',
      mutate: (p) => {
        p.achievements.first_drop.unlocked = false;
      },
    },
    {
      name: 'statistics',
      mutate: (p) => {
        p.statistics.totalMovesMade = 0;
      },
    },
    {
      name: 'player settings',
      mutate: (p) => {
        p.settings.masterMuted = false;
      },
    },
    {
      name: 'daily challenge state',
      mutate: (p) => {
        p.dailyChallenge = {
          lastCompletedDateKey: '2026-12-13',
          streakCount: 99,
          bestStreak: 99,
          totalCompleted: 99,
          completedDateKeys: ['2026-12-13'],
        };
      },
    },
    {
      name: 'xp progression state',
      mutate: (p) => {
        p.xpProgression = {
          totalXp: 0,
          awardedEventIds: [],
        };
      },
    },
    {
      name: 'profile customization state',
      mutate: (p) => {
        p.customization = {
          avatarId: 'cobalt_sphere',
          frameId: 'classic_glass',
          backgroundId: 'deep_cosmos',
          themeId: 'indigo_prism',
          titleId: null,
          equippedBadgeIds: [],
        };
      },
    },
    {
      name: 'onboarding state',
      mutate: (p) => {
        p.onboarding = {
          welcomeCompleted: true,
          welcomeSkipped: true,
          waterTutorialCompleted: true,
          ballTutorialCompleted: true,
        };
      },
    },
  ];

  for (const { name, mutate } of mutations) {
    const store = new Map<string, string>([
      [SAVE_STORAGE_KEY, baselineRaw],
      [SAVE_BACKUP_KEY, baselineBackupRaw],
    ]);

    const mutatingAdapter: StorageAdapter = {
      getItem: (k) => store.get(k) ?? null,
      setItem: (k, value) => {
        if (k === SAVE_STORAGE_KEY) {
          const parsed = JSON.parse(value) as {
            schemaVersion: number;
            saveRevision: number;
            profile: PlayerProfile;
          };
          // Preserve schemaVersion, saveRevision, playerId, and coinBalance unchanged,
          // while silently altering the targeted profile section during write.
          mutate(parsed.profile);
          store.set(k, JSON.stringify(parsed));
          return;
        }
        store.set(k, value);
      },
      removeItem: (k) => store.delete(k),
    };

    const nextProfile = structuredClone(baseProfile);
    nextProfile.displayName = 'Verified Writer';
    const writeRes = saveProfileToStorage(nextProfile, mutatingAdapter, {
      expectedRevision: 1,
      writerId: 'TAB-MAIN',
    });

    assert.equal(writeRes.ok, false, `expected save to fail verification for ${name}`);
    assert.equal(writeRes.verified, false, `expected verified=false for ${name}`);
    assert.equal(
      store.get(SAVE_BACKUP_KEY),
      baselineBackupRaw,
      `expected valid backup to stay untouched when ${name} fails verification`,
    );
  }

  // Also test read-back tampering via getItem directly against verifyPersistedPrimarySave
  const parsedClean = JSON.parse(baselineRaw) as {
    schemaVersion: 1;
    savedAtIso: string;
    appMilestone: 'M10';
    saveRevision: number;
    lastWriterId?: string;
    profile: PlayerProfile;
  };
  assert.equal(verifyPersistedPrimarySave(cleanStorage, parsedClean), true);

  const readTamperingAdapter: StorageAdapter = {
    getItem: (k) => {
      const raw = cleanStorage.getItem(k);
      if (k === SAVE_STORAGE_KEY && raw) {
        const parsed = JSON.parse(raw) as typeof parsedClean;
        parsed.profile.settings.colorblindLabels = false;
        return JSON.stringify(parsed);
      }
      return raw;
    },
    setItem: (k, v) => cleanStorage.setItem(k, v),
    removeItem: (k) => cleanStorage.removeItem(k),
  };

  assert.equal(verifyPersistedPrimarySave(readTamperingAdapter, parsedClean), false);
});

test('M10: preserves M7 and M9 saves and backfills unpaid unlocked achievements once across reloads', () => {
  const preM10Profile = createDefaultPlayerProfile('2026-12-14T00:00:00.000Z');
  preM10Profile.coinBalance = 420;
  preM10Profile.achievements.first_pour = {
    ...preM10Profile.achievements.first_pour,
    progress: 1,
    unlocked: true,
    unlockedAtIso: '2026-12-14T00:05:00.000Z',
  };

  const preM10Envelope = {
    schemaVersion: 1,
    savedAtIso: '2026-12-14T00:05:00.000Z',
    appMilestone: 'M9',
    saveRevision: 4,
    profile: preM10Profile,
  };

  const storage = createMemoryStorage({
    [SAVE_STORAGE_KEY]: JSON.stringify(preM10Envelope),
  });

  const firstLoad = loadSavedProfile(storage);
  assert.equal(firstLoad.ok, true);
  assert.equal(firstLoad.profile.coinBalance, 470);
  assert.equal(
    firstLoad.profile.economy.processedRewardKeys.includes('achievement:first_pour'),
    true,
  );

  // Second load must NOT double-pay the backfilled achievement
  const secondLoad = loadSavedProfile(storage);
  assert.equal(secondLoad.ok, true);
  assert.equal(secondLoad.profile.coinBalance, 470);
});

test('M14: migrates M13 saves without XP or customization cleanly, backfills historical XP once, and preserves all progress', () => {
  const m13Profile = createDefaultPlayerProfile('2026-12-01T00:00:00.000Z');
  m13Profile.displayName = 'Legacy M13 Sorter';
  m13Profile.coinBalance = 510;
  m13Profile.progression.water.records[1] = {
    levelNumber: 1,
    unlocked: true,
    completed: true,
    stars: 3,
    bestMoves: 10,
    completedAtIso: '2026-12-10T01:00:00.000Z',
  };
  m13Profile.progression.water.highestUnlockedLevel = 2;
  m13Profile.progression.water.currentLevel = 2;
  m13Profile.achievements.first_pour = {
    ...m13Profile.achievements.first_pour,
    progress: 1,
    unlocked: true,
    unlockedAtIso: '2026-12-10T01:00:00.000Z',
  };
  delete m13Profile.xpProgression;
  delete m13Profile.customization;

  const m13Envelope = {
    schemaVersion: 1,
    savedAtIso: '2026-12-16T00:00:00.000Z',
    appMilestone: 'M10',
    saveRevision: 7,
    profile: m13Profile,
  };

  const storage = createMemoryStorage({
    [SAVE_STORAGE_KEY]: JSON.stringify(m13Envelope),
  });

  const firstLoad = loadSavedProfile(storage);
  assert.equal(firstLoad.ok, true);
  assert.equal(firstLoad.profile.displayName, 'Legacy M13 Sorter');
  // 80 XP (Level 1 3★) + 60 XP (first_pour) = 140 XP
  assert.equal(firstLoad.profile.xpProgression?.totalXp, 140);
  assert.equal(firstLoad.profile.customization?.avatarId, 'prism_drop');

  // Reloading must be strictly idempotent
  const secondLoad = loadSavedProfile(storage);
  assert.equal(secondLoad.ok, true);
  assert.equal(secondLoad.profile.xpProgression?.totalXp, 140);
});





