import React, { useId } from 'react';
import { PUZZLE_PALETTE, type PuzzleColorId } from '../../types/game';

interface BallTubeSvgProps {
  balls: PuzzleColorId[];
  capacity?: number;
  tubeIndex: number;
  showColorSymbols?: boolean;
  compact?: boolean;
}

/**
 * Renders a transparent vertical glass tube containing glossy 3D-shaded spheres.
 * Balls are ordered bottom-to-top: index 0 sits at the base of the tube.
 */
export const BallTubeSvg: React.FC<BallTubeSvgProps> = ({
  balls,
  capacity = 4,
  tubeIndex,
  showColorSymbols = false,
  compact = false,
}) => {
  const uid = useId().replace(/:/g, '');
  const ballRadius = 15.2;
  const ballDiameter = ballRadius * 2;
  const bottomCenterY = 154;
  const stepY = ballDiameter + 2.2;

  const isEmpty = balls.length === 0;
  const tubeLabel = isEmpty
    ? `Tube ${tubeIndex + 1}, empty`
    : `Tube ${tubeIndex + 1} with ${balls.length} balls`;

  return (
    <div
      className={`flex flex-col items-center select-none ${
        compact ? 'w-14 sm:w-16' : 'w-[70px] sm:w-[82px]'
      }`}
      aria-label={tubeLabel}
    >
      <svg
        viewBox="0 0 88 190"
        className="w-full h-auto overflow-visible drop-shadow-[0_12px_20px_rgba(3,7,24,0.55)]"
        role="img"
        aria-label={tubeLabel}
      >
        <defs>
          <linearGradient id={`tube-wall-${uid}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="rgba(255,255,255,0.32)" />
            <stop offset="25%" stopColor="rgba(255,255,255,0.06)" />
            <stop offset="78%" stopColor="rgba(255,255,255,0.03)" />
            <stop offset="100%" stopColor="rgba(255,255,255,0.24)" />
          </linearGradient>
        </defs>

        {/* Ground shadow */}
        <ellipse cx="44" cy="182" rx="23" ry="4.5" fill="rgba(4, 6, 22, 0.55)" />

        {/* Tube interior recess */}
        <path
          d="M23 30 H65 V152 C65 166 56 174 44 174 C32 174 23 166 23 152 Z"
          fill="rgba(12, 18, 44, 0.52)"
        />

        {/* Glossy stacked balls */}
        {balls.slice(0, capacity).map((colorId, idx) => {
          const swatch = PUZZLE_PALETTE[colorId];
          const cy = bottomCenterY - idx * stepY;
          const ballGradId = `ball-grad-${uid}-${idx}`;

          return (
            <g key={`${colorId}-${idx}`}>
              <defs>
                <radialGradient id={ballGradId} cx="34%" cy="28%" r="68%">
                  <stop offset="0%" stopColor="#ffffff" stopOpacity="0.92" />
                  <stop offset="22%" stopColor={swatch.light} />
                  <stop offset="62%" stopColor={swatch.base} />
                  <stop offset="100%" stopColor={swatch.dark} />
                </radialGradient>
              </defs>

              <circle
                cx="44"
                cy={cy}
                r={ballRadius}
                fill={`url(#${ballGradId})`}
                stroke="rgba(255,255,255,0.22)"
                strokeWidth="0.8"
              />

              {/* Glossy top-left reflection highlight */}
              <ellipse
                cx="38.2"
                cy={cy - 6.2}
                rx="4.6"
                ry="2.8"
                transform={`rotate(-28 38.2 ${cy - 6.2})`}
                fill="rgba(255,255,255,0.68)"
              />

              {showColorSymbols && (
                <text
                  x="44"
                  y={cy + 4.2}
                  textAnchor="middle"
                  fontSize="11.5"
                  fontWeight="700"
                  fill="#ffffff"
                  stroke="rgba(8,12,30,0.65)"
                  strokeWidth="2.4"
                  paintOrder="stroke"
                >
                  {swatch.symbol}
                </text>
              )}
            </g>
          );
        })}

        {/* Glass wall overlay */}
        <path
          d="M23 30 H65 V152 C65 166 56 174 44 174 C32 174 23 166 23 152 Z"
          fill={`url(#tube-wall-${uid})`}
          stroke="rgba(255,255,255,0.44)"
          strokeWidth="2"
        />

        {/* Rolled top lip */}
        <rect
          x="18"
          y="23"
          width="52"
          height="8.5"
          rx="4.25"
          fill="rgba(226, 232, 240, 0.16)"
          stroke="rgba(255,255,255,0.52)"
          strokeWidth="1.8"
        />

        {/* Glass reflection streak */}
        <path
          d="M28 40 V148 C28 156 32 162 37 165"
          fill="none"
          stroke="rgba(255,255,255,0.34)"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
};
