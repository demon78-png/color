import { useCallback, useEffect, useRef } from 'react';

interface ActivePlayTimeTrackerOptions {
  /** True only when the player is actively on an unpaused, uncompleted playable board. */
  active: boolean;
  onFlushPlayTime: (deltaSeconds: number) => void;
}

/**
 * Tracks active gameplay seconds cleanly in memory and flushes whole-second deltas
 * only on pause, completion, tab hide, page unload, or screen unmount (never per second).
 */
export function useActivePlayTimeTracker({
  active,
  onFlushPlayTime,
}: ActivePlayTimeTrackerOptions): { flushNow: () => void } {
  const accumulatedMsRef = useRef(0);
  const lastTickMsRef = useRef<number | null>(null);
  const activeRef = useRef(active);
  const flushCallbackRef = useRef(onFlushPlayTime);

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
    }
    lastTickMsRef.current = now;
  }, []);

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

  return { flushNow };
}
