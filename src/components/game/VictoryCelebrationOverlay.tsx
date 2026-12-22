import React from 'react';
import { Sparkles } from 'lucide-react';
import type { VictoryCelebrationPlan } from '../../game/shared/victoryCelebrations';

interface VictoryCelebrationOverlayProps {
  plan: VictoryCelebrationPlan;
}

/**
 * Lightweight, compositor-only ambient celebration burst displayed inside the
 * victory modal. Falls back to a dignified static luminous crest when reduced
 * motion is requested (in-app setting or OS preference).
 */
export const VictoryCelebrationOverlay: React.FC<VictoryCelebrationOverlayProps> = ({
  plan,
}) => {
  const showBurst = plan.enableAnimations && plan.particles.length > 0;

  return (
    <div
      aria-hidden="true"
      data-testid="victory-celebration-overlay"
      data-celebration-tier={plan.tier}
      data-reduced-motion={plan.enableAnimations ? 'false' : 'true'}
      className="pointer-events-none absolute inset-0 z-0 isolate overflow-hidden rounded-3xl"
    >
      {/* Subtle atmospheric top wash tinted by celebration tier */}
      <div
        className={`absolute -top-12 left-1/2 -translate-x-1/2 w-[320px] h-[180px] rounded-full blur-3xl ${
          plan.tier === 'perfect'
            ? 'bg-amber-400/22'
            : plan.tier === 'achievement'
              ? 'bg-fuchsia-400/20'
              : plan.tier === 'record'
                ? 'bg-emerald-400/20'
                : 'bg-sky-400/14'
        }`}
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

      {/* GPU-only confetti burst (one clean celebratory pass, never loops) */}
      {showBurst &&
        plan.particles.map((p) => {
          const style: React.CSSProperties & Record<string, string | number> = {
            left: `${p.leftPercent}%`,
            top: '-10px',
            backgroundColor: p.color,
            width: p.shape === 'ribbon' ? `${Math.max(4, Math.round(p.sizePx * 0.55))}px` : `${p.sizePx}px`,
            height: `${p.sizePx}px`,
            animationDelay: `${p.delayMs}ms`,
            animationDuration: `${p.durationMs}ms`,
            '--vc-drift': `${p.driftPx}px`,
            '--vc-rot': `${p.rotationDeg}deg`,
          };
          return (
            <span
              key={p.id}
              className={`victory-confetti-particle absolute ${
                p.shape === 'dot'
                  ? 'rounded-full'
                  : p.shape === 'diamond'
                    ? 'rounded-[2px] rotate-45'
                    : 'rounded-[2px]'
              }`}
              style={style}
            />
          );
        })}
    </div>
  );
};
