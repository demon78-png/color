import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyBallMove,
  createInitialBallSortState,
} from '../game/ball-sort/ballSortEngine';
import type { PuzzleColorId } from '../types/game';
import {
  applyMove,
  createInitialWaterSortState,
} from '../game/water-sort/waterSortEngine';
import { recordLevelCompletion } from '../progression/levelCatalog';
import {
  ACTIVE_RUN_STORAGE_KEY,
  loadActiveBallRunWithMeta,
  loadActiveWaterRunWithMeta,
  saveActiveBallRun,
  saveActiveWaterRun,
} from '../storage/activeRunStorage';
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
  completeBallSortLevel,
  completeWaterSortLevel,
  createDefaultPlayerProfile,
} from '../systems/profileManager';
import { formatDurationSeconds } from '../utils/format';
import {
  buildPersonalRecordsDashboard,
  compareBestPerformance,
  elapsedMsToRecordSeconds,
  evaluatePersonalRecordUpdate,
  formatParDeltaLabel,
  MAX_RECENT_RECORDS,
  sanitizeRecentRecords,
  sanitizeRecordTimeSeconds,
  type LevelPersonalRecordItem,
} from './personalRecords';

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

test('formatDurationSeconds handles valid, zero, and missing durations cleanly', () => {
  assert.equal(formatDurationSeconds(null), '—');
  assert.equal(formatDurationSeconds(undefined), '—');
  assert.equal(formatDurationSeconds(-5), '—');
  assert.equal(formatDurationSeconds(Number.NaN), '—');
  assert.equal(formatDurationSeconds(0), '0s');
  assert.equal(formatDurationSeconds(42), '42s');
  assert.equal(formatDurationSeconds(65), '1m 05s');
  assert.equal(formatDurationSeconds(3661), '1h 01m 01s');
  assert.equal(formatParDeltaLabel(null), '—');
  assert.equal(formatParDeltaLabel(0), 'On par');
  assert.equal(formatParDeltaLabel(-11), '11 under par');
  assert.equal(formatParDeltaLabel(4), '4 over par');
});

test('elapsedMsToRecordSeconds converts positive active play time and rejects invalid values', () => {
  assert.equal(elapsedMsToRecordSeconds(null), null);
  assert.equal(elapsedMsToRecordSeconds(undefined), null);
  assert.equal(elapsedMsToRecordSeconds(0), null);
  assert.equal(elapsedMsToRecordSeconds(-100), null);
  assert.equal(elapsedMsToRecordSeconds(Number.NaN), null);
  assert.equal(elapsedMsToRecordSeconds(400), 1);
  assert.equal(elapsedMsToRecordSeconds(1999), 1);
  assert.equal(elapsedMsToRecordSeconds(14520), 14);
});

test('first record creation captures moves, time, timestamps, and completionCount', () => {
  const base = createDefaultPlayerProfile('2026-01-01T10:00:00.000Z');
  const outcome = completeWaterSortLevel(
    base,
    1,
    12,
    10,
    '2026-01-01T10:02:00.000Z',
    28,
  );

  assert.equal(outcome.isFirstRecord, true);
  assert.equal(outcome.isNewBestMoves, true);
  assert.equal(outcome.isNewBestTime, true);
  assert.equal(outcome.previousBestMoves, null);
  assert.equal(outcome.previousBestTimeSeconds, null);
  assert.equal(outcome.completionTimeSeconds, 28);

  const rec = outcome.profile.progression.water.records[1];
  assert.ok(rec);
  assert.equal(rec.completed, true);
  assert.equal(rec.bestMoves, 12);
  assert.equal(rec.bestTimeSeconds, 28);
  assert.equal(rec.completionCount, 1);
  assert.equal(rec.completedAtIso, '2026-01-01T10:02:00.000Z');
  assert.equal(rec.bestMovesAchievedAtIso, '2026-01-01T10:02:00.000Z');
  assert.equal(rec.bestTimeAchievedAtIso, '2026-01-01T10:02:00.000Z');
  assert.equal(rec.lastCompletedAtIso, '2026-01-01T10:02:00.000Z');

  assert.equal(outcome.profile.recentRecords?.length, 1);
  assert.equal(outcome.profile.recentRecords?.[0]?.metric, 'both');
  assert.equal(outcome.profile.recentRecords?.[0]?.isFirstRecord, true);
});

