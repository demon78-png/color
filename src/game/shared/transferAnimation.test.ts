import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BALL_TRANSFER_MAX_DURATION_MS,
  BALL_TRANSFER_MIN_DURATION_MS,
  buildWaterNeckFlowPath,
  buildWavyMeniscusPath,
  clamp01,
  computeBallTransferDistancePx,
  computeBallTransferDurationFromRects,
  computeBallTransferDurationMs,
  computeBallTransferFrame,
  computeBallVictoryDelayMs,
  computeBoardLocalScale,
  computeWaterPourDurationMs,
  computeWaterPourFrame,
  computeWaterVictoryDelayMs,
  getVisibleBallsDuringTransfer,
  getVisibleBallsDuringTransfers,
  getWaterBottleDisplayState,
  isValidRect2D,
  MAX_CONCURRENT_BALL_TRANSFERS,
  MAX_CONCURRENT_WATER_POURS,
  resolveNextBallTransfers,
  resolveNextWaterPours,
  toBoardLocalRect,
  WATER_POUR_MAX_DURATION_MS,
  WATER_POUR_MIN_DURATION_MS,
  type ActiveBallTransfer,
  type ActiveWaterPourTransfer,
} from './transferAnimation';

const SOURCE_RECT = { left: 100, top: 80, width: 88, height: 174 };
const DEST_RECT = { left: 360, top: 80, width: 88, height: 174 };
const DEST_LEFT_RECT = { left: 12, top: 80, width: 88, height: 174 };
const ROW_TWO_FAR_RECT = { left: 420, top: 310, width: 88, height: 174 };

test('computeWaterPourFrame moves bottle toward destination, tilts, drains source, fills dest, and returns cleanly', () => {
  const spec = {
    amount: 2,
    capacity: 4,
    sourceBeforeLayers: ['crimson', 'azure', 'azure'] as const as ['crimson', 'azure', 'azure'],
    sourceAfterLayers: ['crimson'] as const as ['crimson'],
    destBeforeLayers: ['azure'] as const as ['azure'],
    destAfterLayers: ['azure', 'azure', 'azure'] as const as ['azure', 'azure', 'azure'],
  };

  const start = computeWaterPourFrame(0, spec, SOURCE_RECT, DEST_RECT);
  assert.equal(start.phase, 'approach');
  assert.equal(start.direction, 'right');
  assert.equal(start.angleDeg, 0);
  assert.equal(start.bottleX, SOURCE_RECT.left);
  assert.equal(start.sourceLevelUnits, 3);
  assert.equal(start.destLevelUnits, 1);
  assert.equal(start.streamActive, false);

  const mid = computeWaterPourFrame(0.5, spec, SOURCE_RECT, DEST_RECT);
  assert.equal(mid.phase, 'pour');
  assert.equal(mid.streamActive, true);
  assert.ok(mid.angleDeg > 45, `Expected positive right tilt, got ${mid.angleDeg}`);
  assert.ok(mid.streamOpacity > 0.5);
  assert.ok(mid.streamThickness > 5);
  assert.ok(mid.sourceLevelUnits < 3 && mid.sourceLevelUnits > 1);
  assert.ok(mid.destLevelUnits > 1 && mid.destLevelUnits < 3);
  // Spout should stay close to destination X horizontally
  assert.ok(Math.abs(mid.spoutPoint.x - mid.impactPoint.x) < 40);
  assert.ok(mid.spoutPoint.y < mid.impactPoint.y);

  const end = computeWaterPourFrame(1, spec, SOURCE_RECT, DEST_RECT);
  assert.equal(end.phase, 'return');
  assert.equal(end.streamActive, false);
  assert.equal(end.angleDeg, 0);
  assert.equal(end.bottleX, SOURCE_RECT.left);
  assert.equal(end.bottleY, SOURCE_RECT.top);
  assert.equal(end.sourceLevelUnits, 1);
  assert.equal(end.destLevelUnits, 3);
});

test('computeWaterPourFrame mirrors tilt and stream direction when pouring left', () => {
  const spec = {
    amount: 1,
    capacity: 4,
    sourceBeforeLayers: ['emerald'] as const as ['emerald'],
    sourceAfterLayers: [] as [],
    destBeforeLayers: [] as [],
    destAfterLayers: ['emerald'] as const as ['emerald'],
  };

  const mid = computeWaterPourFrame(0.48, spec, SOURCE_RECT, DEST_LEFT_RECT);
  assert.equal(mid.direction, 'left');
  assert.ok(mid.angleDeg < -45, `Expected negative left tilt, got ${mid.angleDeg}`);
  assert.equal(mid.streamActive, true);
});

