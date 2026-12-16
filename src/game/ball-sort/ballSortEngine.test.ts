import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addExtraTube,
  applyBallMove,
  canAddExtraTube,
  canMoveBall,
  createInitialBallSortState,
  deselectTube,
  findSuggestedBallMove,
  hasAnyValidBallMove,
  isBallLevelVictory,
  isTubeCompleted,
  MAX_EXTRA_TUBES_PER_RUN,
  restartBallLevel,
  selectTube,
  tapTube,
  undoBallMove,
  validateBallSortLevelConfig,
} from './ballSortEngine';
import { getSeededLevelDefinition } from '../../progression/levelCatalog';

test('1. initial board state verification clones inputs cleanly', () => {
  const sourceTubes = [
    ['teal', 'coral', 'gold', 'violet'] as const,
    ['coral', 'teal', 'violet', 'gold'] as const,
    [] as const,
  ];
  const state = createInitialBallSortState({
    levelNumber: 1,
    capacity: 4,
    tubes: sourceTubes,
  });

  assert.equal(state.levelNumber, 1);
  assert.equal(state.capacity, 4);
  assert.equal(state.moves, 0);
  assert.equal(state.selectedTubeIndex, null);
  assert.equal(state.history.length, 0);
  assert.equal(state.isCompleted, false);
  assert.deepEqual(state.tubes, [
    ['teal', 'coral', 'gold', 'violet'],
    ['coral', 'teal', 'violet', 'gold'],
    [],
  ]);
});

test('2 & 8. valid ball move onto empty tube moves strictly ONE ball', () => {
  // Top two balls in tube 0 are BOTH 'teal' — Ball Sort moves only ONE ball per move
  const state = createInitialBallSortState({
    levelNumber: 1,
    capacity: 4,
    tubes: [
      ['coral', 'coral', 'teal', 'teal'],
      ['teal', 'teal', 'coral', 'coral'],
      [],
    ],
  });

  const res = applyBallMove(state, 0, 2);
  assert.equal(res.valid, true);
  assert.deepEqual(res.move, { fromIndex: 0, toIndex: 2, color: 'teal' });
  assert.equal(res.state.moves, 1);
  assert.deepEqual(res.state.tubes[0], ['coral', 'coral', 'teal']);
  assert.deepEqual(res.state.tubes[2], ['teal']);
});

test('3. valid ball move onto matching color ball succeeds', () => {
  const state = createInitialBallSortState({
    levelNumber: 1,
    capacity: 4,
    tubes: [
      ['coral', 'gold'],
      ['teal', 'gold'],
      [],
    ],
  });

  const check = canMoveBall(state.tubes, 0, 1, 4);
  assert.equal(check.valid, true);
  assert.equal(check.color, 'gold');

  const res = applyBallMove(state, 0, 1);
  assert.equal(res.valid, true);
  assert.deepEqual(res.state.tubes[0], ['coral']);
  assert.deepEqual(res.state.tubes[1], ['teal', 'gold', 'gold']);
  assert.equal(res.state.moves, 1);
});

test('4, 5, 6, 7 & 9. rejects mismatched color, full tube, empty source, same tube without incrementing moves', () => {
  const state = createInitialBallSortState({
    levelNumber: 1,
    capacity: 4,
    tubes: [
      ['coral', 'teal'],
      ['gold', 'violet'],
      ['coral', 'coral', 'coral', 'coral'],
      [],
    ],
  });

  // Mismatched top color (teal -> violet)
  const mismatch = applyBallMove(state, 0, 1);
  assert.equal(mismatch.valid, false);
  assert.equal(mismatch.reason, 'color_mismatch');
  assert.equal(mismatch.state.moves, 0);
  assert.deepEqual(mismatch.state.tubes, state.tubes);

  // Full destination tube
  const full = applyBallMove(state, 0, 2);
  assert.equal(full.valid, false);
  assert.equal(full.reason, 'destination_full');
  assert.equal(full.state.moves, 0);

  // Empty source tube
  const emptySrc = applyBallMove(state, 3, 0);
  assert.equal(emptySrc.valid, false);
  assert.equal(emptySrc.reason, 'empty_source');
  assert.equal(emptySrc.state.moves, 0);

  // Same tube
  const same = applyBallMove(state, 0, 0);
  assert.equal(same.valid, false);
  assert.equal(same.reason, 'same_tube');
  assert.equal(same.state.moves, 0);

  // Out-of-bounds index
  const badIdx = applyBallMove(state, 0, 99);
  assert.equal(badIdx.valid, false);
  assert.equal(badIdx.reason, 'invalid_index');
  assert.equal(badIdx.state.moves, 0);
});

