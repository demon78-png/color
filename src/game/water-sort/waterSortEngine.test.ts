import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addExtraBottle,
  applyMove,
  calculatePourAmount,
  canAddExtraBottle,
  canPour,
  cloneBottles,
  createInitialWaterSortState,
  findSuggestedMove,
  hasAnyValidWaterMove,
  isBottleCompleted,
  isLevelVictory,
  MAX_EXTRA_BOTTLES_PER_RUN,
  restartLevel,
  selectBottle,
  tapBottle,
  undoMove,
  type WaterSortBottle,
} from './waterSortEngine';
import { CURATED_WATER_SORT_LEVELS } from '../../progression/waterSortLevels';
import { getSeededLevelDefinition } from '../../progression/levelCatalog';
import type { PuzzleColorId } from '../../types/game';

function solveWithBfs(
  initial: readonly (readonly PuzzleColorId[])[],
  capacity: number = 4,
  maxVisited: number = 25000,
): number | null {
  const start = cloneBottles(initial);
  if (isLevelVictory(start, capacity)) return 0;

  const encode = (b: WaterSortBottle[]) => b.map((x) => x.join(',')).sort().join('|');
  const visited = new Set<string>([encode(start)]);
  const queue: Array<{ bottles: WaterSortBottle[]; depth: number }> = [
    { bottles: start, depth: 0 },
  ];

  let cursor = 0;
  while (cursor < queue.length && visited.size < maxVisited) {
    const { bottles, depth } = queue[cursor++];
    for (let from = 0; from < bottles.length; from += 1) {
      const src = bottles[from];
      if (src.length === 0 || isBottleCompleted(src, capacity)) continue;

      let triedEmpty = false;
      for (let to = 0; to < bottles.length; to += 1) {
        if (from === to) continue;
        const dst = bottles[to];
        if (dst.length === 0) {
          if (src.every((c) => c === src[0])) continue;
          if (triedEmpty) continue;
          triedEmpty = true;
        }
        const check = canPour(bottles, from, to, capacity);
        if (!check.valid || !check.color || check.amount <= 0) continue;

        const next = cloneBottles(bottles);
        for (let k = 0; k < check.amount; k += 1) {
          const u = next[from].pop();
          if (u) next[to].push(u);
        }
        if (isLevelVictory(next, capacity)) {
          return depth + 1;
        }
        const key = encode(next);
        if (!visited.has(key)) {
          visited.add(key);
          queue.push({ bottles: next, depth: depth + 1 });
        }
      }
    }
  }
  return null;
}

test('1. valid pouring into an empty bottle transfers top connected group and updates move count', () => {
  const state = createInitialWaterSortState({
    levelNumber: 1,
    capacity: 4,
    bottles: [
      ['crimson', 'azure', 'amber'],
      [],
    ],
  });

  const check = canPour(state.bottles, 0, 1, 4);
  assert.equal(check.valid, true);
  assert.equal(check.amount, 1);
  assert.equal(check.color, 'amber');

  const res = applyMove(state, 0, 1);
  assert.equal(res.valid, true);
  assert.deepEqual(res.state.bottles, [['crimson', 'azure'], ['amber']]);
  assert.equal(res.state.moves, 1);
});

test('2. valid pouring into a matching-colour bottle merges liquid cleanly', () => {
  const state = createInitialWaterSortState({
    levelNumber: 1,
    capacity: 4,
    bottles: [
      ['crimson', 'azure'],
      ['emerald', 'azure'],
    ],
  });

  const res = applyMove(state, 0, 1);
  assert.equal(res.valid, true);
  assert.deepEqual(res.state.bottles, [
    ['crimson'],
    ['emerald', 'azure', 'azure'],
  ]);
  assert.equal(res.state.moves, 1);
});

test('3. invalid pouring into a different-colour bottle does not modify state', () => {
  const state = createInitialWaterSortState({
    levelNumber: 1,
    capacity: 4,
    bottles: [
      ['crimson', 'azure'],
      ['emerald', 'amber'],
    ],
  });

  const check = canPour(state.bottles, 0, 1, 4);
  assert.equal(check.valid, false);
  assert.equal(check.reason, 'color_mismatch');

  const res = applyMove(state, 0, 1);
  assert.equal(res.valid, false);
  assert.equal(res.state, state);
  assert.equal(res.state.moves, 0);
});

