import React, { useId, useLayoutEffect, useRef } from 'react';
import {
  buildWavyMeniscusPath,
  clamp01,
  computeWaterPourFrame,
  getWaterSurfaceSvgY,
  lerp,
  WATER_BOTTLE_SVG,
  type ActiveWaterPourTransfer,
  type Rect2D,
} from '../../game/shared/transferAnimation';
import { PUZZLE_PALETTE } from '../../types/game';

interface WaterPourOverlayProps {
  transfer: ActiveWaterPourTransfer | null;
  boardRef: React.RefObject<HTMLDivElement | null>;
  showColorSymbols: boolean;
  gradientPrefix?: string;
  onComplete: (transferId: number) => void;
}

const BOTTLE_CONTOUR_PATH =
  'M31 32 H65 V44 C65 49 76 54 76 66 V154 C76 168 65 174 48 174 C31 174 20 168 20 154 V66 C20 54 31 49 31 44 Z';

const BOTTLE_CONTOUR_POINTS = [
  { x: 31, y: 32 },
  { x: 65, y: 32 },
  { x: 76, y: 66 },
  { x: 76, y: 154 },
  { x: 65, y: 174 },
  { x: 31, y: 174 },
  { x: 20, y: 154 },
  { x: 20, y: 66 },
] as const;

function computeRotatedBoundsY(angleRad: number): { minY: number; maxY: number } {
  const cos = Math.cos(angleRad);
  const sin = Math.sin(angleRad);
  let minY = Infinity;
  let maxY = -Infinity;
  for (const pt of BOTTLE_CONTOUR_POINTS) {
    const dx = pt.x - WATER_BOTTLE_SVG.pivotX;
    const dy = pt.y - WATER_BOTTLE_SVG.pivotY;
    const ry = WATER_BOTTLE_SVG.pivotY + dx * sin + dy * cos;
    if (ry < minY) minY = ry;
    if (ry > maxY) maxY = ry;
  }
  return { minY, maxY };
}

function getRelativeSvgRect(boardEl: HTMLElement, index: number): Rect2D | null {
  const svgEl = boardEl.querySelector<SVGSVGElement>(`[data-container-index="${index}"] svg`);
  if (!svgEl) return null;
  const boardRect = boardEl.getBoundingClientRect();
  const rect = svgEl.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0 || boardRect.width <= 0 || boardRect.height <= 0) {
    return null;
  }
  return {
    left: rect.left - boardRect.left,
    top: rect.top - boardRect.top,
    width: rect.width,
    height: rect.height,
  };
}

function buildStreamRibbonPath(
  spoutX: number,
  spoutY: number,
  impactX: number,
  impactY: number,
  topWidth: number,
  bottomWidth: number,
  wobblePx: number,
): { ribbon: string; highlight: string } {
  const dx = impactX - spoutX;
  const dy = impactY - spoutY;
  // Natural projectile curve: leaves mouth gently outward, then drops cleanly into target surface.
  const ctrlX = lerp(spoutX, impactX, 0.82) + wobblePx;
  const ctrlY = spoutY + Math.min(34, Math.max(8, dy * 0.14));

  const halfTop = Math.max(1.5, topWidth * 0.5);
  const halfBottom = Math.max(1.2, bottomWidth * 0.5);

  const dirSign = dx >= 0 ? 1 : -1;
  // Slight perpendicular offset at spout and horizontal flat spread entering liquid surface
  const p0Lx = spoutX - dirSign * halfTop * 0.65;
  const p0Ly = spoutY + halfTop * 0.55;
  const p0Rx = spoutX + dirSign * halfTop * 0.72;
  const p0Ry = spoutY - halfTop * 0.4;

  const p1Lx = impactX - halfBottom;
  const p1Rx = impactX + halfBottom;

  const cLx = ctrlX - halfBottom * 0.95;
  const cRx = ctrlX + halfBottom * 0.95;
  const cLy = ctrlY + halfTop * 0.15;
  const cRy = ctrlY - halfTop * 0.15;

  const ribbon = [
    `M ${p0Lx.toFixed(1)} ${p0Ly.toFixed(1)}`,
    `Q ${cLx.toFixed(1)} ${cLy.toFixed(1)} ${p1Lx.toFixed(1)} ${impactY.toFixed(1)}`,
    `L ${p1Rx.toFixed(1)} ${impactY.toFixed(1)}`,
    `Q ${cRx.toFixed(1)} ${cRy.toFixed(1)} ${p0Rx.toFixed(1)} ${p0Ry.toFixed(1)}`,
    'Z',
  ].join(' ');

  const highlight = `M ${spoutX.toFixed(1)} ${spoutY.toFixed(1)} Q ${ctrlX.toFixed(1)} ${ctrlY.toFixed(1)} ${impactX.toFixed(1)} ${impactY.toFixed(1)}`;
  return { ribbon, highlight };
}

