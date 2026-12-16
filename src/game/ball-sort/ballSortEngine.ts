import type { PuzzleColorId } from '../../types/game';

/**
 * Ball Sort tube stack representation.
 *
 * Internal tube convention (consistent with BallTubeSvg):
 * - Index `0` is the BOTTOM ball resting on the tube base.
 * - Index `tube.length - 1` (last element) is the TOP ball exposed for moving.
 */
export type BallSortTube = PuzzleColorId[];

export interface BallSortMove {
  fromIndex: number;
  toIndex: number;
  color: PuzzleColorId;
}

export interface BallSortHistoryEntry {
  tubes: BallSortTube[];
  moves: number;
  lastMove: BallSortMove | null;
}

export type InvalidBallMoveReason =
  | 'completed'
  | 'same_tube'
  | 'invalid_index'
  | 'empty_source'
  | 'destination_full'
  | 'color_mismatch';

export interface BallMoveValidationResult {
  valid: boolean;
  reason?: InvalidBallMoveReason;
  color: PuzzleColorId | null;
}

export interface BallSortBoardValidation {
  valid: boolean;
  reason?: string;
  colorCounts: Partial<Record<PuzzleColorId, number>>;
}

export const MAX_EXTRA_TUBES_PER_RUN = 2;

export interface BallSortState {
  levelNumber: number;
  capacity: number;
  initialTubes: BallSortTube[];
  tubes: BallSortTube[];
  selectedTubeIndex: number | null;
  moves: number;
  history: BallSortHistoryEntry[];
  isCompleted: boolean;
  lastMove: BallSortMove | null;
  extraTubesAdded: number;
}

export interface ApplyBallMoveResult {
  state: BallSortState;
  valid: boolean;
  reason?: InvalidBallMoveReason;
  move: BallSortMove | null;
}

export type TapTubeOutcome =
  | 'ignored_completed'
  | 'selected'
  | 'deselected'
  | 'switched_selection'
  | 'moved'
  | 'invalid_move';

export interface TapTubeResult {
  state: BallSortState;
  outcome: TapTubeOutcome;
  move: BallSortMove | null;
  reason?: InvalidBallMoveReason;
}

export function cloneTubes(
  tubes: readonly (readonly PuzzleColorId[])[],
): BallSortTube[] {
  return tubes.map((tube) => [...tube]);
}

export function getTopBallColor(
  tube: readonly PuzzleColorId[],
): PuzzleColorId | null {
  if (tube.length === 0) return null;
  return tube[tube.length - 1];
}

export function validateBallSortLevelConfig(
  tubes: readonly (readonly PuzzleColorId[])[],
  capacity: number,
): BallSortBoardValidation {
  if (!Number.isInteger(capacity) || capacity <= 0) {
    return {
      valid: false,
      reason: 'Tube capacity must be a positive integer.',
      colorCounts: {},
    };
  }

  const colorCounts: Partial<Record<PuzzleColorId, number>> = {};
  let nonEmptyCount = 0;

  for (let i = 0; i < tubes.length; i += 1) {
    const tube = tubes[i];
    if (tube.length > capacity) {
      return {
        valid: false,
        reason: `Tube ${i + 1} exceeds capacity ${capacity}.`,
        colorCounts,
      };
    }
    if (tube.length > 0) {
      nonEmptyCount += 1;
      for (const ball of tube) {
        colorCounts[ball] = (colorCounts[ball] ?? 0) + 1;
      }
    }
  }

  if (nonEmptyCount === 0) {
    return {
      valid: false,
      reason: 'Level must contain at least one filled tube.',
      colorCounts,
    };
  }

  for (const [color, count] of Object.entries(colorCounts)) {
    if (count !== capacity) {
      return {
        valid: false,
        reason: `Colour "${color}" must appear exactly ${capacity} times (found ${count}).`,
        colorCounts,
      };
    }
  }

  return {
    valid: true,
    colorCounts,
  };
}

