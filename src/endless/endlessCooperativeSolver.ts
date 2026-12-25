import {
  canMoveBall,
  cloneTubes,
  isBallLevelVictory,
  isTubeCompleted,
} from '../game/ball-sort/ballSortEngine';
import {
  encodeCanonicalBoardKey,
  type SolvabilityReport,
  type SolverOptions,
  type SolverStep,
} from '../game/level-generation/solvabilitySolver';
import {
  canPour,
  cloneBottles,
  isBottleCompleted,
  isLevelVictory,
} from '../game/water-sort/waterSortEngine';
import type { GameMode, PuzzleColorId } from '../types/game';

export const DEFAULT_COOPERATIVE_TIME_SLICE_MS = 8;
export const DEFAULT_COOPERATIVE_WALL_TIMEOUT_MS = 10_000;

export interface CooperativeSolverOptions extends SolverOptions {
  /** Maximum active CPU milliseconds per event-loop slice before yielding. */
  timeSliceMs?: number;
  /** Maximum total wall-clock milliseconds before returning validation_incomplete. */
  maxWallTimeMs?: number;
  /** Optional cancellation signal checked at slice boundaries and before returning. */
  signal?: AbortSignal;
}

export interface CooperativeSolvabilityResult {
  report: SolvabilityReport;
  cancelled: boolean;
  yieldCount: number;
  maxSliceMs: number;
  activeComputeMs: number;
  wallDurationMs: number;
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

function yieldToEventLoop(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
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
 * Mirrors the exact disorder heuristic from `solvabilitySolver.ts` so cooperative
 * fallback search explores identical states in identical order.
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
      disorder -= 14;
      continue;
    }

    if (transitions === 0) {
      partialPureCount += 1;
      disorder += (capacity - stack.length) * 1.5 - baseRun * 3;
    } else {
      disorder += transitions * 11 + (stack.length - baseRun) * 2.5 - baseRun * 2;
    }
  }

  if (emptyCount === 0) {
    disorder += 14;
  } else {
    disorder -= Math.min(2, emptyCount) * 2;
  }
  disorder += partialPureCount * 2;

  return disorder;
}

/**
 * Endless-only cooperative asynchronous solvability verifier.
 *
 * Reuses the exact game engines, canonical key encoding, priority queue ordering,
 * and pruning rules of `solvabilitySolver.ts`, while yielding back to the browser
 * event loop every `timeSliceMs` (~8 ms) inside the search loop itself.
 *
 * Tracks active CPU time separately from wall time spent yielded so slow/busy
 * devices do not falsely fail deterministic stages due to cooperative pauses.
 * Leaves `solvabilitySolver.ts` and standard 1–500 level generation untouched.
 */
