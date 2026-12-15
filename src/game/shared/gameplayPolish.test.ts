import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialModeProgression, recordLevelCompletion } from '../../progression/levelCatalog';
import {
  filterPagedLevelNumbers,
  getLiveStarPace,
  parseGameplayShortcut,
} from './gameplayPolish';

test('parseGameplayShortcut maps numeric container keys, undo, hint, and restart safely', () => {
  assert.deepEqual(parseGameplayShortcut({ key: '1' }, 5), { type: 'container', index: 0 });
  assert.deepEqual(parseGameplayShortcut({ key: '5' }, 5), { type: 'container', index: 4 });
  assert.equal(parseGameplayShortcut({ key: '6' }, 5), null);
  assert.equal(parseGameplayShortcut({ key: '0' }, 5), null);
  assert.deepEqual(parseGameplayShortcut({ key: '0' }, 10), { type: 'container', index: 9 });

  assert.deepEqual(parseGameplayShortcut({ key: 'z' }, 4), { type: 'undo' });
  assert.deepEqual(parseGameplayShortcut({ key: 'Z' }, 4), { type: 'undo' });
  assert.deepEqual(parseGameplayShortcut({ key: 'h' }, 4), { type: 'hint' });
  assert.deepEqual(parseGameplayShortcut({ key: 'r' }, 4), { type: 'restart' });

  // Ignore modifier combinations so browser shortcuts stay intact
  assert.equal(parseGameplayShortcut({ key: 'r', ctrlKey: true }, 4), null);
  assert.equal(parseGameplayShortcut({ key: 'z', metaKey: true }, 4), null);
  assert.equal(parseGameplayShortcut({ key: '1', altKey: true }, 4), null);
  assert.equal(parseGameplayShortcut({ key: 'x' }, 4), null);
});

test('getLiveStarPace mirrors calculateStarsForMoves thresholds', () => {
  const threeStar = getLiveStarPace(4, 6);
  assert.equal(threeStar.projectedStars, 3);
  assert.equal(threeStar.threeStarLimit, 6);
  assert.equal(threeStar.twoStarLimit, 9);
  assert.equal(threeStar.label, '3★ pace (≤ 6)');

  const twoStar = getLiveStarPace(8, 6);
  assert.equal(twoStar.projectedStars, 2);
  assert.equal(twoStar.label, '2★ pace (≤ 9)');

  const oneStar = getLiveStarPace(10, 6);
  assert.equal(oneStar.projectedStars, 1);
  assert.equal(oneStar.label, '1★ clear');
});

test('filterPagedLevelNumbers filters remaining and 3★ levels without altering level numbers', () => {
  let progression = createInitialModeProgression('water');
  progression = recordLevelCompletion(progression, 1, 5, 3, '2026-12-15T00:00:00.000Z');
  progression = recordLevelCompletion(progression, 2, 10, 2, '2026-12-15T00:01:00.000Z');

  const pageSlice = [1, 2, 3, 4, 5];
  assert.deepEqual(filterPagedLevelNumbers(pageSlice, progression, 'all'), [1, 2, 3, 4, 5]);
  assert.deepEqual(filterPagedLevelNumbers(pageSlice, progression, 'remaining'), [3, 4, 5]);
  assert.deepEqual(filterPagedLevelNumbers(pageSlice, progression, 'three_star'), [1]);
});