test('computeBallTransferFrame creates a smooth curved arc above both tube rims and settles inside destination', () => {
  const spec = {
    fromBallIndex: 2,
    toBallIndex: 1,
    wasSourceSelected: true,
  };

  const start = computeBallTransferFrame(0, spec, SOURCE_RECT, DEST_RECT);
  assert.equal(start.phase, 'depart');
  assert.equal(start.opacity, 1);
  assert.equal(start.sheenOpacity, 0);

  const mid = computeBallTransferFrame(0.47, spec, SOURCE_RECT, DEST_RECT);
  assert.equal(mid.phase, 'arc');
  // Ball should fly significantly ABOVE both tube rims at the apex
  assert.ok(mid.center.y < SOURCE_RECT.top, `Expected ball apex above tube top, got ${mid.center.y}`);
  // Horizontal position should be midway between source and destination
  assert.ok(mid.center.x > SOURCE_RECT.left + 80 && mid.center.x < DEST_RECT.left + 20);
  assert.ok(mid.rotationDeg > 30);
  assert.equal(mid.sheenOpacity, 1);

  const end = computeBallTransferFrame(1, spec, SOURCE_RECT, DEST_RECT);
  assert.equal(end.phase, 'land');
  assert.ok(Math.abs(end.scaleX - 1) < 0.01);
  assert.ok(Math.abs(end.scaleY - 1) < 0.01);
  assert.ok(Math.abs(end.center.x - (DEST_RECT.left + DEST_RECT.width * 0.5)) < 1);
  assert.ok(end.center.y > DEST_RECT.top + 80);
  // Sheen and temporary overlay shadow fade cleanly to 0 before unmount
  assert.equal(end.sheenOpacity, 0);
  assert.equal(end.shadowOpacity, 0);
});

test('Ball Sort phase boundaries are strictly continuous at t = 0.22 and t = 0.72', () => {
  const spec = {
    fromBallIndex: 1,
    toBallIndex: 2,
    wasSourceSelected: true,
  };
  const eps = 1e-4;

  for (const dst of [DEST_RECT, DEST_LEFT_RECT, ROW_TWO_FAR_RECT]) {
    const beforeDepart = computeBallTransferFrame(0.22 - eps, spec, SOURCE_RECT, dst);
    const afterDepart = computeBallTransferFrame(0.22 + eps, spec, SOURCE_RECT, dst);
    assert.equal(beforeDepart.phase, 'depart');
    assert.equal(afterDepart.phase, 'arc');
    assert.ok(Math.abs(beforeDepart.center.x - afterDepart.center.x) < 1.5);
    assert.ok(Math.abs(beforeDepart.center.y - afterDepart.center.y) < 1.5);
    assert.ok(Math.abs(beforeDepart.scaleX - afterDepart.scaleX) < 0.01);
    assert.ok(Math.abs(beforeDepart.scaleY - afterDepart.scaleY) < 0.01);
    assert.ok(Math.abs(beforeDepart.rotationDeg - afterDepart.rotationDeg) < 1);
    assert.ok(Math.abs(beforeDepart.shadowOpacity - afterDepart.shadowOpacity) < 0.01);
    assert.ok(Math.abs(beforeDepart.shadowScale - afterDepart.shadowScale) < 0.01);
    assert.ok(Math.abs(beforeDepart.shadowY - afterDepart.shadowY) < 1);
    assert.ok(Math.abs(beforeDepart.sheenOpacity - afterDepart.sheenOpacity) < 0.01);

    const beforeLand = computeBallTransferFrame(0.72 - eps, spec, SOURCE_RECT, dst);
    const afterLand = computeBallTransferFrame(0.72 + eps, spec, SOURCE_RECT, dst);
    assert.equal(beforeLand.phase, 'arc');
    assert.equal(afterLand.phase, 'land');
    assert.ok(Math.abs(beforeLand.center.x - afterLand.center.x) < 1.5);
    assert.ok(Math.abs(beforeLand.center.y - afterLand.center.y) < 1.5);
    assert.ok(Math.abs(beforeLand.scaleX - afterLand.scaleX) < 0.01);
    assert.ok(Math.abs(beforeLand.scaleY - afterLand.scaleY) < 0.01);
    assert.ok(Math.abs(beforeLand.rotationDeg - afterLand.rotationDeg) < 1);
    assert.ok(Math.abs(beforeLand.shadowOpacity - afterLand.shadowOpacity) < 0.01);
    assert.ok(Math.abs(beforeLand.shadowScale - afterLand.shadowScale) < 0.01);
    assert.ok(Math.abs(beforeLand.shadowY - afterLand.shadowY) < 1);
    assert.ok(Math.abs(beforeLand.sheenOpacity - afterLand.sheenOpacity) < 0.02);
  }
});

