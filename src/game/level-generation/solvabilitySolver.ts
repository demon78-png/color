import type { GameMode, PuzzleColorId } from '../../types/game';
import {
  canMoveBall,
  cloneTubes,
  isBallLevelVictory,
  isTubeCompleted,
} from '../ball-sort/ballSortEngine';
import {
  canPour,
  cloneBottles,
  isBottleCompleted,
  isLevelVictory,
} from '../water-sort/waterSortEngine';

export type SolvabilityStatus =
  | 'solvable'
  | 'unsolvable'
  | 'validation_incomplete';

export type SolverTerminationReason =
  | 'solution_found'
  | 'already_solved'
  | 'search_exhausted'
  | 'max_states_reached'
  | 'max_depth_reached'
  | 'timeout_reached';

export interface SolverStep {
  fromIndex: number;
  toIndex: number;
  color: PuzzleColorId;
  amount: number;
}

export interface SolverOptions {
  /** Maximum distinct canonical states allowed before returning validation_incomplete. */
  maxVisitedStates?: number;
  /** Maximum move depth allowed in any search path. */
  maxDepth?: number;
  /** Wall-clock budget in milliseconds before returning validation_incomplete. */
  maxTimeMs?: number;
  /** Weight applied to path depth g relative to heuristic h (0 = greedy, 1 = optimal A*). */
  depthWeight?: number;
}

export interface SolvabilityReport {
  mode: GameMode;
  status: SolvabilityStatus;
  terminationReason: SolverTerminationReason;
  solutionLength: number | null;
  visitedStates: number;
  durationMs: number;
  solutionMoves: SolverStep[];
}

interface SearchHeapNode {
  containers: PuzzleColorId[][];
  g: number;
  priority: number;
  moves: SolverStep[];
}

class MinPriorityQueue {
  private heap: SearchHeapNode[] = [];

  get size(): number {
    return this.heap.length;
  }

  push(node: SearchHeapNode): void {
    this.heap.push(node);
    let idx = this.heap.length - 1;
    while (idx > 0) {
      const parent = (idx - 1) >> 1;
      if (this.heap[parent].priority <= this.heap[idx].priority) break;
      const tmp = this.heap[parent];
      this.heap[parent] = this.heap[idx];
      this.heap[idx] = tmp;
      idx = parent;
    }
  }

  pop(): SearchHeapNode | undefined {
    if (this.heap.length === 0) return undefined;
    const min = this.heap[0];
    const last = this.heap.pop()!;
    if (this.heap.length > 0) {
      this.heap[0] = last;
      let idx = 0;
      const len = this.heap.length;
      while (true) {
        const left = idx * 2 + 1;
        const right = left + 1;
        let smallest = idx;
        if (left < len && this.heap[left].priority < this.heap[smallest].priority) {
          smallest = left;
        }
        if (right < len && this.heap[right].priority < this.heap[smallest].priority) {
          smallest = right;
        }
        if (smallest === idx) break;
        const tmp = this.heap[idx];
        this.heap[idx] = this.heap[smallest];
        this.heap[smallest] = tmp;
        idx = smallest;
      }
    }
    return min;
  }
}

export function encodeCanonicalBoardKey(
  containers: readonly (readonly PuzzleColorId[])[],
): string {
  return containers
    .map((c) => c.join(','))
    .sort()
    .join('|');
}

function isSingleColorStack(stack: readonly PuzzleColorId[]): boolean {
  if (stack.length === 0) return false;
  const first = stack[0];
  for (let i = 1; i < stack.length; i += 1) {
    if (stack[i] !== first) return false;
  }
  return true;
}

/**
 * Estimates remaining sorting disorder so the guided Best-First / weighted-A*
 * solver prioritizes completing monochrome stacks cleanly without changing
 * legality of moves.
 */
function scoreBoardDisorder(
  containers: readonly (readonly PuzzleColorId[])[],
  capacity: number,
): number {
  let disorder = 0;
  let emptyCount = 0;
  let partialPureCount = 0;

  for (let i = 0; i < containers.length; i += 1) {
    const stack = containers[i];
    if (stack.length === 0) {
      emptyCount += 1;
      continue;
    }

    const baseColor = stack[0];
    let baseRun = 1;
    let transitions = 0;
    let stillBaseRun = true;

    for (let j = 1; j < stack.length; j += 1) {
      if (stack[j] !== stack[j - 1]) {
        transitions += 1;
        stillBaseRun = false;
      } else if (stillBaseRun && stack[j] === baseColor) {
        baseRun += 1;
      }
    }

    if (transitions === 0 && stack.length === capacity) {
      // Completed full monochrome container
      disorder -= 14;
      continue;
    }

    if (transitions === 0) {
      // Pure partial stack sitting ready to absorb matching units
      partialPureCount += 1;
      disorder += (capacity - stack.length) * 1.5 - baseRun * 3;
    } else {
      disorder += transitions * 11 + (stack.length - baseRun) * 2.5 - baseRun * 2;
    }
  }

  // Keeping at least one empty buffer container preserves maneuverability;
  // splitting one pure color across multiple partial tubes increases work.
  if (emptyCount === 0) {
    disorder += 14;
  } else {
    disorder -= Math.min(2, emptyCount) * 2;
  }
  disorder += partialPureCount * 2;

  return disorder;
}

