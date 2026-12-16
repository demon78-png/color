import type { PuzzleColorId } from '../../types/game';

/**
 * Water Sort liquid stack representation.
 *
 * Internal bottle convention:
 * - Index `0` is the BOTTOM liquid unit resting on the bottle floor.
 * - Index `bottle.length - 1` (last element) is the TOP liquid unit exposed for pouring.
 */
export type WaterSortBottle = PuzzleColorId[];

export interface WaterSortMove {
  fromIndex: number;
  toIndex: number;
  color: PuzzleColorId;
  amount: number;
}

export interface WaterSortHistoryEntry {
  bottles: WaterSortBottle[];
  moves: number;
  lastMove: WaterSortMove | null;
}

export type InvalidPourReason =
  | 'completed'
  | 'same_bottle'
  | 'invalid_index'
  | 'empty_source'
  | 'destination_full'
  | 'color_mismatch';

export interface PourValidationResult {
  valid: boolean;
  reason?: InvalidPourReason;
  amount: number;
  color: PuzzleColorId | null;
}

export const MAX_EXTRA_BOTTLES_PER_RUN = 2;

export interface WaterSortState {
  levelNumber: number;
  capacity: number;
  initialBottles: WaterSortBottle[];
  bottles: WaterSortBottle[];
  selectedBottleIndex: number | null;
  moves: number;
  history: WaterSortHistoryEntry[];
  isCompleted: boolean;
  lastMove: WaterSortMove | null;
  extraBottlesAdded: number;
}

export interface ApplyMoveResult {
  state: WaterSortState;
  valid: boolean;
  reason?: InvalidPourReason;
  move: WaterSortMove | null;
}

export type TapBottleOutcome =
  | 'ignored_completed'
  | 'selected'
  | 'deselected'
  | 'switched_selection'
  | 'poured'
  | 'invalid_pour';

export interface TapBottleResult {
  state: WaterSortState;
  outcome: TapBottleOutcome;
  move: WaterSortMove | null;
  reason?: InvalidPourReason;
}

export function cloneBottles(
  bottles: readonly (readonly PuzzleColorId[])[],
): WaterSortBottle[] {
  return bottles.map((bottle) => [...bottle]);
}

export function getTopColor(
  bottle: readonly PuzzleColorId[],
): PuzzleColorId | null {
  if (bottle.length === 0) return null;
  return bottle[bottle.length - 1];
}

export function getTopGroupSize(bottle: readonly PuzzleColorId[]): number {
  if (bottle.length === 0) return 0;
  const topColor = bottle[bottle.length - 1];
  let count = 0;
  for (let i = bottle.length - 1; i >= 0; i -= 1) {
    if (bottle[i] === topColor) {
      count += 1;
    } else {
      break;
    }
  }
  return count;
}

export function canPour(
  bottles: readonly (readonly PuzzleColorId[])[],
  fromIndex: number,
  toIndex: number,
  capacity: number,
): PourValidationResult {
  if (
    !Number.isInteger(fromIndex) ||
    !Number.isInteger(toIndex) ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= bottles.length ||
    toIndex >= bottles.length
  ) {
    return { valid: false, reason: 'invalid_index', amount: 0, color: null };
  }

  if (fromIndex === toIndex) {
    return { valid: false, reason: 'same_bottle', amount: 0, color: null };
  }

  const source = bottles[fromIndex];
  const destination = bottles[toIndex];

  const sourceTop = getTopColor(source);
  if (!sourceTop) {
    return { valid: false, reason: 'empty_source', amount: 0, color: null };
  }

  const availableSpace = capacity - destination.length;
  if (availableSpace <= 0) {
    return {
      valid: false,
      reason: 'destination_full',
      amount: 0,
      color: sourceTop,
    };
  }

  const destTop = getTopColor(destination);
  if (destTop !== null && destTop !== sourceTop) {
    return {
      valid: false,
      reason: 'color_mismatch',
      amount: 0,
      color: sourceTop,
    };
  }

  const topGroupSize = getTopGroupSize(source);
  const amount = Math.min(topGroupSize, availableSpace);

  return {
    valid: amount > 0,
    amount,
    color: sourceTop,
  };
}

export function calculatePourAmount(
  bottles: readonly (readonly PuzzleColorId[])[],
  fromIndex: number,
  toIndex: number,
  capacity: number,
): number {
  const result = canPour(bottles, fromIndex, toIndex, capacity);
  return result.valid ? result.amount : 0;
}