test('4. invalid pouring into a full bottle does not modify state', () => {
  const state = createInitialWaterSortState({
    levelNumber: 1,
    capacity: 4,
    bottles: [
      ['crimson', 'azure'],
      ['azure', 'azure', 'azure', 'azure'],
    ],
  });

  const check = canPour(state.bottles, 0, 1, 4);
  assert.equal(check.valid, false);
  assert.equal(check.reason, 'destination_full');

  const res = applyMove(state, 0, 1);
  assert.equal(res.valid, false);
  assert.equal(res.state, state);
  assert.equal(res.state.moves, 0);
});

test('5. pouring transfers the entire connected top group of the same colour', () => {
  const state = createInitialWaterSortState({
    levelNumber: 1,
    capacity: 4,
    bottles: [
      ['crimson', 'teal', 'teal', 'teal'],
      [],
    ],
  });

  assert.equal(calculatePourAmount(state.bottles, 0, 1, 4), 3);
  const res = applyMove(state, 0, 1);
  assert.equal(res.valid, true);
  assert.deepEqual(res.state.bottles, [['crimson'], ['teal', 'teal', 'teal']]);
  assert.equal(res.move?.amount, 3);
});

test('6. bottle capacity enforcement caps transfer to remaining space in destination', () => {
  const state = createInitialWaterSortState({
    levelNumber: 1,
    capacity: 4,
    bottles: [
      ['crimson', 'gold', 'gold', 'gold'],
      ['violet', 'violet', 'gold'],
    ],
  });

  assert.equal(calculatePourAmount(state.bottles, 0, 1, 4), 1);
  const res = applyMove(state, 0, 1);
  assert.equal(res.valid, true);
  assert.deepEqual(res.state.bottles, [
    ['crimson', 'gold', 'gold'],
    ['violet', 'violet', 'gold', 'gold'],
  ]);
});

test('7. empty source bottle cannot pour and cannot be selected via tapBottle', () => {
  const state = createInitialWaterSortState({
    levelNumber: 1,
    capacity: 4,
    bottles: [[], ['crimson', 'azure']],
  });

  const check = canPour(state.bottles, 0, 1, 4);
  assert.equal(check.valid, false);
  assert.equal(check.reason, 'empty_source');

  const tapEmpty = tapBottle(state, 0);
  assert.equal(tapEmpty.outcome, 'invalid_pour');
  assert.equal(tapEmpty.reason, 'empty_source');
  assert.equal(tapEmpty.state.selectedBottleIndex, null);
  assert.equal(tapEmpty.state.moves, 0);
});

test('8 & 9. single and multiple consecutive undo operations restore exact states and move counts', () => {
  let state = createInitialWaterSortState({
    levelNumber: 2,
    capacity: 4,
    bottles: [
      ['teal', 'coral', 'gold'],
      ['gold', 'coral'],
      [],
    ],
  });

  // Undoing at move 0 returns undone: false
  const initialUndo = undoMove(state);
  assert.equal(initialUndo.undone, false);

  const m1 = applyMove(state, 0, 2); // moves gold
  assert.equal(m1.valid, true);
  state = m1.state;
  assert.equal(state.moves, 1);

  const m2 = applyMove(state, 0, 1); // moves coral onto coral
  assert.equal(m2.valid, true);
  state = m2.state;
  assert.equal(state.moves, 2);
  assert.deepEqual(state.bottles, [['teal'], ['gold', 'coral', 'coral'], ['gold']]);

  const u1 = undoMove(state);
  assert.equal(u1.undone, true);
  assert.equal(u1.state.moves, 1);
  assert.deepEqual(u1.state.bottles, [['teal', 'coral'], ['gold', 'coral'], ['gold']]);

  const u2 = undoMove(u1.state);
  assert.equal(u2.undone, true);
  assert.equal(u2.state.moves, 0);
  assert.deepEqual(u2.state.bottles, [['teal', 'coral', 'gold'], ['gold', 'coral'], []]);

  const u3 = undoMove(u2.state);
  assert.equal(u3.undone, false);
});