function solvePuzzleInternal(
  mode: GameMode,
  initialContainers: readonly (readonly PuzzleColorId[])[],
  capacity: number,
  options: SolverOptions = {},
): SolvabilityReport {
  const startMs = performance.now();
  const maxVisitedStates = options.maxVisitedStates ?? 25000;
  const maxDepth = options.maxDepth ?? 120;
  const maxTimeMs = options.maxTimeMs ?? 250;
  const depthWeight = options.depthWeight ?? 0.42;

  const clonedStart =
    mode === 'water'
      ? cloneBottles(initialContainers)
      : cloneTubes(initialContainers);

  const isVictory =
    mode === 'water'
      ? isLevelVictory(clonedStart, capacity)
      : isBallLevelVictory(clonedStart, capacity);

  if (isVictory) {
    return {
      mode,
      status: 'solvable',
      terminationReason: 'already_solved',
      solutionLength: 0,
      visitedStates: 1,
      durationMs: Math.max(0, performance.now() - startMs),
      solutionMoves: [],
    };
  }

  const visited = new Set<string>([encodeCanonicalBoardKey(clonedStart)]);
  const queue = new MinPriorityQueue();
  queue.push({
    containers: clonedStart,
    g: 0,
    priority: scoreBoardDisorder(clonedStart, capacity),
    moves: [],
  });

  let hitDepthCap = false;

  while (queue.size > 0) {
    if (visited.size >= maxVisitedStates) {
      return {
        mode,
        status: 'validation_incomplete',
        terminationReason: 'max_states_reached',
        solutionLength: null,
        visitedStates: visited.size,
        durationMs: Math.max(0, performance.now() - startMs),
        solutionMoves: [],
      };
    }

    if (performance.now() - startMs >= maxTimeMs) {
      return {
        mode,
        status: 'validation_incomplete',
        terminationReason: 'timeout_reached',
        solutionLength: null,
        visitedStates: visited.size,
        durationMs: Math.max(0, performance.now() - startMs),
        solutionMoves: [],
      };
    }

    const current = queue.pop()!;
    if (current.g >= maxDepth) {
      hitDepthCap = true;
      continue;
    }

    const n = current.containers.length;

    for (let from = 0; from < n; from += 1) {
      const src = current.containers[from];
      if (src.length === 0) continue;

      const srcDone =
        mode === 'water'
          ? isBottleCompleted(src, capacity)
          : isTubeCompleted(src, capacity);
      if (srcDone) continue;

      const srcSingleColor = isSingleColorStack(src);
      let usedEmptyDest = false;

      for (let to = 0; to < n; to += 1) {
        if (from === to) continue;
        const dst = current.containers[to];

        // Symmetry / redundant-empty-shuffle pruning (preserves solvability)
        if (dst.length === 0) {
          if (srcSingleColor) continue;
          if (usedEmptyDest) continue;
        }

        let moveColor: PuzzleColorId | null = null;
        let moveAmount = 0;

        if (mode === 'water') {
          const check = canPour(current.containers, from, to, capacity);
          if (!check.valid || !check.color || check.amount <= 0) continue;
          moveColor = check.color;
          moveAmount = check.amount;
        } else {
          const check = canMoveBall(current.containers, from, to, capacity);
          if (!check.valid || !check.color) continue;
          moveColor = check.color;
          moveAmount = 1;
        }

        if (dst.length === 0) {
          usedEmptyDest = true;
        }

        const nextContainers = current.containers.map((c) => [...c]);
        for (let k = 0; k < moveAmount; k += 1) {
          const popped = nextContainers[from].pop();
          if (popped) nextContainers[to].push(popped);
        }

        const step: SolverStep = {
          fromIndex: from,
          toIndex: to,
          color: moveColor,
          amount: moveAmount,
        };
        const nextMoves = [...current.moves, step];

        const won =
          mode === 'water'
            ? isLevelVictory(nextContainers, capacity)
            : isBallLevelVictory(nextContainers, capacity);

        if (won) {
          return {
            mode,
            status: 'solvable',
            terminationReason: 'solution_found',
            solutionLength: nextMoves.length,
            visitedStates: visited.size,
            durationMs: Math.max(0, performance.now() - startMs),
            solutionMoves: nextMoves,
          };
        }

        const key = encodeCanonicalBoardKey(nextContainers);
        if (!visited.has(key)) {
          visited.add(key);
          const nextG = current.g + 1;
          const h = scoreBoardDisorder(nextContainers, capacity);
          queue.push({
            containers: nextContainers,
            g: nextG,
            priority: nextG * depthWeight + h,
            moves: nextMoves,
          });
        }
      }
    }
  }

  return {
    mode,
    status: hitDepthCap ? 'validation_incomplete' : 'unsolvable',
    terminationReason: hitDepthCap ? 'max_depth_reached' : 'search_exhausted',
    solutionLength: null,
    visitedStates: visited.size,
    durationMs: Math.max(0, performance.now() - startMs),
    solutionMoves: [],
  };
}

export function verifyWaterSortSolvability(
  bottles: readonly (readonly PuzzleColorId[])[],
  capacity: number,
  options?: SolverOptions,
): SolvabilityReport {
  return solvePuzzleInternal('water', bottles, capacity, options);
}

export function verifyBallSortSolvability(
  tubes: readonly (readonly PuzzleColorId[])[],
  capacity: number,
  options?: SolverOptions,
): SolvabilityReport {
  return solvePuzzleInternal('ball', tubes, capacity, options);
}

export function verifyPuzzleSolvability(
  mode: GameMode,
  containers: readonly (readonly PuzzleColorId[])[],
  capacity: number,
  options?: SolverOptions,
): SolvabilityReport {
  return solvePuzzleInternal(mode, containers, capacity, options);
}