export function isBottleCompleted(
  bottle: readonly PuzzleColorId[],
  capacity: number,
): boolean {
  if (bottle.length !== capacity || bottle.length === 0) return false;
  const firstColor = bottle[0];
  for (let i = 1; i < bottle.length; i += 1) {
    if (bottle[i] !== firstColor) return false;
  }
  return true;
}

export function isLevelVictory(
  bottles: readonly (readonly PuzzleColorId[])[],
  capacity: number,
): boolean {
  let hasFilledBottle = false;
  for (const bottle of bottles) {
    if (bottle.length === 0) continue;
    hasFilledBottle = true;
    if (!isBottleCompleted(bottle, capacity)) {
      return false;
    }
  }
  return hasFilledBottle;
}

export function createInitialWaterSortState(params: {
  levelNumber: number;
  bottles: readonly (readonly PuzzleColorId[])[];
  capacity: number;
}): WaterSortState {
  const initialBottles = cloneBottles(params.bottles);
  return {
    levelNumber: params.levelNumber,
    capacity: params.capacity,
    initialBottles,
    bottles: cloneBottles(initialBottles),
    selectedBottleIndex: null,
    moves: 0,
    history: [],
    isCompleted: isLevelVictory(initialBottles, params.capacity),
    lastMove: null,
    extraBottlesAdded: 0,
  };
}

export function selectBottle(
  state: WaterSortState,
  bottleIndex: number | null,
): WaterSortState {
  if (state.isCompleted) return state;
  if (bottleIndex === null) {
    return state.selectedBottleIndex === null
      ? state
      : { ...state, selectedBottleIndex: null };
  }
  if (bottleIndex < 0 || bottleIndex >= state.bottles.length) {
    return state;
  }
  if (state.bottles[bottleIndex].length === 0) {
    return state;
  }
  if (state.selectedBottleIndex === bottleIndex) {
    return state;
  }
  return {
    ...state,
    selectedBottleIndex: bottleIndex,
  };
}

export function applyMove(
  state: WaterSortState,
  fromIndex: number,
  toIndex: number,
): ApplyMoveResult {
  if (state.isCompleted) {
    return {
      state,
      valid: false,
      reason: 'completed',
      move: null,
    };
  }

  const validation = canPour(state.bottles, fromIndex, toIndex, state.capacity);
  if (!validation.valid || !validation.color || validation.amount <= 0) {
    return {
      state,
      valid: false,
      reason: validation.reason,
      move: null,
    };
  }

  const move: WaterSortMove = {
    fromIndex,
    toIndex,
    color: validation.color,
    amount: validation.amount,
  };

  const nextBottles = cloneBottles(state.bottles);
  const source = nextBottles[fromIndex];
  const destination = nextBottles[toIndex];

  for (let i = 0; i < validation.amount; i += 1) {
    const unit = source.pop();
    if (unit) {
      destination.push(unit);
    }
  }

  const nextHistory: WaterSortHistoryEntry[] = [
    ...state.history,
    {
      bottles: cloneBottles(state.bottles),
      moves: state.moves,
      lastMove: state.lastMove,
    },
  ];

  return {
    valid: true,
    move,
    state: {
      ...state,
      bottles: nextBottles,
      selectedBottleIndex: null,
      moves: state.moves + 1,
      history: nextHistory,
      isCompleted: isLevelVictory(nextBottles, state.capacity),
      lastMove: move,
    },
  };
}

