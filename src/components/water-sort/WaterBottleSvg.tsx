import React, { useId } from 'react';
import { PUZZLE_PALETTE, type PuzzleColorId } from '../../types/game';

interface WaterBottleSvgProps {
  layers: PuzzleColorId[];
  capacity?: number;
  bottleIndex: number;
  showColorSymbols?: boolean;
  compact?: boolean;
}

/**
 * Renders a transparent glass bottle with layered glossy liquid segments.
 * Layers are ordered bottom-to-top: index 0 sits at the base of the bottle.
 */
export const WaterBottleSvg: React.FC<WaterBottleSvgProps> = ({
  layers,
  capacity = 4,
  bottleIndex,
  showColorSymbols = false,
  compact = false,
}) => {
  const uid = useId().replace(/:/g, '');
  const innerBottom = 166;
  const innerTop = 50;
  const layerHeight = (innerBottom - innerTop) / capacity;

  const isEmpty = layers.length === 0;
  const bottleLabel = isEmpty
    ? `Bottle ${bottleIndex + 1}, empty`
    : `Bottle ${bottleIndex + 1} with ${layers.length} liquid layers`;

  return (
    <div
      className={`flex flex-col items-center select-none ${
        compact ? 'w-14 sm:w-16' : 'w-[74px] sm:w-[88px]'
      }`}
      aria-label={bottleLabel}
    >
      <svg
        viewBox="0 0 96 190"
        className="w-full h-auto overflow-visible drop-shadow-[0_12px_20px_rgba(3,7,24,0.55)]"
        role="img"
        aria-label={bottleLabel}
      >
        <defs>
          <clipPath id={`bottle-clip-${uid}`}>
            <path d="M31 32 H65 V44 C65 49 76 54 76 66 V154 C76 168 65 174 48 174 C31 174 20 168 20 154 V66 C20 54 31 49 31 44 Z" />
          </clipPath>
          <linearGradient id={`glass-wall-${uid}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="rgba(255,255,255,0.34)" />
            <stop offset="22%" stopColor="rgba(255,255,255,0.08)" />
            <stop offset="78%" stopColor="rgba(255,255,255,0.04)" />
            <stop offset="100%" stopColor="rgba(255,255,255,0.24)" />
          </linearGradient>
          <linearGradient id={`glass-shine-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgba(255,255,255,0.48)" />
            <stop offset="50%" stopColor="rgba(255,255,255,0.12)" />
            <stop offset="100%" stopColor="rgba(255,255,255,0.28)" />
          </linearGradient>
        </defs>

        {/* Subtle floor shadow */}
        <ellipse cx="48" cy="182" rx="28" ry="5" fill="rgba(4, 6, 22, 0.55)" />

        {/* Bottle interior background */}
        <path
          d="M31 32 H65 V44 C65 49 76 54 76 66 V154 C76 168 65 174 48 174 C31 174 20 168 20 154 V66 C20 54 31 49 31 44 Z"
          fill="rgba(12, 18, 44, 0.48)"
        />

        {/* Liquid layers clipped inside the bottle contour */}
        <g clipPath={`url(#bottle-clip-${uid})`}>
          {layers.map((colorId, idx) => {
            const swatch = PUZZLE_PALETTE[colorId];
            const yTop = innerBottom - (idx + 1) * layerHeight;
            const isTopLayer = idx === layers.length - 1;
            const gradId = `liq-${uid}-${idx}`;

            return (
              <g key={`${colorId}-${idx}`}>
                <defs>
                  <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor={swatch.dark} />
                    <stop offset="32%" stopColor={swatch.base} />
                    <stop offset="68%" stopColor={swatch.light} stopOpacity="0.92" />
                    <stop offset="100%" stopColor={swatch.base} />
                  </linearGradient>
                </defs>

                {/* Main liquid band (+8px below bottom layer to fill curved floor cleanly) */}
                <rect
                  x="16"
                  y={yTop}
                  width="64"
                  height={idx === 0 ? layerHeight + 12 : layerHeight + 1}
                  fill={`url(#${gradId})`}
                />

                {/* Top meniscus shine on the uppermost liquid surface */}
                {isTopLayer ? (
                  <ellipse
                    cx="48"
                    cy={yTop + 2}
                    rx="28"
                    ry="4.5"
                    fill={swatch.light}
                    opacity="0.72"
                  />
                ) : (
                  <line
                    x1="18"
                    y1={yTop}
                    x2="78"
                    y2={yTop}
                    stroke="rgba(255,255,255,0.18)"
                    strokeWidth="1"
                  />
                )}

                {/* Optional colorblind symbol */}
                {showColorSymbols && (
                  <text
                    x="48"
                    y={yTop + layerHeight * 0.64}
                    textAnchor="middle"
                    fontSize="12"
                    fontWeight="700"
                    fill="#ffffff"
                    stroke="rgba(8,12,30,0.65)"
                    strokeWidth="2.5"
                    paintOrder="stroke"
                  >
                    {swatch.symbol}
                  </text>
                )}
              </g>
            );
          })}
        </g>

        {/* Glass highlights & rim */}
        <path
          d="M31 32 H65 V44 C65 49 76 54 76 66 V154 C76 168 65 174 48 174 C31 174 20 168 20 154 V66 C20 54 31 49 31 44 Z"
          fill={`url(#glass-wall-${uid})`}
          stroke="rgba(255,255,255,0.42)"
          strokeWidth="2"
        />

        {/* Flared glass lip */}
        <rect
          x="26"
          y="24"
          width="44"
          height="9"
          rx="4.5"
          fill="rgba(226, 232, 240, 0.16)"
          stroke="rgba(255,255,255,0.48)"
          strokeWidth="1.8"
        />

        {/* Vertical specular glass streak */}
        <path
          d="M27 68 V150 C27 156 30 161 35 164"
          fill="none"
          stroke={`url(#glass-shine-${uid})`}
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <path
          d="M68 72 V146"
          fill="none"
          stroke="rgba(255,255,255,0.16)"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
};