test('Ball Sort shadow attenuates at peak elevation and fades completely across wrapped rows', () => {
  const spec = { fromBallIndex: 2, toBallIndex: 0, wasSourceSelected: true };

  // Same-row transfer dims shadow sharply over unrelated intermediate tubes
  const departSingle = computeBallTransferFrame(0.22, spec, SOURCE_RECT, DEST_RECT);
  const midSingle = computeBallTransferFrame(0.47, spec, SOURCE_RECT, DEST_RECT);
  assert.ok(midSingle.shadowOpacity < departSingle.shadowOpacity * 0.5);
  assert.ok(midSingle.shadowScale < departSingle.shadowScale);

  // Multi-row wrapped transfer hides shadow mid-flight instead of sliding across row gaps
  const midWrapped = computeBallTransferFrame(0.47, spec, SOURCE_RECT, ROW_TWO_FAR_RECT);
  assert.equal(midWrapped.shadowOpacity, 0);

  // Landing on destination row brings shadow back cleanly beneath destination tube
  const landingWrapped = computeBallTransferFrame(0.88, spec, SOURCE_RECT, ROW_TWO_FAR_RECT);
  assert.ok(landingWrapped.shadowOpacity > 0.15);
  assert.ok(
    Math.abs(landingWrapped.shadowY - (ROW_TWO_FAR_RECT.top + ROW_TWO_FAR_RECT.height * 0.94)) < 1,
  );
});

test('Euclidean Ball Sort distance & duration handle mobile, desktop, wrapped, and invalid rects safely', () => {
  const adjacentMobile = { left: 82, top: 80, width: 74, height: 160 };
  const sourceMobile = { left: 0, top: 80, width: 74, height: 160 };

  assert.equal(isValidRect2D(null), false);
  assert.equal(isValidRect2D({ left: 0, top: 0, width: 0, height: 100 }), false);
  assert.equal(isValidRect2D({ left: Number.NaN, top: 0, width: 74, height: 160 }), false);
  assert.equal(computeBallTransferDistancePx(null, DEST_RECT), 0);
  assert.equal(computeBallTransferDurationFromRects(null, DEST_RECT), BALL_TRANSFER_MIN_DURATION_MS);
  assert.equal(computeBallTransferDurationMs(Number.NaN), BALL_TRANSFER_MIN_DURATION_MS);

  const shortDist = computeBallTransferDistancePx(sourceMobile, adjacentMobile);
  const longSameRowDist = computeBallTransferDistancePx(SOURCE_RECT, DEST_RECT);
  const wrappedDist = computeBallTransferDistancePx(SOURCE_RECT, ROW_TWO_FAR_RECT);

  assert.equal(Math.round(shortDist), 82);
  assert.ok(longSameRowDist > shortDist);
  assert.ok(wrappedDist > longSameRowDist);

  const shortDur = computeBallTransferDurationFromRects(sourceMobile, adjacentMobile);
  const midDur = computeBallTransferDurationFromRects(SOURCE_RECT, DEST_RECT);
  const longDur = computeBallTransferDurationFromRects(SOURCE_RECT, ROW_TWO_FAR_RECT);

  assert.ok(shortDur >= BALL_TRANSFER_MIN_DURATION_MS && shortDur <= midDur);
  assert.ok(midDur <= longDur && longDur <= BALL_TRANSFER_MAX_DURATION_MS);
  // Clamps very large distances so distant tubes are never unexpectedly slow
  assert.equal(computeBallTransferDurationMs(5000), BALL_TRANSFER_MAX_DURATION_MS);

  // Victory delay always finishes full measured transfer (including wrapped multi-row jumps)
  assert.equal(computeBallVictoryDelayMs(shortDur, false), shortDur + 40);
  assert.equal(computeBallVictoryDelayMs(longDur, false), longDur + 40);
  assert.ok(computeBallVictoryDelayMs(BALL_TRANSFER_MAX_DURATION_MS, false) > BALL_TRANSFER_MAX_DURATION_MS);
  assert.equal(computeBallVictoryDelayMs(BALL_TRANSFER_MAX_DURATION_MS, true), 20);
  assert.equal(computeBallVictoryDelayMs(Number.NaN, false), BALL_TRANSFER_MIN_DURATION_MS + 40);
});