/**
 * High-precision 60fps SVG overlay for Water Sort liquid pouring.
 * Runs exclusively via requestAnimationFrame mutating DOM refs directly (zero React re-renders per frame).
 */
export const WaterPourOverlay: React.FC<WaterPourOverlayProps> = ({
  transfer,
  boardRef,
  showColorSymbols,
  gradientPrefix,
  onComplete,
}) => {
  const overlayUid = useId().replace(/:/g, '');
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const rootRef = useRef<HTMLDivElement>(null);
  const streamSvgRef = useRef<SVGSVGElement>(null);
  const streamGroupRef = useRef<SVGGElement>(null);
  const streamRibbonRef = useRef<SVGPathElement>(null);
  const streamHighlightRef = useRef<SVGPathElement>(null);
  const spoutBeadRef = useRef<SVGEllipseElement>(null);
  const splashDrop1Ref = useRef<SVGCircleElement>(null);
  const splashDrop2Ref = useRef<SVGCircleElement>(null);
  const splashDrop3Ref = useRef<SVGCircleElement>(null);

  const destSvgRef = useRef<SVGSVGElement>(null);
  const destFillRectRef = useRef<SVGRectElement>(null);
  const destMeniscusFillRef = useRef<SVGPathElement>(null);
  const destMeniscusEdgeRef = useRef<SVGPathElement>(null);
  const destRippleRef = useRef<SVGEllipseElement>(null);
  const destRippleOuterRef = useRef<SVGEllipseElement>(null);

  const sourceWrapRef = useRef<HTMLDivElement>(null);
  const sourceLiquidGroupRef = useRef<SVGGElement>(null);
  const sourceNeckFlowRef = useRef<SVGPathElement>(null);
  const sourceMeniscusFillRef = useRef<SVGPathElement>(null);
  const sourceMeniscusEdgeRef = useRef<SVGPathElement>(null);
  const sourceTopLayerRef = useRef<SVGRectElement>(null);
  const sourceLowerLayerRefs = useRef<(SVGRectElement | null)[]>([]);
  const sourceLowerLineRefs = useRef<(SVGLineElement | null)[]>([]);
  const sourceSymbolRefs = useRef<(SVGTextElement | null)[]>([]);

  useLayoutEffect(() => {
    if (!transfer) return;
    const boardEl = boardRef.current;
    const rootEl = rootRef.current;
    if (!boardEl || !rootEl) {
      onCompleteRef.current(transfer.id);
      return;
    }

    const sourceRect = getRelativeSvgRect(boardEl, transfer.fromIndex);
    const destRect = getRelativeSvgRect(boardEl, transfer.toIndex);
    if (!sourceRect || !destRect) {
      onCompleteRef.current(transfer.id);
      return;
    }

    const boardRect = boardEl.getBoundingClientRect();
    if (streamSvgRef.current) {
      streamSvgRef.current.setAttribute('width', `${Math.ceil(boardRect.width)}`);
      streamSvgRef.current.setAttribute('height', `${Math.ceil(boardRect.height)}`);
      streamSvgRef.current.setAttribute(
        'viewBox',
        `0 0 ${Math.max(1, boardRect.width)} ${Math.max(1, boardRect.height)}`,
      );
    }

    if (destSvgRef.current) {
      destSvgRef.current.style.left = `${destRect.left}px`;
      destSvgRef.current.style.top = `${destRect.top}px`;
      destSvgRef.current.style.width = `${destRect.width}px`;
      destSvgRef.current.style.height = `${destRect.height}px`;
    }

    if (sourceWrapRef.current) {
      sourceWrapRef.current.style.left = `${sourceRect.left}px`;
      sourceWrapRef.current.style.top = `${sourceRect.top}px`;
      sourceWrapRef.current.style.width = `${sourceRect.width}px`;
      sourceWrapRef.current.style.height = `${sourceRect.height}px`;
      sourceWrapRef.current.style.transformOrigin = `${(WATER_BOTTLE_SVG.pivotX / WATER_BOTTLE_SVG.viewBoxWidth) * 100}% ${(WATER_BOTTLE_SVG.pivotY / WATER_BOTTLE_SVG.viewBoxHeight) * 100}%`;
    }

    const activeId = transfer.id;
    const lowerCount = transfer.sourceAfterLayers.length;
    const destBeforeCount = transfer.destBeforeLayers.length;
    const destBeforeSurfaceY = getWaterSurfaceSvgY(destBeforeCount, transfer.capacity);
    const layerHeightNormal = (WATER_BOTTLE_SVG.innerBottom - WATER_BOTTLE_SVG.innerTop) / Math.max(1, transfer.capacity);

    let rafId = 0;
    let cancelled = false;
    const startTime = performance.now();

    const applyFrame = (rawT: number) => {
      const frame = computeWaterPourFrame(rawT, transfer, sourceRect, destRect);
      const dx = frame.bottleX - sourceRect.left;
      const dy = frame.bottleY - sourceRect.top;

      // 1. Move & tilt travelling source bottle
      if (sourceWrapRef.current) {
        sourceWrapRef.current.style.transform = `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0) rotate(${frame.angleDeg.toFixed(2)}deg)`;
      }

      // 2. Gravity-level draining liquid inside travelling source bottle
      const angleRad = (frame.angleDeg * Math.PI) / 180;
      const tiltBlend = Math.min(1, Math.abs(Math.sin(angleRad)) * 1.15);
      const gravBounds = computeRotatedBoundsY(angleRad);
      const normalRangeBottom = WATER_BOTTLE_SVG.innerBottom;
      const normalRangeTop = WATER_BOTTLE_SVG.innerTop;
      const effectiveBottom = lerp(normalRangeBottom, gravBounds.maxY - 5, tiltBlend);
      const effectiveTop = lerp(normalRangeTop, gravBounds.minY + 12, tiltBlend);
      const effLayerHeight = Math.max(
        6,
        (effectiveBottom - effectiveTop) / Math.max(1, transfer.capacity),
      );
      const sourceSurfaceY = effectiveBottom - Math.max(0, frame.sourceLevelUnits) * effLayerHeight;

      if (sourceLiquidGroupRef.current) {
        sourceLiquidGroupRef.current.setAttribute(
          'transform',
          `rotate(${(-frame.angleDeg).toFixed(2)} ${WATER_BOTTLE_SVG.pivotX} ${WATER_BOTTLE_SVG.pivotY})`,
        );
      }

      // Draw stationary lower layers (always retained inside source)
      for (let i = 0; i < lowerCount; i += 1) {
        const yTop = effectiveBottom - (i + 1) * effLayerHeight;
        const rectEl = sourceLowerLayerRefs.current[i];
        if (rectEl) {
          rectEl.setAttribute('y', yTop.toFixed(1));
          rectEl.setAttribute('height', (i === 0 ? effLayerHeight + 60 : effLayerHeight + 1.2).toFixed(1));
        }
        const lineEl = sourceLowerLineRefs.current[i];
        if (lineEl) {
          lineEl.setAttribute('y1', yTop.toFixed(1));
          lineEl.setAttribute('y2', yTop.toFixed(1));
          lineEl.setAttribute('opacity', i === lowerCount - 1 && frame.sourceLevelUnits <= lowerCount + 0.02 ? '0' : '1');
        }
        const symEl = sourceSymbolRefs.current[i];
        if (symEl) {
          symEl.setAttribute('y', (yTop + effLayerHeight * 0.62).toFixed(1));
        }
      }

      // Draw top draining pour layer
      const pouringRemaining = Math.max(0, frame.sourceLevelUnits - lowerCount);
      if (sourceTopLayerRef.current) {
        if (pouringRemaining > 0.01) {
          const topLayerBottom = effectiveBottom - lowerCount * effLayerHeight;
          const topLayerHeight = pouringRemaining * effLayerHeight;
          const topLayerY = topLayerBottom - topLayerHeight;
          sourceTopLayerRef.current.setAttribute('y', topLayerY.toFixed(1));
          sourceTopLayerRef.current.setAttribute('height', (topLayerHeight + 1.4).toFixed(1));
          sourceTopLayerRef.current.setAttribute('opacity', '1');
        } else {
          sourceTopLayerRef.current.setAttribute('opacity', '0');
        }
      }

      // Source wavy liquid meniscus surface
      const sourceHasLiquid = frame.sourceLevelUnits > 0.05;
      if (sourceMeniscusFillRef.current && sourceMeniscusEdgeRef.current) {
        if (sourceHasLiquid) {
          const sWave = buildWavyMeniscusPath(-32, 128, sourceSurfaceY, frame.waveAmplitude * 0.72, frame.wavePhase + 0.9, 8);
          sourceMeniscusFillRef.current.setAttribute(
            'd',
            `${sWave} L 128 ${(sourceSurfaceY + 8).toFixed(1)} L -32 ${(sourceSurfaceY + 8).toFixed(1)} Z`,
          );
          sourceMeniscusEdgeRef.current.setAttribute('d', sWave);
          sourceMeniscusFillRef.current.setAttribute('opacity', '0.78');
          sourceMeniscusEdgeRef.current.setAttribute('opacity', '0.88');
        } else {
          sourceMeniscusFillRef.current.setAttribute('opacity', '0');
          sourceMeniscusEdgeRef.current.setAttribute('opacity', '0');
        }
      }

      // Inner neck flow tongue connecting the pouring top liquid seamlessly to the tilted glass lip
      if (sourceNeckFlowRef.current) {
        if (frame.streamActive && frame.streamOpacity > 0.04) {
          const neckD =
            frame.direction === 'right'
              ? 'M 42 54 Q 58 46 65 26 L 69 27 Q 65 56 54 68 Z'
              : 'M 54 54 Q 38 46 31 26 L 27 27 Q 31 56 42 68 Z';
          sourceNeckFlowRef.current.setAttribute('d', neckD);
          sourceNeckFlowRef.current.setAttribute('opacity', Math.min(1, frame.streamOpacity * 1.05).toFixed(3));
        } else {
          sourceNeckFlowRef.current.setAttribute('opacity', '0');
        }
      }

      // 3. Continuous curved liquid stream between tilted source mouth and rising destination surface
      if (streamGroupRef.current) {
        streamGroupRef.current.setAttribute('data-stream-active', frame.streamActive ? 'true' : 'false');
        streamGroupRef.current.setAttribute('opacity', frame.streamOpacity.toFixed(3));
      }

      if (frame.streamActive && frame.streamOpacity > 0.01) {
        const wobblePx = Math.sin(frame.wavePhase * 1.4) * 1.6;
        const { ribbon, highlight } = buildStreamRibbonPath(
          frame.spoutPoint.x,
          frame.spoutPoint.y,
          frame.impactPoint.x,
          frame.impactPoint.y + 1.5,
          frame.streamThickness * 1.12,
          frame.streamThickness * 0.78,
          wobblePx,
        );
        if (streamRibbonRef.current) {
          streamRibbonRef.current.setAttribute('d', ribbon);
        }
        if (streamHighlightRef.current) {
          streamHighlightRef.current.setAttribute('d', highlight);
          streamHighlightRef.current.setAttribute('stroke-width', Math.max(1.2, frame.streamThickness * 0.28).toFixed(2));
        }
        if (spoutBeadRef.current) {
          spoutBeadRef.current.setAttribute('cx', frame.spoutPoint.x.toFixed(1));
          spoutBeadRef.current.setAttribute('cy', frame.spoutPoint.y.toFixed(1));
          spoutBeadRef.current.setAttribute('rx', (frame.streamThickness * 0.65).toFixed(1));
          spoutBeadRef.current.setAttribute('ry', (frame.streamThickness * 0.48).toFixed(1));
        }

        // Subtle impact droplets (kept refined, not noisy particles)
        const dPhase = (rawT * 7.5) % 1;
        const dropConfigs: Array<[SVGCircleElement | null, number, number, number]> = [
          [splashDrop1Ref.current, -10.5, 11, 2.0],
          [splashDrop2Ref.current, 9.5, 9, 1.7],
          [splashDrop3Ref.current, -4.5, 14, 1.4],
        ];
        for (let i = 0; i < dropConfigs.length; i += 1) {
          const [el, spreadX, peakY, radius] = dropConfigs[i];
          if (!el) continue;
          const localP = (dPhase + i * 0.34) % 1;
          const dropX = frame.impactPoint.x + spreadX * localP;
          const dropY = frame.impactPoint.y - Math.sin(localP * Math.PI) * peakY;
          el.setAttribute('cx', dropX.toFixed(1));
          el.setAttribute('cy', dropY.toFixed(1));
          el.setAttribute('r', (radius * (0.65 + (1 - localP) * 0.35)).toFixed(2));
          el.setAttribute('opacity', (Math.sin(localP * Math.PI) * 0.72 * frame.streamOpacity).toFixed(3));
        }
      }

      // 4. Destination bottle progressive fill + wavy meniscus + splash ripple
      const risingUnits = Math.max(0, frame.destLevelUnits - destBeforeCount);
      const destCurrentSurfaceY = Math.max(
        WATER_BOTTLE_SVG.innerTop - 4,
        destBeforeSurfaceY - risingUnits * layerHeightNormal,
      );
      const fillBottomY = destBeforeCount === 0 ? 176 : destBeforeSurfaceY + 1.5;
      const fillHeight = Math.max(0, fillBottomY - destCurrentSurfaceY);

      if (destFillRectRef.current) {
        destFillRectRef.current.setAttribute('y', destCurrentSurfaceY.toFixed(1));
        destFillRectRef.current.setAttribute('height', fillHeight.toFixed(1));
        destFillRectRef.current.setAttribute('opacity', risingUnits > 0.008 ? '1' : '0');
      }

      if (destMeniscusFillRef.current && destMeniscusEdgeRef.current) {
        if (risingUnits > 0.008 || frame.rippleIntensity > 0.05) {
          const dWave = buildWavyMeniscusPath(18, 78, destCurrentSurfaceY, frame.waveAmplitude, frame.wavePhase, 6);
          destMeniscusFillRef.current.setAttribute(
            'd',
            `${dWave} L 78 ${(destCurrentSurfaceY + 7).toFixed(1)} L 18 ${(destCurrentSurfaceY + 7).toFixed(1)} Z`,
          );
          destMeniscusEdgeRef.current.setAttribute('d', dWave);
          const vis = Math.min(1, Math.max(clamp01(risingUnits * 4), frame.rippleIntensity));
          destMeniscusFillRef.current.setAttribute('opacity', (vis * 0.78).toFixed(3));
          destMeniscusEdgeRef.current.setAttribute('opacity', (vis * 0.92).toFixed(3));
        } else {
          destMeniscusFillRef.current.setAttribute('opacity', '0');
          destMeniscusEdgeRef.current.setAttribute('opacity', '0');
        }
      }

      if (destRippleRef.current) {
        const pulse = (rawT * 5.2) % 1;
        destRippleRef.current.setAttribute('cy', destCurrentSurfaceY.toFixed(1));
        destRippleRef.current.setAttribute('rx', (6 + pulse * 17).toFixed(1));
        destRippleRef.current.setAttribute('ry', (1.8 + pulse * 3.1).toFixed(1));
        destRippleRef.current.setAttribute(
          'opacity',
          (frame.rippleIntensity * (1 - pulse * 0.75) * 0.85).toFixed(3),
        );
      }

      if (destRippleOuterRef.current) {
        const pulse2 = (rawT * 5.2 + 0.5) % 1;
        destRippleOuterRef.current.setAttribute('cy', destCurrentSurfaceY.toFixed(1));
        destRippleOuterRef.current.setAttribute('rx', (4 + pulse2 * 19).toFixed(1));
        destRippleOuterRef.current.setAttribute('ry', (1.3 + pulse2 * 3.4).toFixed(1));
        destRippleOuterRef.current.setAttribute(
          'opacity',
          (frame.rippleIntensity * (1 - pulse2 * 0.8) * 0.55).toFixed(3),
        );
      }
    };

    // Draw initial frame synchronously before first paint
    applyFrame(0);

    const tick = (now: number) => {
      if (cancelled) return;
      const elapsed = now - startTime;
      const rawT = clamp01(elapsed / Math.max(1, transfer.durationMs));
      applyFrame(rawT);

      if (rawT < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        onCompleteRef.current(activeId);
      }
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [transfer, boardRef]);

  if (!transfer) return null;

  const pourSwatch = PUZZLE_PALETTE[transfer.color];
  const streamGradId = `ws-stream-${overlayUid}`;
  const srcClipId = `ws-src-clip-${overlayUid}`;
  const dstClipId = `ws-dst-clip-${overlayUid}`;
  const glassWallId = gradientPrefix ? `${gradientPrefix}-glass-wall` : `ws-ovr-wall-${overlayUid}`;
  const glassShineId = gradientPrefix ? `${gradientPrefix}-glass-shine` : `ws-ovr-shine-${overlayUid}`;

  return (
    <div
      ref={rootRef}
      className="pointer-events-none absolute inset-0 z-30 overflow-visible"
      aria-hidden="true"
      data-testid="water-pour-overlay"
      data-transfer-id={transfer.id}
    >
      {/* 1. Destination progressive rising liquid + wavy meniscus + splash ripples */}
      <svg
        ref={destSvgRef}
        viewBox="0 0 96 190"
        className="pointer-events-none absolute overflow-visible"
      >
        <defs>
          <clipPath id={dstClipId}>
            <path d={BOTTLE_CONTOUR_PATH} />
          </clipPath>
          <linearGradient id={`ws-dst-liq-${overlayUid}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={pourSwatch.dark} />
            <stop offset="30%" stopColor={pourSwatch.base} />
            <stop offset="68%" stopColor={pourSwatch.light} stopOpacity="0.94" />
            <stop offset="100%" stopColor={pourSwatch.base} />
          </linearGradient>
        </defs>
        <g clipPath={`url(#${dstClipId})`}>
          <rect
            ref={destFillRectRef}
            x="16"
            y="166"
            width="64"
            height="0"
            fill={`url(#ws-dst-liq-${overlayUid})`}
            opacity="0"
          />
          <path
            ref={destMeniscusFillRef}
            d=""
            fill={pourSwatch.light}
            opacity="0"
          />
          <path
            ref={destMeniscusEdgeRef}
            d=""
            fill="none"
            stroke="rgba(255,255,255,0.62)"
            strokeWidth="1.6"
            strokeLinecap="round"
            opacity="0"
          />
          <ellipse
            ref={destRippleRef}
            cx="48"
            cy="150"
            rx="12"
            ry="2.6"
            fill="none"
            stroke={pourSwatch.light}
            strokeWidth="1.8"
            opacity="0"
          />
          <ellipse
            ref={destRippleOuterRef}
            cx="48"
            cy="150"
            rx="15"
            ry="3"
            fill="none"
            stroke="rgba(255,255,255,0.65)"
            strokeWidth="1.2"
            opacity="0"
          />
        </g>
        {/* Subtle glass front specular overlay so rising water sits convincingly behind glass */}
        <path
          d="M27 68 V150 C27 156 30 161 35 164"
          fill="none"
          stroke={gradientPrefix ? `url(#${glassShineId})` : 'rgba(255,255,255,0.34)'}
          strokeWidth="3.2"
          strokeLinecap="round"
          opacity="0.72"
        />
      </svg>

      {/* 2. Continuous curved liquid stream + specular highlight + subtle splash droplets */}
      <svg
        ref={streamSvgRef}
        className="pointer-events-none absolute top-0 left-0 overflow-visible"
      >
        <defs>
          <linearGradient id={streamGradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={pourSwatch.light} stopOpacity="0.98" />
            <stop offset="52%" stopColor={pourSwatch.base} stopOpacity="0.96" />
            <stop offset="100%" stopColor={pourSwatch.light} stopOpacity="0.92" />
          </linearGradient>
        </defs>
        <g ref={streamGroupRef} opacity="0" data-stream-active="false">
          <path
            ref={streamRibbonRef}
            d=""
            fill={`url(#${streamGradId})`}
            stroke={pourSwatch.light}
            strokeWidth="0.9"
            strokeOpacity="0.65"
          />
          <path
            ref={streamHighlightRef}
            d=""
            fill="none"
            stroke="rgba(255,255,255,0.65)"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <ellipse
            ref={spoutBeadRef}
            cx="0"
            cy="0"
            rx="4"
            ry="3"
            fill={pourSwatch.light}
          />
          <circle ref={splashDrop1Ref} cx="0" cy="0" r="1.8" fill={pourSwatch.light} opacity="0" />
          <circle ref={splashDrop2Ref} cx="0" cy="0" r="1.5" fill="rgba(255,255,255,0.85)" opacity="0" />
          <circle ref={splashDrop3Ref} cx="0" cy="0" r="1.3" fill={pourSwatch.light} opacity="0" />
        </g>
      </svg>

      {/* 3. Travelling tilted draining source bottle */}
      <div
        ref={sourceWrapRef}
        className="pointer-events-none absolute will-change-transform"
      >
        <svg
          viewBox="0 0 96 190"
          className="w-full h-full overflow-visible drop-shadow-[0_18px_28px_rgba(3,7,24,0.62)]"
        >
          <defs>
            <clipPath id={srcClipId}>
              <path d={BOTTLE_CONTOUR_PATH} />
            </clipPath>
            {!gradientPrefix && (
              <>
                <linearGradient id={glassWallId} x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="rgba(255,255,255,0.34)" />
                  <stop offset="22%" stopColor="rgba(255,255,255,0.08)" />
                  <stop offset="78%" stopColor="rgba(255,255,255,0.04)" />
                  <stop offset="100%" stopColor="rgba(255,255,255,0.24)" />
                </linearGradient>
                <linearGradient id={glassShineId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="rgba(255,255,255,0.48)" />
                  <stop offset="50%" stopColor="rgba(255,255,255,0.12)" />
                  <stop offset="100%" stopColor="rgba(255,255,255,0.28)" />
                </linearGradient>
              </>
            )}
            <linearGradient id={`ws-src-pour-${overlayUid}`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor={pourSwatch.dark} />
              <stop offset="32%" stopColor={pourSwatch.base} />
              <stop offset="68%" stopColor={pourSwatch.light} stopOpacity="0.92" />
              <stop offset="100%" stopColor={pourSwatch.base} />
            </linearGradient>
          </defs>

          {/* Bottle interior glass tint */}
          <path d={BOTTLE_CONTOUR_PATH} fill="rgba(12, 18, 44, 0.52)" />

          {/* Gravity-leveled liquid layers clipped cleanly inside the moving bottle */}
          <g clipPath={`url(#${srcClipId})`}>
            <g ref={sourceLiquidGroupRef}>
              {transfer.sourceAfterLayers.map((colorId, idx) => {
                const swatch = PUZZLE_PALETTE[colorId];
                const gradId = gradientPrefix
                  ? `${gradientPrefix}-liq-${colorId}`
                  : undefined;
                return (
                  <g key={`src-low-${colorId}-${idx}`}>
                    <rect
                      ref={(el) => {
                        sourceLowerLayerRefs.current[idx] = el;
                      }}
                      x="-48"
                      y="130"
                      width="192"
                      height="32"
                      fill={gradId ? `url(#${gradId})` : swatch.base}
                    />
                    <line
                      ref={(el) => {
                        sourceLowerLineRefs.current[idx] = el;
                      }}
                      x1="-48"
                      y1="130"
                      x2="144"
                      y2="130"
                      stroke="rgba(255,255,255,0.22)"
                      strokeWidth="1"
                    />
                    {showColorSymbols && (
                      <text
                        ref={(el) => {
                          sourceSymbolRefs.current[idx] = el;
                        }}
                        x="48"
                        y="148"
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

              {/* Top pouring liquid section draining progressively */}
              <rect
                ref={sourceTopLayerRef}
                x="-48"
                y="80"
                width="192"
                height="40"
                fill={`url(#ws-src-pour-${overlayUid})`}
              />

              {/* Wavy gravity-level meniscus on source surface */}
              <path
                ref={sourceMeniscusFillRef}
                d=""
                fill={pourSwatch.light}
                opacity="0.78"
              />
              <path
                ref={sourceMeniscusEdgeRef}
                d=""
                fill="none"
                stroke="rgba(255,255,255,0.68)"
                strokeWidth="1.7"
                strokeLinecap="round"
                opacity="0.88"
              />
            </g>
            {/* Inner neck liquid ribbon feeding the tilted lip during active pouring */}
            <path
              ref={sourceNeckFlowRef}
              d=""
              fill={`url(#ws-src-pour-${overlayUid})`}
              opacity="0"
            />
          </g>

          {/* Outer glass wall + active pour rim */}
          <path
            d={BOTTLE_CONTOUR_PATH}
            fill={`url(#${glassWallId})`}
            stroke="rgba(125,211,252,0.95)"
            strokeWidth="2.4"
          />

          {/* Flared glass lip */}
          <rect
            x="26"
            y="24"
            width="44"
            height="9"
            rx="4.5"
            fill="rgba(226, 232, 240, 0.2)"
            stroke="rgba(125,211,252,0.92)"
            strokeWidth="1.8"
          />

          {/* Specular glass reflection streaks */}
          <path
            d="M27 68 V150 C27 156 30 161 35 164"
            fill="none"
            stroke={`url(#${glassShineId})`}
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <path
            d="M68 72 V146"
            fill="none"
            stroke="rgba(255,255,255,0.18)"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
      </div>
    </div>
  );
};
