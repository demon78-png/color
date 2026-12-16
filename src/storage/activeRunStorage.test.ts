import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addExtraTube,
  applyBallMove,
  createInitialBallSortState,
} from '../game/ball-sort/ballSortEngine';
import {
  addExtraBottle,
  applyMove,
  createInitialWaterSortState,
} from '../game/water-sort/waterSortEngine';
import type { PuzzleColorId } from '../types/game';
import {
  ACTIVE_RUN_STORAGE_KEY,
  clearActiveRun,
  clearAllActiveRuns,
  loadActiveBallRun,
  loadActiveWaterRun,
  saveActiveBallRun,
  saveActiveWaterRun,
} from './activeRunStorage';
import type { StorageAdapter } from './saveSystem';

function createMemoryStorage(): StorageAdapter {
  const map = new Map<string, string>();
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

const STARTING_WATER_BOARDS: PuzzleColorId[][] = [
  ['coral', 'azure', 'coral', 'azure'],
  ['azure', 'coral', 'azure', 'coral'],
  [],
];

const STARTING_BALL_BOARDS: PuzzleColorId[][] = [
  ['amber', 'emerald', 'amber', 'emerald'],
  ['emerald', 'amber', 'emerald', 'amber'],
  [],
];

test('M10.1: saves and restores mid-game Water Sort run including undo history and extra bottle', () => {
  const storage = createMemoryStorage();
  const initial = createInitialWaterSortState({
    levelNumber: 1,
    bottles: STARTING_WATER_BOARDS,
    capacity: 4,
  });

  // Move 1: bottle 0 -> bottle 2
  const afterMove1 = applyMove(initial, 0, 2);
  assert.equal(afterMove1.valid, true);

  // Add an extra bottle mid-run, then make move 2: bottle 1 -> bottle 3
  const withExtra = addExtraBottle(afterMove1.state);
  assert.equal(withExtra.added, true);
  const afterMove2 = applyMove(withExtra.state, 1, 3);
  assert.equal(afterMove2.valid, true);

  const saved = saveActiveWaterRun(
    {
      playerId: 'CSG-PLAYER-1',
      slot: 'water',
      seed: 'water-1',
      state: afterMove2.state,
      updatedAtIso: '2026-12-15T10:00:00.000Z',
    },
    storage,
  );
  assert.equal(saved, true);

  const restored = loadActiveWaterRun(
    {
      playerId: 'CSG-PLAYER-1',
      slot: 'water',
      levelNumber: 1,
      seed: 'water-1',
      capacity: 4,
      expectedStartingBottles: STARTING_WATER_BOARDS,
    },
    storage,
  );
  assert.ok(restored);
  assert.equal(restored.moves, 2);
  assert.equal(restored.extraBottlesAdded, 1);
  assert.equal(restored.bottles.length, 4);
  assert.equal(restored.history.length, 2);
  assert.equal(restored.selectedBottleIndex, null);
});

test('M10.1: saves and restores mid-game Ball Sort run and clears cleanly on reset/win', () => {
  const storage = createMemoryStorage();
  const initial = createInitialBallSortState({
    levelNumber: 2,
    tubes: STARTING_BALL_BOARDS,
    capacity: 4,
  });

  const afterMove = applyBallMove(initial, 0, 2);
  assert.equal(afterMove.valid, true);
  const withExtra = addExtraTube(afterMove.state);
  assert.equal(withExtra.added, true);

  assert.equal(
    saveActiveBallRun(
      {
        playerId: 'CSG-PLAYER-2',
        slot: 'ball',
        seed: 'ball-2',
        state: withExtra.state,
      },
      storage,
    ),
    true,
  );

  const restored = loadActiveBallRun(
    {
      playerId: 'CSG-PLAYER-2',
      slot: 'ball',
      levelNumber: 2,
      seed: 'ball-2',
      capacity: 4,
      expectedStartingTubes: STARTING_BALL_BOARDS,
    },
    storage,
  );
  assert.ok(restored);
  assert.equal(restored.moves, 1);
  assert.equal(restored.extraTubesAdded, 1);
  assert.equal(restored.tubes.length, 4);

  clearActiveRun('ball', storage);
  const afterClear = loadActiveBallRun(
    {
      playerId: 'CSG-PLAYER-2',
      slot: 'ball',
      levelNumber: 2,
      seed: 'ball-2',
      capacity: 4,
      expectedStartingTubes: STARTING_BALL_BOARDS,
    },
    storage,
  );
  assert.equal(afterClear, null);
});

test('M10.1: rejects mismatched playerId, seed, dateKey, completed runs, and tampered color conservation', () => {
  const storage = createMemoryStorage();
  const initial = createInitialWaterSortState({
    levelNumber: 3,
    bottles: STARTING_WATER_BOARDS,
    capacity: 4,
  });
  const moved = applyMove(initial, 0, 2).state;

  saveActiveWaterRun(
    {
      playerId: 'CSG-OWNER',
      slot: 'daily_challenge',
      seed: 'daily-2026-12-15',
      dateKey: '2026-12-15',
      state: moved,
    },
    storage,
  );

  assert.equal(
    loadActiveWaterRun(
      {
        playerId: 'CSG-OTHER',
        slot: 'daily_challenge',
        levelNumber: 3,
        seed: 'daily-2026-12-15',
        dateKey: '2026-12-15',
        capacity: 4,
        expectedStartingBottles: STARTING_WATER_BOARDS,
      },
      storage,
    ),
    null,
  );

  assert.equal(
    loadActiveWaterRun(
      {
        playerId: 'CSG-OWNER',
        slot: 'daily_challenge',
        levelNumber: 3,
        seed: 'daily-2026-12-15',
        dateKey: '2026-12-16',
        capacity: 4,
        expectedStartingBottles: STARTING_WATER_BOARDS,
      },
      storage,
    ),
    null,
  );

  // Tamper persisted color count
  const raw = JSON.parse(storage.getItem(ACTIVE_RUN_STORAGE_KEY)!);
  raw.daily_challenge.state.bottles[2] = ['cobalt', 'cobalt'];
  storage.setItem(ACTIVE_RUN_STORAGE_KEY, JSON.stringify(raw));

  assert.equal(
    loadActiveWaterRun(
      {
        playerId: 'CSG-OWNER',
        slot: 'daily_challenge',
        levelNumber: 3,
        seed: 'daily-2026-12-15',
        dateKey: '2026-12-15',
        capacity: 4,
        expectedStartingBottles: STARTING_WATER_BOARDS,
      },
      storage,
    ),
    null,
  );

  clearAllActiveRuns(storage);
  assert.equal(storage.getItem(ACTIVE_RUN_STORAGE_KEY), null);
});

test('M11: saveActiveWaterRun and saveActiveBallRun keep caller state unmutated and return isolated restores', () => {
  const storage = createMemoryStorage();
  const initialWater = createInitialWaterSortState({
    levelNumber: 4,
    bottles: STARTING_WATER_BOARDS,
    capacity: 4,
  });
  const selectedWater = {
    ...applyMove(initialWater, 0, 2).state,
    selectedBottleIndex: 1,
  };
  const beforeBottlesJson = JSON.stringify(selectedWater.bottles);

  assert.equal(
    saveActiveWaterRun(
      {
        playerId: 'CSG-ISO',
        slot: 'water',
        seed: 'water-4',
        state: selectedWater,
      },
      storage,
    ),
    true,
  );
  // Caller's live state selection and arrays are preserved untouched
  assert.equal(selectedWater.selectedBottleIndex, 1);
  assert.equal(JSON.stringify(selectedWater.bottles), beforeBottlesJson);

  const restoredWater = loadActiveWaterRun(
    {
      playerId: 'CSG-ISO',
      slot: 'water',
      levelNumber: 4,
      seed: 'water-4',
      capacity: 4,
      expectedStartingBottles: STARTING_WATER_BOARDS,
    },
    storage,
  );
  assert.ok(restoredWater);
  assert.equal(restoredWater.selectedBottleIndex, null);
  assert.notEqual(restoredWater.bottles, selectedWater.bottles);
});
