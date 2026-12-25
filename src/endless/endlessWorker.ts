import type { EndlessGenerationResult } from '../types/endless';
import type { GameMode } from '../types/game';
import {
  generateEndlessStage,
  type EndlessGenerationOptions,
} from './endlessService';

export interface EndlessWorkerRequest {
  requestId: number;
  mode: GameMode;
  runId: string;
  stageIndex: number;
  options?: Omit<EndlessGenerationOptions, 'useCache'>;
}

export interface EndlessWorkerResponse {
  requestId: number;
  result: EndlessGenerationResult;
}

interface WorkerScopeLike {
  onmessage: ((event: MessageEvent<EndlessWorkerRequest>) => void) | null;
  postMessage: (message: EndlessWorkerResponse) => void;
}

const workerScope = globalThis as unknown as WorkerScopeLike;

/**
 * Dedicated module Web Worker for deterministic Endless Mode puzzle generation
 * and strict solver verification off the main UI thread.
 *
 * Cache ownership remains on the main thread (`useCache: false` here) so the
 * bounded LRU cache has a single source of truth.
 */
workerScope.onmessage = (event: MessageEvent<EndlessWorkerRequest>) => {
  const payload = event.data;
  if (!payload || typeof payload.requestId !== 'number') {
    return;
  }

  const startedAt = performance.now();
  try {
    const result = generateEndlessStage(
      payload.mode,
      payload.runId,
      payload.stageIndex,
      {
        ...payload.options,
        useCache: false,
      },
    );
    workerScope.postMessage({
      requestId: payload.requestId,
      result,
    });
  } catch (error) {
    const message =
      error instanceof Error && error.message.trim().length > 0
        ? error.message
        : 'Unexpected error while verifying Endless stage.';
    workerScope.postMessage({
      requestId: payload.requestId,
      result: {
        ok: false,
        solverVerified: false,
        attemptsUsed: 0,
        durationMs: Math.max(0, performance.now() - startedAt),
        error: message,
      },
    });
  }
};