export function canMoveBall(
  tubes: readonly (readonly PuzzleColorId[])[],
  fromIndex: number,
  toIndex: number,
  capacity: number,
): BallMoveValidationResult {
  if (
    !Number.isInteger(fromIndex) ||
    !Number.isInteger(toIndex) ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= tubes.length ||
    toIndex >= tubes.length
  ) {
    return { valid: false, reason: 'invalid_index', color: null };
  }

  if (fromIndex === toIndex) {
    return { valid: false, reason: 'same_tube', color: null };
  }

  const source = tubes[fromIndex];
  const destination = tubes[toIndex];

  const sourceTop = getTopBallColor(source);
  if (!sourceTop) {
    return { valid: false, reason: 'empty_source', color: null };
  }

  if (destination.length >= capacity) {
    return {
      valid: false,
      reason: 'destination_full',
      color: sourceTop,
    };
  }

  const destTop = getTopBallColor(destination);
  if (destTop !== null && destTop !== sourceTop) {
    return {
      valid: false,
      reason: 'color_mismatch',
      color: sourceTop,
    };
  }

  return {
    valid: true,
    color: sourceTop,
  };
}

export function isTubeCompleted(
  tube: readonly PuzzleColorId[],
  capacity: number,
): boolean {
  if (tube.length !== capacity || tube.length === 0) return false;
  const firstColor = tube[0];
  for (let i = 1; i < tube.length; i += 1) {
    if (tube[i] !== firstColor) return false;
  }
  return true;
}

export function isBallLevelVictory(
  tubes: readonly (readonly PuzzleColorId[])[],
  capacity: number,
): boolean {
  let hasFilledTube = false;
  for (const tube of tubes) {
    if (tube.length === 0) continue;
    hasFilledTube = true;
    if (!isTubeCompleted(tube, capacity)) {
      return false;
    }
  }
  return hasFilledTube;
}

export function createInitialBallSortState(params: {
  levelNumber: number;
  tubes: readonly (readonly PuzzleColorId[])[];
  capacity: number;
}): BallSortState {
  const initialTubes = cloneTubes(params.tubes);
  return {
    levelNumber: params.levelNumber,
    capacity: params.capacity,
    initialTubes,
    tubes: cloneTubes(initialTubes),
    selectedTubeIndex: null,
    moves: 0,
    history: [],
    isCompleted: isBallLevelVictory(initialTubes, params.capacity),
    lastMove: null,
    extraTubesAdded: 0,
  };
}

export function selectTube(
  state: BallSortState,
  tubeIndex: number | null,
): BallSortState {
  if (state.isCompleted) return state;

  if (tubeIndex === null) {
    return state.selectedTubeIndex === null
      ? state
      : { ...state, selectedTubeIndex: null };
  }

  if (tubeIndex < 0 || tubeIndex >= state.tubes.length) {
    return state;
  }

  if (state.tubes[tubeIndex].length === 0) {
    return state;
  }

  if (state.selectedTubeIndex === tubeIndex) {
    return state;
  }

  return {
    ...state,
    selectedTubeIndex: tubeIndex,
  };
}

export function deselectTube(state: BallSortState): BallSortState {
  return selectTube(state, null);
}

export function applyBallMove(
  state: BallSortState,
  fromIndex: number,
  toIndex: number,
): ApplyBallMoveResult {
  if (state.isCompleted) {
    return {
      state,
      valid: false,
      reason: 'completed',
      move: null,
    };
  }

  const validation = canMoveBall(state.tubes, fromIndex, toIndex, state.capacity);
  if (!validation.valid || !validation.color) {
    return {
      state,
      valid: false,
      reason: validation.reason,
      move: null,
    };
  }

  const nextTubes = cloneTubes(state.tubes);
  const movedBall = nextTubes[fromIndex].pop();
  if (!movedBall) {
    return {
      state,
      valid: false,
      reason: 'empty_source',
      move: null,
    };
  }

  nextTubes[toIndex].push(movedBall);

  const move: BallSortMove = {
    fromIndex,
    toIndex,
    color: movedBall,
  };

  const nextHistory: BallSortHistoryEntry[] = [
    ...state.history,
    {
      tubes: cloneTubes(state.tubes),
      moves: state.moves,
      lastMove: state.lastMove,
    },
  ];

  return {
    valid: true,
    move,
    state: {
      ...state,
      tubes: nextTubes,
      selectedTubeIndex: null,
      moves: state.moves + 1,
      history: nextHistory,
      isCompleted: isBallLevelVictory(nextTubes, state.capacity),
      lastMove: move,
    },
  };
}

