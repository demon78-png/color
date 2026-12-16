import React, { memo } from 'react';
import { PUZZLE_PALETTE, type GameMode, type PuzzleColorId } from '../../types/game';

interface PuzzleSvgGradientDefsProps {
  prefix: string;
  mode: GameMode;
}

const COLOR_ENTRIES = Object.entries(PUZZLE_PALETTE) as Array<
  [PuzzleColorId, (typeof PUZZLE_PALETTE)[PuzzleColorId]]
>;

const PuzzleSvgGradientDefsBase: React.FC<PuzzleSvgGradientDefsProps> = ({
  prefix,
  mode,
}) => {
  return (
    <svg
      width="1"
      height="1"
      aria-hidden="true"
      focusable="false"
      className="pointer-events-none fixed -left-[9999px] -top-[9999px] w-px h-px opacity-0"
    >
      <defs>
        {mode === 'water' ? (
          <>
            <linearGradient id={`${prefix}-glass-wall`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="rgba(255,255,255,0.34)" />
              <stop offset="22%" stopColor="rgba(255,255,255,0.08)" />
              <stop offset="78%" stopColor="rgba(255,255,255,0.04)" />
              <stop offset="100%" stopColor="rgba(255,255,255,0.24)" />
            </linearGradient>
            <linearGradient id={`${prefix}-glass-shine`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="rgba(255,255,255,0.48)" />
              <stop offset="50%" stopColor="rgba(255,255,255,0.12)" />
              <stop offset="100%" stopColor="rgba(255,255,255,0.28)" />
            </linearGradient>
            {COLOR_ENTRIES.map(([colorId, swatch]) => (
              <linearGradient
                key={colorId}
                id={`${prefix}-liq-${colorId}`}
                x1="0"
                y1="0"
                x2="1"
                y2="0"
              >
                <stop offset="0%" stopColor={swatch.dark} />
                <stop offset="32%" stopColor={swatch.base} />
                <stop offset="68%" stopColor={swatch.light} stopOpacity="0.92" />
                <stop offset="100%" stopColor={swatch.base} />
              </linearGradient>
            ))}
          </>
        ) : (
          <>
            <linearGradient id={`${prefix}-tube-wall`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="rgba(255,255,255,0.32)" />
              <stop offset="25%" stopColor="rgba(255,255,255,0.06)" />
              <stop offset="78%" stopColor="rgba(255,255,255,0.03)" />
              <stop offset="100%" stopColor="rgba(255,255,255,0.24)" />
            </linearGradient>
            {COLOR_ENTRIES.map(([colorId, swatch]) => (
              <radialGradient
                key={colorId}
                id={`${prefix}-ball-${colorId}`}
                cx="34%"
                cy="28%"
                r="68%"
              >
                <stop offset="0%" stopColor="#ffffff" stopOpacity="0.92" />
                <stop offset="22%" stopColor={swatch.light} />
                <stop offset="62%" stopColor={swatch.base} />
                <stop offset="100%" stopColor={swatch.dark} />
              </radialGradient>
            ))}
          </>
        )}
      </defs>
    </svg>
  );
};

export const PuzzleSvgGradientDefs = memo(PuzzleSvgGradientDefsBase);
