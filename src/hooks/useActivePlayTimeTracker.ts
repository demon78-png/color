import { useCallback, useEffect, useRef } from 'react';

interface ActivePlayTimeTrackerOptions {
  /** True only when the player is actively on an unpaused, uncompleted playable board. */
  active: boolean;
  onFlushPlayTime: (deltaSeconds: number) => void;
  /** Optional starting elapsed ms for the current level run (e.g. resumed active run). */
  initialRunElapsedMs?: number;
  /** When this key changes (level switch or restart), the per-run timer resets to initialRunElapsedMs. */
  runResetKey?: string | number;
}

/**
 * Tracks active gameplay seconds cleanly in memory and flushes whole-second deltas
 * only on pause, completion, tab hide, page unload, or screen unmount (never per second).
 *
 * Also maintains a separate per-run active elapsed millisecond counter (excluding
 * paused, modal, tutorial, completed, and hidden-tab time) for Personal Best Records.
 */
export function useActivePlayTimeTracker({
  active,
  onFlushPlayTime,
  initialRunElapsedMs = 0,
  runResetKey,
}: ActivePlayTimeTrackerOptions): {
  flushNow: () => void;
  getRunElapsedMs: () => number;
  resetRunTimer: (elapsedMs?: number) => void;
} {
  const safeInitialMs =
    typeof initialRunElapsedMs === 'number' && Number.isFinite(initialRunElapsedMs)
      ? Math.max(0, Math.floor(initialRunElapsedMs))
      : 0;

  const accumulatedMsRef = useRef(0);
  const runElapsedMsRef = useRef(safeInitialMs);
  const lastTickMsRef = useRef<number | null>(null);
  const activeRef = useRef(active);
  const flushCallbackRef = useRef(onFlushPlayTime);
  const prevResetKeyRef = useRef<string | number | undefined>(runResetKey);

  activeRef.current = active;
  flushCallbackRef.current = onFlushPlayTime;

  const sampleElapsed = useCallback(() => {
    if (lastTickMsRef.current === null) return;
    const now = Date.now();
    const rawDelta = Math.max(0, now - lastTickMsRef.current);
    // Clamp sudden sleep/wake jumps so suspended tabs cannot inflate play time
    const boundedDelta = Math.min(rawDelta, 5000);
    if (
      activeRef.current &&
      (typeof document === 'undefined' || document.visibilityState === 'visible')
    ) {
      accumulatedMsRef.current += boundedDelta;
      runElapsedMsRef.current += boundedDelta;
    }
    lastTickMsRef.current = now;
  }, []);

  const getRunElapsedMs = useCallback(() => {
    sampleElapsed();
    return runElapsedMsRef.current;
  }, [sampleElapsed]);

  const resetRunTimer = useCallback((elapsedMs: number = 0) => {
    const safeMs =
      typeof elapsedMs === 'number' && Number.isFinite(elapsedMs)
        ? Math.max(0, Math.floor(elapsedMs))
        : 0;
    runElapsedMsRef.current = safeMs;
    if (activeRef.current) {
      lastTickMsRef.current = Date.now();
    } else {
      lastTickMsRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (runResetKey !== undefined && runResetKey !== prevResetKeyRef.current) {
      prevResetKeyRef.current = runResetKey;
      resetRunTimer(safeInitialMs);
    }
  }, [resetRunTimer, runResetKey, safeInitialMs]);

  const flushNow = useCallback(() => {
    sampleElapsed();
    const wholeSeconds = Math.floor(accumulatedMsRef.current / 1000);
    if (wholeSeconds > 0) {
      accumulatedMsRef.current -= wholeSeconds * 1000;
      flushCallbackRef.current(wholeSeconds);
    }
  }, [sampleElapsed]);

  useEffect(() => {
    if (!active) {
      flushNow();
      lastTickMsRef.current = null;
      return;
    }

    lastTickMsRef.current = Date.now();
    const intervalId = window.setInterval(() => {
      sampleElapsed();
    }, 1000);

    return () => {
      window.clearInterval(intervalId);
      flushNow();
      lastTickMsRef.current = null;
    };
  }, [active, flushNow, sampleElapsed]);

  useEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;

    const handleVisibilityChange = () => {
      if (document.visibilityState !== 'visible') {
        flushNow();
        lastTickMsRef.current = null;
      } else if (activeRef.current) {
        lastTickMsRef.current = Date.now();
      }
    };

    const handlePageHide = () => {
      flushNow();
      lastTickMsRef.current = null;
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('beforeunload', handlePageHide);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('beforeunload', handlePageHide);
    };
  }, [flushNow]);

  return { flushNow, getRunElapsedMs, resetRunTimer };
}
