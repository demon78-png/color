import {
  cloneTubes,
  isBallLevelVictory,
  MAX_EXTRA_TUBES_PER_RUN,
  type BallSortState,
} from '../game/ball-sort/ballSortEngine';
import {
  cloneBottles,
  isLevelVictory,
  MAX_EXTRA_BOTTLES_PER_RUN,
  type WaterSortState,
} from '../game/water-sort/waterSortEngine';
import type { StorageAdapter } from './saveSystem';
import { PUZZLE_PALETTE, type GameMode, type PuzzleColorId } from '../types/game';

export const ACTIVE_RUN_STORAGE_KEY = 'color_sorting_game_active_run_v1';

export type ActiveRunSlot = 'water' | 'ball' | 'daily_challenge';

interface BasePersistedRun {
  version: 1;
  playerId: string;
  slot: ActiveRunSlot;
  mode: GameMode;
  levelNumber: number;
  seed: string;
  dateKey?: string;
  capacity: number;
  updatedAtIso: string;
}

export interface PersistedWaterRun extends BasePersistedRun {
  mode: 'water';
  state: WaterSortState;
}

export interface PersistedBallRun extends BasePersistedRun {
  mode: 'ball';
  state: BallSortState;
}

export type PersistedActiveRun = PersistedWaterRun | PersistedBallRun;

type PersistedRunMap = Partial<Record<ActiveRunSlot, PersistedActiveRun>>;

const VALID_COLOR_IDS = new Set<string>(Object.keys(PUZZLE_PALETTE));

function getBrowserStorage(): StorageAdapter | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function areBoardsEqual(
  a: readonly (readonly PuzzleColorId[])[],
  b: readonly (readonly PuzzleColorId[])[],
): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i].length !== b[i].length) return false;
    for (let j = 0; j < a[i].length; j += 1) {
      if (a[i][j] !== b[i][j]) return false;
    }
  }
  return true;
}

function countColorUnits(
  containers: readonly (readonly unknown[])[],
  capacity: number,
): Map<PuzzleColorId, number> | null {
  const counts = new Map<PuzzleColorId, number>();
  for (const container of containers) {
    if (!Array.isArray(container) || container.length > capacity) {
      return null;
    }
    for (const unit of container) {
      if (typeof unit !== 'string' || !VALID_COLOR_IDS.has(unit)) {
        return null;
      }
      const color = unit as PuzzleColorId;
      counts.set(color, (counts.get(color) ?? 0) + 1);
    }
  }
  return counts;
}

function countsMatch(
  a: Map<PuzzleColorId, number> | null,
  b: Map<PuzzleColorId, number> | null,
): boolean {
  if (!a || !b || a.size !== b.size) return false;
  for (const [color, count] of a.entries()) {
    if (b.get(color) !== count) return false;
  }
  return true;
}

function validateMidGameContainers(
  containers: unknown,
  expectedStartingBoard: readonly (readonly PuzzleColorId[])[],
  maxExtraContainersAdded: number,
  capacity: number,
  requireExactExtraCount = true,
): containers is PuzzleColorId[][] {
  if (!Array.isArray(containers)) return false;
  const minLen = requireExactExtraCount
    ? expectedStartingBoard.length + maxExtraContainersAdded
    : expectedStartingBoard.length;
  const maxLen = expectedStartingBoard.length + maxExtraContainersAdded;
  if (containers.length < minLen || containers.length > maxLen) {
    return false;
  }
  const expectedCounts = countColorUnits(expectedStartingBoard, capacity);
  const actualCounts = countColorUnits(containers, capacity);
  return countsMatch(expectedCounts, actualCounts);
}

