import { buildBallSortCandidate } from '../game/level-generation/ballSortGenerator';
import { validateGeneratedLevelConfiguration } from '../game/level-generation/levelValidator';
import {
  BALL_GENERATOR_VERSION,
  composeAttemptSeed,
  WATER_GENERATOR_VERSION,
} from '../game/level-generation/seededRandom';
import { buildWaterSortCandidate } from '../game/level-generation/waterSortGenerator';
import {
  DEFAULT_COOPERATIVE_TIME_SLICE_MS,
  verifyEndlessSolvabilityCooperative,
} from './endlessCooperativeSolver';
import type {
  EndlessGenerationResult,
  GeneratedEndlessStage,
} from '../types/endless';
import type { GameMode } from '../types/game';
import {
  getEndlessDifficultyConfig,
  normalizeEndlessStageIndex,
} from './endlessDifficulty';
import {
  buildEndlessSeed,
  cacheEndlessStage,
  DEFAULT_ENDLESS_MAX_ATTEMPTS,
  getCachedEndlessStage,
  getDefaultEndlessSolverOptions,
  type EndlessGenerationOptions,
} from './endlessService';
import type {
  EndlessWorkerRequest,
  EndlessWorkerResponse,
} from './endlessWorker';

export const DEFAULT_ENDLESS_WORKER_TIMEOUT_MS = 10_000;

export interface EndlessAsyncGenerationResult extends EndlessGenerationResult {
  cancelled?: boolean;
  executionMode?: 'cache' | 'worker' | 'fallback';
  fallbackYieldCount?: number;
  fallbackMaxSliceMs?: number;
}

export interface EndlessWorkerLike {
  postMessage: (message: EndlessWorkerRequest) => void;
  terminate: () => void;
  addEventListener?: (
    type: 'message' | 'error',
    listener: (event: any) => void,
  ) => void;
  removeEventListener?: (
    type: 'message' | 'error',
    listener: (event: any) => void,
  ) => void;
  onmessage?: ((event: MessageEvent<EndlessWorkerResponse>) => void) | null;
  onerror?: ((event: ErrorEvent) => void) | null;
}

export interface EndlessAsyncGenerationOptions extends EndlessGenerationOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
  forceFallback?: boolean;
  fallbackTimeSliceMs?: number;
  workerFactory?: () => EndlessWorkerLike;
}

interface PendingWorkerJob {
  requestId: number;
  resolve: (result: EndlessAsyncGenerationResult) => void;
  cleanup: () => void;
}

let sharedWorker: EndlessWorkerLike | null = null;
let sharedWorkerIsCustom = false;
let workerUnavailable = false;
let nextRequestId = 1;
const pendingJobs = new Map<number, PendingWorkerJob>();

function makeCancelledResult(startedAt: number): EndlessAsyncGenerationResult {
  return {
    ok: false,
    solverVerified: false,
    attemptsUsed: 0,
    durationMs: Math.max(0, performance.now() - startedAt),
    error: 'Generation cancelled.',
    cancelled: true,
  };
}