test('10 & 11. tap selection, deselection, and switching selection between incompatible tubes', () => {
  let state = createInitialBallSortState({
    levelNumber: 1,
    capacity: 4,
    tubes: [
      ['coral', 'teal'],
      ['gold', 'violet'],
      ['emerald', 'teal'],
      [],
    ],
  });

  // Tapping empty tube with no selection stays unselected
  const emptyTap = tapTube(state, 3);
  assert.equal(emptyTap.outcome, 'invalid_move');
  assert.equal(emptyTap.state.selectedTubeIndex, null);
  assert.equal(emptyTap.state.moves, 0);

  // Select tube 0 (top teal)
  const select0 = tapTube(state, 0);
  assert.equal(select0.outcome, 'selected');
  assert.equal(select0.state.selectedTubeIndex, 0);
  state = select0.state;

  // Tap tube 0 again -> deselects cleanly
  const deselect0 = tapTube(state, 0);
  assert.equal(deselect0.outcome, 'deselected');
  assert.equal(deselect0.state.selectedTubeIndex, null);
  assert.equal(deselect0.state.moves, 0);
  state = deselect0.state;

  // Explicit selectTube / deselectTube helpers
  const viaHelper = selectTube(state, 0);
  assert.equal(viaHelper.selectedTubeIndex, 0);
  assert.equal(deselectTube(viaHelper).selectedTubeIndex, null);

  // Tap tube 0 then tap incompatible non-empty tube 1 -> switches selection without incrementing moves
  state = tapTube(state, 0).state;
  const switched = tapTube(state, 1);
  assert.equal(switched.outcome, 'switched_selection');
  assert.equal(switched.state.selectedTubeIndex, 1);
  assert.equal(switched.state.moves, 0);
  assert.deepEqual(switched.state.tubes, state.tubes);

  // Now tapping empty tube 3 moves the 'violet' ball from tube 1
  const movedAfterSwitch = tapTube(switched.state, 3);
  assert.equal(movedAfterSwitch.outcome, 'moved');
  assert.deepEqual(movedAfterSwitch.move, {
    fromIndex: 1,
    toIndex: 3,
    color: 'violet',
  });
  assert.equal(movedAfterSwitch.state.moves, 1);
  assert.deepEqual(movedAfterSwitch.state.tubes[1], ['gold']);
  assert.deepEqual(movedAfterSwitch.state.tubes[3], ['violet']);
});

test('12. undo restores exact previous board state and move count across multiple moves', () => {
  const initial = createInitialBallSortState({
    levelNumber: 1,
    capacity: 4,
    tubes: [
      ['coral', 'teal', 'gold'],
      ['teal', 'coral'],
      [],
    ],
  });

  // Cannot undo before first move
  const noopUndo = undoBallMove(initial);
  assert.equal(noopUndo.undone, false);

  const step1 = applyBallMove(initial, 0, 2);
  assert.equal(step1.valid, true);
  const step2 = applyBallMove(step1.state, 0, 1);
  // top of 0 is teal, top of 1 is coral -> invalid; instead move gold from 2? No, move teal 0 -> empty not valid; move coral 1 -> empty? tube 2 has gold. Let's test 2 valid moves:
  assert.equal(step2.valid, false);

  const validStep2 = applyBallMove(step1.state, 1, 2); // moves coral onto gold -> invalid
  assert.equal(validStep2.valid, false);

  // Setup a board cleanly with 2 sequential valid moves
  const seqInit = createInitialBallSortState({
    levelNumber: 1,
    capacity: 4,
    tubes: [
      ['coral', 'gold', 'teal'],
      ['teal', 'gold'],
      [],
    ],
  });
  const m1 = applyBallMove(seqInit, 0, 2).state; // [coral, gold], [teal, gold], [teal]
  const m2 = applyBallMove(m1, 0, 1).state; // [coral], [teal, gold, gold], [teal]
  assert.equal(m2.moves, 2);

  const u1 = undoBallMove(m2);
  assert.equal(u1.undone, true);
  assert.equal(u1.state.moves, 1);
  assert.deepEqual(u1.state.tubes, m1.tubes);

  const u2 = undoBallMove(u1.state);
  assert.equal(u2.undone, true);
  assert.equal(u2.state.moves, 0);
  assert.deepEqual(u2.state.tubes, seqInit.tubes);
});