export function tapBottle(
  state: WaterSortState,
  bottleIndex: number,
): TapBottleResult {
  if (state.isCompleted) {
    return {
      state,
      outcome: 'ignored_completed',
      move: null,
      reason: 'completed',
    };
  }

  if (bottleIndex < 0 || bottleIndex >= state.bottles.length) {
    return {
      state,
      outcome: 'invalid_pour',
      move: null,
      reason: 'invalid_index',
    };
  }

  if (state.selectedBottleIndex === null) {
    if (state.bottles[bottleIndex].length === 0) {
      return {
        state,
        outcome: 'invalid_pour',
        move: null,
        reason: 'empty_source',
      };
    }
    return {
      state: {
        ...state,
        selectedBottleIndex: bottleIndex,
      },
      outcome: 'selected',
      move: null,
    };
  }

  if (state.selectedBottleIndex === bottleIndex) {
    return {
      state: {
        ...state,
        selectedBottleIndex: null,
      },
      outcome: 'deselected',
      move: null,
    };
  }

  const moveResult = applyMove(state, state.selectedBottleIndex, bottleIndex);
  if (moveResult.valid && moveResult.move) {
    return {
      state: moveResult.state,
      outcome: 'poured',
      move: moveResult.move,
    };
  }

  // Rule 4: Tapping an incompatible non-empty bottle selects it as the new source
  // without changing bottle contents or increasing the move counter.
  if (state.bottles[bottleIndex].length > 0) {
    return {
      state: {
        ...state,
        selectedBottleIndex: bottleIndex,
      },
      outcome: 'switched_selection',
      move: null,
      reason: moveResult.reason,
    };
  }

  return {
    state,
    outcome: 'invalid_pour',
    move: null,
    reason: moveResult.reason,
  };
}

export function undoMove(state: WaterSortState): {
  state: WaterSortState;
  undone: boolean;
} {
  if (state.isCompleted || state.history.length === 0) {
    return { state, undone: false };
  }

  const previous = state.history[state.history.length - 1];
  return {
    undone: true,
    state: {
      ...state,
      bottles: cloneBottles(previous.bottles),
      moves: previous.moves,
      history: state.history.slice(0, -1),
      selectedBottleIndex: null,
      isCompleted: false,
      lastMove: previous.lastMove,
    },
  };
}

export function restartLevel(state: WaterSortState): WaterSortState {
  const freshBottles = cloneBottles(state.initialBottles);
  return {
    ...state,
    bottles: freshBottles,
    selectedBottleIndex: null,
    moves: 0,
    history: [],
    isCompleted: isLevelVictory(freshBottles, state.capacity),
    lastMove: null,
    extraBottlesAdded: 0,
  };
}

export function canAddExtraBottle(state: WaterSortState): {
  allowed: boolean;
  reason?: 'completed' | 'limit_reached';
} {
  if (state.isCompleted) {
    return { allowed: false, reason: 'completed' };
  }
  const currentExtra = state.extraBottlesAdded ?? 0;
  if (currentExtra >= MAX_EXTRA_BOTTLES_PER_RUN) {
    return { allowed: false, reason: 'limit_reached' };
  }
  return { allowed: true };
}

export function addExtraBottle(state: WaterSortState): {
  state: WaterSortState;
  added: boolean;
  newBottleIndex: number | null;
  reason?: 'completed' | 'limit_reached';
} {
  const check = canAddExtraBottle(state);
  if (!check.allowed) {
    return {
      state,
      added: false,
      newBottleIndex: null,
      reason: check.reason,
    };
  }

  const nextBottles = [...cloneBottles(state.bottles), []];
  const nextHistory = state.history.map((entry) => ({
    ...entry,
    bottles: [...cloneBottles(entry.bottles), []],
  }));

  return {
    added: true,
    newBottleIndex: nextBottles.length - 1,
    state: {
      ...state,
      bottles: nextBottles,
      history: nextHistory,
      selectedBottleIndex: null,
      extraBottlesAdded: (state.extraBottlesAdded ?? 0) + 1,
    },
  };
}

function isSingleColorBottle(bottle: readonly PuzzleColorId[]): boolean {
  if (bottle.length === 0) return false;
  return bottle.every((c) => c === bottle[0]);
}

function buildRowKeys(bottles: readonly (readonly PuzzleColorId[])[]): string[] {
  const keys = new Array<string>(bottles.length);
  for (let i = 0; i < bottles.length; i += 1) {
    keys[i] = bottles[i].join(',');
  }
  return keys;
}

function encodeSortedRowKeys(rowKeys: readonly string[]): string {
  return rowKeys.slice().sort().join('|');
}

/**
 * Finds the first move along a shortest solution path using bounded BFS.
 * Falls back to a valid non-trivial move if the search budget is exceeded.
 */
