import type { PuzzleColorId } from '../../types/game';

export interface Point2D {
  x: number;
  y: number;
}

export interface Rect2D {
  left: number;
  top: number;
  width: number;
  height: number;
}

export type TransferDirection = 'left' | 'right';

export interface ActiveWaterPourTransfer {
  id: number;
  fromIndex: number;
  toIndex: number;
  color: PuzzleColorId;
  amount: number;
  capacity: number;
  sourceBeforeLayers: PuzzleColorId[];
  sourceAfterLayers: PuzzleColorId[];
  destBeforeLayers: PuzzleColorId[];
  destAfterLayers: PuzzleColorId[];
  durationMs: number;
}

export interface ActiveBallTransfer {
  id: number;
  fromIndex: number;
  toIndex: number;
  color: PuzzleColorId;
  capacity: number;
  fromBallIndex: number;
  toBallIndex: number;
  wasSourceSelected: boolean;
  durationMs: number;
}

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function easeOutCubic(t: number): number {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3);
}

export function easeInCubic(t: number): number {
  const x = clamp01(t);
  return x * x * x;
}

export function easeOutBack(t: number, overshoot = 1.45): number {
  const x = clamp01(t);
  const c3 = overshoot + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + overshoot * Math.pow(x - 1, 2);
}

export const WATER_POUR_MIN_DURATION_MS = 640;
export const WATER_POUR_MAX_DURATION_MS = 925;
export const MAX_CONCURRENT_WATER_POURS = 3;

export function computeWaterPourDurationMs(amount: number): number {
  const safeAmount = Math.max(1, Math.min(4, Math.round(amount)));
  return WATER_POUR_MIN_DURATION_MS + (safeAmount - 1) * 95;
}

/**
 * Computes the victory modal reveal delay so 3-unit (830ms) and 4-unit (925ms)
 * pours finish completely before the modal opens, while keeping reduced motion immediate.
 */
export function computeWaterVictoryDelayMs(
  durationMs: number,
  reducedMotion: boolean,
): number {
  if (reducedMotion) return 20;
  const safeDuration = Number.isFinite(durationMs)
    ? Math.max(WATER_POUR_MIN_DURATION_MS, Math.round(durationMs))
    : WATER_POUR_MIN_DURATION_MS;
  return safeDuration + 40;
}

export const BALL_TRANSFER_MIN_DURATION_MS = 460;
export const BALL_TRANSFER_MAX_DURATION_MS = 620;
export const MAX_CONCURRENT_BALL_TRANSFERS = 3;

export function isValidRect2D(rect: Rect2D | null | undefined): rect is Rect2D {
  return Boolean(
    rect &&
      Number.isFinite(rect.left) &&
      Number.isFinite(rect.top) &&
      Number.isFinite(rect.width) &&
      Number.isFinite(rect.height) &&
      rect.width > 0 &&
      rect.height > 0,
  );
}

export interface LocalScale2D {
  scaleX: number;
  scaleY: number;
}

/**
 * Computes the visual-to-layout scale ratio applied to a board container (for example
 * under desktop CSS `zoom` or a transformed ancestor). Returns `{ 1, 1 }` when unscaled
 * or if layout dimensions are unavailable, keeping mobile coordinates bit-for-bit identical.
 */
export function computeBoardLocalScale(
  boardVisualRect: Rect2D | null | undefined,
  boardLayoutWidth: number,
  boardLayoutHeight: number,
): LocalScale2D {
  if (
    !isValidRect2D(boardVisualRect) ||
    !Number.isFinite(boardLayoutWidth) ||
    !Number.isFinite(boardLayoutHeight) ||
    boardLayoutWidth <= 0 ||
    boardLayoutHeight <= 0
  ) {
    return { scaleX: 1, scaleY: 1 };
  }
  const scaleX = boardVisualRect.width / boardLayoutWidth;
  const scaleY = boardVisualRect.height / boardLayoutHeight;
  if (!Number.isFinite(scaleX) || !Number.isFinite(scaleY) || scaleX <= 0 || scaleY <= 0) {
    return { scaleX: 1, scaleY: 1 };
  }
  // Ignore sub-pixel rounding noise so unzoomed desktop and mobile layouts remain untouched.
  return {
    scaleX: Math.abs(scaleX - 1) < 0.005 ? 1 : scaleX,
    scaleY: Math.abs(scaleY - 1) < 0.005 ? 1 : scaleY,
  };
}

