import { useLayoutEffect, useRef } from 'react';
import { computeCountUpValue } from '../game/shared/victoryCelebrations';

interface UseAnimatedCountUpOptions {
  target: number;
  active: boolean;
  startDelayMs: number;
  durationMs: number;
  reducedMotion: boolean;
  format: (value: number) => string;
}

/**
 * Animates a numeric reward display directly via a DOM ref (zero per-frame React re-renders).
 * Always settles on the exact authoritative target, collapses immediately under reduced motion,
 * never mutates saved balances, and cleans up timers/rAF reliably on close or unmount.
 */
export function useAnimatedCountUp<T extends HTMLElement = HTMLSpanElement>({
  target,
  active,
  startDelayMs,
  durationMs,
  reducedMotion,
  format,
}: UseAnimatedCountUpOptions): React.RefObject<T | null> {
  const ref = useRef<T | null>(null);
  const formatRef = useRef(format);
  formatRef.current = format;

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;

    const safeTarget = Number.isFinite(target) && target > 0 ? Math.round(target) : 0;

    if (!active || reducedMotion || safeTarget <= 0 || durationMs <= 0) {
      el.textContent = formatRef.current(safeTarget);
      return;
    }

    let cancelled = false;
    let rafId = 0;
    let delayTimerId: number | null = null;
    let settleTimerId: number | null = null;

    // Show clean 0 start before delayed count-up begins
    el.textContent = formatRef.current(0);

    const finalize = () => {
      if (cancelled) return;
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      el.textContent = formatRef.current(safeTarget);
    };

    const startAnimation = () => {
      if (cancelled) return;
      const startTime = performance.now();

      const tick = (now: number) => {
        if (cancelled) return;
        const progress = Math.min(1, Math.max(0, (now - startTime) / durationMs));
        const currentValue = computeCountUpValue(safeTarget, progress);
        el.textContent = formatRef.current(currentValue);
        if (progress < 1) {
          rafId = window.requestAnimationFrame(tick);
        } else {
          finalize();
        }
      };

      rafId = window.requestAnimationFrame(tick);
    };

    settleTimerId = window.setTimeout(finalize, Math.max(0, startDelayMs) + durationMs + 50);

    if (startDelayMs > 0) {
      delayTimerId = window.setTimeout(startAnimation, startDelayMs);
    } else {
      startAnimation();
    }

    return () => {
      cancelled = true;
      if (delayTimerId !== null) {
        window.clearTimeout(delayTimerId);
      }
      if (settleTimerId !== null) {
        window.clearTimeout(settleTimerId);
      }
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
      // Guarantee exact authoritative final text if interrupted mid-count
      el.textContent = formatRef.current(safeTarget);
    };
  }, [target, active, startDelayMs, durationMs, reducedMotion]);

  return ref;
}