export function findSuggestedMove(
  state: WaterSortState,
  maxVisitedStates: number = 4000,
): WaterSortMove | null {
  if (state.isCompleted) return null;

  const startBottles = cloneBottles(state.bottles);
  const startRowKeys = buildRowKeys(startBottles);
  const capacity = state.capacity;

  interface QueueNode {
    bottles: WaterSortBottle[];
    rowKeys: string[];
    firstMove: WaterSortMove | null;
  }

  const visited = new Set<string>([encodeSortedRowKeys(startRowKeys)]);
  const queue: QueueNode[] = [
    { bottles: startBottles, rowKeys: startRowKeys, firstMove: null },
  ];
  let cursor = 0;

  while (cursor < queue.length && visited.size < maxVisitedStates) {
    const current = queue[cursor++];
    const n = current.bottles.length;
    let usedEmptyDest = false;

    for (let from = 0; from < n; from += 1) {
      const src = current.bottles[from];
      if (src.length === 0 || isBottleCompleted(src, capacity)) continue;

      const topColor = src[src.length - 1];
      let topRun = 1;
      for (let idx = src.length - 2; idx >= 0 && src[idx] === topColor; idx -= 1) {
        topRun += 1;
      }
      const srcSingleColor = topRun === src.length;

      for (let to = 0; to < n; to += 1) {
        if (from === to) continue;
        const dst = current.bottles[to];
        const freeSpace = capacity - dst.length;
        if (freeSpace <= 0) continue;

        if (dst.length === 0) {
          // Avoid redundant pure-monochrome transfer into an empty bottle
          if (srcSingleColor) continue;
          if (usedEmptyDest && current.firstMove !== null) continue;
          usedEmptyDest = true;
        } else if (dst[dst.length - 1] !== topColor) {
          continue;
        }

        const amount = topRun < freeSpace ? topRun : freeSpace;

        // Copy-on-write: only clone the two touched bottles instead of all containers
        const nextFrom = src.slice(0, src.length - amount);
        const nextTo = dst.slice();
        for (let k = 0; k < amount; k += 1) {
          nextTo.push(topColor);
        }
        const nextBottles = current.bottles.slice();
        nextBottles[from] = nextFrom;
        nextBottles[to] = nextTo;

        const firstMove: WaterSortMove =
          current.firstMove ?? {
            fromIndex: from,
            toIndex: to,
            color: topColor,
            amount,
          };

        if (isLevelVictory(nextBottles, capacity)) {
          return firstMove;
        }

        const nextRowKeys = current.rowKeys.slice();
        nextRowKeys[from] = nextFrom.join(',');
        nextRowKeys[to] = nextTo.join(',');
        const key = encodeSortedRowKeys(nextRowKeys);
        if (!visited.has(key)) {
          visited.add(key);
          queue.push({ bottles: nextBottles, rowKeys: nextRowKeys, firstMove });
        }
      }
    }
  }

  // Fallback: return any valid move that does not shuffle a pure-color stack into an empty bottle
  for (let from = 0; from < state.bottles.length; from += 1) {
    const src = state.bottles[from];
    if (src.length === 0 || isBottleCompleted(src, capacity)) continue;
    for (let to = 0; to < state.bottles.length; to += 1) {
      if (from === to) continue;
      const dst = state.bottles[to];
      if (dst.length === 0 && isSingleColorBottle(src)) continue;
      const check = canPour(state.bottles, from, to, capacity);
      if (check.valid && check.color) {
        return {
          fromIndex: from,
          toIndex: to,
          color: check.color,
          amount: check.amount,
        };
      }
    }
  }

  return null;
}

export function encodeWaterBoardLayoutKey(state: WaterSortState): string {
  return `${state.capacity}:${state.bottles.map((b) => b.join(',')).join('|')}`;
}

export function hasAnyValidWaterMove(state: WaterSortState): boolean {
  if (state.isCompleted) return false;
  const n = state.bottles.length;
  for (let from = 0; from < n; from += 1) {
    if (state.bottles[from].length === 0) continue;
    for (let to = 0; to < n; to += 1) {
      if (from === to) continue;
      if (canPour(state.bottles, from, to, state.capacity).valid) {
        return true;
      }
    }
  }
  return false;
}

export function formatInvalidPourMessage(reason?: InvalidPourReason): string {
  switch (reason) {
    case 'empty_source':
      return 'Pick a bottle with liquid first.';
    case 'destination_full':
      return 'That bottle is already full.';
    case 'color_mismatch':
      return 'Top liquid colours must match to pour.';
    case 'completed':
      return 'Level already completed.';
    case 'same_bottle':
      return 'Bottle deselected.';
    default:
      return 'Cannot pour into that bottle.';
  }
}
