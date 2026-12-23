import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import type { VictoryCelebrationPlan } from '../../game/shared/victoryCelebrations';

interface VictoryCelebrationOverlayProps {
  plan: VictoryCelebrationPlan;
}

interface OverlayBounds {
  width: number;
  height: number;
}

const WASH_GRADIENT_BY_TIER: Record<VictoryCelebrationPlan['tier'], string> = {
  perfect:
    'radial-gradient(ellipse 72% 78% at 50% 0%, rgba(251, 191, 36, 0.24) 0%, rgba(251, 191, 36, 0.08) 48%, transparent 78%)',
  achievement:
    'radial-gradient(ellipse 72% 78% at 50% 0%, rgba(192, 132, 252, 0.24) 0%, rgba(129, 140, 248, 0.09) 48%, transparent 78%)',
  record:
    'radial-gradient(ellipse 72% 78% at 50% 0%, rgba(52, 211, 153, 0.22) 0%, rgba(16, 185, 129, 0.08) 48%, transparent 78%)',
  standard:
    'radial-gradient(ellipse 72% 78% at 50% 0%, rgba(56, 189, 248, 0.16) 0%, rgba(129, 140, 248, 0.06) 48%, transparent 78%)',
};

/**
 * Lightweight, compositor-only ambient celebration burst displayed inside the
 * victory modal. Particle drift and fall distances adapt directly to the modal's
 * measured width and height, completed bursts unmount cleanly to release GPU
 * layers, and reduced motion falls back to a dignified static luminous crest.
 */
export const VictoryCelebrationOverlay: React.FC<VictoryCelebrationOverlayProps> = ({
  plan,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [bounds, setBounds] = useState<OverlayBounds>({ width: 420, height: 380 });
  const [burstDone, setBurstDone] = useState(false);

  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateBounds = () => {
      const nextWidth = Math.max(160, Math.round(el.clientWidth));
      const nextHeight = Math.max(180, Math.round(el.clientHeight));
      setBounds((prev) =>
        prev.width === nextWidth && prev.height === nextHeight
          ? prev
          : { width: nextWidth, height: nextHeight },
      );
    };

    updateBounds();

    if (typeof ResizeObserver === 'undefined') {
      return;
    }

    const observer = new ResizeObserver(updateBounds);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    setBurstDone(false);
    if (!plan.enableAnimations || plan.particles.length === 0 || plan.maxParticleEndMs <= 0) {
      return;
    }

    const cleanupMs = plan.maxParticleEndMs + 100;
    const timerId = window.setTimeout(() => {
      setBurstDone(true);
    }, cleanupMs);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [plan]);

  const showBurst = plan.enableAnimations && plan.particles.length > 0 && !burstDone;

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      data-testid="victory-celebration-overlay"
      data-celebration-tier={plan.tier}
      data-reduced-motion={plan.enableAnimations ? 'false' : 'true'}
      data-burst-active={showBurst ? 'true' : 'false'}
      className="pointer-events-none absolute inset-0 z-0 isolate overflow-hidden rounded-3xl"
    >
      {/* Pure CSS radial wash tinted by celebration tier (replaces expensive blur-3xl filter) */}
      <div
        className="absolute inset-x-0 top-0 h-[56%]"
        style={{ background: WASH_GRADIENT_BY_TIER[plan.tier] }}
      />

      {/* Reduced-motion dignified static sparkles instead of moving particles */}
      {!plan.enableAnimations && plan.hasPremiumCelebration && (
        <div
          data-testid="victory-static-celebration-crest"
          className="absolute inset-x-4 top-3 flex items-center justify-between opacity-65"
        >
          <Sparkles
            className={`w-4 h-4 ${
              plan.tier === 'perfect'
                ? 'text-amber-300'
                : plan.tier === 'achievement'
                  ? 'text-fuchsia-300'
                  : 'text-emerald-300'
            }`}
          />
          <Sparkles
            className={`w-4 h-4 ${
              plan.tier === 'perfect'
                ? 'text-amber-300'
                : plan.tier === 'achievement'
                  ? 'text-fuchsia-300'
                  : 'text-emerald-300'
            }`}
          />
        </div>
      )}

      {/* Container-relative GPU-only confetti burst (single clean pass, auto-unmounts when settled) */}
      {showBurst &&
        plan.particles.map((p) => {
          const driftPx = Math.round((bounds.width * p.driftPercent) / 100);
          const fallDistPx = Math.round(bounds.height * p.fallRatio + 10);
          const style: React.CSSProperties & Record<string, string | number> = {
            left: `${p.leftPercent}%`,
            top: '-8px',
            backgroundColor: p.color,
            width:
              p.shape === 'ribbon'
                ? `${Math.max(4, Math.round(p.sizePx * 0.55))}px`
                : `${p.sizePx}px`,
            height: `${p.shape === 'diamond' ? Math.round(p.sizePx * 1.25) : p.sizePx}px`,
            ...(p.shape === 'diamond'
              ? {
                  width: `${Math.round(p.sizePx * 1.25)}px`,
                  clipPath: 'polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)',
                }
              : {}),
            animationDelay: `${p.delayMs}ms`,
            animationDuration: `${p.durationMs}ms`,
            '--vc-drift': `${driftPx}px`,
            '--vc-fall-dist': `${fallDistPx}px`,
            '--vc-rot': `${p.rotationDeg}deg`,
          };
          return (
            <span
              key={p.id}
              data-testid="victory-confetti-particle"
              className={`victory-confetti-particle absolute ${
                p.shape === 'dot' ? 'rounded-full' : 'rounded-[2px]'
              }`}
              style={style}
            />
          );
        })}
    </div>
  );
};
