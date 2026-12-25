import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import {
  disposeEndlessWorker,
  generateEndlessStageAsync,
  type EndlessWorkerLike,
} from './endlessAsyncGenerator';
import { verifyEndlessSolvabilityCooperative } from './endlessCooperativeSolver';
import {
  clearEndlessStageCache,
  generateEndlessStage,
  getEndlessStageCacheSize,
} from './endlessService';
import type {
  EndlessWorkerRequest,
  EndlessWorkerResponse,
} from './endlessWorker';

function createDeterministicFakeWorker(): {
  worker: EndlessWorkerLike;
  posted: EndlessWorkerRequest[];
  getTerminatedCount: () => number;
} {
  const posted: EndlessWorkerRequest[] = [];
  let terminatedCount = 0;

  const worker: EndlessWorkerLike = {
    onmessage: null,
    onerror: null,
    postMessage(request: EndlessWorkerRequest) {
      posted.push(request);
      setTimeout(() => {
        if (terminatedCount > 0) return;
        const result = generateEndlessStage(
          request.mode,
          request.runId,
          request.stageIndex,
          { ...request.options, useCache: false },
        );
        const message: EndlessWorkerResponse = {
          requestId: request.requestId,
          result,
        };
        worker.onmessage?.({ data: message } as MessageEvent<EndlessWorkerResponse>);
      }, 5);
    },
    terminate() {
      terminatedCount += 1;
    },
  };

  return {
    worker,
    posted,
    getTerminatedCount: () => terminatedCount,
  };
}

