import React, { useId, useLayoutEffect, useRef } from 'react';
import {
  BALL_TUBE_SVG,
  clamp01,
  computeBallTransferDistancePx,
  computeBallTransferDurationFromRects,
  computeBallTransferFrame,
  toBoardLocalRect,
  type ActiveBallTransfer,
  type Rect2D,
} from '../../game/shared/transferAnimation';
import { PUZZLE_PALETTE } from '../../types/game';
import { getBallSkin } from '../../profile/gameplayCosmetics';
import { BallSkinDecorOverlay } from '../shared/GameplayCosmeticSvgParts';

interface BallTransferOverlayProps {
  transfer?: ActiveBallTransfer | null;
  transfers?: readonly ActiveBallTransfer[];
  boardRef: React.RefObject<HTMLDivElement | null>;
  showColorSymbols: boolean;
  ballSkinId?: string;
  onComplete: (transferId: number) => void;
}

const OVERLAY_SPHERE_RADIUS = 18;
const OVERLAY_VIEWBOX_HALF = 20;
const SPHERE_BOX_SCALE = OVERLAY_VIEWBOX_HALF / OVERLAY_SPHERE_RADIUS;
const BALL_SKIN_HIGHLIGHT_SCALE = OVERLAY_SPHERE_RADIUS / 15.2;

function getRelativeSvgRect(boardEl: HTMLElement, index: number): Rect2D | null {
  const svgEl = boardEl.querySelector<SVGSVGElement>(`[data-container-index="${index}"] svg`);
  if (!svgEl) return null;
  const boardRect = boardEl.getBoundingClientRect();
  const rect = svgEl.getBoundingClientRect();
  const layoutWidth = boardEl.clientWidth || boardEl.offsetWidth;
  const layoutHeight = boardEl.clientHeight || boardEl.offsetHeight;
  return toBoardLocalRect(boardRect, rect, layoutWidth, layoutHeight);
}

interface BallTransferItemProps {
  transfer: ActiveBallTransfer;
  boardRef: React.RefObject<HTMLDivElement | null>;
  showColorSymbols: boolean;
  ballSkinId?: string;
  onComplete: (transferId: number) => void;
}