test('first record creation without time keeps bestTimeSeconds null and metric fewest_moves', () => {
  const base = createDefaultPlayerProfile('2026-01-01T10:00:00.000Z');
  const outcome = completeWaterSortLevel(
    base,
    1,
    10,
    10,
    '2026-01-01T10:02:00.000Z',
    null,
  );

  assert.equal(outcome.isFirstRecord, true);
  assert.equal(outcome.isNewBestMoves, true);
  assert.equal(outcome.isNewBestTime, false);
  assert.equal(outcome.completionTimeSeconds, null);
  const rec = outcome.profile.progression.water.records[1];
  assert.equal(rec?.bestTimeSeconds ?? null, null);
  assert.equal(outcome.profile.recentRecords?.[0]?.metric, 'fewest_moves');
});

test('improved fastest time only updates time timestamp and preserves move timestamp', () => {
  let profile = createDefaultPlayerProfile('2026-01-01T10:00:00.000Z');
  const first = completeWaterSortLevel(
    profile,
    1,
    10,
    10,
    '2026-01-01T10:01:00.000Z',
    45,
  );
  profile = first.profile;

  const faster = completeWaterSortLevel(
    profile,
    1,
    13, // worse moves
    10,
    '2026-01-01T10:05:00.000Z',
    30, // better time
  );

  assert.equal(faster.isFirstRecord, false);
  assert.equal(faster.isNewBestMoves, false);
  assert.equal(faster.isNewBestTime, true);
  assert.equal(faster.previousBestMoves, 10);
  assert.equal(faster.previousBestTimeSeconds, 45);

  const rec = faster.profile.progression.water.records[1];
  assert.equal(rec?.bestMoves, 10);
  assert.equal(rec?.bestTimeSeconds, 30);
  assert.equal(rec?.bestMovesAchievedAtIso, '2026-01-01T10:01:00.000Z');
  assert.equal(rec?.bestTimeAchievedAtIso, '2026-01-01T10:05:00.000Z');
  assert.equal(rec?.completedAtIso, '2026-01-01T10:01:00.000Z');
  assert.equal(rec?.lastCompletedAtIso, '2026-01-01T10:05:00.000Z');
  assert.equal(rec?.completionCount, 2);
  assert.equal(faster.profile.recentRecords?.length, 2);
  assert.equal(faster.profile.recentRecords?.[0]?.metric, 'fastest_time');
  assert.equal(faster.profile.recentRecords?.[0]?.isFirstRecord, false);
});

test('improved move count only updates moves timestamp and preserves time timestamp', () => {
  let profile = createDefaultPlayerProfile('2026-01-01T10:00:00.000Z');
  profile = completeWaterSortLevel(
    profile,
    2,
    15,
    10,
    '2026-01-01T10:01:00.000Z',
    25,
  ).profile;

  const fewer = completeWaterSortLevel(
    profile,
    2,
    11, // better moves
    10,
    '2026-01-01T10:06:00.000Z',
    40, // slower time
  );

  assert.equal(fewer.isNewBestMoves, true);
  assert.equal(fewer.isNewBestTime, false);
  const rec = fewer.profile.progression.water.records[2];
  assert.equal(rec?.bestMoves, 11);
  assert.equal(rec?.bestTimeSeconds, 25);
  assert.equal(rec?.bestMovesAchievedAtIso, '2026-01-01T10:06:00.000Z');
  assert.equal(rec?.bestTimeAchievedAtIso, '2026-01-01T10:01:00.000Z');
  assert.equal(fewer.profile.recentRecords?.[0]?.metric, 'fewest_moves');
});