test('10. restart restores original level configuration, zero moves, empty history, and clears selection', () => {
  let state = createInitialWaterSortState({
    levelNumber: 1,
    capacity: 4,
    bottles: [
      ['crimson', 'azure', 'amber'],
      ['emerald', 'amber'],
      [],
    ],
  });

  state = applyMove(state, 0, 1).state;
  state = selectBottle(state, 0);
  assert.equal(state.moves, 1);
  assert.equal(state.history.length, 1);
  assert.equal(state.selectedBottleIndex, 0);

  const restarted = restartLevel(state);
  assert.deepEqual(restarted.bottles, [
    ['crimson', 'azure', 'amber'],
    ['emerald', 'amber'],
    [],
  ]);
  assert.equal(restarted.moves, 0);
  assert.equal(restarted.history.length, 0);
  assert.equal(restarted.selectedBottleIndex, null);
  assert.equal(restarted.isCompleted, false);
});

test('11. victory detection completes on solved board and blocks subsequent moves', () => {
  const initial = createInitialWaterSortState({
    levelNumber: 1,
    capacity: 4,
    bottles: [
      ['crimson', 'crimson', 'crimson'],
      ['azure', 'azure', 'azure', 'azure'],
      ['crimson'],
      [],
    ],
  });

  assert.equal(initial.isCompleted, false);

  const winRes = applyMove(initial, 2, 0);
  assert.equal(winRes.valid, true);
  assert.equal(winRes.state.isCompleted, true);
  assert.equal(isBottleCompleted(winRes.state.bottles[0], 4), true);
  assert.equal(isBottleCompleted(winRes.state.bottles[1], 4), true);
  assert.equal(isBottleCompleted(winRes.state.bottles[2], 4), false);

  // Moves after victory are blocked
  const blockedTap = tapBottle(winRes.state, 0);
  assert.equal(blockedTap.outcome, 'ignored_completed');
  const blockedMove = applyMove(winRes.state, 0, 2);
  assert.equal(blockedMove.valid, false);
  assert.equal(blockedMove.reason, 'completed');
});

test('12. victory is NOT triggered prematurely when monochrome colour is split across bottles', () => {
  const splitBottles: WaterSortBottle[] = [
    ['azure', 'azure'],
    ['azure', 'azure'],
    ['crimson', 'crimson', 'crimson', 'crimson'],
    [],
  ];

  assert.equal(isBottleCompleted(splitBottles[0], 4), false);
  assert.equal(isLevelVictory(splitBottles, 4), false);

  const allEmpty: WaterSortBottle[] = [[], [], []];
  assert.equal(isLevelVictory(allEmpty, 4), false);
});

test('13. tap interactions track move counter accurately across select, deselect, invalid pour, and valid pour', () => {
  let state = createInitialWaterSortState({
    levelNumber: 1,
    capacity: 4,
    bottles: [
      ['crimson', 'azure'],
      ['crimson', 'amber'],
      [],
    ],
  });

  // Select bottle 0
  const sel = tapBottle(state, 0);
  assert.equal(sel.outcome, 'selected');
  assert.equal(sel.state.selectedBottleIndex, 0);
  assert.equal(sel.state.moves, 0);

  // Tap same bottle to deselect
  const desel = tapBottle(sel.state, 0);
  assert.equal(desel.outcome, 'deselected');
  assert.equal(desel.state.selectedBottleIndex, null);
  assert.equal(desel.state.moves, 0);

  // Select bottle 0, tap incompatible non-empty bottle 1 -> switches selection cleanly
  state = tapBottle(desel.state, 0).state;
  const switched = tapBottle(state, 1);
  assert.equal(switched.outcome, 'switched_selection');
  assert.equal(switched.reason, 'color_mismatch');
  assert.equal(switched.state.selectedBottleIndex, 1);
  assert.equal(switched.state.moves, 0);
  assert.deepEqual(switched.state.bottles, state.bottles);

  // Pour from newly selected bottle 1 into empty bottle 2
  const goodPour = tapBottle(switched.state, 2);
  assert.equal(goodPour.outcome, 'poured');
  assert.equal(goodPour.state.moves, 1);
  assert.equal(goodPour.state.selectedBottleIndex, null);
  assert.deepEqual(goodPour.state.bottles, [
    ['crimson', 'azure'],
    ['crimson'],
    ['amber'],
  ]);
});