/**
 * Converts a target element's viewport DOMRect into the board element's local CSS layout
 * coordinate space, preventing double-scaling when a desktop browser or ancestor applies
 * CSS `zoom` or a `transform: scale(...)`.
 */
export function toBoardLocalRect(
  boardVisualRect: Rect2D | null | undefined,
  targetVisualRect: Rect2D | null | undefined,
  boardLayoutWidth: number,
  boardLayoutHeight: number,
): Rect2D | null {
  if (!isValidRect2D(boardVisualRect) || !isValidRect2D(targetVisualRect)) {
    return null;
  }
  const { scaleX, scaleY } = computeBoardLocalScale(
    boardVisualRect,
    boardLayoutWidth,
    boardLayoutHeight,
  );
  const local: Rect2D = {
    left: (targetVisualRect.left - boardVisualRect.left) / scaleX,
    top: (targetVisualRect.top - boardVisualRect.top) / scaleY,
    width: targetVisualRect.width / scaleX,
    height: targetVisualRect.height / scaleY,
  };
  return isValidRect2D(local) ? local : null;
}

/**
 * Computes Euclidean pixel distance between the centers of two tube DOM rectangles.
 * Supports single-row, compact, mobile, and wrapped multi-row layouts safely.
 */
export function computeBallTransferDistancePx(
  sourceRect: Rect2D | null | undefined,
  destRect: Rect2D | null | undefined,
): number {
  if (!isValidRect2D(sourceRect) || !isValidRect2D(destRect)) {
    return 0;
  }
  const sourceCenterX = sourceRect.left + sourceRect.width * 0.5;
  const sourceCenterY = sourceRect.top + sourceRect.height * 0.5;
  const destCenterX = destRect.left + destRect.width * 0.5;
  const destCenterY = destRect.top + destRect.height * 0.5;
  const dist = Math.hypot(destCenterX - sourceCenterX, destCenterY - sourceCenterY);
  return Number.isFinite(dist) ? Math.max(0, dist) : 0;
}

export function computeBallTransferDurationMs(distancePx: number): number {
  const safeDist = Number.isFinite(distancePx) ? Math.max(0, distancePx) : 0;
  return Math.round(
    Math.min(
      BALL_TRANSFER_MAX_DURATION_MS,
      Math.max(BALL_TRANSFER_MIN_DURATION_MS, 440 + safeDist * 0.24),
    ),
  );
}

/**
 * Computes Ball Sort travel duration from measured source and destination DOM rectangles.
 */
export function computeBallTransferDurationFromRects(
  sourceRect: Rect2D | null | undefined,
  destRect: Rect2D | null | undefined,
): number {
  return computeBallTransferDurationMs(
    computeBallTransferDistancePx(sourceRect, destRect),
  );
}

/**
 * Computes the Ball Sort victory modal reveal delay so wrapped multi-row and
 * long-distance transfers finish landing before the modal opens, while keeping
 * reduced motion immediate.
 */
export function computeBallVictoryDelayMs(
  durationMs: number,
  reducedMotion: boolean,
): number {
  if (reducedMotion) return 20;
  const safeDuration = Number.isFinite(durationMs)
    ? Math.max(BALL_TRANSFER_MIN_DURATION_MS, Math.round(durationMs))
    : BALL_TRANSFER_MIN_DURATION_MS;
  return Math.min(safeDuration + 40, BALL_TRANSFER_MAX_DURATION_MS + 60);
}

/**
 * Water bottle SVG coordinate constants (matches WaterBottleSvg viewBox="0 0 96 190").
 */
export const WATER_BOTTLE_SVG = {
  viewBoxWidth: 96,
  viewBoxHeight: 190,
  pivotX: 48,
  pivotY: 96,
  rimCenterX: 48,
  rimCenterY: 28,
  rimLeftX: 30,
  rimRightX: 66,
  innerBottom: 166,
  innerTop: 50,
} as const;

/**
 * Ball tube SVG coordinate constants (matches BallTubeSvg viewBox="0 0 88 190").
 */
export const BALL_TUBE_SVG = {
  viewBoxWidth: 88,
  viewBoxHeight: 190,
  centerX: 44,
  rimTopY: 24,
  ballRadius: 15.2,
  bottomCenterY: 154,
  stepY: 15.2 * 2 + 2.2,
  selectedLiftY: 8,
} as const;