function yieldMacrotask(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

function detachAndTerminateWorker(): void {
  const active = sharedWorker;
  sharedWorker = null;
  sharedWorkerIsCustom = false;
  if (!active) return;
  try {
    active.onmessage = null;
    active.onerror = null;
    active.terminate();
  } catch {
    // Ignore errors while tearing down a broken or already-terminated worker.
  }
}

export function disposeEndlessWorker(): void {
  for (const job of pendingJobs.values()) {
    job.cleanup();
    job.resolve({
      ok: false,
      solverVerified: false,
      attemptsUsed: 0,
      durationMs: 0,
      error: 'Generation cancelled.',
      cancelled: true,
    });
  }
  pendingJobs.clear();
  detachAndTerminateWorker();
  workerUnavailable = false;
}

function handleWorkerMessage(event: MessageEvent<EndlessWorkerResponse>): void {
  const data = event.data;
  if (!data || typeof data.requestId !== 'number') return;
  const job = pendingJobs.get(data.requestId);
  if (!job) return;
  pendingJobs.delete(data.requestId);
  job.cleanup();
  job.resolve({
    ...data.result,
    executionMode: 'worker',
  });
}

function handleWorkerError(event?: { message?: string }): void {
  const failedJobs = Array.from(pendingJobs.values());
  pendingJobs.clear();
  detachAndTerminateWorker();
  const reason =
    event && typeof event.message === 'string' && event.message.trim().length > 0
      ? event.message
      : 'Endless generator worker encountered an unexpected error.';
  for (const job of failedJobs) {
    job.cleanup();
    job.resolve({
      ok: false,
      solverVerified: false,
      attemptsUsed: 0,
      durationMs: 0,
      error: reason,
      executionMode: 'worker',
    });
  }
}

function createDefaultWorker(): EndlessWorkerLike {
  return new Worker(new URL('./endlessWorker.ts', import.meta.url), {
    type: 'module',
  }) as unknown as EndlessWorkerLike;
}

function ensureWorker(
  workerFactory?: () => EndlessWorkerLike,
): EndlessWorkerLike | null {
  if (!workerFactory && (workerUnavailable || typeof Worker === 'undefined')) {
    return null;
  }

  const wantsCustom = Boolean(workerFactory);
  if (sharedWorker && sharedWorkerIsCustom === wantsCustom) {
    return sharedWorker;
  }

  if (sharedWorker && sharedWorkerIsCustom !== wantsCustom) {
    detachAndTerminateWorker();
  }

  try {
    const worker = workerFactory ? workerFactory() : createDefaultWorker();
    worker.onmessage = handleWorkerMessage;
    worker.onerror = (evt) => handleWorkerError(evt);
    sharedWorker = worker;
    sharedWorkerIsCustom = wantsCustom;
    return worker;
  } catch {
    if (!workerFactory) {
      workerUnavailable = true;
    }
    return null;
  }
}

/**
 * Cooperative async fallback used only when Web Workers are unavailable (e.g., Node
 * unit tests or restricted WebViews). Yields both between attempts and inside the
 * Endless solver search loop every ~8 ms while preserving exact determinism and
 * strict solver verification.
 */
async function generateWithCooperativeFallback(
  mode: GameMode,
  runId: string,
  stageIndex: number,
  options: EndlessAsyncGenerationOptions,
  startedAt: number,
): Promise<EndlessAsyncGenerationResult> {
  if (options.signal?.aborted) {
    return makeCancelledResult(startedAt);
  }

  const normalizedStage = normalizeEndlessStageIndex(stageIndex);
  const seed = buildEndlessSeed(mode, runId, normalizedStage);
  const maxAttempts = Math.max(
    0,
    Math.floor(options.maxAttempts ?? DEFAULT_ENDLESS_MAX_ATTEMPTS),
  );

  if (maxAttempts === 0) {
    return {
      ok: false,
      solverVerified: false,
      attemptsUsed: 0,
      durationMs: Math.max(0, performance.now() - startedAt),
      error: 'Generation attempt budget exhausted before attempting any candidate.',
      executionMode: 'fallback',
      fallbackYieldCount: 0,
      fallbackMaxSliceMs: 0,
    };
  }

  const difficultyMeta = getEndlessDifficultyConfig(mode, normalizedStage);
  const config = difficultyMeta.config;
  const generatorVersion =
    mode === 'water' ? WATER_GENERATOR_VERSION : BALL_GENERATOR_VERSION;
  const solverOptions =
    options.solverOptions ?? getDefaultEndlessSolverOptions(mode);
  const timeoutMs = Math.max(
    100,
    Math.floor(options.timeoutMs ?? DEFAULT_ENDLESS_WORKER_TIMEOUT_MS),
  );
  const timeSliceMs = Math.max(
    2,
    options.fallbackTimeSliceMs ?? DEFAULT_COOPERATIVE_TIME_SLICE_MS,
  );

  let totalYields = 0;
  let overallMaxSliceMs = 0;
  let lastError = `Unable to verify a solvable Endless ${mode === 'water' ? 'Water' : 'Ball'} Sort puzzle within ${maxAttempts} attempts.`;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    if (options.signal?.aborted) {
      return makeCancelledResult(startedAt);
    }

    const elapsedMs = performance.now() - startedAt;
    const remainingWallMs = timeoutMs - elapsedMs;
    if (remainingWallMs <= 0) {
      return {
        ok: false,
        solverVerified: false,
        attemptsUsed: attempt - 1,
        durationMs: Math.max(0, elapsedMs),
        error: 'Stage verification timed out. Please retry.',
        executionMode: 'fallback',
        fallbackYieldCount: totalYields,
        fallbackMaxSliceMs: overallMaxSliceMs,
      };
    }

    if (attempt > 1) {
      totalYields += 1;
      await yieldMacrotask();
      if (options.signal?.aborted) {
        return makeCancelledResult(startedAt);
      }
    }

    const attemptSeed = composeAttemptSeed(seed, generatorVersion, attempt);
    const candidate =
      mode === 'water'
        ? buildWaterSortCandidate(attemptSeed, config)
        : buildBallSortCandidate(attemptSeed, config);

    if (!candidate) {
      lastError = `Candidate violated adjacency or mixing rules (attempt ${attempt}).`;
      continue;
    }

    const validation = validateGeneratedLevelConfiguration(candidate, {
      mode,
      capacity: config.capacity,
      expectedColorCount: config.colorCount,
      expectedEmptyCount: config.emptyContainerCount,
      expectedContainerCount: config.containerCount,
      minColorTransitions: config.minColorTransitions,
      maxAdjacentSameColor: config.maxAdjacentSameColor,
    });

    if (!validation.valid) {
      lastError =
        validation.reason ??
        `Candidate failed configuration validation (attempt ${attempt}).`;
      continue;
    }

    const remainingWallForSolver = Math.max(100, timeoutMs - (performance.now() - startedAt));
    const coopResult = await verifyEndlessSolvabilityCooperative(
      mode,
      candidate,
      config.capacity,
      {
        ...solverOptions,
        timeSliceMs,
        maxWallTimeMs: remainingWallForSolver,
        signal: options.signal,
      },
    );
    totalYields += coopResult.yieldCount;
    if (coopResult.maxSliceMs > overallMaxSliceMs) {
      overallMaxSliceMs = coopResult.maxSliceMs;
    }

    if (coopResult.cancelled || options.signal?.aborted) {
      return makeResultCancelled(startedAt, totalYields, overallMaxSliceMs);
    }

    const solvability = coopResult.report;

    if (solvability.status !== 'solvable' || solvability.solutionLength === null) {
      lastError =
        performance.now() - startedAt >= timeoutMs
          ? 'Stage verification timed out. Please retry.'
          : `Solver returned ${solvability.status} (${solvability.terminationReason}).`;
      if (performance.now() - startedAt >= timeoutMs) {
        return {
          ok: false,
          solverVerified: false,
          attemptsUsed: attempt,
          durationMs: Math.max(0, performance.now() - startedAt),
          error: lastError,
          executionMode: 'fallback',
          fallbackYieldCount: totalYields,
          fallbackMaxSliceMs: overallMaxSliceMs,
        };
      }
      continue;
    }

    const relaxFloor = attempt > Math.max(1, maxAttempts - 8);
    const requiredMinMoves = relaxFloor
      ? Math.max(4, Math.floor(config.minSolverMoves * 0.65))
      : config.minSolverMoves;

    if (solvability.solutionLength < requiredMinMoves && maxAttempts > 1) {
      lastError = `Candidate too short (${solvability.solutionLength} < ${requiredMinMoves}).`;
      continue;
    }

    const parMoves = Math.max(
      solvability.solutionLength + config.parSlackMoves,
      config.colorCount * 2 + 2,
    );

    const totalMs = Math.max(0, performance.now() - startedAt);
    const stage: GeneratedEndlessStage = {
      mode,
      runId: runId.trim() || 'run',
      stageIndex: normalizedStage,
      seed,
      generatorVersion,
      attemptUsed: attempt,
      difficultyBand: difficultyMeta.band,
      difficultyLabel: difficultyMeta.label,
      difficultyConfig: { ...config },
      containers: candidate,
      capacity: config.capacity,
      parMoves,
      solverVerified: true,
      solvability,
      generationDurationMs: totalMs,
      fromCache: false,
    };

    return {
      ok: true,
      stage,
      solverVerified: true,
      attemptsUsed: attempt,
      durationMs: totalMs,
      executionMode: 'fallback',
      fallbackYieldCount: totalYields,
      fallbackMaxSliceMs: overallMaxSliceMs,
    };
  }

  return {
    ok: false,
    solverVerified: false,
    attemptsUsed: maxAttempts,
    durationMs: Math.max(0, performance.now() - startedAt),
    error: lastError,
    executionMode: 'fallback',
    fallbackYieldCount: totalYields,
    fallbackMaxSliceMs: overallMaxSliceMs,
  };
}