test('tied records NEVER overwrite timestamps, trigger new-best flags, or append duplicates', () => {
  let profile = createDefaultPlayerProfile('2026-01-01T10:00:00.000Z');
  profile = completeWaterSortLevel(
    profile,
    1,
    10,
    10,
    '2026-01-01T10:01:00.000Z',
    22,
  ).profile;

  const tied = completeWaterSortLevel(
    profile,
    1,
    10,
    10,
    '2026-01-01T10:09:00.000Z',
    22,
  );

  assert.equal(tied.isFirstRecord, false);
  assert.equal(tied.isNewBestMoves, false);
  assert.equal(tied.isNewBestTime, false);
  assert.equal(tied.profile.recentRecords?.length, 1);

  const rec = tied.profile.progression.water.records[1];
  assert.equal(rec?.bestMovesAchievedAtIso, '2026-01-01T10:01:00.000Z');
  assert.equal(rec?.bestTimeAchievedAtIso, '2026-01-01T10:01:00.000Z');
  assert.equal(rec?.lastCompletedAtIso, '2026-01-01T10:09:00.000Z');
  assert.equal(rec?.completionCount, 2);

  // Direct evaluator check
  const evalTie = evaluatePersonalRecordUpdate(
    { completed: true, bestMoves: 10, bestTimeSeconds: 22 },
    10,
    22,
  );
  assert.equal(evalTie.metric, null);
  assert.equal(evalTie.isNewBestMoves, false);
  assert.equal(evalTie.isNewBestTime, false);
});

test('repeated level completion increments count and never lowers stars or bests', () => {
  let profile = createDefaultPlayerProfile('2026-01-01T10:00:00.000Z');
  profile = completeWaterSortLevel(
    profile,
    1,
    10,
    10,
    '2026-01-01T10:01:00.000Z',
    20,
  ).profile;

  const worse = completeWaterSortLevel(
    profile,
    1,
    18,
    10,
    '2026-01-01T10:05:00.000Z',
    55,
  );

  const rec = worse.profile.progression.water.records[1];
  assert.equal(rec?.stars, 3);
  assert.equal(rec?.bestMoves, 10);
  assert.equal(rec?.bestTimeSeconds, 20);
  assert.equal(rec?.completionCount, 2);
  assert.equal(rec?.completedAtIso, '2026-01-01T10:01:00.000Z');
  assert.equal(worse.isNewBestMoves, false);
  assert.equal(worse.isNewBestTime, false);
  assert.equal(worse.profile.recentRecords?.length, 1);
});

test('Water Sort and Ball Sort personal records remain strictly separate', () => {
  let profile = createDefaultPlayerProfile('2026-01-01T10:00:00.000Z');
  profile = completeWaterSortLevel(
    profile,
    1,
    12,
    10,
    '2026-01-01T10:01:00.000Z',
    35,
  ).profile;
  profile = completeBallSortLevel(
    profile,
    1,
    8,
    9,
    '2026-01-01T10:02:00.000Z',
    18,
  ).profile;

  const dashboard = buildPersonalRecordsDashboard(profile);
  assert.equal(dashboard.water.completedLevelsCount, 1);
  assert.equal(dashboard.ball.completedLevelsCount, 1);
  assert.equal(dashboard.water.fastestCompletion?.bestTimeSeconds, 35);
  assert.equal(dashboard.ball.fastestCompletion?.bestTimeSeconds, 18);
  assert.equal(dashboard.water.fewestMoves?.bestMoves, 12);
  assert.equal(dashboard.ball.fewestMoves?.bestMoves, 8);
  assert.equal(dashboard.totalLevelsWithRecords, 2);
  assert.equal(dashboard.totalTimedLevels, 2);
});