export function tapTube(
  state: BallSortState,
  tubeIndex: number,
): TapTubeResult {
  if (state.isCompleted) {
    return {
      state,
      outcome: 'ignored_completed',
      move: null,
      reason: 'completed',
    };
  }

  if (tubeIndex < 0 || tubeIndex >= state.tubes.length) {
    return {
      state,
      outcome: 'invalid_move',
      move: null,
      reason: 'invalid_index',
    };
  }

  if (state.selectedTubeIndex === null) {
    if (state.tubes[tubeIndex].length === 0) {
      return {
        state,
        outcome: 'invalid_move',
        move: null,
        reason: 'empty_source',
      };
    }
    return {
      state: {
        ...state,
        selectedTubeIndex: tubeIndex,
      },
      outcome: 'selected',
      move: null,
    };
  }

  if (state.selectedTubeIndex === tubeIndex) {
    return {
      state: {
        ...state,
        selectedTubeIndex: null,
      },
      outcome: 'deselected',
      move: null,
    };
  }

  const moveResult = applyBallMove(state, state.selectedTubeIndex, tubeIndex);
  if (moveResult.valid && moveResult.move) {
    return {
      state: moveResult.state,
      outcome: 'moved',
      move: moveResult.move,
    };
  }

  // Incompatible non-empty destination tube becomes the newly selected source tube
  if (state.tubes[tubeIndex].length > 0) {
    return {
      state: {
        ...state,
        selectedTubeIndex: tubeIndex,
      },
      outcome: 'switched_selection',
      move: null,
      reason: moveResult.reason,
    };
  }

  return {
    state,
    outcome: 'invalid_move',
    move: null,
    reason: moveResult.reason,
  };
}

export function undoBallMove(state: BallSortState): {
  state: BallSortState;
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
      tubes: cloneTubes(previous.tubes),
      moves: previous.moves,
      history: state.history.slice(0, -1),
      selectedTubeIndex: null,
      isCompleted: false,
      lastMove: previous.lastMove,
    },
  };
}

export function restartBallLevel(state: BallSortState): BallSortState {
  const freshTubes = cloneTubes(state.initialTubes);
  return {
    ...state,
    tubes: freshTubes,
    selectedTubeIndex: null,
    moves: 0,
    history: [],
    isCompleted: isBallLevelVictory(freshTubes, state.capacity),
    lastMove: null,
    extraTubesAdded: 0,
  };
}

export function canAddExtraTube(state: BallSortState): {
  allowed: boolean;
  reason?: 'completed' | 'limit_reached';
} {
  if (state.isCompleted) {
    return { allowed: false, reason: 'completed' };
  }
  const currentExtra = state.extraTubesAdded ?? 0;
  if (currentExtra >= MAX_EXTRA_TUBES_PER_RUN) {
    return { allowed: false, reason: 'limit_reached' };
  }
  return { allowed: true };
}

export function addExtraTube(state: BallSortState): {
  state: BallSortState;
  added: boolean;
  newTubeIndex: number | null;
  reason?: 'completed' | 'limit_reached';
} {
  const check = canAddExtraTube(state);
  if (!check.allowed) {
    return {
      state,
      added: false,
      newTubeIndex: null,
      reason: check.reason,
    };
  }

  const nextTubes = [...cloneTubes(state.tubes), []];
  const nextHistory = state.history.map((entry) => ({
    ...entry,
    tubes: [...cloneTubes(entry.tubes), []],
  }));

  return {
    added: true,
    newTubeIndex: nextTubes.length - 1,
    state: {
      ...state,
      tubes: nextTubes,
      history: nextHistory,
      selectedTubeIndex: null,
      extraTubesAdded: (state.extraTubesAdded ?? 0) + 1,
    },
  };
}

function isSingleColorTube(tube: readonly PuzzleColorId[]): boolean {
  if (tube.length === 0) return false;
  return tube.every((c) => c === tube[0]);
}

function buildBallRowKeys(tubes: readonly (readonly PuzzleColorId[])[]): string[] {
  const keys = new Array<string>(tubes.length);
  for (let i = 0; i < tubes.length; i += 1) {
    keys[i] = tubes[i].join(',');
  }
  return keys;
}

function encodeSortedBallRowKeys(rowKeys: readonly string[]): string {
  return rowKeys.slice().sort().join('|');
}

/**
 * Finds the first move along a shortest valid solution path using bounded BFS.
 * Falls back to a valid non-trivial move when the search budget is reached.
 */
