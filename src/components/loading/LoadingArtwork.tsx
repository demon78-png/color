import React from 'react';
import type { LoadingAccent } from '../../loading/loadingCoordinator';

interface LoadingArtworkProps {
  accent?: LoadingAccent;
  size?: 'compact' | 'hero';
  animate?: boolean;
}

/**
 * Branded hybrid SVG artwork featuring a glossy Water Sort bottle and a
 * Ball Sort glass tube with optional compositor-only liquid/sphere motion.
 */
export const LoadingArtwork: React.FC<LoadingArtworkProps> = ({
  accent = 'indigo',
  size = 'hero',
  animate = true,
}) => {
  const showBottle = accent !== 'violet';
  const showTube = accent !== 'cyan';
  const dims =
    size === 'compact'
      ? 'h-16 w-auto'
      : 'h-24 sm:h-28 w-auto';

  const glowGradient =
    accent === 'cyan'
      ? 'radial-gradient(closest-side, rgba(14, 165, 233, 0.28), transparent 76%)'
      : accent === 'violet'
        ? 'radial-gradient(closest-side, rgba(168, 85, 247, 0.30), transparent 76%)'
        : accent === 'amber'
          ? 'radial-gradient(closest-side, rgba(251, 191, 36, 0.24), transparent 76%)'
          : accent === 'emerald'
            ? 'radial-gradient(closest-side, rgba(52, 211, 153, 0.24), transparent 76%)'
            : 'radial-gradient(closest-side, rgba(99, 102, 241, 0.28), transparent 76%)';

  return (
    <div className="relative flex items-center justify-center select-none" aria-hidden="true">
      <div
        className="absolute -inset-6 rounded-full pointer-events-none"
        style={{ background: glowGradient }}
      />
      <div className={`relative flex items-end gap-3.5 sm:gap-5 ${dims}`}>
        {showBottle && (
          <svg
            viewBox="0 0 64 96"
            className="h-full w-auto drop-shadow-[0_10px_24px_rgba(6,182,212,0.28)]"
          >
            <defs>
              <linearGradient id="load-bottle-glass" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="rgba(255,255,255,0.44)" />
                <stop offset="38%" stopColor="rgba(255,255,255,0.08)" />
                <stop offset="100%" stopColor="rgba(255,255,255,0.26)" />
              </linearGradient>
              <clipPath id="load-bottle-clip">
                <path d="M21 19 H43 V28 L49 38 V82 A9 9 0 0 1 40 91 H24 A9 9 0 0 1 15 82 V38 L21 28 Z" />
              </clipPath>
            </defs>

            {/* Bottle rim */}
            <rect
              x="18"
              y="7"
              width="28"
              height="7"
              rx="3.5"
              fill="rgba(226,232,240,0.26)"
              stroke="rgba(255,255,255,0.4)"
              strokeWidth="1.2"
            />
            {/* Glass body */}
            <path
              d="M21 14 H43 V28 L49 38 V82 A9 9 0 0 1 40 91 H24 A9 9 0 0 1 15 82 V38 L21 28 Z"
              fill="rgba(15,23,42,0.62)"
              stroke="url(#load-bottle-glass)"
              strokeWidth="2.2"
            />

            {/* Liquid layers */}
            <g clipPath="url(#load-bottle-clip)">
              <rect x="12" y="72" width="40" height="22" fill="#06b6d4" />
              <rect x="12" y="56" width="40" height="16" fill="#3b82f6" />
              <g className={animate ? 'animate-loading-liquid' : undefined}>
                <path
                  d="M8 42 Q20 37 32 42 T56 42 V57 H8 Z"
                  fill="#a855f7"
                />
                <path
                  d="M8 42 Q20 37 32 42 T56 42"
                  fill="none"
                  stroke="rgba(255,255,255,0.42)"
                  strokeWidth="1.6"
                />
              </g>
            </g>

            {/* Specular highlight */}
            <rect x="20" y="39" width="4" height="39" rx="2" fill="rgba(255,255,255,0.28)" />
          </svg>
        )}

        {showTube && (
          <svg
            viewBox="0 0 60 96"
            className="h-full w-auto drop-shadow-[0_10px_24px_rgba(168,85,247,0.28)]"
          >
            <defs>
              <linearGradient id="load-tube-glass" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="rgba(255,255,255,0.44)" />
                <stop offset="42%" stopColor="rgba(255,255,255,0.08)" />
                <stop offset="100%" stopColor="rgba(255,255,255,0.24)" />
              </linearGradient>
              <radialGradient id="load-orb-amber" cx="35%" cy="30%" r="65%">
                <stop offset="0%" stopColor="#fef08a" />
                <stop offset="52%" stopColor="#f59e0b" />
                <stop offset="100%" stopColor="#b45309" />
              </radialGradient>
              <radialGradient id="load-orb-pink" cx="35%" cy="30%" r="65%">
                <stop offset="0%" stopColor="#fbcfe8" />
                <stop offset="52%" stopColor="#ec4899" />
                <stop offset="100%" stopColor="#9d174d" />
              </radialGradient>
              <radialGradient id="load-orb-cyan" cx="35%" cy="30%" r="65%">
                <stop offset="0%" stopColor="#a5f3fc" />
                <stop offset="52%" stopColor="#06b6d4" />
                <stop offset="100%" stopColor="#0e7490" />
              </radialGradient>
            </defs>

            {/* Tube rim */}
            <rect
              x="12"
              y="10"
              width="36"
              height="6"
              rx="3"
              fill="rgba(226,232,240,0.24)"
              stroke="rgba(255,255,255,0.38)"
              strokeWidth="1.2"
            />
            {/* Tube body */}
            <path
              d="M15 16 H45 V74 A15 15 0 0 1 15 74 Z"
              fill="rgba(15,23,42,0.62)"
              stroke="url(#load-tube-glass)"
              strokeWidth="2.2"
            />

            {/* Bottom sphere */}
            <circle cx="30" cy="73" r="10.5" fill="url(#load-orb-cyan)" />
            <circle cx="26.5" cy="69.5" r="3" fill="rgba(255,255,255,0.62)" />

            {/* Middle sphere */}
            <g className={animate ? 'animate-loading-orb-alt' : undefined}>
              <circle cx="30" cy="51" r="10.5" fill="url(#load-orb-pink)" />
              <circle cx="26.5" cy="47.5" r="3" fill="rgba(255,255,255,0.64)" />
            </g>

            {/* Top hovering sphere */}
            <g className={animate ? 'animate-loading-orb' : undefined}>
              <circle cx="30" cy="27" r="10.5" fill="url(#load-orb-amber)" />
              <circle cx="26.5" cy="23.5" r="3" fill="rgba(255,255,255,0.7)" />
            </g>

            {/* Specular highlight */}
            <rect x="19" y="21" width="3.5" height="47" rx="1.75" fill="rgba(255,255,255,0.22)" />
          </svg>
        )}
      </div>
    </div>
  );
};