test('compareBestPerformance orders strictly from stars, par delta, moves, time, level', () => {
  const mk = (overrides: Partial<LevelPersonalRecordItem>): LevelPersonalRecordItem => ({
    mode: 'water',
    levelNumber: 1,
    stars: 3,
    bestMoves: 10,
    parMoves: 10,
    parDelta: 0,
    bestTimeSeconds: 30,
    completionCount: 1,
    completedAtIso: null,
    bestMovesAchievedAtIso: null,
    bestTimeAchievedAtIso: null,
    lastCompletedAtIso: null,
    ...overrides,
  });

  const list = [
    mk({ levelNumber: 5, stars: 2, parDelta: 1, bestMoves: 9, bestTimeSeconds: 10 }),
    mk({ levelNumber: 4, stars: 3, parDelta: 0, bestMoves: 10, bestTimeSeconds: null }),
    mk({ levelNumber: 3, stars: 3, parDelta: 0, bestMoves: 10, bestTimeSeconds: 25 }),
    mk({ levelNumber: 2, stars: 3, parDelta: -1, bestMoves: 11, bestTimeSeconds: 40 }),
    mk({ levelNumber: 1, stars: 3, parDelta: -1, bestMoves: 9, bestTimeSeconds: 50 }),
  ];

  const ordered = [...list].sort(compareBestPerformance).map((item) => item.levelNumber);
  assert.deepEqual(ordered, [1, 2, 3, 4, 5]);
});

test('interrupted runs persist elapsedActiveMs without creating records and accept legacy V1 runs', () => {
  const storage = new MemoryStorage();
  const profile = createDefaultPlayerProfile('2026-01-01T10:00:00.000Z');

  // Water mid-game run
  const startBottles: PuzzleColorId[][] = [
    ['crimson', 'amber', 'crimson', 'amber'],
    ['amber', 'crimson', 'amber', 'crimson'],
    [],
  ];
  const initialWater = createInitialWaterSortState({
    levelNumber: 1,
    bottles: startBottles,
    capacity: 4,
  });
  const movedWater = applyMove(initialWater, 0, 2);
  assert.equal(movedWater.valid, true);
  assert.equal(
    saveActiveWaterRun(
      {
        playerId: profile.playerId,
        slot: 'water',
        seed: 'water-1',
        state: movedWater.state,
        elapsedActiveMs: 18500,
      },
      storage,
    ),
    true,
  );
  const loadedWater = loadActiveWaterRunWithMeta(
    {
      playerId: profile.playerId,
      slot: 'water',
      levelNumber: 1,
      seed: 'water-1',
      capacity: 4,
      expectedStartingBottles: startBottles,
    },
    storage,
  );
  assert.ok(loadedWater);
  assert.equal(loadedWater.elapsedActiveMs, 18500);
  assert.equal(profile.progression.water.records[1]?.completed ?? false, false);

  // Legacy V1 Ball run without elapsedActiveMs
  const startTubes: PuzzleColorId[][] = [
    ['crimson', 'amber', 'crimson', 'amber'],
    ['amber', 'crimson', 'amber', 'crimson'],
    [],
  ];
  const initialBall = createInitialBallSortState({
    levelNumber: 1,
    tubes: startTubes,
    capacity: 4,
  });
  const movedBall = applyBallMove(initialBall, 0, 2);
  assert.equal(movedBall.valid, true);
  saveActiveBallRun(
    {
      playerId: profile.playerId,
      slot: 'ball',
      seed: 'ball-1',
      state: movedBall.state,
    },
    storage,
  );
  // Strip elapsedActiveMs to simulate legacy V1 snapshot
  const rawMap = JSON.parse(storage.getItem(ACTIVE_RUN_STORAGE_KEY) || '{}');
  delete rawMap.ball.elapsedActiveMs;
  storage.setItem(ACTIVE_RUN_STORAGE_KEY, JSON.stringify(rawMap));

  const loadedBall = loadActiveBallRunWithMeta(
    {
      playerId: profile.playerId,
      slot: 'ball',
      levelNumber: 1,
      seed: 'ball-1',
      capacity: 4,
      expectedStartingTubes: startTubes,
    },
    storage,
  );
  assert.ok(loadedBall);
  assert.equal(loadedBall.elapsedActiveMs, 0);
});