test('13b. switching selection across incompatible and full bottles never mutates state or moves and allows valid pours afterward', () => {
  const initial = createInitialWaterSortState({
    levelNumber: 1,
    capacity: 4,
    bottles: [
      ['crimson', 'azure'],
      ['emerald', 'amber'],
      ['teal', 'teal', 'teal', 'azure'],
      ['violet', 'amber'],
      [],
    ],
  });

  // Strict applyMove still rejects incompatible and full pours
  assert.equal(applyMove(initial, 0, 1).valid, false);
  assert.equal(applyMove(initial, 0, 2).valid, false);

  // Select bottle 0 (top azure)
  const s1 = tapBottle(initial, 0);
  assert.equal(s1.outcome, 'selected');
  assert.equal(s1.state.selectedBottleIndex, 0);

  // Tap incompatible bottle 1 (top amber) -> switches selection to 1
  const s2 = tapBottle(s1.state, 1);
  assert.equal(s2.outcome, 'switched_selection');
  assert.equal(s2.reason, 'color_mismatch');
  assert.equal(s2.state.selectedBottleIndex, 1);
  assert.equal(s2.state.moves, 0);
  assert.deepEqual(s2.state.bottles, initial.bottles);

  // Pour from switched source bottle 1 (amber) into matching bottle 3 (amber)
  const pourAfterSwitch = tapBottle(s2.state, 3);
  assert.equal(pourAfterSwitch.outcome, 'poured');
  assert.equal(pourAfterSwitch.state.moves, 1);
  assert.deepEqual(pourAfterSwitch.state.bottles[1], ['emerald']);
  assert.deepEqual(pourAfterSwitch.state.bottles[3], ['violet', 'amber', 'amber']);

  // Select bottle 0 (top azure) then tap full matching bottle 2 -> switches selection to 2 without pouring
  const s3 = tapBottle(pourAfterSwitch.state, 0);
  const fullTap = tapBottle(s3.state, 2);
  assert.equal(fullTap.outcome, 'switched_selection');
  assert.equal(fullTap.reason, 'destination_full');
  assert.equal(fullTap.state.selectedBottleIndex, 2);
  assert.equal(fullTap.state.moves, 1);
  assert.deepEqual(fullTap.state.bottles, pourAfterSwitch.state.bottles);

  // Tapping an empty bottle with no selection fails cleanly; tapping empty bottle while selected pours
  const cleared = tapBottle(fullTap.state, 2); // deselect
  assert.equal(cleared.outcome, 'deselected');
  const emptyNoSel = tapBottle(cleared.state, 4);
  assert.equal(emptyNoSel.outcome, 'invalid_pour');
  assert.equal(emptyNoSel.reason, 'empty_source');
  assert.equal(emptyNoSel.state.selectedBottleIndex, null);

  const reselected = tapBottle(emptyNoSel.state, 2);
  const emptyPour = tapBottle(reselected.state, 4);
  assert.equal(emptyPour.outcome, 'poured');
  assert.equal(emptyPour.state.moves, 2);
  assert.deepEqual(emptyPour.state.bottles[4], ['azure']);
});