test('getVisibleBallsDuringTransfer prevents duplicate ball rendering during travel', () => {
  const committedDestBalls = ['amber', 'coral', 'azure'] as const as ['amber', 'coral', 'azure'];
  const masked = getVisibleBallsDuringTransfer(committedDestBalls, 4, {
    toIndex: 4,
    toBallIndex: 2,
  });
  assert.deepEqual(masked, ['amber', 'coral']);

  const untouchedOtherTube = getVisibleBallsDuringTransfer(committedDestBalls, 1, {
    toIndex: 4,
    toBallIndex: 2,
  });
  assert.deepEqual(untouchedOtherTube, ['amber', 'coral', 'azure']);

  const noTransfer = getVisibleBallsDuringTransfer(committedDestBalls, 4, null);
  assert.deepEqual(noTransfer, ['amber', 'coral', 'azure']);
});

test('resolveNextBallTransfers and getVisibleBallsDuringTransfers keep rapid consecutive moves smooth and duplicate-free', () => {
  const makeTransfer = (
    id: number,
    fromIndex: number,
    toIndex: number,
    fromBallIndex: number,
    toBallIndex: number,
  ): ActiveBallTransfer => ({
    id,
    fromIndex,
    toIndex,
    color: 'azure',
    capacity: 4,
    fromBallIndex,
    toBallIndex,
    wasSourceSelected: true,
    durationMs: 500,
  });

  // Independent rapid moves stay concurrent instead of deleting the first ball mid-flight
  const t1 = makeTransfer(1, 0, 2, 3, 1);
  const t2 = makeTransfer(2, 1, 3, 2, 0);
  const afterTwo = resolveNextBallTransfers([t1], t2);
  assert.deepEqual(
    afterTwo.map((t) => t.id),
    [1, 2],
  );

  // Two rapid drops into the same destination tube mask from the lowest slot upward
  const tSameDest = makeTransfer(3, 4, 2, 1, 2);
  const afterSameDest = resolveNextBallTransfers([t1, tSameDest], makeTransfer(4, 5, 6, 0, 0));
  assert.deepEqual(
    getVisibleBallsDuringTransfers(['amber', 'azure', 'azure'], 2, afterSameDest),
    ['amber'],
  );

  // Picking up an in-flight destination ball drops the earlier transfer so it is never duplicated
  const redirected = makeTransfer(5, 2, 4, 1, 0);
  const afterRedirect = resolveNextBallTransfers([t1, t2], redirected);
  assert.deepEqual(
    afterRedirect.map((t) => t.id),
    [2, 5],
  );

  // Concurrency stays strictly bounded
  const capped = resolveNextBallTransfers(
    [
      makeTransfer(10, 0, 1, 0, 0),
      makeTransfer(11, 2, 3, 0, 0),
      makeTransfer(12, 4, 5, 0, 0),
    ],
    makeTransfer(13, 6, 7, 0, 0),
  );
  assert.equal(capped.length, MAX_CONCURRENT_BALL_TRANSFERS);
  assert.deepEqual(
    capped.map((t) => t.id),
    [11, 12, 13],
  );
});

test('Water Sort 3-unit and 4-unit victory delays finish full pour without premature 760ms cap', () => {
  assert.equal(computeWaterPourDurationMs(1), WATER_POUR_MIN_DURATION_MS);
  assert.equal(computeWaterPourDurationMs(2), 735);
  assert.equal(computeWaterPourDurationMs(3), 830);
  assert.equal(computeWaterPourDurationMs(4), WATER_POUR_MAX_DURATION_MS);

  for (const amount of [1, 2, 3, 4]) {
    const dur = computeWaterPourDurationMs(amount);
    const delay = computeWaterVictoryDelayMs(dur, false);
    assert.equal(delay, dur + 40);
    assert.ok(delay > dur, `Victory delay ${delay} must exceed pour duration ${dur}`);
    assert.equal(computeWaterVictoryDelayMs(dur, true), 20);
  }

  // Safely handles invalid or out-of-range duration inputs
  assert.equal(computeWaterVictoryDelayMs(Number.NaN, false), WATER_POUR_MIN_DURATION_MS + 40);
  assert.equal(computeWaterVictoryDelayMs(-100, false), WATER_POUR_MIN_DURATION_MS + 40);
});