test('V0 and V1 save migrations preserve existing records without errors', () => {
  // Legacy V0 flat save
  const legacyV0 = {
    playerId: 'legacy-p1',
    displayName: 'Classic',
    coinBalance: 500,
    progression: {
      water: {
        highestUnlockedLevel: 2,
        currentLevel: 2,
        records: {
          1: {
            levelNumber: 1,
            unlocked: true,
            completed: true,
            stars: 3,
            bestMoves: 10,
            completedAtIso: '2025-12-01T00:00:00.000Z',
          },
        },
      },
    },
  };

  const migratedV0 = migrateSavePayload(legacyV0);
  assert.ok(migratedV0.envelope);
  const wRec = migratedV0.envelope.profile.progression.water.records[1];
  assert.equal(wRec?.completed, true);
  assert.equal(wRec?.bestMoves, 10);
  assert.equal(wRec?.bestTimeSeconds ?? null, null);
  assert.deepEqual(migratedV0.envelope.profile.recentRecords ?? [], []);

  // Legacy V1 save missing Phase 2 optional fields
  const v1Base = createDefaultPlayerProfile('2025-12-01T00:00:00.000Z');
  v1Base.progression.ball = recordLevelCompletion(
    v1Base.progression.ball,
    1,
    12,
    2,
    '2025-12-02T00:00:00.000Z',
  );
  delete v1Base.recentRecords;
  const storage = new MemoryStorage();
  storage.setItem(
    SAVE_STORAGE_KEY,
    JSON.stringify({
      schemaVersion: 1,
      appMilestone: 'M10',
      savedAtIso: '2025-12-02T00:00:00.000Z',
      profile: v1Base,
    }),
  );

  const loaded = loadSavedProfile(storage);
  assert.equal(loaded.profile.progression.ball.records[1]?.bestMoves, 12);
  assert.equal(loaded.profile.progression.ball.records[1]?.stars, 2);
});

test('JSON export and import round-trip preserves all personal record fields', () => {
  const sourceStorage = new MemoryStorage();
  let profile = createDefaultPlayerProfile('2026-01-01T10:00:00.000Z');
  profile = completeWaterSortLevel(
    profile,
    1,
    10,
    10,
    '2026-01-01T10:01:00.000Z',
    24,
  ).profile;
  profile = completeBallSortLevel(
    profile,
    1,
    9,
    10,
    '2026-01-01T10:03:00.000Z',
    19,
  ).profile;
  saveProfileToStorage(profile, sourceStorage);

  const exportedJson = serializeSaveExport(profile, 3, '2026-01-01T10:05:00.000Z');
  const parsed = parseAndValidateImportedSave(exportedJson);
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;

  const targetStorage = new MemoryStorage();
  const imported = importSaveToStorage(exportedJson, targetStorage);
  assert.equal(imported.ok, true);

  const reloaded = loadSavedProfile(targetStorage);
  assert.equal(reloaded.profile.progression.water.records[1]?.bestTimeSeconds, 24);
  assert.equal(reloaded.profile.progression.water.records[1]?.completionCount, 1);
  assert.equal(reloaded.profile.progression.ball.records[1]?.bestTimeSeconds, 19);
  assert.equal(reloaded.profile.recentRecords?.length, 2);
});

