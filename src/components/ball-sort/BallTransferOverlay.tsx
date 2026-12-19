import React, { useId, useLayoutEffect, useRef } from 'react';
import {
  BALL_TUBE_SVG,
  clamp01,
  computeBallTransferFrame,
  type ActiveBallTransfer,
  type Rect2D,
} from '../../game/shared/transferAnimation';
import { PUZZLE_PALETTE } from '../../types/game';

interface BallTransferOverlayProps {
  transfer: ActiveBallTransfer | null;
  boardRef: React.RefObject<HTMLDivElement | null>;
  showColorSymbols: boolean;
  onComplete: (transferId: number) => void;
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

/**
 * High-precision 60fps overlay animating a single travelling glossy ball along a curved Bézier arc.
 * Updates DOM transforms directly via requestAnimationFrame with zero per-frame React re-renders.
 */
export const BallTransferOverlay: React.FC<BallTransferOverlayProps> = ({
  transfer,
  boardRef,
  showColorSymbols,
  onComplete,
}) => {
  const overlayUid = useId().replace(/:/g, '');
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const rootRef = useRef<HTMLDivElement>(null);
  const ballWrapRef = useRef<HTMLDivElement>(null);
  const ballSpinRef = useRef<SVGGElement>(null);
  const shadowRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!transfer) return;
    const boardEl = boardRef.current;
    const rootEl = rootRef.current;
    const ballWrapEl = ballWrapRef.current;
    if (!boardEl || !rootEl || !ballWrapEl) {
      onCompleteRef.current(transfer.id);
      return;
    }

    const sourceRect = getRelativeSvgRect(boardEl, transfer.fromIndex);
    const destRect = getRelativeSvgRect(boardEl, transfer.toIndex);
    if (!sourceRect || !destRect) {
      onCompleteRef.current(transfer.id);
      return;
    }

    const diameterPx =
      ((BALL_TUBE_SVG.ballRadius * 2) / BALL_TUBE_SVG.viewBoxWidth) * sourceRect.width;
    const radiusPx = diameterPx * 0.5;
    ballWrapEl.style.width = `${diameterPx}px`;
    ballWrapEl.style.height = `${diameterPx}px`;

    if (shadowRef.current) {
      shadowRef.current.style.width = `${diameterPx * 1.05}px`;
      shadowRef.current.style.height = `${Math.max(6, diameterPx * 0.24)}px`;
    }

    const activeId = transfer.id;
    let rafId = 0;
    let cancelled = false;
    const startTime = performance.now();

    const applyFrame = (rawT: number) => {
      const frame = computeBallTransferFrame(rawT, transfer, sourceRect, destRect);
      rootEl.setAttribute('data-transfer-phase', frame.phase);

      ballWrapEl.style.opacity = frame.opacity.toFixed(3);
      ballWrapEl.style.transform = `translate3d(${(frame.center.x - radiusPx).toFixed(2)}px, ${(frame.center.y - radiusPx).toFixed(2)}px, 0) scale(${frame.scaleX.toFixed(3)}, ${frame.scaleY.toFixed(3)})`;

      if (ballSpinRef.current) {
        ballSpinRef.current.setAttribute(
          'transform',
          `rotate(${frame.rotationDeg.toFixed(1)} 20 20)`,
        );
      }

      if (shadowRef.current) {
        const sW = diameterPx * 1.05;
        const sH = Math.max(6, diameterPx * 0.24);
        shadowRef.current.style.opacity = frame.shadowOpacity.toFixed(3);
        shadowRef.current.style.transform = `translate3d(${(frame.center.x - sW * 0.5).toFixed(2)}px, ${(frame.shadowY - sH * 0.5).toFixed(2)}px, 0) scale(${frame.shadowScale.toFixed(3)})`;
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

  const swatch = PUZZLE_PALETTE[transfer.color];
  const gradId = `bs-ovr-ball-${overlayUid}`;

  return (
    <div
      ref={rootRef}
      className="pointer-events-none absolute inset-0 z-30 overflow-visible"
      aria-hidden="true"
      data-testid="ball-transfer-overlay"
      data-transfer-id={transfer.id}
      data-transfer-phase="depart"
    >
      {/* Subtle travelling floor shadow synced beneath the curved arc */}
      <div
        ref={shadowRef}
        className="pointer-events-none absolute top-0 left-0 rounded-full bg-slate-950/75 will-change-transform"
        style={{ filter: 'blur(3px)' }}
      />

      {/* Single glossy travelling sphere */}
      <div
        ref={ballWrapRef}
        className="pointer-events-none absolute top-0 left-0 will-change-transform"
      >
        <svg viewBox="0 0 40 40" className="w-full h-full overflow-visible drop-shadow-[0_10px_18px_rgba(3,7,24,0.45)]">
          <defs>
            <radialGradient id={gradId} cx="34%" cy="28%" r="68%">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.94" />
              <stop offset="22%" stopColor={swatch.light} />
              <stop offset="62%" stopColor={swatch.base} />
              <stop offset="100%" stopColor={swatch.dark} />
            </radialGradient>
          </defs>

          {/* Subtle ambient halo matching sphere color */}
          <circle cx="20" cy="20" r="19" fill={swatch.glow} opacity="0.45" />

          {/* Rotating sphere body + micro sheen band so spin is perceptible */}
          <g ref={ballSpinRef}>
            <circle
              cx="20"
              cy="20"
              r="18"
              fill={`url(#${gradId})`}
              stroke="rgba(255,255,255,0.28)"
              strokeWidth="0.9"
            />
            <path
              d="M 8 24 A 13 13 0 0 0 30 28"
              fill="none"
              stroke="rgba(255,255,255,0.16)"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </g>

          {/* Fixed top-left specular highlight so scene lighting stays grounded */}
          <ellipse
            cx="13.2"
            cy="12.6"
            rx="5.4"
            ry="3.3"
            transform="rotate(-28 13.2 12.6)"
            fill="rgba(255,255,255,0.72)"
          />

          {/* Upright colorblind symbol */}
          {showColorSymbols && (
            <text
              x="20"
              y="24.8"
              textAnchor="middle"
              fontSize="13.5"
              fontWeight="700"
              fill="#ffffff"
              stroke="rgba(8,12,30,0.68)"
              strokeWidth="2.6"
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
