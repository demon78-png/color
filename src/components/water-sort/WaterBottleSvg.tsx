import React, { memo, useId } from 'react';
import { AlertCircle, Check, ChevronDown } from 'lucide-react';
import { getWaterBottleStyle } from '../../profile/gameplayCosmetics';
import { PUZZLE_PALETTE, type PuzzleColorId } from '../../types/game';
import { WaterBottleAccentMarks } from '../shared/GameplayCosmeticSvgParts';

interface WaterBottleSvgProps {
  layers: PuzzleColorId[];
  accessibleLayers?: PuzzleColorId[];
  capacity?: number;
  bottleIndex: number;
  showColorSymbols?: boolean;
  compact?: boolean;
  interactive?: boolean;
  disabled?: boolean;
  isSelected?: boolean;
  isValidTarget?: boolean;
  isCompleted?: boolean;
  justCompleted?: boolean;
  isPourSource?: boolean;
  isPourSourceGhost?: boolean;
  isPourTarget?: boolean;
  pourDirection?: 'left' | 'right';
  pourAmount?: number;
  animationKey?: number;
  isInvalidTarget?: boolean;
  isHinted?: boolean;
  hintRole?: 'from' | 'to' | null;
  pourColor?: PuzzleColorId | null;
  reducedMotion?: boolean;
  gradientPrefix?: string;
  bottleStyleId?: string;
  onSelect?: (bottleIndex: number) => void;
}

/**
 * Renders a transparent glass bottle with layered glossy liquid segments.
 * Layers are ordered bottom-to-top: index 0 sits at the base of the bottle.
 */
