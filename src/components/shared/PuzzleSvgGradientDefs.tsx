import React, { memo } from 'react';
import {
  getBallSkin,
  getBallTubeStyle,
  getWaterBottleStyle,
} from '../../profile/gameplayCosmetics';
import { PUZZLE_PALETTE, type GameMode, type PuzzleColorId } from '../../types/game';

interface PuzzleSvgGradientDefsProps {
  prefix: string;
  mode: GameMode;
  bottleStyleId?: string;
  tubeStyleId?: string;
  ballSkinId?: string;
}

const COLOR_ENTRIES = Object.entries(PUZZLE_PALETTE) as Array<
  [PuzzleColorId, (typeof PUZZLE_PALETTE)[PuzzleColorId]]
>;

const PuzzleSvgGradientDefsBase: React.FC<PuzzleSvgGradientDefsProps> = ({
  prefix,
  mode,
  bottleStyleId,
  tubeStyleId,
  ballSkinId,
}) => {
  const bottleStyle = mode === 'water' ? getWaterBottleStyle(bottleStyleId) : null;
  const tubeStyle = mode === 'ball' ? getBallTubeStyle(tubeStyleId) : null;
  const ballSkin = mode === 'ball' ? getBallSkin(ballSkinId) : null;

  return (
    <svg
      width="1"
      height="1"
      aria-hidden="true"
      focusable="false"
      className="pointer-events-none fixed -left-[9999px] -top-[9999px] w-px h-px opacity-0"
    >
      <defs>
        {mode === 'water' && bottleStyle ? (
          <>
            <linearGradient id={`${prefix}-glass-wall`} x1="0" y1="0" x2="1" y2="0">
              {bottleStyle.wallGradientStops.map((stop, idx) => (
                <stop
                  key={`${stop.offset}-${idx}`}
                  offset={stop.offset}
                  stopColor={stop.color}
                  stopOpacity={stop.opacity}
                />
              ))}
            </linearGradient>
            <linearGradient id={`${prefix}-glass-shine`} x1="0" y1="0" x2="0" y2="1">
              {bottleStyle.shineGradientStops.map((stop, idx) => (
                <stop
                  key={`${stop.offset}-${idx}`}
                  offset={stop.offset}
                  stopColor={stop.color}
                  stopOpacity={stop.opacity}
                />
              ))}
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
              {(tubeStyle?.wallGradientStops ?? []).map((stop, idx) => (
                <stop
                  key={`${stop.offset}-${idx}`}
                  offset={stop.offset}
                  stopColor={stop.color}
                  stopOpacity={stop.opacity}
                />
              ))}
            </linearGradient>
            {COLOR_ENTRIES.map(([colorId, swatch]) => (
              <radialGradient
                key={colorId}
                id={`${prefix}-ball-${colorId}`}
                cx={ballSkin?.gradientCx ?? '34%'}
                cy={ballSkin?.gradientCy ?? '28%'}
                r={ballSkin?.gradientR ?? '68%'}
              >
                <stop
                  offset="0%"
                  stopColor="#ffffff"
                  stopOpacity={ballSkin?.highlightCoreOpacity ?? 0.92}
                />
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
