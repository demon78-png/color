import React, { memo, useId } from 'react';
import { AlertCircle, Check, ChevronDown } from 'lucide-react';
import { getBallSkin, getBallTubeStyle } from '../../profile/gameplayCosmetics';
import { PUZZLE_PALETTE, type PuzzleColorId } from '../../types/game';
import {
  BallSkinDecorOverlay,
  BallTubeAccentMarks,
} from '../shared/GameplayCosmeticSvgParts';

interface BallTubeSvgProps {
  balls: PuzzleColorId[];
  accessibleBalls?: PuzzleColorId[];
  capacity?: number;
  tubeIndex: number;
  showColorSymbols?: boolean;
  compact?: boolean;
  interactive?: boolean;
  disabled?: boolean;
  isSelected?: boolean;
  isValidTarget?: boolean;
  isCompleted?: boolean;
  justCompleted?: boolean;
  isMoveTarget?: boolean;
  animationKey?: number;
  isInvalidTarget?: boolean;
  isHinted?: boolean;
  hintRole?: 'from' | 'to' | null;
  reducedMotion?: boolean;
  gradientPrefix?: string;
  tubeStyleId?: string;
  ballSkinId?: string;
  onSelect?: (tubeIndex: number) => void;
}

/**
 * Renders a transparent vertical glass tube containing glossy 3D-shaded spheres.
 * Balls are ordered bottom-to-top: index 0 sits at the base of the tube.
 */
