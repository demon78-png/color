import React from 'react';
import type {
  BallSkinItem,
  BallTubeStyleItem,
  WaterBottleStyleItem,
} from '../../profile/gameplayCosmetics';

/**
 * Pure static SVG accents for water bottle styles.
 * Never covers the liquid column center or colorblind symbols, and uses zero animated filters.
 */
export const WaterBottleAccentMarks: React.FC<{
  styleDef: WaterBottleStyleItem;
}> = ({ styleDef }) => {
  const color = styleDef.accentMarkColor ?? 'rgba(255,255,255,0.45)';
  if (styleDef.accentMark === 'graduations') {
    return (
      <g stroke={color} strokeWidth="1.3" strokeLinecap="round" pointerEvents="none" aria-hidden="true">
        <line x1="66" y1="80" x2="73" y2="80" />
        <line x1="68" y1="108" x2="73" y2="108" />
        <line x1="66" y1="136" x2="73" y2="136" />
      </g>
    );
  }
  if (styleDef.accentMark === 'gilded_base') {
    return (
      <path
        d="M27 166 C34 171 62 171 69 166"
        fill="none"
        stroke={color}
        strokeWidth="2.4"
        strokeLinecap="round"
        pointerEvents="none"
        aria-hidden="true"
      />
    );
  }
  if (styleDef.accentMark === 'aurora_neck') {
    return (
      <line
        x1="31"
        y1="38"
        x2="65"
        y2="38"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        pointerEvents="none"
        aria-hidden="true"
      />
    );
  }
  return null;
};

/**
 * Pure static SVG accents for ball tube styles.
 * Placed at rim/base/edges so sphere colors and colorblind symbols stay fully unobstructed.
 */
export const BallTubeAccentMarks: React.FC<{
  styleDef: BallTubeStyleItem;
}> = ({ styleDef }) => {
  const color = styleDef.accentMarkColor ?? 'rgba(255,255,255,0.45)';
  if (styleDef.accentMark === 'neck_collar') {
    return (
      <line
        x1="23"
        y1="37"
        x2="65"
        y2="37"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        pointerEvents="none"
        aria-hidden="true"
      />
    );
  }
  if (styleDef.accentMark === 'gilded_base') {
    return (
      <path
        d="M28 166 C34 171.5 54 171.5 60 166"
        fill="none"
        stroke={color}
        strokeWidth="2.4"
        strokeLinecap="round"
        pointerEvents="none"
        aria-hidden="true"
      />
    );
  }
  if (styleDef.accentMark === 'prism_ticks') {
    return (
      <g stroke={color} strokeWidth="1.4" strokeLinecap="round" pointerEvents="none" aria-hidden="true">
        <line x1="59" y1="68" x2="64" y2="68" />
        <line x1="59" y1="100" x2="64" y2="100" />
        <line x1="59" y1="132" x2="64" y2="132" />
      </g>
    );
  }
  return null;
};

/**
 * Lightweight ball skin surface overlays rendered strictly beneath colorblind symbols.
 * Shared identically by static BallTubeSvg and animated BallTransferOverlay for zero pop.
 */
export const BallSkinDecorOverlay: React.FC<{
  skin: BallSkinItem;
  cx: number;
  cy: number;
  radius: number;
}> = ({ skin, cx, cy, radius }) => {
  if (skin.overlayStyle === 'faceted') {
    const d = radius * 0.62;
    return (
      <polygon
        points={`${cx},${cy - d} ${cx + d * 0.88},${cy} ${cx},${cy + d} ${cx - d * 0.88},${cy}`}
        fill="rgba(255,255,255,0.10)"
        stroke="rgba(255,255,255,0.38)"
        strokeWidth={Math.max(0.8, radius * 0.06)}
        pointerEvents="none"
        aria-hidden="true"
      />
    );
  }
  if (skin.overlayStyle === 'equatorial_band') {
    return (
      <path
        d={`M ${cx - radius * 0.94} ${cy + radius * 0.12} Q ${cx} ${cy + radius * 0.44} ${cx + radius * 0.94} ${cy + radius * 0.12}`}
        fill="none"
        stroke="rgba(255,255,255,0.34)"
        strokeWidth={Math.max(1.4, radius * 0.12)}
        strokeLinecap="round"
        pointerEvents="none"
        aria-hidden="true"
      />
    );
  }
  if (skin.overlayStyle === 'pearl_luster') {
    return (
      <g pointerEvents="none" aria-hidden="true">
        <circle
          cx={cx}
          cy={cy}
          r={radius * 0.84}
          fill="none"
          stroke="rgba(255,255,255,0.22)"
          strokeWidth={Math.max(0.9, radius * 0.06)}
        />
        <circle
          cx={cx + radius * 0.36}
          cy={cy + radius * 0.38}
          r={radius * 0.14}
          fill="rgba(255,255,255,0.44)"
        />
      </g>
    );
  }
  if (skin.overlayStyle === 'matte') {
    return (
      <circle
        cx={cx}
        cy={cy}
        r={radius * 0.94}
        fill="none"
        stroke="rgba(15,23,42,0.16)"
        strokeWidth={Math.max(1.2, radius * 0.09)}
        pointerEvents="none"
        aria-hidden="true"
      />
    );
  }
  return null;
};
