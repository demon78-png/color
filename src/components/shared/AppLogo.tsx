import React from 'react';

interface AppLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
}

export const AppLogo: React.FC<AppLogoProps> = ({ size = 'md', showTagline = false }) => {
  const iconDimensions =
    size === 'sm'
      ? 'w-9 h-9 sm:w-10 sm:h-10'
      : size === 'lg'
        ? 'w-14 h-14 sm:w-16 sm:h-16'
        : 'w-10 h-10 sm:w-12 sm:h-12';
  const titleSize =
    size === 'sm'
      ? 'text-base sm:text-lg'
      : size === 'lg'
        ? 'text-2xl sm:text-4xl'
        : 'text-base sm:text-2xl';

  return (
    <div className="flex items-center gap-2.5 sm:gap-3.5 select-none min-w-0">
      <div className={`${iconDimensions} shrink-0 relative`}>
        <svg
          viewBox="0 0 64 64"
          className="w-full h-full drop-shadow-[0_6px_16px_rgba(79,70,229,0.45)]"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="csg-frame" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#312e81" />
              <stop offset="100%" stopColor="#1e1b4b" />
            </linearGradient>
            <linearGradient id="csg-glass" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="rgba(255,255,255,0.34)" />
              <stop offset="45%" stopColor="rgba(255,255,255,0.08)" />
              <stop offset="100%" stopColor="rgba(255,255,255,0.22)" />
            </linearGradient>
            <radialGradient id="csg-orb" cx="35%" cy="30%" r="65%">
              <stop offset="0%" stopColor="#fde047" />
              <stop offset="55%" stopColor="#f97316" />
              <stop offset="100%" stopColor="#c2410c" />
            </radialGradient>
          </defs>

          <rect
            x="2"
            y="2"
            width="60"
            height="60"
            rx="18"
            fill="url(#csg-frame)"
            stroke="rgba(255,255,255,0.18)"
            strokeWidth="1.5"
          />

          {/* Left stylized bottle silhouette with 3 color layers */}
          <g transform="translate(13, 12)">
            <rect x="4" y="0" width="10" height="4" rx="2" fill="rgba(255,255,255,0.35)" />
            <path
              d="M4 5 H14 V10 L17 14 V35 A5 5 0 0 1 12 40 H6 A5 5 0 0 1 1 35 V14 L4 10 Z"
              fill="rgba(15,23,42,0.55)"
              stroke="url(#csg-glass)"
              strokeWidth="1.6"
            />
            <rect x="2.5" y="29" width="13" height="9.5" rx="3" fill="#06b6d4" />
            <rect x="2.5" y="21" width="13" height="8" fill="#a855f7" />
            <rect x="2.5" y="14" width="13" height="7" fill="#ec4899" />
            <rect x="4" y="14" width="2" height="22" rx="1" fill="rgba(255,255,255,0.35)" />
          </g>

          {/* Right stylized tube with glossy spheres */}
          <g transform="translate(35, 14)">
            <rect
              x="1"
              y="2"
              width="16"
              height="36"
              rx="8"
              fill="rgba(15,23,42,0.55)"
              stroke="url(#csg-glass)"
              strokeWidth="1.6"
            />
            <circle cx="9" cy="29" r="5.4" fill="#3b82f6" />
            <circle cx="7.2" cy="27.2" r="1.6" fill="rgba(255,255,255,0.65)" />
            <circle cx="9" cy="17" r="5.4" fill="url(#csg-orb)" />
            <circle cx="7.2" cy="15.2" r="1.6" fill="rgba(255,255,255,0.75)" />
          </g>
        </svg>
      </div>

      <div className="min-w-0">
        <div className={`font-display font-bold tracking-tight text-white leading-tight ${titleSize}`}>
          Color Sorting Game
        </div>
        {showTagline && (
          <p className="hidden sm:block text-xs sm:text-sm text-slate-300/80 mt-0.5 truncate">
            Water Sort &amp; Ball Sort Puzzle Collection
          </p>
        )}
      </div>
    </div>
  );
};