const BallTubeSvgBase: React.FC<BallTubeSvgProps> = ({
  balls,
  accessibleBalls,
  capacity = 4,
  tubeIndex,
  showColorSymbols = false,
  compact = false,
  interactive = false,
  disabled = false,
  isSelected = false,
  isValidTarget = false,
  isCompleted = false,
  justCompleted = false,
  isMoveTarget = false,
  animationKey = 0,
  isInvalidTarget = false,
  isHinted = false,
  hintRole = null,
  reducedMotion = false,
  gradientPrefix,
  tubeStyleId,
  ballSkinId,
  onSelect,
}) => {
  const uid = useId().replace(/:/g, '');
  const tubeStyle = getBallTubeStyle(tubeStyleId);
  const ballSkin = getBallSkin(ballSkinId);
  const useSharedGradients = Boolean(gradientPrefix);
  const tubeWallGradId = gradientPrefix ? `${gradientPrefix}-tube-wall` : `tube-wall-${uid}`;
  const ballRadius = 15.2;
  const ballDiameter = ballRadius * 2;
  const bottomCenterY = 154;
  const stepY = ballDiameter + 2.2;

  const labelBalls = accessibleBalls ?? balls;
  const isEmpty = labelBalls.length === 0;
  const topColor = isEmpty ? null : labelBalls[labelBalls.length - 1];
  const topLabel = topColor ? PUZZLE_PALETTE[topColor].label : 'empty';

  const statusParts: string[] = [];
  if (isSelected) statusParts.push('selected');
  if (isValidTarget) statusParts.push('valid drop target');
  if (isCompleted) statusParts.push('completed');
  if (hintRole === 'from') statusParts.push('hint source');
  if (hintRole === 'to') statusParts.push('hint target');

  const tubeLabel = isEmpty
    ? `Tube ${tubeIndex + 1}, empty${statusParts.length ? `, ${statusParts.join(', ')}` : ''}`
    : `Tube ${tubeIndex + 1}, ${labelBalls.length} of ${capacity} balls, top ${topLabel}${statusParts.length ? `, ${statusParts.join(', ')}` : ''}`;

  const motionClass = reducedMotion
    ? ''
    : 'transition-[transform,box-shadow,background-color] duration-200 ease-out';

  const stateRingClass = isInvalidTarget
    ? `ring-2 ring-rose-400/85 bg-rose-500/12 ${reducedMotion ? '' : 'animate-bottle-shake'}`
    : isSelected
      ? 'ring-2 ring-purple-300/95 bg-purple-400/14 shadow-[0_0_26px_rgba(192,132,252,0.45)]'
      : isHinted
        ? 'ring-2 ring-amber-300/85 bg-amber-400/10 shadow-[0_0_24px_rgba(251,191,36,0.38)]'
        : isValidTarget
          ? 'outline-[1.5px] outline-dashed outline-offset-0 outline-purple-300/80 bg-purple-400/[0.08] shadow-[0_0_18px_rgba(192,132,252,0.24)]'
          : isCompleted
            ? 'ring-1 ring-emerald-300/60 bg-emerald-400/10 shadow-[0_0_22px_rgba(16,185,129,0.24)]'
            : '';

  const visibleBalls = balls.slice(0, capacity);

  const svgElement = (
    <svg
      viewBox="0 0 88 190"
      className="w-full h-auto overflow-visible drop-shadow-[0_12px_20px_rgba(3,7,24,0.55)]"
      aria-hidden={interactive ? 'true' : undefined}
      role={interactive ? undefined : 'img'}
      aria-label={interactive ? undefined : tubeLabel}
    >
      {!useSharedGradients && (
        <defs>
          <linearGradient id={tubeWallGradId} x1="0" y1="0" x2="1" y2="0">
            {tubeStyle.wallGradientStops.map((stop, idx) => (
              <stop
                key={`${stop.offset}-${idx}`}
                offset={stop.offset}
                stopColor={stop.color}
                stopOpacity={stop.opacity}
              />
            ))}
          </linearGradient>
        </defs>
      )}

      {/* Ground shadow */}
      <ellipse
        cx="44"
        cy="182"
        rx={isSelected ? 19 : 23}
        ry={isSelected ? 3.8 : 4.5}
        fill="rgba(4, 6, 22, 0.55)"
      />

      {/* Tube interior recess */}
      <path
        d="M23 30 H65 V152 C65 166 56 174 44 174 C32 174 23 166 23 152 Z"
        fill={tubeStyle.interiorFill}
      />

      {/* Glossy stacked balls (top ball lifts cleanly above the tube rim when selected) */}
      {visibleBalls.map((colorId, idx) => {
        const swatch = PUZZLE_PALETTE[colorId];
        const isTopBall = idx === visibleBalls.length - 1;
        const baseCy = bottomCenterY - idx * stepY;
        const selectedCy = isSelected && isTopBall ? 8 : baseCy;
        const ballGradId = gradientPrefix
          ? `${gradientPrefix}-ball-${colorId}`
          : `ball-grad-${uid}-${idx}`;
        const dropClass =
          isMoveTarget && isTopBall && !reducedMotion ? 'animate-ball-drop' : '';

        return (
          <g
            key={
              isMoveTarget && isTopBall && !reducedMotion
                ? `${colorId}-${idx}-${animationKey}`
                : `${colorId}-${idx}`
            }
            className={dropClass}
          >
            <g
              style={{
                transform: `translateY(${selectedCy - baseCy}px)`,
                transition: reducedMotion
                  ? undefined
                  : 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            >
              {!useSharedGradients && (
                <defs>
                  <radialGradient
                    id={ballGradId}
                    cx={ballSkin.gradientCx}
                    cy={ballSkin.gradientCy}
                    r={ballSkin.gradientR}
                  >
                    <stop offset="0%" stopColor="#ffffff" stopOpacity={ballSkin.highlightCoreOpacity} />
                    <stop offset="22%" stopColor={swatch.light} />
                    <stop offset="62%" stopColor={swatch.base} />
                    <stop offset="100%" stopColor={swatch.dark} />
                  </radialGradient>
                </defs>
              )}

              {isSelected && isTopBall && (
                <circle
                  cx="44"
                  cy={baseCy}
                  r={ballRadius + 5}
                  fill={swatch.glow}
                  opacity="0.78"
                />
              )}

              <circle
                cx="44"
                cy={baseCy}
                r={ballRadius}
                fill={`url(#${ballGradId})`}
                stroke={ballSkin.rimStroke}
                strokeWidth={ballSkin.rimStrokeWidth}
              />

              <BallSkinDecorOverlay skin={ballSkin} cx={44} cy={baseCy} radius={ballRadius} />

              {/* Glossy top-left reflection highlight */}
              <ellipse
                cx="38.2"
                cy={baseCy - 6.2}
                rx={ballSkin.specHighlightRx}
                ry={ballSkin.specHighlightRy}
                transform={`rotate(-28 38.2 ${baseCy - 6.2})`}
                fill={`rgba(255,255,255,${ballSkin.specHighlightOpacity})`}
              />

              {showColorSymbols && (
                <text
                  x="44"
                  y={baseCy + 4.2}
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
          </g>
        );
      })}

      {/* Glass wall overlay */}
      <path
        d="M23 30 H65 V152 C65 166 56 174 44 174 C32 174 23 166 23 152 Z"
        fill={`url(#${tubeWallGradId})`}
        stroke={
          isSelected
            ? tubeStyle.selectedStroke
            : isValidTarget
              ? tubeStyle.validTargetStroke
              : isCompleted
                ? 'rgba(110,231,183,0.85)'
                : tubeStyle.wallStroke
        }
        strokeWidth={isSelected || isCompleted || isValidTarget ? '2.4' : '2'}
      />

      {/* Rolled top lip */}
      <rect
        x="18"
        y="23"
        width="52"
        height="8.5"
        rx="4.25"
        fill={tubeStyle.lipFill}
        stroke={isSelected ? tubeStyle.selectedStroke : tubeStyle.lipStroke}
        strokeWidth="1.8"
      />

      {/* Glass reflection streak */}
      <path
        d="M28 40 V148 C28 156 32 162 37 165"
        fill="none"
        stroke={tubeStyle.streakColor}
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <BallTubeAccentMarks styleDef={tubeStyle} />
    </svg>
  );

  if (!interactive) {
    return (
      <div
        className={`flex flex-col items-center select-none ${
          compact ? 'w-14 sm:w-16' : 'w-[70px] sm:w-[82px]'
        }`}
        aria-label={tubeLabel}
        data-tube-style={tubeStyle.id}
        data-ball-skin={ballSkin.id}
      >
        {svgElement}
      </div>
    );
  }

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onSelect?.(tubeIndex)}
      aria-label={tubeLabel}
      aria-pressed={isSelected}
      data-testid={`ball-tube-${tubeIndex}`}
      data-container-index={tubeIndex}
      data-selected={isSelected ? 'true' : 'false'}
      data-valid-target={isValidTarget ? 'true' : 'false'}
      data-completed={isCompleted ? 'true' : 'false'}
      data-tube-style={tubeStyle.id}
      data-ball-skin={ballSkin.id}
      className={`relative flex flex-col items-center select-none rounded-2xl p-1.5 sm:p-2 touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 ${
        compact ? 'w-16 sm:w-20' : 'w-[74px] sm:w-[90px]'
      } ${motionClass} ${
        isSelected
          ? reducedMotion
            ? '-translate-y-1'
            : '-translate-y-2'
          : isValidTarget && !reducedMotion
            ? '-translate-y-0.5'
            : ''
      } ${stateRingClass} ${
        justCompleted && !reducedMotion ? 'animate-container-complete' : ''
      } ${
        disabled
          ? 'cursor-default'
          : 'cursor-pointer hover:bg-white/[0.07] active:scale-[0.97]'
      }`}
    >
      {isValidTarget && !isInvalidTarget && (
        <span
          className={`absolute -top-2.5 left-1/2 -translate-x-1/2 z-20 w-5 h-5 rounded-full bg-purple-300/95 text-slate-950 shadow-md border border-purple-100/90 flex items-center justify-center pointer-events-none ${
            reducedMotion ? '' : 'animate-valid-target-cue'
          }`}
          aria-hidden="true"
          data-testid={`ball-valid-target-cue-${tubeIndex}`}
        >
          <ChevronDown className="w-3.5 h-3.5 stroke-[3]" />
        </span>
      )}
      {hintRole && (
        <span
          className={`absolute -bottom-2.5 left-1/2 -translate-x-1/2 z-20 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider shadow-md border whitespace-nowrap ${
            hintRole === 'from'
              ? 'bg-amber-400 text-slate-950 border-amber-200'
              : 'bg-purple-300 text-slate-950 border-purple-100'
          } ${reducedMotion ? '' : 'animate-hint-pulse'}`}
          aria-hidden="true"
        >
          {hintRole === 'from' ? 'Lift' : 'Drop'}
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

export const BallTubeSvg = memo(BallTubeSvgBase);