test('13c. multi-move undo, restart, and post-victory interaction lock behave cleanly', () => {
  let state = createInitialWaterSortState({
    levelNumber: 2,
    capacity: 4,
    bottles: [
      ['crimson', 'crimson', 'azure'],
      ['azure', 'azure', 'azure'],
      ['crimson', 'crimson'],
      [],
    ],
  });

  // Perform 3 moves: 0->1 (azure), 2->0 (crimson x2), 0->3 (crimson? wait 0 has 4 crimson -> complete!)
  state = tapBottle(state, 0).state;
  state = tapBottle(state, 1).state; // 1: azure x4 (complete), 0: [crimson, crimson], moves=1
  assert.equal(state.moves, 1);
  assert.equal(state.isCompleted, false);

  state = tapBottle(state, 2).state;
  state = tapBottle(state, 0).state; // 0: crimson x4 (complete), 2: [], moves=2 -> VICTORY!
  assert.equal(state.moves, 2);
  assert.equal(state.isCompleted, true);

  // Post-victory taps, pours, and undo are blocked
  assert.equal(tapBottle(state, 0).outcome, 'ignored_completed');
  assert.equal(tapBottle(state, 3).outcome, 'ignored_completed');
  assert.equal(undoMove(state).undone, false);

  // Restart resets solved state cleanly back to initial unsolved layout
  const restarted = restartLevel(state);
  assert.equal(restarted.isCompleted, false);
  assert.equal(restarted.moves, 0);
  assert.equal(restarted.history.length, 0);

  // Make 3 valid non-winning moves and undo all 3 consecutively
  const chainStart = createInitialWaterSortState({
    levelNumber: 2,
    capacity: 4,
    bottles: [
      ['crimson', 'crimson', 'azure'],
      ['amber', 'azure', 'azure'],
      ['crimson', 'crimson'],
      [],
    ],
  });

  let chain = applyMove(chainStart, 0, 3).state; // move 1: 3:[azure]
  chain = applyMove(chain, 1, 3).state; // move 2: 3:[azure, azure, azure]
  chain = applyMove(chain, 2, 0).state; // move 3: 0:[crimson x4], still not won
  assert.equal(chain.moves, 3);
  assert.equal(chain.isCompleted, false);

  const back2 = undoMove(chain).state;
  assert.equal(back2.moves, 2);
  const back1 = undoMove(back2).state;
  assert.equal(back1.moves, 1);
  const back0 = undoMove(back1).state;
  assert.equal(back0.moves, 0);
  assert.deepEqual(back0.bottles, chainStart.bottles);
});

test('curated Water Sort Levels 1–10 all satisfy capacity/color invariants and are 100% solvable', () => {
  for (let lvl = 1; lvl <= 10; lvl += 1) {
    const def = getSeededLevelDefinition('water', lvl);
    assert.equal(def.hasPlayableConfiguration, true, `Level ${lvl} should be playable`);
    assert.ok(def.previewContainers, `Level ${lvl} should have bottles`);

    const bottles = CURATED_WATER_SORT_LEVELS[lvl];
    assert.ok(bottles, `Level ${lvl} missing in CURATED_WATER_SORT_LEVELS`);

    const counts = new Map<PuzzleColorId, number>();
    let emptyCount = 0;
    for (const b of bottles) {
      if (b.length === 0) {
        emptyCount += 1;
      } else {
        assert.equal(b.length, def.capacity, `Level ${lvl} non-empty bottle length mismatch`);
        for (const c of b) {
          counts.set(c, (counts.get(c) ?? 0) + 1);
        }
      }
    }

    assert.equal(emptyCount, 2, `Level ${lvl} must have 2 empty bottles`);
    for (const [color, count] of counts.entries()) {
      assert.equal(count, def.capacity, `Level ${lvl} color ${color} count must equal ${def.capacity}`);
    }

    const initialState = createInitialWaterSortState({
      levelNumber: lvl,
      capacity: def.capacity,
      bottles,
    });
    assert.equal(initialState.isCompleted, false, `Level ${lvl} should not start solved`);

    const minMoves = solveWithBfs(bottles, def.capacity);
    assert.ok(
      minMoves !== null && minMoves > 0,
      `Level ${lvl} must be solvable (got ${minMoves})`,
    );

    const hint = findSuggestedMove(initialState);
    assert.ok(hint !== null, `Level ${lvl} should produce a suggested move`);
  }

  // Levels 11-500 are now procedurally generated and playable in M4
  const level11 = getSeededLevelDefinition('water', 11);
  assert.equal(level11.hasPlayableConfiguration, true);
  assert.ok(level11.previewContainers && level11.previewContainers.length >= 6);
  const level11Moves = solveWithBfs(level11.previewContainers, level11.capacity);
  assert.ok(level11Moves !== null && level11Moves > 0);
});