export function getWaterSurfaceSvgY(layerCount: number, capacity: number): number {
  const safeCap = Math.max(1, capacity);
  const layerHeight = (WATER_BOTTLE_SVG.innerBottom - WATER_BOTTLE_SVG.innerTop) / safeCap;
  return Math.max(
    WATER_BOTTLE_SVG.innerTop - 4,
    WATER_BOTTLE_SVG.innerBottom - Math.max(0, layerCount) * layerHeight,
  );
}

export function getBallCenterSvgY(ballIndex: number): number {
  return BALL_TUBE_SVG.bottomCenterY - Math.max(0, ballIndex) * BALL_TUBE_SVG.stepY;
}

export function mapSvgPointToRect(
  rect: Rect2D,
  svgX: number,
  svgY: number,
  viewBoxWidth: number,
  viewBoxHeight: number,
): Point2D {
  return {
    x: rect.left + (svgX / viewBoxWidth) * rect.width,
    y: rect.top + (svgY / viewBoxHeight) * rect.height,
  };
}

export interface WaterPourFrame {
  phase: 'approach' | 'pour' | 'return';
  direction: TransferDirection;
  /** Translation offset relative to source bottle top-left */
  bottleX: number;
  bottleY: number;
  /** Signed rotation in degrees (+ pours right, - pours left) */
  angleDeg: number;
  /** Live source liquid unit count (decreases smoothly from before -> after) */
  sourceLevelUnits: number;
  /** Live destination liquid unit count (increases smoothly from before -> after) */
  destLevelUnits: number;
  /** 0..1 progress of liquid transfer */
  pourProgress: number;
  /** Stream opacity / activity */
  streamActive: boolean;
  streamOpacity: number;
  /** Visual thickness in board-local px */
  streamThickness: number;
  /** Exact board-local spout origin (connected to tilted source mouth) */
  spoutPoint: Point2D;
  /** Exact board-local destination surface impact point */
  impactPoint: Point2D;
  /** Live wavy surface amplitude in SVG units */
  waveAmplitude: number;
  /** Live wave phase in radians */
  wavePhase: number;
  /** Subtle splash ripple 0..1 intensity */
  rippleIntensity: number;
}

function rotatePoint(point: Point2D, origin: Point2D, angleRad: number): Point2D {
  const dx = point.x - origin.x;
  const dy = point.y - origin.y;
  const cos = Math.cos(angleRad);
  const sin = Math.sin(angleRad);
  return {
    x: origin.x + dx * cos - dy * sin,
    y: origin.y + dx * sin + dy * cos,
  };
}

/**
 * Computes a single deterministic animation frame for the Water Sort pouring transfer.
 * Guarantees that the curved liquid stream stays anchored to the tilted bottle spout
 * and destination liquid surface across any layout size or row wrapping.
 */
