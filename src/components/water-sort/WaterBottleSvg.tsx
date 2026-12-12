import React, { useId } from 'react';
import { Check } from 'lucide-react';
import { PUZZLE_PALETTE, type PuzzleColorId } from '../../types/game';

interface WaterBottleSvgProps {
  layers: PuzzleColorId[];
  capacity?: number;
  bottleIndex: number;
  showColorSymbols?: boolean;
  compact?: boolean;
  interactive?: boolean;
  disabled?: boolean;
  isSelected?: boolean;
  isCompleted?: boolean;
  isPourSource?: boolean;
  isPourTarget?: boolean;
  isInvalidTarget?: boolean;
  isHinted?: boolean;
  pourColor?: PuzzleColorId | null;
  reducedMotion?: boolean;
  onSelect?: (bottleIndex: number) => void;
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
  interactive = false,
  disabled = false,
  isSelected = false,
  isCompleted = false,
  isPourSource = false,
  isPourTarget = false,
  isInvalidTarget = false,
  isHinted = false,
  pourColor = null,
  reducedMotion = false,
  onSelect,
}) => {
  const uid = useId().replace(/:/g, '');
  const innerBottom = 166;
  const innerTop = 50;
  const layerHeight = (innerBottom - innerTop) / capacity;

  const isEmpty = layers.length === 0;
  const topColor = isEmpty ? null : layers[layers.length - 1];
  const topLabel = topColor ? PUZZLE_PALETTE[topColor].label : 'empty';

  const statusParts: string[] = [];
  if (isSelected) statusParts.push('selected');
  if (isCompleted) statusParts.push('completed');

  const bottleLabel = isEmpty
    ? `Bottle ${bottleIndex + 1}, empty${statusParts.length ? `, ${statusParts.join(', ')}` : ''}`
    : `Bottle ${bottleIndex + 1}, ${layers.length} of ${capacity} layers, top ${topLabel}${statusParts.length ? `, ${statusParts.join(', ')}` : ''}`;

  const motionClass = reducedMotion
    ? ''
    : 'transition-transform transition-shadow duration-200 ease-out';

  const transformClass = isPourSource && !reducedMotion
    ? '-translate-y-4 rotate-12'
    : isSelected
      ? reducedMotion
        ? '-translate-y-1'
        : '-translate-y-3.5 scale-[1.03]'
      : '';

  const stateRingClass = isInvalidTarget
    ? `ring-2 ring-rose-400/85 bg-rose-500/10 ${reducedMotion ? '' : 'animate-bottle-shake'}`
    : isSelected
      ? 'ring-2 ring-sky-300/90 bg-sky-400/12 shadow-[0_0_26px_rgba(56,189,248,0.4)]'
      : isHinted
        ? 'ring-2 ring-amber-300/85 bg-amber-400/10 shadow-[0_0_24px_rgba(251,191,36,0.38)]'
        : isCompleted
          ? 'ring-1 ring-emerald-300/55 bg-emerald-400/8 shadow-[0_0_20px_rgba(16,185,129,0.22)]'
          : '';

  const streamSwatch = pourColor ? PUZZLE_PALETTE[pourColor] : null;

  const svgElement = (
    <svg
      viewBox="0 0 96 190"
      className="w-full h-auto overflow-visible drop-shadow-[0_12px_20px_rgba(3,7,24,0.55)]"
      aria-hidden={interactive ? 'true' : undefined}
      role={interactive ? undefined : 'img'}
      aria-label={interactive ? undefined : bottleLabel}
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

      {/* Pouring liquid stream into target bottle neck */}
      {isPourTarget && streamSwatch && !reducedMotion && (
        <g className="animate-pour-stream">
          <rect
            x="44.5"
            y="-4"
            width="7"
            height={Math.max(44, innerBottom - layers.length * layerHeight)}
            rx="3.5"
            fill={streamSwatch.light}
            opacity="0.92"
          />
          <ellipse
            cx="48"
            cy={Math.max(46, innerBottom - layers.length * layerHeight)}
            rx="16"
            ry="3.5"
            fill={streamSwatch.light}
            opacity="0.75"
          />
        </g>
      )}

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

              <rect
                x="16"
                y={yTop}
                width="64"
                height={idx === 0 ? layerHeight + 12 : layerHeight + 1}
                fill={`url(#${gradId})`}
                className={reducedMotion ? undefined : 'transition-all duration-200 ease-out'}
              />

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
        stroke={
          isSelected
            ? 'rgba(125,211,252,0.92)'
            : isCompleted
              ? 'rgba(110,231,183,0.8)'
              : 'rgba(255,255,255,0.42)'
        }
        strokeWidth={isSelected || isCompleted ? '2.4' : '2'}
      />

      {/* Flared glass lip */}
      <rect
        x="26"
        y="24"
        width="44"
        height="9"
        rx="4.5"
        fill="rgba(226, 232, 240, 0.16)"
        stroke={isSelected ? 'rgba(125,211,252,0.9)' : 'rgba(255,255,255,0.48)'}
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
  );

  if (!interactive) {
    return (
      <div
        className={`flex flex-col items-center select-none ${
          compact ? 'w-14 sm:w-16' : 'w-[70px] sm:w-[88px]'
        }`}
        aria-label={bottleLabel}
      >
        {svgElement}
      </div>
    );
  }

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onSelect?.(bottleIndex)}
      aria-label={bottleLabel}
      aria-pressed={isSelected}
      data-testid={`water-bottle-${bottleIndex}`}
      data-selected={isSelected ? 'true' : 'false'}
      data-completed={isCompleted ? 'true' : 'false'}
      className={`relative flex flex-col items-center select-none rounded-2xl p-1.5 sm:p-2 touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
        compact ? 'w-16 sm:w-20' : 'w-[76px] sm:w-[94px]'
      } ${motionClass} ${transformClass} ${stateRingClass} ${
        disabled
          ? 'cursor-default'
          : 'cursor-pointer hover:bg-white/[0.05] active:scale-[0.97]'
      }`}
    >
      {isCompleted && (
        <span
          className="absolute -top-2 right-0.5 z-10 w-6 h-6 rounded-full bg-emerald-500 text-white shadow-md border border-emerald-200/70 flex items-center justify-center"
          aria-hidden="true"
        >
          <Check className="w-3.5 h-3.5 stroke-[3]" />
        </span>
      )}
      {svgElement}
    </button>
  );
};