describe('endlessAsyncGenerator (Phase 3.1 & 3.2)', () => {
  beforeEach(() => {
    disposeEndlessWorker();
    clearEndlessStageCache();
  });

  afterEach(() => {
    disposeEndlessWorker();
    clearEndlessStageCache();
  });

  it('produces identical deterministic boards via worker path and synchronous generator', async () => {
    const syncWaterApex = generateEndlessStage('water', 'perf01', 36, { useCache: false });
    const syncBallApex = generateEndlessStage('ball', 'bench18', 34, { useCache: false });
    assert.equal(syncWaterApex.ok, true);
    assert.equal(syncBallApex.ok, true);
    assert.equal(syncBallApex.solverVerified, true);

    const fake = createDeterministicFakeWorker();
    const asyncWater = await generateEndlessStageAsync('water', 'perf01', 36, {
      useCache: false,
      workerFactory: () => fake.worker,
    });
    const asyncBallApex = await generateEndlessStageAsync('ball', 'bench18', 34, {
      useCache: false,
      workerFactory: () => fake.worker,
    });

    assert.equal(asyncWater.ok, true);
    assert.equal(asyncWater.executionMode, 'worker');
    assert.equal(asyncWater.solverVerified, true);
    assert.deepEqual(asyncWater.stage?.containers, syncWaterApex.stage?.containers);
    assert.equal(asyncWater.stage?.parMoves, syncWaterApex.stage?.parMoves);
    assert.deepEqual(
      asyncWater.stage?.solvability.solutionMoves,
      syncWaterApex.stage?.solvability.solutionMoves,
    );

    assert.equal(asyncBallApex.ok, true);
    assert.equal(asyncBallApex.executionMode, 'worker');
    assert.equal(asyncBallApex.solverVerified, true);
    assert.equal(asyncBallApex.stage?.seed, 'ENDLESS-BALL-bench18-S34');
    assert.deepEqual(asyncBallApex.stage?.containers, syncBallApex.stage?.containers);
    assert.equal(asyncBallApex.stage?.parMoves, syncBallApex.stage?.parMoves);
    assert.deepEqual(
      asyncBallApex.stage?.solvability.solutionMoves,
      syncBallApex.stage?.solvability.solutionMoves,
    );
    assert.equal(fake.posted.length, 2);
  });

  it('serves subsequent requests from the main-thread LRU cache without worker dispatch', async () => {
    const fake = createDeterministicFakeWorker();
    const first = await generateEndlessStageAsync('ball', 'cache-run', 8, {
      workerFactory: () => fake.worker,
    });
    assert.equal(first.ok, true);
    assert.equal(first.executionMode, 'worker');
    assert.equal(fake.posted.length, 1);
    assert.equal(getEndlessStageCacheSize(), 1);

    const second = await generateEndlessStageAsync('ball', 'cache-run', 8, {
      workerFactory: () => fake.worker,
    });
    assert.equal(second.ok, true);
    assert.equal(second.executionMode, 'cache');
    assert.equal(second.stage?.fromCache, true);
    assert.equal(fake.posted.length, 1);
    assert.deepEqual(second.stage?.containers, first.stage?.containers);
  });

  it('falls back to cooperative yielding solver when Worker is unavailable and matches sync output identically', async () => {
    const syncRef = generateEndlessStage('ball', 'bench18', 34, { useCache: false });
    assert.equal(syncRef.ok, true);
    assert.equal(syncRef.stage?.seed, 'ENDLESS-BALL-bench18-S34');

    const prevWorker = globalThis.Worker;
    // Simulate environment with no Web Worker API
    Object.defineProperty(globalThis, 'Worker', {
      value: undefined,
      configurable: true,
      writable: true,
    });

    try {
      const fallback = await generateEndlessStageAsync('ball', 'bench18', 34, {
        useCache: false,
        fallbackTimeSliceMs: 8,
      });

      assert.equal(fallback.ok, true);
      assert.equal(fallback.executionMode, 'fallback');
      assert.equal(fallback.solverVerified, true);
      assert.ok(
        (fallback.fallbackYieldCount ?? 0) > 1,
        `expected multiple cooperative yields inside solver, got ${fallback.fallbackYieldCount}`,
      );
      assert.ok(
        (fallback.fallbackMaxSliceMs ?? Infinity) < 60,
        `expected max slice < 60ms, got ${fallback.fallbackMaxSliceMs}ms`,
      );
      assert.equal(fallback.stage?.seed, syncRef.stage?.seed);
      assert.deepEqual(fallback.stage?.containers, syncRef.stage?.containers);
      assert.equal(fallback.stage?.parMoves, syncRef.stage?.parMoves);
      assert.equal(
        fallback.stage?.solvability.visitedStates,
        syncRef.stage?.solvability.visitedStates,
      );
      assert.deepEqual(
        fallback.stage?.solvability.solutionMoves,
        syncRef.stage?.solvability.solutionMoves,
      );
    } finally {
      Object.defineProperty(globalThis, 'Worker', {
        value: prevWorker,
        configurable: true,
        writable: true,
      });
    }
  });

  it('verifies Water Sort Apex identically via cooperative fallback', async () => {
    const syncRef = generateEndlessStage('water', 'perf01', 36, { useCache: false });
    assert.equal(syncRef.ok, true);

    const fallback = await generateEndlessStageAsync('water', 'perf01', 36, {
      forceFallback: true,
      useCache: false,
      fallbackTimeSliceMs: 8,
    });

    assert.equal(fallback.ok, true);
    assert.equal(fallback.executionMode, 'fallback');
    assert.equal(fallback.solverVerified, true);
    assert.ok((fallback.fallbackYieldCount ?? 0) > 0);
    assert.equal(fallback.stage?.seed, syncRef.stage?.seed);
    assert.deepEqual(fallback.stage?.containers, syncRef.stage?.containers);
    assert.deepEqual(
      fallback.stage?.solvability.solutionMoves,
      syncRef.stage?.solvability.solutionMoves,
    );
  });

  it('aborts in-progress cooperative fallback mid-search without polluting LRU cache', async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15);

    try {
      const result = await generateEndlessStageAsync('ball', 'bench18', 34, {
        forceFallback: true,
        useCache: false,
        fallbackTimeSliceMs: 6,
        signal: controller.signal,
      });

      assert.equal(result.ok, false);
      assert.equal(result.solverVerified, false);
      assert.equal(result.cancelled, true);
      assert.equal(result.executionMode, 'fallback');
      assert.equal(getEndlessStageCacheSize(), 0);
    } finally {
      clearTimeout(timer);
    }
  });

  it('aborts in-flight worker work cleanly without polluting LRU cache', async () => {
    const fake = createDeterministicFakeWorker();
    const controller = new AbortController();

    const pending = generateEndlessStageAsync('ball', 'abort-run', 34, {
      signal: controller.signal,
      workerFactory: () => fake.worker,
    });
    controller.abort();

    const result = await pending;
    assert.equal(result.ok, false);
    assert.equal(result.solverVerified, false);
    assert.equal(result.cancelled, true);
    assert.equal(getEndlessStageCacheSize(), 0);
    assert.equal(fake.getTerminatedCount(), 1);
  });

  it('recovers cleanly with a fresh worker after a worker crash', async () => {
    let callCount = 0;
    const healthy = createDeterministicFakeWorker();
    const factory = (): EndlessWorkerLike => {
      callCount += 1;
      if (callCount === 1) {
        const crashing: EndlessWorkerLike = {
          onmessage: null,
          onerror: null,
          postMessage() {
            setTimeout(() => {
              crashing.onerror?.({ message: 'Simulated worker failure' } as ErrorEvent);
            }, 5);
          },
          terminate() {},
        };
        return crashing;
      }
      return healthy.worker;
    };

    const failed = await generateEndlessStageAsync('ball', 'crash-run', 34, {
      workerFactory: factory,
    });
    assert.equal(failed.ok, false);
    assert.equal(failed.solverVerified, false);
    assert.equal(failed.stage, undefined);
    assert.match(failed.error ?? '', /worker failure/i);
    assert.equal(getEndlessStageCacheSize(), 0);

    const recovered = await generateEndlessStageAsync('ball', 'recover-run', 6, {
      workerFactory: factory,
    });
    assert.equal(recovered.ok, true);
    assert.equal(recovered.solverVerified, true);
    assert.equal(recovered.executionMode, 'worker');
    assert.equal(callCount, 2);
  });

  it('terminates hung worker on timeout and recovers on next request', async () => {
    let callCount = 0;
    let hungTerminated = false;
    const healthy = createDeterministicFakeWorker();
    const factory = (): EndlessWorkerLike => {
      callCount += 1;
      if (callCount === 1) {
        return {
          onmessage: null,
          onerror: null,
          postMessage() {},
          terminate() {
            hungTerminated = true;
          },
        };
      }
      return healthy.worker;
    };

    const timedOut = await generateEndlessStageAsync('ball', 'hung-run', 34, {
      timeoutMs: 120,
      workerFactory: factory,
    });

    assert.equal(timedOut.ok, false);
    assert.equal(timedOut.solverVerified, false);
    assert.equal(hungTerminated, true);
    assert.match(timedOut.error ?? '', /timed out/i);

    const recovered = await generateEndlessStageAsync('water', 'after-timeout', 4, {
      workerFactory: factory,
    });
    assert.equal(recovered.ok, true);
    assert.equal(recovered.solverVerified, true);
    assert.equal(callCount, 2);
  });

  it('enforces wall-time timeout safely inside cooperative fallback without returning unverified board', async () => {
    const result = await generateEndlessStageAsync('ball', 'bench18', 34, {
      forceFallback: true,
      useCache: false,
      timeoutMs: 100,
      solverOptions: {
        maxVisitedStates: 20000,
        maxDepth: 84,
        maxTimeMs: 2000,
        depthWeight: 0.35,
      },
    });
    assert.equal(result.ok, false);
    assert.equal(result.solverVerified, false);
    assert.equal(result.stage, undefined);
    assert.match(result.error ?? '', /timed out/i);
  });

  it('cooperative solver never reports an unsolvable board as solvable', async () => {
    // 3 colors each with 3 balls instead of 4 across 3 tubes — impossible to form full monochrome tubes of capacity 4
    const impossible = await verifyEndlessSolvabilityCooperative(
      'ball',
      [
        ['crimson', 'azure', 'amber'],
        ['azure', 'amber', 'crimson'],
        ['amber', 'crimson', 'azure'],
        [],
      ],
      4,
      { maxVisitedStates: 5000, maxDepth: 20, maxTimeMs: 500, timeSliceMs: 8 },
    );
    assert.equal(impossible.report.status, 'unsolvable');
    assert.equal(impossible.report.solutionLength, null);
    assert.equal(impossible.cancelled, false);
  });

  it('rejects zero-attempt budget cleanly in fallback mode', async () => {
    const result = await generateEndlessStageAsync('water', 'zero-run', 1, {
      forceFallback: true,
      maxAttempts: 0,
    });
    assert.equal(result.ok, false);
    assert.equal(result.solverVerified, false);
    assert.equal(result.attemptsUsed, 0);
  });
});