test('Water Sort spout stays dynamically locked over destination opening across full tilt sweep', () => {
  const spec = {
    amount: 4,
    capacity: 4,
    sourceBeforeLayers: ['crimson', 'crimson', 'crimson', 'crimson'] as const as [
      'crimson',
      'crimson',
      'crimson',
      'crimson',
    ],
    sourceAfterLayers: [] as [],
    destBeforeLayers: [] as [],
    destAfterLayers: ['crimson', 'crimson', 'crimson', 'crimson'] as const as [
      'crimson',
      'crimson',
      'crimson',
      'crimson',
    ],
  };

  for (const dst of [DEST_RECT, DEST_LEFT_RECT, ROW_TWO_FAR_RECT]) {
    const direction = dst.left < SOURCE_RECT.left ? 'left' : 'right';
    const sign = direction === 'right' ? 1 : -1;
    const expectedSpoutX = dst.left + dst.width * 0.5 - sign * Math.max(3, dst.width * 0.04);

    let prevSource: number = spec.sourceBeforeLayers.length;
    let prevDest: number = spec.destBeforeLayers.length;
    for (let i = 0; i <= 10; i += 1) {
      const t = 0.25 + (0.74 - 0.25) * (i / 10);
      const frame = computeWaterPourFrame(t, spec, SOURCE_RECT, dst);
      assert.equal(frame.phase, 'pour');
      assert.equal(frame.direction, direction);
      assert.ok(
        Math.abs(frame.spoutPoint.x - expectedSpoutX) < 0.05,
        `Expected locked spout X=${expectedSpoutX.toFixed(2)}, got ${frame.spoutPoint.x.toFixed(2)} at t=${t}`,
      );
      assert.ok(frame.spoutPoint.y < frame.impactPoint.y);
      assert.ok(
        Math.abs(frame.impactPoint.x - (dst.left + dst.width * 0.5)) < 0.05,
        'Impact point must stay aligned with destination center',
      );
      // Monotonic draining and filling continuity
      assert.ok(frame.sourceLevelUnits <= prevSource + 1e-9);
      assert.ok(frame.destLevelUnits >= prevDest - 1e-9);
      prevSource = frame.sourceLevelUnits;
      prevDest = frame.destLevelUnits;
    }
  }
});

test('Water Sort pour phase boundaries are strictly continuous at t = 0.25 and t = 0.74', () => {
  const spec = {
    amount: 3,
    capacity: 4,
    sourceBeforeLayers: ['amber', 'azure', 'azure', 'azure'] as const as [
      'amber',
      'azure',
      'azure',
      'azure',
    ],
    sourceAfterLayers: ['amber'] as const as ['amber'],
    destBeforeLayers: ['azure'] as const as ['azure'],
    destAfterLayers: ['azure', 'azure', 'azure', 'azure'] as const as [
      'azure',
      'azure',
      'azure',
      'azure',
    ],
  };
  const eps = 1e-4;

  for (const dst of [DEST_RECT, DEST_LEFT_RECT, ROW_TWO_FAR_RECT]) {
    const beforePour = computeWaterPourFrame(0.25 - eps, spec, SOURCE_RECT, dst);
    const afterPour = computeWaterPourFrame(0.25 + eps, spec, SOURCE_RECT, dst);
    assert.equal(beforePour.phase, 'approach');
    assert.equal(afterPour.phase, 'pour');
    assert.ok(Math.abs(beforePour.bottleX - afterPour.bottleX) < 1.0);
    assert.ok(Math.abs(beforePour.bottleY - afterPour.bottleY) < 1.0);
    assert.ok(Math.abs(beforePour.angleDeg - afterPour.angleDeg) < 0.5);
    assert.ok(Math.abs(beforePour.sourceLevelUnits - afterPour.sourceLevelUnits) < 0.01);
    assert.ok(Math.abs(beforePour.destLevelUnits - afterPour.destLevelUnits) < 0.01);
    assert.ok(Math.abs(beforePour.streamOpacity - afterPour.streamOpacity) < 0.02);
    assert.ok(Math.abs(beforePour.rippleIntensity - afterPour.rippleIntensity) < 0.02);
    assert.ok(Math.abs(beforePour.waveAmplitude - afterPour.waveAmplitude) < 0.05);

    const beforeReturn = computeWaterPourFrame(0.74 - eps, spec, SOURCE_RECT, dst);
    const afterReturn = computeWaterPourFrame(0.74 + eps, spec, SOURCE_RECT, dst);
    assert.equal(beforeReturn.phase, 'pour');
    assert.equal(afterReturn.phase, 'return');
    assert.ok(Math.abs(beforeReturn.bottleX - afterReturn.bottleX) < 1.0);
    assert.ok(Math.abs(beforeReturn.bottleY - afterReturn.bottleY) < 1.0);
    assert.ok(Math.abs(beforeReturn.angleDeg - afterReturn.angleDeg) < 0.5);
    assert.ok(Math.abs(beforeReturn.sourceLevelUnits - afterReturn.sourceLevelUnits) < 0.01);
    assert.ok(Math.abs(beforeReturn.destLevelUnits - afterReturn.destLevelUnits) < 0.01);
    assert.ok(Math.abs(beforeReturn.streamOpacity - afterReturn.streamOpacity) < 0.02);
    assert.ok(Math.abs(beforeReturn.rippleIntensity - afterReturn.rippleIntensity) < 0.02);
    assert.ok(Math.abs(beforeReturn.waveAmplitude - afterReturn.waveAmplitude) < 0.05);
  }
});