export function computeWaterPourFrame(
  rawT: number,
  spec: Pick<
    ActiveWaterPourTransfer,
    'amount' | 'capacity' | 'sourceBeforeLayers' | 'sourceAfterLayers' | 'destBeforeLayers' | 'destAfterLayers'
  >,
  sourceRect: Rect2D,
  destRect: Rect2D,
): WaterPourFrame {
  const t = clamp01(rawT);
  const sourceCenterX = sourceRect.left + sourceRect.width * 0.5;
  const destCenterX = destRect.left + destRect.width * 0.5;
  const direction: TransferDirection = destCenterX < sourceCenterX ? 'left' : 'right';
  const sign = direction === 'right' ? 1 : -1;

  // Target pouring anchor: keep the tilted bottle mouth locked cleanly above the destination opening
  const destRimY = destRect.top + (WATER_BOTTLE_SVG.rimCenterY / WATER_BOTTLE_SVG.viewBoxHeight) * destRect.height;
  const targetSpoutX = destCenterX - sign * Math.max(3, destRect.width * 0.04);
  const targetSpoutY = destRimY - Math.max(16, destRect.height * 0.14);
  const spoutOffsetLocal =
    direction === 'right' ? WATER_BOTTLE_SVG.rimRightX - WATER_BOTTLE_SVG.pivotX : WATER_BOTTLE_SVG.rimLeftX - WATER_BOTTLE_SVG.pivotX;

  const baseAngleDeg = sign * 54;
  const maxAngleDeg = sign * (61 + Math.min(8, spec.amount * 2));

  const pivotLocalX = (WATER_BOTTLE_SVG.pivotX / WATER_BOTTLE_SVG.viewBoxWidth) * sourceRect.width;
  const pivotLocalY = (WATER_BOTTLE_SVG.pivotY / WATER_BOTTLE_SVG.viewBoxHeight) * sourceRect.height;
  const mouthLocalX =
    pivotLocalX + (spoutOffsetLocal / WATER_BOTTLE_SVG.viewBoxWidth) * sourceRect.width;
  const mouthLocalY =
    (WATER_BOTTLE_SVG.rimCenterY / WATER_BOTTLE_SVG.viewBoxHeight) * sourceRect.height;

  const getPourAnchorForAngle = (deg: number): Point2D => {
    const rotated = rotatePoint(
      { x: mouthLocalX, y: mouthLocalY },
      { x: pivotLocalX, y: pivotLocalY },
      (deg * Math.PI) / 180,
    );
    return {
      x: targetSpoutX - rotated.x,
      y: targetSpoutY - rotated.y,
    };
  };

  const approachAnchor = getPourAnchorForAngle(baseAngleDeg);
  const returnAnchor = getPourAnchorForAngle(maxAngleDeg);

  const approachEnd = 0.25;
  const pourEnd = 0.74;
  const peakWaveAmplitude = 2.8 + Math.min(1.6, spec.amount * 0.45);
  const endPourRipple = 0.92 * 0.38;

  let phase: WaterPourFrame['phase'] = 'approach';
  let bottleX = sourceRect.left;
  let bottleY = sourceRect.top;
  let angleDeg = 0;
  let pourProgress = 0;
  let streamActive = false;
  let streamOpacity = 0;
  let rippleIntensity = 0;
  let waveAmplitude = 0.6;

  if (t < approachEnd) {
    phase = 'approach';
    const p = easeInOutCubic(t / approachEnd);
    const liftArc = Math.sin(p * Math.PI) * Math.min(28, sourceRect.height * 0.16);
    bottleX = lerp(sourceRect.left, approachAnchor.x, p);
    bottleY = lerp(sourceRect.top, approachAnchor.y, p) - liftArc;
    angleDeg = lerp(0, baseAngleDeg, p);
    pourProgress = 0;
    waveAmplitude = 0.6;
  } else if (t <= pourEnd) {
    phase = 'pour';
    const p = clamp01((t - approachEnd) / (pourEnd - approachEnd));
    pourProgress = easeInOutCubic(p);
    angleDeg = lerp(baseAngleDeg, maxAngleDeg, easeOutCubic(p));
    // Re-solve bottle translation from the live angle so the spout stays locked over the target opening
    const liveAnchor = getPourAnchorForAngle(angleDeg);
    bottleX = liveAnchor.x;
    bottleY = liveAnchor.y + Math.sin(p * Math.PI) * 2.5;
    streamActive = true;
    const fadeIn = clamp01(p / 0.14);
    const fadeOut = clamp01((1 - p) / 0.16);
    streamOpacity = Math.min(fadeIn, fadeOut) * 0.96;
    rippleIntensity =
      p < 0.7
        ? Math.sin((p / 0.7) * Math.PI * 0.5) * 0.92
        : lerp(0.92, endPourRipple, (p - 0.7) / 0.3);
    waveAmplitude = lerp(0.6, peakWaveAmplitude, clamp01(p / 0.16));
  } else {
    phase = 'return';
    const p = easeInOutCubic((t - pourEnd) / (1 - pourEnd));
    bottleX = lerp(returnAnchor.x, sourceRect.left, p);
    bottleY = lerp(returnAnchor.y, sourceRect.top, p) - Math.sin(p * Math.PI) * 14;
    angleDeg = lerp(maxAngleDeg, 0, p);
    pourProgress = 1;
    rippleIntensity = Math.max(0, (1 - p * 1.45) * endPourRipple);
    waveAmplitude = Math.max(0, (1 - (t - pourEnd) / (1 - pourEnd)) * peakWaveAmplitude);
  }

  const sourceBeforeCount = spec.sourceBeforeLayers.length;
  const sourceAfterCount = spec.sourceAfterLayers.length;
  const destBeforeCount = spec.destBeforeLayers.length;
  const destAfterCount = spec.destAfterLayers.length;

  const sourceLevelUnits = lerp(sourceBeforeCount, sourceAfterCount, pourProgress);
  const destLevelUnits = lerp(destBeforeCount, destAfterCount, pourProgress);

  const angleRad = (angleDeg * Math.PI) / 180;
  const livePivot: Point2D = { x: bottleX + pivotLocalX, y: bottleY + pivotLocalY };
  const liveMouth: Point2D = { x: bottleX + mouthLocalX, y: bottleY + mouthLocalY };
  const spoutPoint = rotatePoint(liveMouth, livePivot, angleRad);

  const destSurfaceSvgY = getWaterSurfaceSvgY(destLevelUnits, spec.capacity);
  const impactPoint = mapSvgPointToRect(
    destRect,
    WATER_BOTTLE_SVG.rimCenterX,
    destSurfaceSvgY,
    WATER_BOTTLE_SVG.viewBoxWidth,
    WATER_BOTTLE_SVG.viewBoxHeight,
  );

  const scaleFactor = Math.max(0.72, destRect.width / 82);
  const thicknessBase = 6.4 + Math.max(0, Math.min(4, spec.amount) - 1) * 1.45;
  const streamThickness =
    thicknessBase * scaleFactor * (streamActive ? Math.max(0.55, Math.min(1, streamOpacity * 1.15)) : 0);

  const wavePhase = t * Math.PI * 10;

  return {
    phase,
    direction,
    bottleX,
    bottleY,
    angleDeg,
    sourceLevelUnits,
    destLevelUnits,
    pourProgress,
    streamActive,
    streamOpacity,
    streamThickness,
    spoutPoint,
    impactPoint,
    waveAmplitude,
    wavePhase,
    rippleIntensity,
  };
}