export async function verifyEndlessSolvabilityCooperative(
  mode: GameMode,
  initialContainers: readonly (readonly PuzzleColorId[])[],
  capacity: number,
  options: CooperativeSolverOptions = {},
): Promise<CooperativeSolvabilityResult> {
  const wallStartMs = performance.now();
  let sliceStartMs = wallStartMs;
  let activeComputeMs = 0;
  let maxSliceMs = 0;
  let yieldCount = 0;

  const finalizeSlice = (now: number): number => {
    const sliceElapsed = Math.max(0, now - sliceStartMs);
    activeComputeMs += sliceElapsed;
    if (sliceElapsed > maxSliceMs) {
      maxSliceMs = sliceElapsed;
    }
    return sliceElapsed;
  };

  const makeResult = (
    report: Omit<SolvabilityReport, 'durationMs'>,
    cancelled = false,
  ): CooperativeSolvabilityResult => {
    const now = performance.now();
    finalizeSlice(now);
    const wallDurationMs = Math.max(0, now - wallStartMs);
    return {
      report: {
        ...report,
        durationMs: wallDurationMs,
      },
      cancelled,
      yieldCount,
      maxSliceMs,
      activeComputeMs,
      wallDurationMs,
    };
  };

  if (options.signal?.aborted) {
    return makeResult(
      {
        mode,
        status: 'validation_incomplete',
        terminationReason: 'timeout_reached',
        solutionLength: null,
        visitedStates: 0,
        solutionMoves: [],
      },
      true,
    );
  }

  const maxVisitedStates = options.maxVisitedStates ?? 25000;
  const maxDepth = options.maxDepth ?? 120;
  const maxTimeMs = options.maxTimeMs ?? 450;
  const depthWeight = options.depthWeight ?? 0.42;
  const timeSliceMs = Math.max(2, options.timeSliceMs ?? DEFAULT_COOPERATIVE_TIME_SLICE_MS);
  const maxWallTimeMs = Math.max(100, options.maxWallTimeMs ?? DEFAULT_COOPERATIVE_WALL_TIMEOUT_MS);

  const clonedStart =
    mode === 'water'
      ? cloneBottles(initialContainers)
      : cloneTubes(initialContainers);

  const isVictory =
    mode === 'water'
      ? isLevelVictory(clonedStart, capacity)
      : isBallLevelVictory(clonedStart, capacity);

  if (isVictory) {
    return makeResult({
      mode,
      status: 'solvable',
      terminationReason: 'already_solved',
      solutionLength: 0,
      visitedStates: 1,
      solutionMoves: [],
    });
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
  let expansionsSinceCheck = 0;

  while (queue.size > 0) {
    if (visited.size >= maxVisitedStates) {
      return makeResult({
        mode,
        status: 'validation_incomplete',
        terminationReason: 'max_states_reached',
        solutionLength: null,
        visitedStates: visited.size,
        solutionMoves: [],
      });
    }

    expansionsSinceCheck += 1;
    if (expansionsSinceCheck >= 8) {
      expansionsSinceCheck = 0;
      const now = performance.now();
      const totalActiveIfEndedNow = activeComputeMs + Math.max(0, now - sliceStartMs);

      if (options.signal?.aborted) {
        return makeResult(
          {
            mode,
            status: 'validation_incomplete',
            terminationReason: 'timeout_reached',
            solutionLength: null,
            visitedStates: visited.size,
            solutionMoves: [],
          },
          true,
        );
      }

      if (totalActiveIfEndedNow >= maxTimeMs || now - wallStartMs >= maxWallTimeMs) {
        return makeResult({
          mode,
          status: 'validation_incomplete',
          terminationReason: 'timeout_reached',
          solutionLength: null,
          visitedStates: visited.size,
          solutionMoves: [],
        });
      }

      if (now - sliceStartMs >= timeSliceMs) {
        finalizeSlice(now);
        yieldCount += 1;
        await yieldToEventLoop();
        sliceStartMs = performance.now();

        if (options.signal?.aborted) {
          return makeResult(
            {
              mode,
              status: 'validation_incomplete',
              terminationReason: 'timeout_reached',
              solutionLength: null,
              visitedStates: visited.size,
              solutionMoves: [],
            },
            true,
          );
        }

        if (sliceStartMs - wallStartMs >= maxWallTimeMs) {
          return makeResult({
            mode,
            status: 'validation_incomplete',
            terminationReason: 'timeout_reached',
            solutionLength: null,
            visitedStates: visited.size,
            solutionMoves: [],
          });
        }
      }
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
          return makeResult({
            mode,
            status: 'solvable',
            terminationReason: 'solution_found',
            solutionLength: nextMoves.length,
            visitedStates: visited.size,
            solutionMoves: nextMoves,
          });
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

  return makeResult({
    mode,
    status: hitDepthCap ? 'validation_incomplete' : 'unsolvable',
    terminationReason: hitDepthCap ? 'max_depth_reached' : 'search_exhausted',
    solutionLength: null,
    visitedStates: visited.size,
    solutionMoves: [],
  });
}