test('invalid record data is sanitized safely without crashing', () => {
  assert.equal(sanitizeRecordTimeSeconds(-10), null);
  assert.equal(sanitizeRecordTimeSeconds(0), null);
  assert.equal(sanitizeRecordTimeSeconds(Number.NaN), null);
  assert.equal(sanitizeRecordTimeSeconds(Number.POSITIVE_INFINITY), null);
  assert.equal(sanitizeRecordTimeSeconds('12'), null);
  assert.equal(sanitizeRecordTimeSeconds(12.9), 12);

  const dirtyEntries: unknown[] = [
    null,
    'bad',
    { id: '', mode: 'water', levelNumber: 1, metric: 'fewest_moves', moves: 5, stars: 3, achievedAtIso: '2026-01-01T00:00:00.000Z' },
    { id: 'bad-mode', mode: 'hexa', levelNumber: 1, metric: 'fewest_moves', moves: 5, stars: 3, achievedAtIso: '2026-01-01T00:00:00.000Z' },
    { id: 'bad-lvl', mode: 'water', levelNumber: 999, metric: 'fewest_moves', moves: 5, stars: 3, achievedAtIso: '2026-01-01T00:00:00.000Z' },
    { id: 'bad-time-metric', mode: 'water', levelNumber: 1, metric: 'fastest_time', moves: 5, timeSeconds: 0, stars: 3, achievedAtIso: '2026-01-01T00:00:00.000Z' },
    { id: 'bad-date', mode: 'water', levelNumber: 1, metric: 'fewest_moves', moves: 5, stars: 3, achievedAtIso: 'not-a-date' },
    { id: 'dup-1', mode: 'water', levelNumber: 1, metric: 'both', moves: 10, timeSeconds: 20, stars: 3, achievedAtIso: '2026-01-01T01:00:00.000Z' },
    { id: 'dup-1', mode: 'water', levelNumber: 1, metric: 'both', moves: 9, timeSeconds: 18, stars: 3, achievedAtIso: '2026-01-01T02:00:00.000Z' },
    { id: 'downgrade-both', mode: 'ball', levelNumber: 2, metric: 'both', moves: 9, timeSeconds: -3, stars: 2, achievedAtIso: '2026-01-01T03:00:00.000Z' },
  ];

  // Add > MAX_RECENT_RECORDS valid items to verify cap
  for (let i = 0; i < MAX_RECENT_RECORDS + 5; i += 1) {
    dirtyEntries.push({
      id: `valid-${i}`,
      mode: i % 2 === 0 ? 'water' : 'ball',
      levelNumber: (i % 10) + 1,
      metric: 'fewest_moves',
      moves: 10 + i,
      timeSeconds: 30 + i,
      stars: 2,
      achievedAtIso: `2026-01-02T${String(i % 24).padStart(2, '0')}:00:00.000Z`,
    });
  }

  const sanitized = sanitizeRecentRecords(dirtyEntries);
  assert.equal(sanitized.length, MAX_RECENT_RECORDS);
  assert.equal(new Set(sanitized.map((item) => item.id)).size, sanitized.length);

  // Full profile sanitization clamps invalid record time to undefined/null
  const rawProfile = createDefaultPlayerProfile('2026-01-01T00:00:00.000Z');
  (rawProfile.progression.water.records as Record<number, unknown>)[1] = {
    levelNumber: 1,
    unlocked: true,
    completed: true,
    stars: 3,
    bestMoves: 10,
    bestTimeSeconds: -42,
    completionCount: -3,
    completedAtIso: '2026-01-01T00:00:00.000Z',
  };
  const cleanProfile = validateAndSanitizeProfile(rawProfile);
  assert.equal(cleanProfile.progression.water.records[1]?.bestTimeSeconds ?? null, null);
  assert.equal(cleanProfile.progression.water.records[1]?.completionCount, undefined);
  const dashboard = buildPersonalRecordsDashboard(cleanProfile);
  assert.equal(dashboard.water.levelRecords[0]?.completionCount, 1);
});

test('XP and coin calculations remain identical with or without completion time', () => {
  const baseA = createDefaultPlayerProfile('2026-01-01T10:00:00.000Z');
  const baseB = createDefaultPlayerProfile('2026-01-01T10:00:00.000Z');

  const withoutTime = completeWaterSortLevel(
    baseA,
    1,
    10,
    10,
    '2026-01-01T10:02:00.000Z',
  );
  const withTime = completeWaterSortLevel(
    baseB,
    1,
    10,
    10,
    '2026-01-01T10:02:00.000Z',
    19,
  );

  assert.equal(withTime.coinsAwarded, withoutTime.coinsAwarded);
  assert.equal(withTime.xpAwarded, withoutTime.xpAwarded);
  assert.equal(withTime.profile.coinBalance, withoutTime.profile.coinBalance);
  assert.equal(
    withTime.profile.xpProgression?.totalXp,
    withoutTime.profile.xpProgression?.totalXp,
  );
});