test('13. restart restores initial starting board layout and resets moves & history', () => {
  const init = createInitialBallSortState({
    levelNumber: 1,
    capacity: 4,
    tubes: [
      ['coral', 'gold'],
      ['teal', 'gold'],
      [],
    ],
  });

  const moved = applyBallMove(init, 0, 1).state;
  const movedSelected = selectTube(moved, 2); // no-op empty, select 1
  const selected = selectTube(movedSelected, 1);
  assert.equal(selected.moves, 1);
  assert.equal(selected.history.length, 1);

  const restarted = restartBallLevel(selected);
  assert.equal(restarted.moves, 0);
  assert.equal(restarted.history.length, 0);
  assert.equal(restarted.selectedTubeIndex, null);
  assert.equal(restarted.isCompleted, false);
  assert.deepEqual(restarted.tubes, init.tubes);
});

test('14, 15 & 16. victory detection, incomplete/mixed-color non-victory, and post-victory locks', () => {
  // Split monochrome partial tubes must NOT trigger victory
  assert.equal(
    isBallLevelVictory(
      [
        ['teal', 'teal'],
        ['teal', 'teal'],
        ['coral', 'coral', 'coral', 'coral'],
      ],
      4,
    ),
    false,
  );

  // Mixed full tube must NOT trigger victory
  assert.equal(
    isBallLevelVictory(
      [
        ['teal', 'teal', 'teal', 'coral'],
        ['coral', 'coral', 'coral', 'teal'],
        [],
      ],
      4,
    ),
    false,
  );

  // One final ball move completes the level
  const preWin = createInitialBallSortState({
    levelNumber: 1,
    capacity: 4,
    tubes: [
      ['teal', 'teal', 'teal'],
      ['coral', 'coral', 'coral', 'coral'],
      ['teal'],
    ],
  });

  assert.equal(isTubeCompleted(preWin.tubes[1], 4), true);
  assert.equal(isTubeCompleted(preWin.tubes[0], 4), false);

  const winMove = tapTube(tapTube(preWin, 2).state, 0);
  assert.equal(winMove.outcome, 'moved');
  assert.equal(winMove.state.isCompleted, true);
  assert.equal(winMove.state.moves, 1);

  // Post-victory lock prevents moves, selection, and undo
  const blockedTap = tapTube(winMove.state, 1);
  assert.equal(blockedTap.outcome, 'ignored_completed');
  assert.equal(blockedTap.state.moves, 1);

  const blockedMove = applyBallMove(winMove.state, 1, 2);
  assert.equal(blockedMove.valid, false);
  assert.equal(blockedMove.reason, 'completed');

  const blockedUndo = undoBallMove(winMove.state);
  assert.equal(blockedUndo.undone, false);

  // Hint also returns null when completed
  assert.equal(findSuggestedBallMove(winMove.state), null);
});

test('17 & 18. level config validation and playable Level 1 solves completely via hint solver', () => {
  const invalidCounts = validateBallSortLevelConfig(
    [
      ['teal', 'teal', 'coral'],
      ['coral', 'coral', 'coral'],
    ],
    4,
  );
  assert.equal(invalidCounts.valid, false);

  const overCap = validateBallSortLevelConfig(
    [['teal', 'teal', 'teal', 'teal', 'teal']],
    4,
  );
  assert.equal(overCap.valid, false);

  const level1Def = getSeededLevelDefinition('ball', 1);
  assert.equal(level1Def.hasPlayableConfiguration, true);
  assert.ok(level1Def.previewContainers);

  const validation = validateBallSortLevelConfig(
    level1Def.previewContainers,
    level1Def.capacity,
  );
  assert.equal(validation.valid, true);

  let state = createInitialBallSortState({
    levelNumber: 1,
    capacity: level1Def.capacity,
    tubes: level1Def.previewContainers,
  });

  const maxSteps = 40;
  let steps = 0;
  while (!state.isCompleted && steps < maxSteps) {
    const hint = findSuggestedBallMove(state, 12000);
    assert.ok(hint, `Expected valid Ball Sort hint at step ${steps}`);
    const stepRes = applyBallMove(state, hint.fromIndex, hint.toIndex);
    assert.equal(stepRes.valid, true);
    state = stepRes.state;
    steps += 1;
  }

  assert.equal(state.isCompleted, true, 'Curated Ball Sort Level 1 should solve cleanly');
  assert.ok(steps > 0 && steps <= maxSteps);
});