/**
 * Builds a parametric inner-neck liquid ribbon connecting the draining source liquid
 * to the flared pouring lip, adjusting curvature and depth with bottle angle and fill ratio.
 */
export function buildWaterNeckFlowPath(
  direction: TransferDirection,
  angleDeg: number,
  sourceLevelUnits: number,
  capacity: number,
): string {
  const safeCap = Math.max(1, capacity);
  const fillRatio = clamp01(sourceLevelUnits / safeCap);
  const tiltRatio = clamp01((Math.abs(angleDeg) - 42) / 30);

  const lipInnerX = direction === 'right' ? 63.5 : 32.5;
  const lipOuterX = direction === 'right' ? 69.5 : 26.5;
  const lipInnerY = 25.5 + (1 - tiltRatio) * 1.5;
  const lipOuterY = 27.0 + (1 - tiltRatio) * 1.6;

  // Reach slightly deeper along the pouring wall as the bottle drains so the ribbon
  // stays visually anchored to the tilting liquid surface instead of floating in the neck.
  const shoulderDepth = 58 + (1 - fillRatio) * 26 + tiltRatio * 6;
  const innerShoulderX = direction === 'right' ? 50 - fillRatio * 6 : 46 + fillRatio * 6;
  const outerShoulderX = direction === 'right' ? 72.5 - (1 - tiltRatio) * 2.5 : 23.5 + (1 - tiltRatio) * 2.5;
  const outerShoulderY = shoulderDepth + 14 + fillRatio * 4;

  const ctrlInnerX = direction === 'right' ? 60 + tiltRatio * 2.5 : 36 - tiltRatio * 2.5;
  const ctrlInnerY = lerp(shoulderDepth, lipInnerY, 0.48);
  const ctrlOuterX = direction === 'right' ? 71.0 + tiltRatio * 1.0 : 25.0 - tiltRatio * 1.0;
  const ctrlOuterY = lerp(outerShoulderY, lipOuterY, 0.52);

  return [
    `M ${innerShoulderX.toFixed(1)} ${shoulderDepth.toFixed(1)}`,
    `Q ${ctrlInnerX.toFixed(1)} ${ctrlInnerY.toFixed(1)} ${lipInnerX.toFixed(1)} ${lipInnerY.toFixed(1)}`,
    `L ${lipOuterX.toFixed(1)} ${lipOuterY.toFixed(1)}`,
    `Q ${ctrlOuterX.toFixed(1)} ${ctrlOuterY.toFixed(1)} ${outerShoulderX.toFixed(1)} ${outerShoulderY.toFixed(1)}`,
    'Z',
  ].join(' ');
}

/**
 * Resolves active Water Sort pours when a new move starts rapidly.
 * - Drops any earlier pour that shares a source or destination bottle with the new move
 *   so the same bottle never shows conflicting heights or duplicate overlays.
 * - Keeps disjoint concurrent pours running smoothly side-by-side.
 * - Caps concurrency strictly at MAX_CONCURRENT_WATER_POURS.
 */