const BallTransferItem: React.FC<BallTransferItemProps> = ({
  transfer,
  boardRef,
  showColorSymbols,
  ballSkinId,
  onComplete,
}) => {
  const overlayUid = useId().replace(/:/g, '');
  const ballSkin = getBallSkin(ballSkinId);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const rootRef = useRef<HTMLDivElement>(null);
  const ballWrapRef = useRef<HTMLDivElement>(null);
  const ballSpinRef = useRef<SVGGElement>(null);
  const sheenPathRef = useRef<SVGPathElement>(null);
  const shadowRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const boardEl = boardRef.current;
    const rootEl = rootRef.current;
    const ballWrapEl = ballWrapRef.current;
    if (!boardEl || !rootEl || !ballWrapEl) {
      onCompleteRef.current(transfer.id);
      return;
    }

    let sourceRect = getRelativeSvgRect(boardEl, transfer.fromIndex);
    let destRect = getRelativeSvgRect(boardEl, transfer.toIndex);
    if (!sourceRect || !destRect) {
      onCompleteRef.current(transfer.id);
      return;
    }

    let diameterPx = 0;
    let boxSizePx = 0;
    let boxHalfPx = 0;
    let shadowWidthPx = 0;
    let shadowHeightPx = 0;
    let durationMs = transfer.durationMs;

    const syncMetrics = (src: Rect2D, dst: Rect2D) => {
      diameterPx =
        ((BALL_TUBE_SVG.ballRadius * 2) / BALL_TUBE_SVG.viewBoxWidth) * src.width;
      // Scale box by 20/18 so the SVG circle (r=18 in viewBox 40x40) matches
      // the exact rendered sphere diameter inside BallTubeSvg with zero size pop.
      boxSizePx = diameterPx * SPHERE_BOX_SCALE;
      boxHalfPx = boxSizePx * 0.5;
      shadowWidthPx = diameterPx * 1.18;
      shadowHeightPx = Math.max(7, diameterPx * 0.3);

      ballWrapEl.style.width = `${boxSizePx.toFixed(2)}px`;
      ballWrapEl.style.height = `${boxSizePx.toFixed(2)}px`;

      if (shadowRef.current) {
        shadowRef.current.style.width = `${shadowWidthPx.toFixed(2)}px`;
        shadowRef.current.style.height = `${shadowHeightPx.toFixed(2)}px`;
      }

      const distancePx = computeBallTransferDistancePx(src, dst);
      durationMs = computeBallTransferDurationFromRects(src, dst);
      rootEl.setAttribute('data-transfer-distance', Math.round(distancePx).toString());
      rootEl.setAttribute('data-transfer-duration', durationMs.toString());
    };

    syncMetrics(sourceRect, destRect);

    const activeId = transfer.id;
    let rafId = 0;
    let cancelled = false;
    let geometryDirty = false;
    const startTime = performance.now();

    const markGeometryDirty = () => {
      geometryDirty = true;
    };

    const remeasureGeometry = (): boolean => {
      const nextSource = getRelativeSvgRect(boardEl, transfer.fromIndex);
      const nextDest = getRelativeSvgRect(boardEl, transfer.toIndex);
      if (!nextSource || !nextDest) {
        return false;
      }
      sourceRect = nextSource;
      destRect = nextDest;
      syncMetrics(sourceRect, destRect);
      geometryDirty = false;
      return true;
    };

    const applyFrame = (rawT: number) => {
      if (!sourceRect || !destRect) return;
      const frame = computeBallTransferFrame(rawT, transfer, sourceRect, destRect);
      rootEl.setAttribute('data-transfer-phase', frame.phase);

      ballWrapEl.style.opacity = frame.opacity.toFixed(3);
      ballWrapEl.style.transform = `translate3d(${(frame.center.x - boxHalfPx).toFixed(2)}px, ${(frame.center.y - boxHalfPx).toFixed(2)}px, 0) scale(${frame.scaleX.toFixed(3)}, ${frame.scaleY.toFixed(3)})`;

      if (ballSpinRef.current) {
        ballSpinRef.current.setAttribute(
          'transform',
          `rotate(${frame.rotationDeg.toFixed(1)} 20 20)`,
        );
      }

      if (sheenPathRef.current) {
        sheenPathRef.current.setAttribute('opacity', frame.sheenOpacity.toFixed(3));
      }

      if (shadowRef.current) {
        shadowRef.current.style.opacity = frame.shadowOpacity.toFixed(3);
        shadowRef.current.style.transform = `translate3d(${(frame.center.x - shadowWidthPx * 0.5).toFixed(2)}px, ${(frame.shadowY - shadowHeightPx * 0.5).toFixed(2)}px, 0) scale(${frame.shadowScale.toFixed(3)})`;
      }
    };

    // Draw initial frame synchronously before first paint
    applyFrame(0);

    const tick = (now: number) => {
      if (cancelled) return;
      if (geometryDirty && !remeasureGeometry()) {
        onCompleteRef.current(activeId);
        return;
      }
      const elapsed = now - startTime;
      const rawT = clamp01(elapsed / Math.max(1, durationMs));
      applyFrame(rawT);

      if (rawT < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        onCompleteRef.current(activeId);
      }
    };

    window.addEventListener('resize', markGeometryDirty, { passive: true });
    window.addEventListener('orientationchange', markGeometryDirty, { passive: true });
    window.addEventListener('scroll', markGeometryDirty, { passive: true, capture: true });

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(markGeometryDirty);
      resizeObserver.observe(boardEl);
    }

    rafId = window.requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
      window.removeEventListener('resize', markGeometryDirty);
      window.removeEventListener('orientationchange', markGeometryDirty);
      window.removeEventListener('scroll', markGeometryDirty, { capture: true });
      resizeObserver?.disconnect();
    };
  }, [transfer, boardRef]);

  const swatch = PUZZLE_PALETTE[transfer.color];
  const gradId = `bs-ovr-ball-${overlayUid}`;
  const shadowGradId = `bs-ovr-shadow-${overlayUid}`;

  return (
    <div
      ref={rootRef}
      className="pointer-events-none absolute inset-0 z-30 overflow-visible"
      aria-hidden="true"
      data-testid="ball-transfer-overlay"
      data-transfer-id={transfer.id}
      data-transfer-phase="depart"
    >
      {/* Lightweight radial-gradient shadow (no CSS blur filter repaints on mobile GPUs) */}
      <div
        ref={shadowRef}
        className="pointer-events-none absolute top-0 left-0 rounded-full will-change-transform"
        style={{
          background: `radial-gradient(ellipse at center, rgba(4,6,22,0.72) 0%, rgba(4,6,22,0.34) 48%, rgba(4,6,22,0) 76%)`,
        }}
      />

      {/* Single glossy travelling sphere (no SVG drop-shadow filter on animating layer) */}
      <div
        ref={ballWrapRef}
        className="pointer-events-none absolute top-0 left-0 will-change-transform"
      >
        <svg viewBox="0 0 40 40" className="w-full h-full overflow-visible">
          <defs>
            <radialGradient
              id={gradId}
              cx={ballSkin.gradientCx}
              cy={ballSkin.gradientCy}
              r={ballSkin.gradientR}
            >
              <stop offset="0%" stopColor="#ffffff" stopOpacity={ballSkin.highlightCoreOpacity} />
              <stop offset="22%" stopColor={swatch.light} />
              <stop offset="62%" stopColor={swatch.base} />
              <stop offset="100%" stopColor={swatch.dark} />
            </radialGradient>
            <radialGradient id={shadowGradId} cx="50%" cy="50%" r="50%">
              <stop offset="68%" stopColor="rgba(3,7,24,0.34)" />
              <stop offset="100%" stopColor="rgba(3,7,24,0)" />
            </radialGradient>
          </defs>

          {/* Soft baked-in depth shadow + ambient sphere halo */}
          <circle cx="20" cy="21.6" r="21.5" fill={`url(#${shadowGradId})`} />
          <circle cx="20" cy="20" r="19.5" fill={swatch.glow} opacity="0.38" />

          {/* Rotating sphere body + micro sheen band that fades seamlessly to 0 on landing */}
          <g ref={ballSpinRef}>
            <circle
              cx="20"
              cy="20"
              r="18"
              fill={`url(#${gradId})`}
              stroke={ballSkin.rimStroke}
              strokeWidth={ballSkin.rimStrokeWidth}
            />
            <path
              ref={sheenPathRef}
              d="M 8 24 A 13 13 0 0 0 30 28"
              fill="none"
              stroke="rgba(255,255,255,0.2)"
              strokeWidth="1.6"
              strokeLinecap="round"
              opacity="0"
            />
          </g>

          {/* Fixed ball skin decorative overlay (always strictly beneath colorblind symbol) */}
          <BallSkinDecorOverlay skin={ballSkin} cx={20} cy={20} radius={18} />

          {/* Fixed top-left specular highlight matched to BallTubeSvg lighting */}
          <ellipse
            cx="13.1"
            cy="12.7"
            rx={ballSkin.specHighlightRx * BALL_SKIN_HIGHLIGHT_SCALE}
            ry={ballSkin.specHighlightRy * BALL_SKIN_HIGHLIGHT_SCALE}
            transform="rotate(-28 13.1 12.7)"
            fill="#ffffff"
            opacity={ballSkin.specHighlightOpacity}
          />

          {/* Upright colorblind symbol matched to BallTubeSvg proportions */}
          {showColorSymbols && (
            <text
              x="20"
              y="24.9"
              textAnchor="middle"
              fontSize="13.6"
              fontWeight="700"
              fill="#ffffff"
              stroke="rgba(8,12,30,0.65)"
              strokeWidth="2.8"
              paintOrder="stroke"
            >
              {swatch.symbol}
            </text>
          )}
        </svg>
      </div>
    </div>
  );
};

/**
 * High-precision 60fps overlay animating one or more travelling glossy balls along
 * curved Bézier arcs. Updates DOM transforms directly via requestAnimationFrame with
 * zero per-frame React re-renders and responsive geometry tracking.
 */
export const BallTransferOverlay: React.FC<BallTransferOverlayProps> = ({
  transfer = null,
  transfers,
  boardRef,
  showColorSymbols,
  ballSkinId,
  onComplete,
}) => {
  const activeList = transfers ?? (transfer ? [transfer] : []);
  if (activeList.length === 0) return null;

  return (
    <>
      {activeList.map((item) => (
        <BallTransferItem
          key={item.id}
          transfer={item}
          boardRef={boardRef}
          showColorSymbols={showColorSymbols}
          ballSkinId={ballSkinId}
          onComplete={onComplete}
        />
      ))}
    </>
  );
};
