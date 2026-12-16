import test from 'node:test';
import assert from 'node:assert/strict';
import { ACHIEVEMENT_DEFINITIONS } from '../../achievements/achievementDefinitions';
import { createInitialModeProgression, recordLevelCompletion } from '../../progression/levelCatalog';
import {
  filterPagedLevelNumbers,
  findNearestMatchingLevelPage,
  formatAchievementUnlockSummary,
  getLiveStarPace,
  HintMoveCache,
  isTextEntryTarget,
  parseGameplayShortcut,
  parsePauseKeyAction,
  resolveArrowNavigationIndex,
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

  // Non-editable board controls (e.g. a focused bottle button) preserve shortcuts
  const bottleButton = {
    tagName: 'BUTTON',
    isContentEditable: false,
    getAttribute: () => null,
    closest: () => null,
  };
  assert.deepEqual(
    parseGameplayShortcut({ key: '1', target: bottleButton }, 4, bottleButton),
    { type: 'container', index: 0 },
  );

  // Ignore modifier combinations, IME composition, and key-hold repeats
  assert.equal(parseGameplayShortcut({ key: 'r', ctrlKey: true }, 4), null);
  assert.equal(parseGameplayShortcut({ key: 'z', metaKey: true }, 4), null);
  assert.equal(parseGameplayShortcut({ key: '1', altKey: true }, 4), null);
  assert.equal(parseGameplayShortcut({ key: 'z', isComposing: true }, 4), null);
  assert.equal(parseGameplayShortcut({ key: 'z', keyCode: 229 }, 4), null);
  assert.equal(parseGameplayShortcut({ key: 'Process' }, 4), null);
  assert.equal(parseGameplayShortcut({ key: 'z', repeat: true }, 4), null);
  assert.equal(parseGameplayShortcut({ key: 'x' }, 4), null);
});

test('shortcuts are ignored inside text-entry controls (input, textarea, select, contenteditable, textbox, combobox)', () => {
  const editableTargets = [
    { tagName: 'INPUT' },
    { tagName: 'TEXTAREA' },
    { tagName: 'SELECT' },
    { tagName: 'DIV', isContentEditable: true },
    { tagName: 'DIV', getAttribute: (n: string) => (n === 'contenteditable' ? 'true' : null) },
    { tagName: 'DIV', getAttribute: (n: string) => (n === 'role' ? 'textbox' : null) },
    { tagName: 'DIV', getAttribute: (n: string) => (n === 'role' ? 'combobox' : null) },
    { tagName: 'SPAN', closest: () => ({}) },
  ];

  for (const target of editableTargets) {
    assert.equal(isTextEntryTarget(target), true);
    assert.equal(parseGameplayShortcut({ key: '1', target }, 5), null);
    assert.equal(parseGameplayShortcut({ key: 'z', target }, 5), null);
    assert.equal(parseGameplayShortcut({ key: 'h', target }, 5), null);
    assert.equal(parseGameplayShortcut({ key: 'r', target }, 5), null);
    assert.equal(
      parsePauseKeyAction(
        { key: 'p', target },
        { paused: false, hasBlockingModal: false, hasOpenDialog: false },
        target,
      ),
      null,
    );
  }
});

test('parsePauseKeyAction yields Escape exclusively to ModalDialog whenever any modal is open', () => {
  // Normal gameplay with no modal open -> Escape opens pause
  assert.equal(
    parsePauseKeyAction(
      { key: 'Escape' },
      { paused: false, hasBlockingModal: false, hasOpenDialog: false },
    ),
    'open_pause',
  );

  // Pause modal open -> screen ignores Escape (PauseMenuModal's ModalDialog owns Escape)
  assert.equal(
    parsePauseKeyAction(
      { key: 'Escape' },
      { paused: true, hasBlockingModal: false, hasOpenDialog: true },
    ),
    null,
  );

  // Blocking modal (victory, restart confirm, purchase prompt) -> screen ignores Escape & P
  assert.equal(
    parsePauseKeyAction(
      { key: 'Escape' },
      { paused: false, hasBlockingModal: true, hasOpenDialog: true },
    ),
    null,
  );
  assert.equal(
    parsePauseKeyAction(
      { key: 'p' },
      { paused: false, hasBlockingModal: true, hasOpenDialog: true },
    ),
    null,
  );

  // P still toggles pause cleanly when only pause state is active
  assert.equal(
    parsePauseKeyAction(
      { key: 'p' },
      { paused: true, hasBlockingModal: false, hasOpenDialog: true },
    ),
    'toggle_pause',
  );
});