export function resolveNextWaterPours(
  current: readonly ActiveWaterPourTransfer[],
  next: ActiveWaterPourTransfer,
  maxConcurrent: number = MAX_CONCURRENT_WATER_POURS,
): ActiveWaterPourTransfer[] {
  const safeMax = Math.max(1, maxConcurrent);
  const kept = current.filter(
    (item) =>
      item.fromIndex !== next.fromIndex &&
      item.fromIndex !== next.toIndex &&
      item.toIndex !== next.fromIndex &&
      item.toIndex !== next.toIndex,
  );
  const combined = [...kept, next];
  return combined.length > safeMax
    ? combined.slice(combined.length - safeMax)
    : combined;
}

/**
 * Returns the static board display state for a Water Sort bottle while one or more
 * pour overlays are active, preventing duplicated rising liquid and showing source ghosts.
 */
export function getWaterBottleDisplayState(
  layers: PuzzleColorId[],
  bottleIndex: number,
  activePours: readonly ActiveWaterPourTransfer[],
): { isSourceGhost: boolean; displayedLayers: PuzzleColorId[] } {
  for (let i = 0; i < activePours.length; i += 1) {
    const pour = activePours[i];
    if (pour.fromIndex === bottleIndex) {
      return { isSourceGhost: true, displayedLayers: layers };
    }
    if (pour.toIndex === bottleIndex) {
      return { isSourceGhost: false, displayedLayers: pour.destBeforeLayers };
    }
  }
  return { isSourceGhost: false, displayedLayers: layers };
}

export interface BallTransferFrame {
  phase: 'depart' | 'arc' | 'land';
  center: Point2D;
  scaleX: number;
  scaleY: number;
  rotationDeg: number;
  shadowOpacity: number;
  shadowScale: number;
  shadowY: number;
  sheenOpacity: number;
  opacity: number;
}

/**
 * Computes a single deterministic animation frame for the Ball Sort curved arc transfer.
 * Adapts apex height to real source/destination tube positions across desktop, mobile,
 * and multi-row compact layouts.
 */