export function findSuggestedBallMove(
  state: BallSortState,
  maxVisitedStates: number = 6000,
): BallSortMove | null {
  if (state.isCompleted) return null;

  const startTubes = cloneTubes(state.tubes);
  const startRowKeys = buildBallRowKeys(startTubes);
  const capacity = state.capacity;

  interface QueueNode {
    tubes: BallSortTube[];
    rowKeys: string[];
    firstMove: BallSortMove | null;
  }

  const visited = new Set<string>([encodeSortedBallRowKeys(startRowKeys)]);
  const queue: QueueNode[] = [
    { tubes: startTubes, rowKeys: startRowKeys, firstMove: null },
  ];
  let cursor = 0;

  while (cursor < queue.length && visited.size < maxVisitedStates) {
    const current = queue[cursor++];
    const n = current.tubes.length;
    let usedEmptyDest = false;

    for (let from = 0; from < n; from += 1) {
      const src = current.tubes[from];
      if (src.length === 0 || isTubeCompleted(src, capacity)) continue;

      const topColor = src[src.length - 1];
      const srcSingleColor = isSingleColorTube(src);

      for (let to = 0; to < n; to += 1) {
        if (from === to) continue;
        const dst = current.tubes[to];
        if (dst.length >= capacity) continue;

        if (dst.length === 0) {
          // Skip redundant shuffling of a pure-color stack into an empty tube
          if (srcSingleColor) continue;
          if (usedEmptyDest && current.firstMove !== null) continue;
          usedEmptyDest = true;
        } else if (dst[dst.length - 1] !== topColor) {
          continue;
        }

        // Copy-on-write: only clone the two modified tubes
        const nextFrom = src.slice(0, src.length - 1);
        const nextTo = dst.slice();
        nextTo.push(topColor);
        const nextTubes = current.tubes.slice();
        nextTubes[from] = nextFrom;
        nextTubes[to] = nextTo;

        const firstMove: BallSortMove =
          current.firstMove ?? {
            fromIndex: from,
            toIndex: to,
            color: topColor,
          };

        if (isBallLevelVictory(nextTubes, capacity)) {
          return firstMove;
        }

        const nextRowKeys = current.rowKeys.slice();
        nextRowKeys[from] = nextFrom.join(',');
        nextRowKeys[to] = nextTo.join(',');
        const key = encodeSortedBallRowKeys(nextRowKeys);
        if (!visited.has(key)) {
          visited.add(key);
          queue.push({ tubes: nextTubes, rowKeys: nextRowKeys, firstMove });
        }
      }
    }
  }

  // Fallback: return any valid move avoiding moving a pure-color tube into an empty tube
  for (let from = 0; from < state.tubes.length; from += 1) {
    const src = state.tubes[from];
    if (src.length === 0 || isTubeCompleted(src, capacity)) continue;
    for (let to = 0; to < state.tubes.length; to += 1) {
      if (from === to) continue;
      const dst = state.tubes[to];
      if (dst.length === 0 && isSingleColorTube(src)) continue;
      const check = canMoveBall(state.tubes, from, to, capacity);
      if (check.valid && check.color) {
        return {
          fromIndex: from,
          toIndex: to,
          color: check.color,
        };
      }
    }
  }

  // Last-resort fallback if only pure-to-empty valid moves exist
  for (let from = 0; from < state.tubes.length; from += 1) {
    for (let to = 0; to < state.tubes.length; to += 1) {
      if (from === to) continue;
      const check = canMoveBall(state.tubes, from, to, capacity);
      if (check.valid && check.color) {
        return {
          fromIndex: from,
          toIndex: to,
          color: check.color,
        };
      }
    }
  }

  return null;
}

export function encodeBallBoardLayoutKey(state: BallSortState): string {
  return `${state.capacity}:${state.tubes.map((t) => t.join(',')).join('|')}`;
}

export function hasAnyValidBallMove(state: BallSortState): boolean {
  if (state.isCompleted) return false;
  const n = state.tubes.length;
  for (let from = 0; from < n; from += 1) {
    if (state.tubes[from].length === 0) continue;
    for (let to = 0; to < n; to += 1) {
      if (from === to) continue;
      if (canMoveBall(state.tubes, from, to, state.capacity).valid) {
        return true;
      }
    }
  }
  return false;
}

export function formatInvalidBallMoveMessage(
  reason?: InvalidBallMoveReason,
): string {
  switch (reason) {
    case 'empty_source':
      return 'Pick a tube with at least one ball first.';
    case 'destination_full':
      return 'That tube is already full.';
    case 'color_mismatch':
      return 'Top balls must match colour to move onto another ball.';
    case 'completed':
      return 'Level already completed.';
    case 'same_tube':
      return 'Tube deselected.';
    default:
      return 'Cannot move ball into that tube.';
  }
}