test('M5: addExtraBottle adds empty bottle, respects capacity/undo/restart, and caps per-run limit', () => {
  let state = createInitialWaterSortState({
    levelNumber: 1,
    capacity: 4,
    bottles: [
      ['crimson', 'azure', 'amber', 'gold'],
      ['gold', 'amber', 'azure', 'crimson'],
      [],
    ],
  });

  // Make one move before adding extra bottle
  state = applyMove(state, 0, 2).state; // moves gold -> bottle 2
  assert.equal(state.bottles.length, 3);
  assert.equal(state.moves, 1);

  const extra1 = addExtraBottle(state);
  assert.equal(extra1.added, true);
  assert.equal(extra1.newBottleIndex, 3);
  assert.equal(extra1.state.bottles.length, 4);
  assert.deepEqual(extra1.state.bottles[3], []);
  assert.equal(extra1.state.extraBottlesAdded, 1);
  // Original puzzle template remains untouched
  assert.equal(extra1.state.initialBottles.length, 3);
  assert.equal(extra1.state.moves, 1);

  // Pour into the newly added bottle and undo without losing the extra bottle
  const pourIntoExtra = applyMove(extra1.state, 1, 3); // moves crimson
  assert.equal(pourIntoExtra.valid, true);
  const undoneMove = undoMove(pourIntoExtra.state);
  assert.equal(undoneMove.undone, true);
  assert.equal(undoneMove.state.bottles.length, 4);
  assert.deepEqual(undoneMove.state.bottles[3], []);

  // Second extra bottle reaches per-run limit; third attempt fails cleanly
  const extra2 = addExtraBottle(undoneMove.state);
  assert.equal(extra2.added, true);
  assert.equal(extra2.state.extraBottlesAdded, MAX_EXTRA_BOTTLES_PER_RUN);
  assert.equal(canAddExtraBottle(extra2.state).allowed, false);
  const extra3 = addExtraBottle(extra2.state);
  assert.equal(extra3.added, false);
  assert.equal(extra3.reason, 'limit_reached');

  // Restart restores exact original bottle count without permanent mutation
  const restarted = restartLevel(extra2.state);
  assert.equal(restarted.bottles.length, 3);
  assert.equal(restarted.extraBottlesAdded, 0);
  assert.equal(restarted.moves, 0);
});

test('M10.6: hasAnyValidWaterMove accurately detects dead-end and playable boards', () => {
  const deadEnd = createInitialWaterSortState({
    levelNumber: 1,
    capacity: 4,
    bottles: [
      ['crimson', 'azure', 'amber', 'gold'],
      ['gold', 'amber', 'azure', 'crimson'],
    ],
  });
  assert.equal(hasAnyValidWaterMove(deadEnd), false);

  const playable = addExtraBottle(deadEnd).state;
  assert.equal(hasAnyValidWaterMove(playable), true);

  const solved = createInitialWaterSortState({
    levelNumber: 1,
    capacity: 4,
    bottles: [
      ['crimson', 'crimson', 'crimson', 'crimson'],
      ['azure', 'azure', 'azure', 'azure'],
      [],
    ],
  });
  assert.equal(hasAnyValidWaterMove(solved), false);
});

test('M11: findSuggestedMove solves high-complexity Level 500 hint validly without mutating input state', () => {
  const def500 = getSeededLevelDefinition('water', 500);
  assert.ok(def500.previewContainers);
  const state = createInitialWaterSortState({
    levelNumber: 500,
    capacity: def500.capacity,
    bottles: def500.previewContainers,
  });
  const snapshotBefore = JSON.stringify(state.bottles);

  const suggestion = findSuggestedMove(state);
  assert.ok(suggestion, 'Expected a valid suggested move for Water Sort Level 500');
  assert.equal(JSON.stringify(state.bottles), snapshotBefore);

  const check = canPour(state.bottles, suggestion.fromIndex, suggestion.toIndex, state.capacity);
  assert.equal(check.valid, true);
  assert.equal(check.color, suggestion.color);
  assert.equal(check.amount, suggestion.amount);
});
