import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWavyMeniscusPath,
  clamp01,
  computeBallTransferDurationMs,
  computeBallTransferFrame,
  computeWaterPourDurationMs,
  computeWaterPourFrame,
  getVisibleBallsDuringTransfer,
} from './transferAnimation';

const SOURCE_RECT = { left: 100, top: 80, width: 88, height: 174 };
const DEST_RECT = { left: 360, top: 80, width: 88, height: 174 };
const DEST_LEFT_RECT = { left: 12, top: 80, width: 88, height: 174 };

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

  const mid = computeBallTransferFrame(0.47, spec, SOURCE_RECT, DEST_RECT);
  assert.equal(mid.phase, 'arc');
  // Ball should fly significantly ABOVE both tube rims at the apex
  assert.ok(mid.center.y < SOURCE_RECT.top, `Expected ball apex above tube top, got ${mid.center.y}`);
  // Horizontal position should be midway between source and destination
  assert.ok(mid.center.x > SOURCE_RECT.left + 80 && mid.center.x < DEST_RECT.left + 20);
  assert.ok(mid.rotationDeg > 30);

  const end = computeBallTransferFrame(1, spec, SOURCE_RECT, DEST_RECT);
  assert.equal(end.phase, 'land');
  assert.ok(Math.abs(end.scaleX - 1) < 0.01);
  assert.ok(Math.abs(end.scaleY - 1) < 0.01);
  assert.ok(Math.abs(end.center.x - (DEST_RECT.left + DEST_RECT.width * 0.5)) < 1);
  assert.ok(end.center.y > DEST_RECT.top + 80);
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