function makeResultCancelled(
  startedAt: number,
  fallbackYieldCount: number,
  fallbackMaxSliceMs: number,
): EndlessAsyncGenerationResult {
  return {
    ok: false,
    solverVerified: false,
    attemptsUsed: 0,
    durationMs: Math.max(0, performance.now() - startedAt),
    error: 'Generation cancelled.',
    cancelled: true,
    executionMode: 'fallback',
    fallbackYieldCount,
    fallbackMaxSliceMs,
  };
}

function runInWorker(
  worker: EndlessWorkerLike,
  mode: GameMode,
  runId: string,
  stageIndex: number,
  options: EndlessAsyncGenerationOptions,
  startedAt: number,
): Promise<EndlessAsyncGenerationResult> {
  const requestId = nextRequestId++;
  const timeoutMs = Math.max(
    100,
    Math.floor(options.timeoutMs ?? DEFAULT_ENDLESS_WORKER_TIMEOUT_MS),
  );

  return new Promise<EndlessAsyncGenerationResult>((resolve) => {
    let settled = false;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;

    const cleanup = () => {
      if (timeoutId !== null) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }
      if (options.signal) {
        options.signal.removeEventListener('abort', onAbort);
      }
    };

    const finish = (result: EndlessAsyncGenerationResult) => {
      if (settled) return;
      settled = true;
      pendingJobs.delete(requestId);
      cleanup();
      resolve(result);
    };

    const onAbort = () => {
      pendingJobs.delete(requestId);
      // If no other job is awaiting this worker, terminate it to stop wasted CPU work.
      if (pendingJobs.size === 0) {
        detachAndTerminateWorker();
      }
      finish(makeCancelledResult(startedAt));
    };

    if (options.signal?.aborted) {
      finish(makeCancelledResult(startedAt));
      return;
    }

    pendingJobs.set(requestId, {
      requestId,
      resolve: (res) => finish(res),
      cleanup,
    });

    options.signal?.addEventListener('abort', onAbort, { once: true });

    timeoutId = setTimeout(() => {
      pendingJobs.delete(requestId);
      detachAndTerminateWorker();
      finish({
        ok: false,
        solverVerified: false,
        attemptsUsed: 0,
        durationMs: Math.max(0, performance.now() - startedAt),
        error: 'Stage verification timed out. Please retry.',
        executionMode: 'worker',
      });
    }, timeoutMs);

    try {
      const request: EndlessWorkerRequest = {
        requestId,
        mode,
        runId,
        stageIndex,
        options: {
          ...(options.maxAttempts !== undefined ? { maxAttempts: options.maxAttempts } : {}),
          ...(options.solverOptions !== undefined ? { solverOptions: options.solverOptions } : {}),
        },
      };
      worker.postMessage(request);
    } catch {
      handleWorkerError({
        message: 'Unable to dispatch stage verification to Web Worker.',
      });
    }
  });
}