const WaterBottleSvgBase: React.FC<WaterBottleSvgProps> = ({
  layers,
  accessibleLayers,
  capacity = 4,
  bottleIndex,
  showColorSymbols = false,
  compact = false,
  interactive = false,
  disabled = false,
  isSelected = false,
  isValidTarget = false,
  isCompleted = false,
  justCompleted = false,
  isPourSource = false,
  isPourSourceGhost = false,
  isPourTarget = false,
  pourDirection = 'right',
  pourAmount = 1,
  animationKey = 0,
  isInvalidTarget = false,
  isHinted = false,
  hintRole = null,
  pourColor = null,
  reducedMotion = false,
  gradientPrefix,
  bottleStyleId,
  onSelect,
}) => {
  const uid = useId().replace(/:/g, '');
  const bottleStyle = getWaterBottleStyle(bottleStyleId);
  const useSharedGradients = Boolean(gradientPrefix);
  const glassWallGradId = gradientPrefix ? `${gradientPrefix}-glass-wall` : `glass-wall-${uid}`;
  const glassShineGradId = gradientPrefix ? `${gradientPrefix}-glass-shine` : `glass-shine-${uid}`;
  const innerBottom = 166;
  const innerTop = 50;
  const layerHeight = (innerBottom - innerTop) / capacity;

  const labelLayers = accessibleLayers ?? layers;
  const isEmpty = labelLayers.length === 0;
  const topColor = isEmpty ? null : labelLayers[labelLayers.length - 1];
  const topLabel = topColor ? PUZZLE_PALETTE[topColor].label : 'empty';

  const statusParts: string[] = [];
  if (isSelected) statusParts.push('selected');
  if (isValidTarget) statusParts.push('valid pour target');
  if (isCompleted) statusParts.push('completed');
  if (hintRole === 'from') statusParts.push('hint source');
  if (hintRole === 'to') statusParts.push('hint target');

  const bottleLabel = isEmpty
    ? `Bottle ${bottleIndex + 1}, empty${statusParts.length ? `, ${statusParts.join(', ')}` : ''}`
    : `Bottle ${bottleIndex + 1}, ${labelLayers.length} of ${capacity} layers, top ${topLabel}${statusParts.length ? `, ${statusParts.join(', ')}` : ''}`;

  const motionClass = reducedMotion
    ? ''
    : 'transition-[transform,box-shadow,background-color] duration-200 ease-out';

  const pourTiltClass =
    pourDirection === 'left' ? '-translate-y-4 -rotate-12' : '-translate-y-4 rotate-12';

  const transformClass =
    isPourSourceGhost
      ? ''
      : isPourSource && !reducedMotion
        ? pourTiltClass
        : isSelected
          ? reducedMotion
            ? '-translate-y-1'
            : '-translate-y-3.5 scale-[1.03]'
          : isValidTarget && !reducedMotion
            ? '-translate-y-0.5'
            : '';

  const stateRingClass = isInvalidTarget
    ? `ring-2 ring-rose-400/85 bg-rose-500/12 ${reducedMotion ? '' : 'animate-bottle-shake'}`
    : isSelected
      ? 'ring-2 ring-sky-300/95 bg-sky-400/14 shadow-[0_0_26px_rgba(56,189,248,0.45)]'
      : isHinted
        ? 'ring-2 ring-amber-300/85 bg-amber-400/10 shadow-[0_0_24px_rgba(251,191,36,0.38)]'
        : isValidTarget
          ? 'outline-[1.5px] outline-dashed outline-offset-0 outline-sky-300/80 bg-sky-400/[0.08] shadow-[0_0_18px_rgba(56,189,248,0.24)]'
          : isCompleted
            ? 'ring-1 ring-emerald-300/60 bg-emerald-400/10 shadow-[0_0_22px_rgba(16,185,129,0.24)]'
            : '';

  const streamSwatch = pourColor ? PUZZLE_PALETTE[pourColor] : null;
  const streamWidth = Math.min(11, 6 + Math.max(0, pourAmount - 1) * 1.6);
  const streamOffsetX = pourDirection === 'left' ? 4 : -4;
  const surfaceY = Math.max(46, innerBottom - layers.length * layerHeight);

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
        {!useSharedGradients && (
          <>
            <linearGradient id={glassWallGradId} x1="0" y1="0" x2="1" y2="0">
              {bottleStyle.wallGradientStops.map((stop, idx) => (
                <stop
                  key={`${stop.offset}-${idx}`}
                  offset={stop.offset}
                  stopColor={stop.color}
                  stopOpacity={stop.opacity}
                />
              ))}
            </linearGradient>
            <linearGradient id={glassShineGradId} x1="0" y1="0" x2="0" y2="1">
              {bottleStyle.shineGradientStops.map((stop, idx) => (
                <stop
                  key={`${stop.offset}-${idx}`}
                  offset={stop.offset}
                  stopColor={stop.color}
                  stopOpacity={stop.opacity}
                />
              ))}
            </linearGradient>
          </>
        )}
      </defs>

      {/* Subtle floor shadow */}
      <ellipse
        cx="48"
        cy="182"
        rx={isPourSourceGhost ? 18 : isSelected ? 22 : 28}
        ry={isPourSourceGhost ? 3.2 : isSelected ? 4 : 5}
        fill={isPourSourceGhost ? 'rgba(4, 6, 22, 0.28)' : 'rgba(4, 6, 22, 0.55)'}
      />

      {isPourSourceGhost ? (
        <g opacity="0.45">
          <path
            d="M31 32 H65 V44 C65 49 76 54 76 66 V154 C76 168 65 174 48 174 C31 174 20 168 20 154 V66 C20 54 31 49 31 44 Z"
            fill="rgba(148, 163, 184, 0.06)"
            stroke="rgba(125, 211, 252, 0.42)"
            strokeWidth="1.5"
            strokeDasharray="5 4"
          />
          <rect
            x="26"
            y="24"
            width="44"
            height="9"
            rx="4.5"
            fill="rgba(148, 163, 184, 0.05)"
            stroke="rgba(125, 211, 252, 0.35)"
            strokeWidth="1.2"
            strokeDasharray="4 3"
          />
        </g>
      ) : (
        <>
      {/* Pouring liquid stream & meniscus splash ripple into target bottle neck (legacy fallback) */}
      {isPourTarget && streamSwatch && !reducedMotion && (
        <g key={`pour-${animationKey}`}>
          <g className="animate-pour-stream">
            <path
              d={`M ${48 + streamOffsetX} -8 Q ${48 + streamOffsetX * 0.45} ${Math.max(14, surfaceY * 0.35)} 48 ${surfaceY}`}
              fill="none"
              stroke={streamSwatch.light}
              strokeWidth={streamWidth}
              strokeLinecap="round"
              opacity="0.92"
            />
            <circle cx="42.5" cy={surfaceY - 7} r="2.2" fill={streamSwatch.light} opacity="0.86" />
            <circle cx="53.5" cy={surfaceY - 5} r="1.8" fill={streamSwatch.light} opacity="0.82" />
          </g>
          <ellipse
            cx="48"
            cy={surfaceY}
            rx="19"
            ry="4.2"
            fill="none"
            stroke={streamSwatch.light}
            strokeWidth="2.1"
            className="animate-pour-ripple"
          />
        </g>
      )}

      {/* Bottle interior background */}
      <path
        d="M31 32 H65 V44 C65 49 76 54 76 66 V154 C76 168 65 174 48 174 C31 174 20 168 20 154 V66 C20 54 31 49 31 44 Z"
        fill={bottleStyle.interiorFill}
      />

      {/* Liquid layers clipped inside the bottle contour */}
      <g clipPath={`url(#bottle-clip-${uid})`}>
        {layers.map((colorId, idx) => {
          const swatch = PUZZLE_PALETTE[colorId];
          const yTop = innerBottom - (idx + 1) * layerHeight;
          const isTopLayer = idx === layers.length - 1;
          const gradId = gradientPrefix
            ? `${gradientPrefix}-liq-${colorId}`
            : `liq-${uid}-${idx}`;
          const fillRiseClass =
            isPourTarget && isTopLayer && !reducedMotion ? 'animate-layer-fill' : '';

          return (
            <g
              key={
                isPourTarget && isTopLayer && !reducedMotion
                  ? `${colorId}-${idx}-${animationKey}`
                  : `${colorId}-${idx}`
              }
              className={fillRiseClass}
            >
              {!useSharedGradients && (
                <defs>
                  <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor={swatch.dark} />
                    <stop offset="32%" stopColor={swatch.base} />
                    <stop offset="68%" stopColor={swatch.light} stopOpacity="0.92" />
                    <stop offset="100%" stopColor={swatch.base} />
                  </linearGradient>
                </defs>
              )}

              <rect
                x="16"
                y={yTop}
                width="64"
                height={idx === 0 ? layerHeight + 12 : layerHeight + 1}
                fill={`url(#${gradId})`}
                className={reducedMotion ? undefined : 'transition-[transform,opacity] duration-200 ease-out'}
              />

              {isTopLayer ? (
                <ellipse
                  cx="48"
                  cy={yTop + 2}
                  rx="28"
                  ry="4.5"
                  fill={swatch.light}
                  opacity="0.76"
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
        fill={`url(#${glassWallGradId})`}
        stroke={
          isSelected
            ? bottleStyle.selectedStroke
            : isValidTarget
              ? bottleStyle.validTargetStroke
              : isCompleted
                ? 'rgba(110,231,183,0.85)'
                : bottleStyle.wallStroke
        }
        strokeWidth={isSelected || isCompleted || isValidTarget ? '2.4' : '2'}
      />

      {/* Flared glass lip */}
      <rect
        x="26"
        y="24"
        width="44"
        height="9"
        rx="4.5"
        fill={bottleStyle.lipFill}
        stroke={isSelected ? bottleStyle.selectedStroke : bottleStyle.lipStroke}
        strokeWidth="1.8"
      />

      {/* Vertical specular glass streak */}
      <path
        d="M27 68 V150 C27 156 30 161 35 164"
        fill="none"
        stroke={`url(#${glassShineGradId})`}
        strokeWidth={bottleStyle.shineStrokeWidth}
        strokeLinecap="round"
      />
      <path
        d="M68 72 V146"
        fill="none"
        stroke={bottleStyle.secondaryStreakColor}
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <WaterBottleAccentMarks styleDef={bottleStyle} />
        </>
      )}
    </svg>
  );

  if (!interactive) {
    return (
      <div
        className={`flex flex-col items-center select-none ${
          compact ? 'w-14 sm:w-16' : 'w-[70px] sm:w-[88px]'
        }`}
        aria-label={bottleLabel}
        data-bottle-style={bottleStyle.id}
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
      data-container-index={bottleIndex}
      data-selected={isSelected ? 'true' : 'false'}
      data-valid-target={isValidTarget ? 'true' : 'false'}
      data-completed={isCompleted ? 'true' : 'false'}
      data-pour-ghost={isPourSourceGhost ? 'true' : 'false'}
      data-bottle-style={bottleStyle.id}
      className={`relative flex flex-col items-center select-none rounded-2xl p-1.5 sm:p-2 touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
        compact ? 'w-16 sm:w-20' : 'w-[76px] sm:w-[94px]'
      } ${motionClass} ${transformClass} ${stateRingClass} ${
        justCompleted && !reducedMotion ? 'animate-container-complete' : ''
      } ${
        disabled
          ? 'cursor-default'
          : 'cursor-pointer hover:bg-white/[0.07] active:scale-[0.97]'
      }`}
    >
      {isValidTarget && !isInvalidTarget && (
        <span
          className={`absolute -top-2.5 left-1/2 -translate-x-1/2 z-20 w-5 h-5 rounded-full bg-sky-400/95 text-slate-950 shadow-md border border-sky-100/90 flex items-center justify-center pointer-events-none ${
            reducedMotion ? '' : 'animate-valid-target-cue'
          }`}
          aria-hidden="true"
          data-testid={`water-valid-target-cue-${bottleIndex}`}
        >
          <ChevronDown className="w-3.5 h-3.5 stroke-[3]" />
        </span>
      )}
      {hintRole && (
        <span
          className={`absolute -bottom-2.5 left-1/2 -translate-x-1/2 z-20 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider shadow-md border whitespace-nowrap ${
            hintRole === 'from'
              ? 'bg-amber-400 text-slate-950 border-amber-200'
              : 'bg-sky-400 text-slate-950 border-sky-200'
          } ${reducedMotion ? '' : 'animate-hint-pulse'}`}
          aria-hidden="true"
        >
          {hintRole === 'from' ? 'Pour' : 'Here'}
        </span>
      )}
      {isInvalidTarget && (
        <span
          className="absolute -top-2 left-0.5 z-20 w-6 h-6 rounded-full bg-rose-500 text-white shadow-md border border-rose-200/80 flex items-center justify-center"
          aria-hidden="true"
        >
          <AlertCircle className="w-3.5 h-3.5 stroke-[2.5]" />
        </span>
      )}
      {isCompleted && (
        <span
          className={`absolute -top-2 right-0.5 z-10 w-6 h-6 rounded-full bg-emerald-500 text-white shadow-md border border-emerald-200/70 flex items-center justify-center ${
            justCompleted && !reducedMotion ? 'animate-star-pop' : ''
          }`}
          aria-hidden="true"
        >
          <Check className="w-3.5 h-3.5 stroke-[3]" />
        </span>
      )}
      {svgElement}
    </button>
  );
};

export const WaterBottleSvg = memo(WaterBottleSvgBase);