test('formatAchievementUnlockSummary displays exact configured bonus coin amounts', () => {
  const firstPour = ACHIEVEMENT_DEFINITIONS.find((a) => a.id === 'first_pour');
  const firstDrop = ACHIEVEMENT_DEFINITIONS.find((a) => a.id === 'first_drop');
  assert.ok(firstPour && firstDrop);

  assert.equal(formatAchievementUnlockSummary([firstPour]), 'First Ripple (+50 coins)');
  assert.equal(
    formatAchievementUnlockSummary([firstPour, firstDrop]),
    'First Ripple (+50 coins), Perfect Alignment (+50 coins)',
  );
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

test('M10: findNearestMatchingLevelPage locates total matches and nearest page for empty filtered pages', () => {
  let progression = createInitialModeProgression('water');
  progression = recordLevelCompletion(progression, 3, 5, 3, '2026-12-15T00:00:00.000Z');
  progression = recordLevelCompletion(progression, 105, 6, 3, '2026-12-15T00:01:00.000Z');

  // Viewing page 3 (levels 151-200) -> nearest 3★ page is page 2 (levels 101-150)
  const nearestThreeStar = findNearestMatchingLevelPage(progression, 'three_star', 3, 50, 500);
  assert.equal(nearestThreeStar.totalMatchingCount, 2);
  assert.equal(nearestThreeStar.nearestPageIndex, 2);
  assert.equal(nearestThreeStar.firstMatchLevelOnNearestPage, 105);

  // Viewing page 0 with no 3★ anywhere -> null nearestPageIndex
  const freshProgression = createInitialModeProgression('ball');
  const emptyThreeStar = findNearestMatchingLevelPage(freshProgression, 'three_star', 0, 50, 500);
  assert.equal(emptyThreeStar.totalMatchingCount, 0);
  assert.equal(emptyThreeStar.nearestPageIndex, null);
  assert.equal(emptyThreeStar.firstMatchLevelOnNearestPage, null);
});

test('M10.7: resolveArrowNavigationIndex navigates circularly across up to 14 containers', () => {
  assert.equal(resolveArrowNavigationIndex('ArrowRight', null, 14), 0);
  assert.equal(resolveArrowNavigationIndex('ArrowLeft', null, 14), 13);
  assert.equal(resolveArrowNavigationIndex('ArrowRight', 9, 14), 10);
  assert.equal(resolveArrowNavigationIndex('ArrowRight', 13, 14), 0);
  assert.equal(resolveArrowNavigationIndex('ArrowLeft', 0, 14), 13);
  assert.equal(resolveArrowNavigationIndex('ArrowLeft', 11, 14), 10);
  assert.equal(resolveArrowNavigationIndex('Enter', 3, 14), null);
  assert.equal(resolveArrowNavigationIndex('ArrowRight', 0, 0), null);
});

test('M11: HintMoveCache preserves LRU entries, caches null dead-ends, and clears cleanly', () => {
  const cache = new HintMoveCache<{ fromIndex: number; toIndex: number }>(2);
  assert.deepEqual(cache.get('k1'), { hit: false, move: null });

  cache.set('k1', { fromIndex: 0, toIndex: 2 });
  cache.set('k2', null);
  assert.equal(cache.size, 2);

  // Accessing k1 refreshes recency so k2 becomes least-recently used
  assert.deepEqual(cache.get('k1'), { hit: true, move: { fromIndex: 0, toIndex: 2 } });
  assert.deepEqual(cache.get('k2'), { hit: true, move: null });
  // Access k1 again so k2 is oldest
  assert.deepEqual(cache.get('k1'), { hit: true, move: { fromIndex: 0, toIndex: 2 } });

  cache.set('k3', { fromIndex: 1, toIndex: 3 });
  assert.equal(cache.size, 2);
  assert.deepEqual(cache.get('k2'), { hit: false, move: null });
  assert.deepEqual(cache.get('k1'), { hit: true, move: { fromIndex: 0, toIndex: 2 } });
  assert.deepEqual(cache.get('k3'), { hit: true, move: { fromIndex: 1, toIndex: 3 } });

  cache.clear();
  assert.equal(cache.size, 0);
  assert.deepEqual(cache.get('k1'), { hit: false, move: null });
});