test('buildWaterNeckFlowPath generates mirrored angle- and level-aware SVG paths', () => {
  const rightFull = buildWaterNeckFlowPath('right', 54, 4, 4);
  const rightLowSteep = buildWaterNeckFlowPath('right', 69, 1, 4);
  const leftFull = buildWaterNeckFlowPath('left', -54, 4, 4);
  const leftLowSteep = buildWaterNeckFlowPath('left', -69, 1, 4);

  for (const path of [rightFull, rightLowSteep, leftFull, leftLowSteep]) {
    assert.ok(path.startsWith('M '));
    assert.ok(path.includes(' Q '));
    assert.ok(path.endsWith(' Z'));
    assert.ok(!path.includes('NaN'), `Path must not contain NaN: ${path}`);
  }
  assert.notEqual(rightFull, rightLowSteep);
  assert.notEqual(rightFull, leftFull);
  assert.notEqual(leftFull, leftLowSteep);
});

test('resolveNextWaterPours and getWaterBottleDisplayState preserve disjoint pours and avoid duplicates', () => {
  const makePour = (
    id: number,
    fromIndex: number,
    toIndex: number,
  ): ActiveWaterPourTransfer => ({
    id,
    fromIndex,
    toIndex,
    color: 'azure',
    amount: 1,
    capacity: 4,
    sourceBeforeLayers: ['amber', 'azure'],
    sourceAfterLayers: ['amber'],
    destBeforeLayers: ['emerald'],
    destAfterLayers: ['emerald', 'azure'],
    durationMs: WATER_POUR_MIN_DURATION_MS,
  });

  // Disjoint rapid pours coexist smoothly
  const p1 = makePour(1, 0, 1);
  const p2 = makePour(2, 2, 3);
  const disjoint = resolveNextWaterPours([p1], p2);
  assert.deepEqual(
    disjoint.map((p) => p.id),
    [1, 2],
  );

  // Ghost and destination masking work accurately across concurrent pours
  assert.deepEqual(getWaterBottleDisplayState(['amber'], 0, disjoint), {
    isSourceGhost: true,
    displayedLayers: ['amber'],
  });
  assert.deepEqual(getWaterBottleDisplayState(['emerald', 'azure'], 1, disjoint), {
    isSourceGhost: false,
    displayedLayers: ['emerald'],
  });
  assert.deepEqual(getWaterBottleDisplayState(['crimson'], 4, disjoint), {
    isSourceGhost: false,
    displayedLayers: ['crimson'],
  });

  // Overlapping bottle (source OR dest) drops the older pour to avoid conflicting overlays
  const overlapDest = makePour(3, 4, 1);
  assert.deepEqual(
    resolveNextWaterPours(disjoint, overlapDest).map((p) => p.id),
    [2, 3],
  );
  const overlapChain = makePour(4, 3, 5);
  assert.deepEqual(
    resolveNextWaterPours(disjoint, overlapChain).map((p) => p.id),
    [1, 4],
  );

  // Concurrency stays bounded at MAX_CONCURRENT_WATER_POURS
  const capped = resolveNextWaterPours(
    [makePour(10, 0, 1), makePour(11, 2, 3), makePour(12, 4, 5)],
    makePour(13, 6, 7),
  );
  assert.equal(capped.length, MAX_CONCURRENT_WATER_POURS);
  assert.deepEqual(
    capped.map((p) => p.id),
    [11, 12, 13],
  );
});