export function computeBallTransferFrame(
  rawT: number,
  spec: Pick<ActiveBallTransfer, 'fromBallIndex' | 'toBallIndex' | 'wasSourceSelected'>,
  sourceRect: Rect2D,
  destRect: Rect2D,
): BallTransferFrame {
  const t = clamp01(rawT);

  const startSvgY = spec.wasSourceSelected
    ? BALL_TUBE_SVG.selectedLiftY
    : getBallCenterSvgY(spec.fromBallIndex);
  const startPoint = mapSvgPointToRect(
    sourceRect,
    BALL_TUBE_SVG.centerX,
    startSvgY,
    BALL_TUBE_SVG.viewBoxWidth,
    BALL_TUBE_SVG.viewBoxHeight,
  );
  const sourceApex = mapSvgPointToRect(
    sourceRect,
    BALL_TUBE_SVG.centerX,
    BALL_TUBE_SVG.rimTopY - 22,
    BALL_TUBE_SVG.viewBoxWidth,
    BALL_TUBE_SVG.viewBoxHeight,
  );
  const destApex = mapSvgPointToRect(
    destRect,
    BALL_TUBE_SVG.centerX,
    BALL_TUBE_SVG.rimTopY - 22,
    BALL_TUBE_SVG.viewBoxWidth,
    BALL_TUBE_SVG.viewBoxHeight,
  );
  const endPoint = mapSvgPointToRect(
    destRect,
    BALL_TUBE_SVG.centerX,
    getBallCenterSvgY(spec.toBallIndex),
    BALL_TUBE_SVG.viewBoxWidth,
    BALL_TUBE_SVG.viewBoxHeight,
  );

  const dx = destApex.x - sourceApex.x;
  const arcSpan = Math.hypot(dx, destApex.y - sourceApex.y);
  const arcLift = Math.min(72, Math.max(26, arcSpan * 0.19));
  const controlPoint: Point2D = {
    x: (sourceApex.x + destApex.x) * 0.5,
    y: Math.min(sourceApex.y, destApex.y) - arcLift,
  };
  const spinDir = dx < 0 ? -1 : 1;

  const floorSourceY = sourceRect.top + sourceRect.height * 0.94;
  const floorDestY = destRect.top + destRect.height * 0.94;
  const isMultiRow =
    Math.abs(floorDestY - floorSourceY) >
    Math.min(sourceRect.height, destRect.height) * 0.35;
  const departEnd = 0.22;
  const arcEnd = 0.72;

  if (t < departEnd) {
    const p = easeOutCubic(t / departEnd);
    const liftPulse = Math.sin(p * Math.PI);
    const bounceOffset = liftPulse * 5;
    return {
      phase: 'depart',
      center: {
        x: lerp(startPoint.x, sourceApex.x, p),
        y: lerp(startPoint.y, sourceApex.y, p) - bounceOffset,
      },
      scaleX: lerp(1.0, 0.94, liftPulse),
      scaleY: lerp(1.0, 1.08, liftPulse),
      rotationDeg: spinDir * lerp(0, 18, p),
      shadowOpacity: lerp(0.24, 0.18, p),
      shadowScale: lerp(0.95, 0.65, p),
      shadowY: floorSourceY,
      sheenOpacity: lerp(0, 1, clamp01(p * 1.4)),
      opacity: 1,
    };
  }

  if (t <= arcEnd) {
    const p = easeInOutCubic((t - departEnd) / (arcEnd - departEnd));
    const oneMinus = 1 - p;
    // Quadratic Bézier curve between sourceApex and destApex
    const x =
      oneMinus * oneMinus * sourceApex.x +
      2 * oneMinus * p * controlPoint.x +
      p * p * destApex.x;
    const y =
      oneMinus * oneMinus * sourceApex.y +
      2 * oneMinus * p * controlPoint.y +
      p * p * destApex.y;

    const elevation = Math.sin(p * Math.PI);
    const stretch = elevation * 0.04;

    // Elevation-linked shadow: fade away smoothly at arc peak so it does not
    // stamp across unrelated tubes, and avoid sliding across gaps between wrapped rows.
    let shadowOpacity: number;
    let shadowScale: number;
    let shadowY: number;

    if (isMultiRow) {
      if (p < 0.35) {
        const fp = easeOutCubic(p / 0.35);
        shadowOpacity = lerp(0.18, 0, fp);
        shadowScale = lerp(0.65, 0.42, fp);
        shadowY = floorSourceY;
      } else if (p > 0.65) {
        const fp = easeInCubic((p - 0.65) / 0.35);
        shadowOpacity = lerp(0, 0.18, fp);
        shadowScale = lerp(0.42, 0.65, fp);
        shadowY = floorDestY;
      } else {
        shadowOpacity = 0;
        shadowScale = 0.42;
        shadowY = p < 0.5 ? floorSourceY : floorDestY;
      }
    } else {
      const spanAttenuation = arcSpan > sourceRect.width * 1.6 ? 0.14 : 0.11;
      shadowOpacity = Math.max(0.03, 0.18 - elevation * spanAttenuation);
      shadowScale = 0.65 - elevation * 0.2;
      shadowY = lerp(floorSourceY, floorDestY, p);
    }

    return {
      phase: 'arc',
      center: { x, y },
      scaleX: 1 + stretch,
      scaleY: 1 - stretch * 0.6,
      rotationDeg: spinDir * lerp(18, 220, p),
      shadowOpacity,
      shadowScale,
      shadowY,
      sheenOpacity: 1,
      opacity: 1,
    };
  }

  // Landing & settling bounce inside destination tube
  const p = clamp01((t - arcEnd) / (1 - arcEnd));
  const dropPhaseEnd = 0.62;
  // Fade rotating sheen seamlessly to 0 so unmounting into static BallTubeSvg has zero pop
  const sheenOpacity = 1 - easeOutCubic(p);

  if (p <= dropPhaseEnd) {
    const dp = easeInCubic(p / dropPhaseEnd);
    const dropStretch = Math.sin(dp * Math.PI) * 0.065;
    return {
      phase: 'land',
      center: {
        x: endPoint.x,
        y: lerp(destApex.y, endPoint.y, dp),
      },
      scaleX: 1 - dropStretch * 0.78,
      scaleY: 1 + dropStretch,
      rotationDeg: spinDir * lerp(220, 270, dp),
      shadowOpacity: lerp(0.18, 0.38, dp),
      shadowScale: lerp(0.65, 1.0, dp),
      shadowY: floorDestY,
      sheenOpacity,
      opacity: 1,
    };
  }

  // Squash & settle oscillation (fades temporary overlay shadow cleanly into tube base shadow)
  const sp = (p - dropPhaseEnd) / (1 - dropPhaseEnd);
  const decay = 1 - sp;
  const bounceY = -Math.abs(Math.sin(sp * Math.PI * 1.35)) * 7.5 * decay;
  const squash = Math.sin(sp * Math.PI) * 0.11 * decay;

  return {
    phase: 'land',
    center: {
      x: endPoint.x,
      y: endPoint.y + bounceY,
    },
    scaleX: 1 + squash,
    scaleY: 1 - squash * 0.9,
    rotationDeg: spinDir * 270,
    shadowOpacity: 0.38 * decay,
    shadowScale: 1.0 + squash * 0.8,
    shadowY: floorDestY,
    sheenOpacity,
    opacity: 1,
  };
}