function readRunMap(adapter: StorageAdapter | null): PersistedRunMap {
  if (!adapter) return {};
  try {
    const raw = adapter.getItem(ACTIVE_RUN_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    return isPlainRecord(parsed) ? (parsed as PersistedRunMap) : {};
  } catch {
    return {};
  }
}

function writeRunMap(adapter: StorageAdapter | null, map: PersistedRunMap): boolean {
  if (!adapter) return false;
  try {
    const entries = Object.entries(map).filter(([, value]) => value !== undefined);
    if (entries.length === 0) {
      adapter.removeItem(ACTIVE_RUN_STORAGE_KEY);
      return true;
    }
    adapter.setItem(ACTIVE_RUN_STORAGE_KEY, JSON.stringify(Object.fromEntries(entries)));
    return true;
  } catch {
    return false;
  }
}

export function saveActiveWaterRun(
  params: {
    playerId: string;
    slot: ActiveRunSlot;
    seed: string;
    dateKey?: string;
    state: WaterSortState;
    updatedAtIso?: string;
  },
  adapter: StorageAdapter | null = getBrowserStorage(),
): boolean {
  const { playerId, slot, seed, dateKey, state, updatedAtIso } = params;
  if (state.isCompleted || (state.moves === 0 && state.extraBottlesAdded === 0)) {
    return clearActiveRun(slot, adapter);
  }
  const map = readRunMap(adapter);
  map[slot] = {
    version: 1,
    playerId,
    slot,
    mode: 'water',
    levelNumber: state.levelNumber,
    seed,
    dateKey,
    capacity: state.capacity,
    updatedAtIso: updatedAtIso ?? new Date().toISOString(),
    state: {
      ...state,
      initialBottles: cloneBottles(state.initialBottles),
      bottles: cloneBottles(state.bottles),
      selectedBottleIndex: null,
      history: state.history.map((entry) => ({
        bottles: cloneBottles(entry.bottles),
        moves: entry.moves,
        lastMove: entry.lastMove ? { ...entry.lastMove } : null,
      })),
      lastMove: state.lastMove ? { ...state.lastMove } : null,
    },
  };
  return writeRunMap(adapter, map);
}

export function saveActiveBallRun(
  params: {
    playerId: string;
    slot: ActiveRunSlot;
    seed: string;
    dateKey?: string;
    state: BallSortState;
    updatedAtIso?: string;
  },
  adapter: StorageAdapter | null = getBrowserStorage(),
): boolean {
  const { playerId, slot, seed, dateKey, state, updatedAtIso } = params;
  if (state.isCompleted || (state.moves === 0 && state.extraTubesAdded === 0)) {
    return clearActiveRun(slot, adapter);
  }
  const map = readRunMap(adapter);
  map[slot] = {
    version: 1,
    playerId,
    slot,
    mode: 'ball',
    levelNumber: state.levelNumber,
    seed,
    dateKey,
    capacity: state.capacity,
    updatedAtIso: updatedAtIso ?? new Date().toISOString(),
    state: {
      ...state,
      initialTubes: cloneTubes(state.initialTubes),
      tubes: cloneTubes(state.tubes),
      selectedTubeIndex: null,
      history: state.history.map((entry) => ({
        tubes: cloneTubes(entry.tubes),
        moves: entry.moves,
        lastMove: entry.lastMove ? { ...entry.lastMove } : null,
      })),
      lastMove: state.lastMove ? { ...state.lastMove } : null,
    },
  };
  return writeRunMap(adapter, map);
}

export function loadActiveWaterRun(
  params: {
    playerId: string;
    slot: ActiveRunSlot;
    levelNumber: number;
    seed: string;
    dateKey?: string;
    capacity: number;
    expectedStartingBottles: readonly (readonly PuzzleColorId[])[];
  },
  adapter: StorageAdapter | null = getBrowserStorage(),
): WaterSortState | null {
  const map = readRunMap(adapter);
  const raw = map[params.slot];
  if (!raw || raw.version !== 1 || raw.mode !== 'water') return null;
  if (
    raw.playerId !== params.playerId ||
    raw.levelNumber !== params.levelNumber ||
    raw.seed !== params.seed ||
    raw.capacity !== params.capacity ||
    (params.dateKey !== undefined && raw.dateKey !== params.dateKey)
  ) {
    return null;
  }

  const state = raw.state;
  if (!isPlainRecord(state)) return null;
  if (
    state.levelNumber !== params.levelNumber ||
    state.capacity !== params.capacity ||
    typeof state.moves !== 'number' ||
    !Number.isInteger(state.moves) ||
    state.moves < 0 ||
    typeof state.extraBottlesAdded !== 'number' ||
    !Number.isInteger(state.extraBottlesAdded) ||
    state.extraBottlesAdded < 0 ||
    state.extraBottlesAdded > MAX_EXTRA_BOTTLES_PER_RUN ||
    state.isCompleted === true
  ) {
    return null;
  }

  if (state.moves === 0 && state.extraBottlesAdded === 0) {
    return null;
  }

  if (
    !Array.isArray(state.initialBottles) ||
    !areBoardsEqual(state.initialBottles, params.expectedStartingBottles)
  ) {
    return null;
  }

  if (
    !validateMidGameContainers(
      state.bottles,
      params.expectedStartingBottles,
      state.extraBottlesAdded,
      params.capacity,
    )
  ) {
    return null;
  }

  if (isLevelVictory(state.bottles, params.capacity)) {
    return null;
  }

  if (!Array.isArray(state.history)) {
    return null;
  }

  for (const entry of state.history) {
    if (
      !isPlainRecord(entry) ||
      typeof entry.moves !== 'number' ||
      !Number.isInteger(entry.moves) ||
      entry.moves < 0 ||
      !validateMidGameContainers(
        entry.bottles,
        params.expectedStartingBottles,
        state.extraBottlesAdded,
        params.capacity,
        false,
      )
    ) {
      return null;
    }
  }

  return {
    levelNumber: params.levelNumber,
    capacity: params.capacity,
    initialBottles: cloneBottles(params.expectedStartingBottles),
    bottles: cloneBottles(state.bottles),
    selectedBottleIndex: null,
    moves: state.moves,
    history: state.history.map((entry) => ({
      bottles: cloneBottles(entry.bottles),
      moves: entry.moves,
      lastMove: entry.lastMove ? { ...entry.lastMove } : null,
    })),
    isCompleted: false,
    lastMove: state.lastMove ? { ...state.lastMove } : null,
    extraBottlesAdded: state.extraBottlesAdded,
  };
}

export function loadActiveBallRun(
  params: {
    playerId: string;
    slot: ActiveRunSlot;
    levelNumber: number;
    seed: string;
    dateKey?: string;
    capacity: number;
    expectedStartingTubes: readonly (readonly PuzzleColorId[])[];
  },
  adapter: StorageAdapter | null = getBrowserStorage(),
): BallSortState | null {
  const map = readRunMap(adapter);
  const raw = map[params.slot];
  if (!raw || raw.version !== 1 || raw.mode !== 'ball') return null;
  if (
    raw.playerId !== params.playerId ||
    raw.levelNumber !== params.levelNumber ||
    raw.seed !== params.seed ||
    raw.capacity !== params.capacity ||
    (params.dateKey !== undefined && raw.dateKey !== params.dateKey)
  ) {
    return null;
  }

  const state = raw.state;
  if (!isPlainRecord(state)) return null;
  if (
    state.levelNumber !== params.levelNumber ||
    state.capacity !== params.capacity ||
    typeof state.moves !== 'number' ||
    !Number.isInteger(state.moves) ||
    state.moves < 0 ||
    typeof state.extraTubesAdded !== 'number' ||
    !Number.isInteger(state.extraTubesAdded) ||
    state.extraTubesAdded < 0 ||
    state.extraTubesAdded > MAX_EXTRA_TUBES_PER_RUN ||
    state.isCompleted === true
  ) {
    return null;
  }

  if (state.moves === 0 && state.extraTubesAdded === 0) {
    return null;
  }

  if (
    !Array.isArray(state.initialTubes) ||
    !areBoardsEqual(state.initialTubes, params.expectedStartingTubes)
  ) {
    return null;
  }

  if (
    !validateMidGameContainers(
      state.tubes,
      params.expectedStartingTubes,
      state.extraTubesAdded,
      params.capacity,
    )
  ) {
    return null;
  }

  if (isBallLevelVictory(state.tubes, params.capacity)) {
    return null;
  }

  if (!Array.isArray(state.history)) {
    return null;
  }

  for (const entry of state.history) {
    if (
      !isPlainRecord(entry) ||
      typeof entry.moves !== 'number' ||
      !Number.isInteger(entry.moves) ||
      entry.moves < 0 ||
      !validateMidGameContainers(
        entry.tubes,
        params.expectedStartingTubes,
        state.extraTubesAdded,
        params.capacity,
        false,
      )
    ) {
      return null;
    }
  }

  return {
    levelNumber: params.levelNumber,
    capacity: params.capacity,
    initialTubes: cloneTubes(params.expectedStartingTubes),
    tubes: cloneTubes(state.tubes),
    selectedTubeIndex: null,
    moves: state.moves,
    history: state.history.map((entry) => ({
      tubes: cloneTubes(entry.tubes),
      moves: entry.moves,
      lastMove: entry.lastMove ? { ...entry.lastMove } : null,
    })),
    isCompleted: false,
    lastMove: state.lastMove ? { ...state.lastMove } : null,
    extraTubesAdded: state.extraTubesAdded,
  };
}

export function clearActiveRun(
  slot: ActiveRunSlot,
  adapter: StorageAdapter | null = getBrowserStorage(),
): boolean {
  const map = readRunMap(adapter);
  if (!(slot in map)) return true;
  delete map[slot];
  return writeRunMap(adapter, map);
}

export function clearAllActiveRuns(
  adapter: StorageAdapter | null = getBrowserStorage(),
): boolean {
  if (!adapter) return false;
  try {
    adapter.removeItem(ACTIVE_RUN_STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}