/**
 * Generates and strictly solver-verifies an Endless Mode stage without blocking
 * the main UI thread.
 *
 * Order of execution:
 * 1. Instant bounded LRU cache hit on the main thread (when `useCache !== false`).
 * 2. Off-thread Web Worker execution (deterministic, zero main-thread blocking).
 * 3. Cooperative yielding async fallback if Workers are unavailable or fail to spawn.
 */
export async function generateEndlessStageAsync(
  mode: GameMode,
  runId: string,
  stageIndex: number,
  options: EndlessAsyncGenerationOptions = {},
): Promise<EndlessAsyncGenerationResult> {
  const startedAt = performance.now();
  if (options.signal?.aborted) {
    return makeCancelledResult(startedAt);
  }

  const normalizedStage = normalizeEndlessStageIndex(stageIndex);
  const seed = buildEndlessSeed(mode, runId, normalizedStage);
  const useCache = options.useCache !== false;

  if (useCache) {
    const cached = getCachedEndlessStage(seed);
    if (cached) {
      return {
        ok: true,
        stage: cached,
        solverVerified: true,
        attemptsUsed: cached.attemptUsed,
        durationMs: Math.max(0, performance.now() - startedAt),
        executionMode: 'cache',
      };
    }
  }

  let result: EndlessAsyncGenerationResult;

  if (options.forceFallback) {
    result = await generateWithCooperativeFallback(mode, runId, normalizedStage, options, startedAt);
  } else {
    const worker = ensureWorker(options.workerFactory);
    if (worker) {
      result = await runInWorker(worker, mode, runId, normalizedStage, options, startedAt);
    } else {
      result = await generateWithCooperativeFallback(mode, runId, normalizedStage, options, startedAt);
    }
  }

  if (result.cancelled) {
    return result;
  }

  if (options.signal?.aborted) {
    return {
      ...makeCancelledResult(startedAt),
      ...(result.executionMode ? { executionMode: result.executionMode } : {}),
      ...(result.fallbackYieldCount !== undefined
        ? { fallbackYieldCount: result.fallbackYieldCount }
        : {}),
      ...(result.fallbackMaxSliceMs !== undefined
        ? { fallbackMaxSliceMs: result.fallbackMaxSliceMs }
        : {}),
    };
  }

  if (useCache && result.ok && result.solverVerified && result.stage) {
    cacheEndlessStage(result.stage);
  }

  return result;
}