test('duration, clamp01, and wavy meniscus helpers stay bounded and deterministic', () => {
  assert.equal(clamp01(-1), 0);
  assert.equal(clamp01(0.5), 0.5);
  assert.equal(clamp01(2), 1);
  assert.ok(computeWaterPourDurationMs(1) < computeWaterPourDurationMs(3));
  assert.ok(computeBallTransferDurationMs(100) <= computeBallTransferDurationMs(400));

  const path = buildWavyMeniscusPath(16, 80, 100, 3, 0.5, 6);
  assert.ok(path.startsWith('M 16.0 '));
  assert.ok(path.includes(' Q '));
});

test('computeBoardLocalScale and toBoardLocalRect eliminate double-scaling under desktop CSS zoom while preserving unscaled parity', () => {
  const layoutW = 768;
  const layoutH = 260;

  // Unzoomed / mobile: exact 1:1 parity
  const unzoomedBoard = { left: 100, top: 200, width: layoutW, height: layoutH };
  const unzoomedBottle = { left: 260, top: 224, width: 88, height: 174 };
  assert.deepEqual(computeBoardLocalScale(unzoomedBoard, layoutW, layoutH), {
    scaleX: 1,
    scaleY: 1,
  });
  assert.deepEqual(toBoardLocalRect(unzoomedBoard, unzoomedBottle, layoutW, layoutH), {
    left: 160,
    top: 24,
    width: 88,
    height: 174,
  });

  // Sub-pixel rounding noise collapses cleanly to exact 1.0
  const subpixelBoard = { left: 0, top: 0, width: layoutW + 0.4, height: layoutH - 0.3 };
  assert.deepEqual(computeBoardLocalScale(subpixelBoard, layoutW, layoutH), {
    scaleX: 1,
    scaleY: 1,
  });

  // Desktop CSS zoom (1.25x, 1.5x) and zoom-out (0.8x): recovers exact board-local layout coords
  for (const zoom of [0.8, 1.25, 1.5]) {
    const zoomedBoard = {
      left: 100 * zoom,
      top: 200 * zoom,
      width: layoutW * zoom,
      height: layoutH * zoom,
    };
    const zoomedBottle = {
      left: (100 + 160) * zoom,
      top: (200 + 24) * zoom,
      width: 88 * zoom,
      height: 174 * zoom,
    };
    const scale = computeBoardLocalScale(zoomedBoard, layoutW, layoutH);
    assert.ok(Math.abs(scale.scaleX - zoom) < 1e-6);
    assert.ok(Math.abs(scale.scaleY - zoom) < 1e-6);

    const local = toBoardLocalRect(zoomedBoard, zoomedBottle, layoutW, layoutH);
    assert.ok(local !== null);
    assert.ok(Math.abs(local.left - 160) < 1e-6);
    assert.ok(Math.abs(local.top - 24) < 1e-6);
    assert.ok(Math.abs(local.width - 88) < 1e-6);
    assert.ok(Math.abs(local.height - 174) < 1e-6);
  }

  // Invalid or missing layout dimensions fall back safely to { 1, 1 } and reject invalid rects
  assert.deepEqual(computeBoardLocalScale(unzoomedBoard, 0, layoutH), {
    scaleX: 1,
    scaleY: 1,
  });
  assert.deepEqual(computeBoardLocalScale(unzoomedBoard, Number.NaN, -10), {
    scaleX: 1,
    scaleY: 1,
  });
  assert.equal(toBoardLocalRect(null, unzoomedBottle, layoutW, layoutH), null);
  assert.equal(toBoardLocalRect(unzoomedBoard, { left: 0, top: 0, width: 0, height: 100 }, layoutW, layoutH), null);
});