test('M5: addExtraTube adds empty tube, preserves initialTubes/undo/restart, and caps per-run limit', () => {
  let state = createInitialBallSortState({
    levelNumber: 1,
    capacity: 4,
    tubes: [
      ['teal', 'coral', 'gold', 'violet'],
      ['coral', 'teal', 'violet', 'gold'],
      [],
    ],
  });

  state = applyBallMove(state, 0, 2).state; // violet -> tube 2
  const extra1 = addExtraTube(state);
  assert.equal(extra1.added, true);
  assert.equal(extra1.newTubeIndex, 3);
  assert.equal(extra1.state.tubes.length, 4);
  assert.deepEqual(extra1.state.tubes[3], []);
  assert.equal(extra1.state.extraTubesAdded, 1);
  assert.equal(extra1.state.initialTubes.length, 3);

  // Move single ball into extra tube, then undo cleanly
  const movedIntoExtra = applyBallMove(extra1.state, 1, 3); // gold -> tube 3
  assert.equal(movedIntoExtra.valid, true);
  const undone = undoBallMove(movedIntoExtra.state);
  assert.equal(undone.undone, true);
  assert.equal(undone.state.tubes.length, 4);
  assert.deepEqual(undone.state.tubes[3], []);

  const extra2 = addExtraTube(undone.state);
  assert.equal(extra2.added, true);
  assert.equal(extra2.state.extraTubesAdded, MAX_EXTRA_TUBES_PER_RUN);
  assert.equal(canAddExtraTube(extra2.state).allowed, false);
  const extra3 = addExtraTube(extra2.state);
  assert.equal(extra3.added, false);
  assert.equal(extra3.reason, 'limit_reached');

  // Restart restores original tube layout
  const restarted = restartBallLevel(extra2.state);
  assert.equal(restarted.tubes.length, 3);
  assert.equal(restarted.extraTubesAdded, 0);
  assert.equal(restarted.moves, 0);
});

test('M10.6: hasAnyValidBallMove accurately detects dead-end and playable boards', () => {
  const deadEnd = createInitialBallSortState({
    levelNumber: 1,
    capacity: 4,
    tubes: [
      ['teal', 'coral', 'gold', 'violet'],
      ['coral', 'teal', 'violet', 'gold'],
    ],
  });
  assert.equal(hasAnyValidBallMove(deadEnd), false);

  const playable = addExtraTube(deadEnd).state;
  assert.equal(hasAnyValidBallMove(playable), true);

  const solved = createInitialBallSortState({
    levelNumber: 1,
    capacity: 4,
    tubes: [
      ['teal', 'teal', 'teal', 'teal'],
      ['coral', 'coral', 'coral', 'coral'],
      [],
    ],
  });
  assert.equal(hasAnyValidBallMove(solved), false);
});

test('M11: findSuggestedBallMove suggests a valid move on Level 500 without mutating input state', () => {
  const def500 = getSeededLevelDefinition('ball', 500);
  assert.ok(def500.previewContainers);
  const state = createInitialBallSortState({
    levelNumber: 500,
    capacity: def500.capacity,
    tubes: def500.previewContainers,
  });
  const snapshotBefore = JSON.stringify(state.tubes);

  const suggestion = findSuggestedBallMove(state);
  assert.ok(suggestion, 'Expected a valid suggested move for Ball Sort Level 500');
  assert.equal(JSON.stringify(state.tubes), snapshotBefore);

  const check = canMoveBall(state.tubes, suggestion.fromIndex, suggestion.toIndex, state.capacity);
  assert.equal(check.valid, true);
  assert.equal(check.color, suggestion.color);
});