/**
 * Masks the committed destination top ball while the travelling ball overlay is active
 * so the ball is NEVER rendered twice simultaneously.
 */
export function getVisibleBallsDuringTransfer(
  balls: PuzzleColorId[],
  tubeIndex: number,
  activeTransfer: Pick<ActiveBallTransfer, 'toIndex' | 'toBallIndex'> | null,
): PuzzleColorId[] {
  if (!activeTransfer || activeTransfer.toIndex !== tubeIndex) {
    return balls;
  }
  if (balls.length <= activeTransfer.toBallIndex) {
    return balls;
  }
  return balls.slice(0, activeTransfer.toBallIndex);
}

/**
 * Masks all committed destination balls currently travelling in flight across
 * one or more concurrent Ball Sort transfers so rapid moves never duplicate balls.
 */
export function getVisibleBallsDuringTransfers(
  balls: PuzzleColorId[],
  tubeIndex: number,
  activeTransfers: readonly Pick<ActiveBallTransfer, 'toIndex' | 'toBallIndex'>[],
): PuzzleColorId[] {
  if (!activeTransfers || activeTransfers.length === 0) {
    return balls;
  }
  let cutoff = balls.length;
  for (let i = 0; i < activeTransfers.length; i += 1) {
    const t = activeTransfers[i];
    if (t.toIndex === tubeIndex && t.toBallIndex < cutoff) {
      cutoff = Math.max(0, t.toBallIndex);
    }
  }
  return cutoff < balls.length ? balls.slice(0, cutoff) : balls;
}

/**
 * Resolves the next active Ball Sort transfer list when a new move starts rapidly.
 * - Drops any in-flight transfer whose landed ball is immediately picked up by the new move
 *   so the same sphere is never rendered twice.
 * - Keeps unrelated in-flight balls travelling smoothly instead of deleting them mid-air.
 * - Caps concurrent overlays cleanly at MAX_CONCURRENT_BALL_TRANSFERS.
 */
export function resolveNextBallTransfers(
  current: readonly ActiveBallTransfer[],
  next: ActiveBallTransfer,
  maxConcurrent: number = MAX_CONCURRENT_BALL_TRANSFERS,
): ActiveBallTransfer[] {
  const safeMax = Math.max(1, maxConcurrent);
  const kept = current.filter(
    (item) =>
      !(
        item.toIndex === next.fromIndex &&
        item.toBallIndex === next.fromBallIndex
      ),
  );
  const combined = [...kept, next];
  return combined.length > safeMax
    ? combined.slice(combined.length - safeMax)
    : combined;
}

/**
 * Builds a subtle wavy meniscus SVG path for the top surface of a liquid column.
 */
export function buildWavyMeniscusPath(
  leftX: number,
  rightX: number,
  surfaceY: number,
  amplitude: number,
  phaseRad: number,
  segments = 6,
): string {
  const width = rightX - leftX;
  const clampedAmp = Math.max(0, Math.min(6, amplitude));
  let path = `M ${leftX.toFixed(1)} ${(surfaceY + Math.sin(phaseRad) * clampedAmp).toFixed(1)}`;
  for (let i = 1; i <= segments; i += 1) {
    const frac = i / segments;
    const x = leftX + width * frac;
    const prevFrac = (i - 0.5) / segments;
    const cx = leftX + width * prevFrac;
    const cy = surfaceY + Math.sin(phaseRad + prevFrac * Math.PI * 2.2) * clampedAmp * 1.15;
    const y = surfaceY + Math.sin(phaseRad + frac * Math.PI * 2.2) * clampedAmp;
    path += ` Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  return path;
}
