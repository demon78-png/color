import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatExtraContainerAllowance,
  formatSelectionFeedback,
  getActionAvailabilityInfo,
  getValidBallDestinationIndices,
  getValidWaterDestinationIndices,
  shouldClearAnimationToken,
} from './gameplayFeedback';

test('getValidWaterDestinationIndices delegates to Water Sort rules accurately', () => {
  const bottles = [
    ['crimson', 'azure'] as const,
    ['azure', 'azure'] as const, // matches azure, room for 2
    ['emerald', 'emerald', 'emerald', 'emerald'] as const, // full
    [] as const, // empty
    ['crimson', 'emerald'] as const, // mismatch
  ];

  assert.deepEqual(getValidWaterDestinationIndices(bottles, 0, 4), [1, 3]);
  assert.deepEqual(getValidWaterDestinationIndices(bottles, 3, 4), []); // empty source
  assert.deepEqual(getValidWaterDestinationIndices(bottles, null, 4), []);
  assert.deepEqual(getValidWaterDestinationIndices(bottles, -1, 4), []);
  assert.deepEqual(getValidWaterDestinationIndices(bottles, 99, 4), []);
});

test('getValidBallDestinationIndices delegates to Ball Sort rules accurately', () => {
  const tubes = [
    ['amber', 'coral'] as const,
    ['violet', 'coral'] as const, // matches coral, room for 2
    ['coral', 'coral', 'coral', 'coral'] as const, // full
    [] as const, // empty
    ['azure'] as const, // mismatch
  ];

  assert.deepEqual(getValidBallDestinationIndices(tubes, 0, 4), [1, 3]);
  assert.deepEqual(getValidBallDestinationIndices(tubes, 3, 4), []);
  assert.deepEqual(getValidBallDestinationIndices(tubes, null, 4), []);
  assert.deepEqual(getValidBallDestinationIndices(tubes, 5, 4), []);
});

test('formatSelectionFeedback produces clear accessible messages with color and target counts', () => {
  assert.equal(
    formatSelectionFeedback({
      mode: 'water',
      containerIndex: 0,
      topColor: 'azure',
      validTargetCount: 2,
      switched: false,
    }),
    'Bottle 1 selected (Cobalt Blue) · 2 valid pour targets highlighted.',
  );

  assert.equal(
    formatSelectionFeedback({
      mode: 'ball',
      containerIndex: 2,
      topColor: 'coral',
      validTargetCount: 1,
      switched: true,
    }),
    'Switched to Tube 3 (Rose Pink) · 1 valid drop target highlighted.',
  );

  assert.equal(
    formatSelectionFeedback({
      mode: 'water',
      containerIndex: 1,
      topColor: 'emerald',
      validTargetCount: 0,
      switched: false,
    }),
    'Bottle 2 selected (Emerald) · No valid pour targets right now — pick another bottle or tap again to deselect.',
  );
});

test('getActionAvailabilityInfo explains unavailable actions accurately across states', () => {
  // Fresh board at move 0
  const fresh = getActionAvailabilityInfo({
    mode: 'water',
    isPlayableBoard: true,
    isCompleted: false,
    historyLength: 0,
    moves: 0,
    extraContainersAdded: 0,
    maxExtraContainers: 2,
    canAddExtra: true,
    hasValidMoves: true,
  });
  assert.deepEqual(fresh.disabledActions, {
    undo: true,
    restart: true,
    hint: false,
    extra_container: false,
  });
  assert.equal(fresh.disabledReasons.undo, 'No moves yet');
  assert.equal(fresh.disabledReasons.restart, 'Already at start');
  assert.equal(fresh.disabledReasons.hint, undefined);

  // Dead-end board with max extras reached
  const stuck = getActionAvailabilityInfo({
    mode: 'ball',
    isPlayableBoard: true,
    isCompleted: false,
    historyLength: 6,
    moves: 6,
    extraContainersAdded: 2,
    maxExtraContainers: 2,
    canAddExtra: false,
    hasValidMoves: false,
  });
  assert.equal(stuck.disabledActions.undo, false);
  assert.equal(stuck.disabledActions.restart, false);
  assert.equal(stuck.disabledActions.hint, true);
  assert.equal(stuck.disabledReasons.hint, 'No valid moves left');
  assert.equal(stuck.disabledActions.extra_container, true);
  assert.equal(stuck.disabledReasons.extra_container, 'Max 2 extra tubes used');

  // Completed board
  const done = getActionAvailabilityInfo({
    mode: 'water',
    isPlayableBoard: true,
    isCompleted: true,
    historyLength: 5,
    moves: 5,
    extraContainersAdded: 0,
    maxExtraContainers: 2,
    canAddExtra: false,
  });
  assert.equal(done.disabledActions.undo, true);
  assert.equal(done.disabledActions.hint, true);
  assert.equal(done.disabledActions.extra_container, true);
  assert.equal(done.disabledActions.restart, false);
  assert.equal(done.disabledReasons.undo, 'Level complete');

  // Unplayable board
  const unplayable = getActionAvailabilityInfo({
    mode: 'ball',
    isPlayableBoard: false,
    isCompleted: false,
    historyLength: 0,
    moves: 0,
    extraContainersAdded: 0,
    maxExtraContainers: 2,
    canAddExtra: false,
  });
  assert.deepEqual(unplayable.disabledActions, {
    undo: true,
    restart: true,
    hint: true,
    extra_container: true,
  });
  assert.equal(unplayable.disabledReasons.restart, 'Board unavailable');
});

test('shouldClearAnimationToken guards against stale timer callbacks on rapid moves', () => {
  assert.equal(shouldClearAnimationToken(1, 1), true);
  assert.equal(shouldClearAnimationToken(2, 1), false);
  assert.equal(shouldClearAnimationToken(5, 4), false);
  assert.equal(shouldClearAnimationToken(5, 5), true);
});

test('formatExtraContainerAllowance reflects exact remaining allowance', () => {
  assert.equal(formatExtraContainerAllowance('water', 0, 2), '2 of 2 extra bottles remaining');
  assert.equal(formatExtraContainerAllowance('water', 1, 2), '1 of 2 extra bottle remaining');
  assert.equal(formatExtraContainerAllowance('ball', 2, 2), 'Limit reached (2/2 extra tubes used)');
});
