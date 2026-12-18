import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialModeProgression,
  recordLevelCompletion,
} from './levelCatalog';
import {
  DIFFICULTY_TIER_META,
  getDifficultyTierSummaries,
  getLevelCardDescriptor,
  getLevelPageSummaries,
  parseLevelJumpInput,
  resolveActiveTierForPage,
} from './levelSelectionSummary';

test('M15 Phase 2: covers all 6 difficulty tiers totaling 500 levels with accurate tier progress', () => {
  let progression = createInitialModeProgression('water');
  // Complete Beginner 1 (3★) and Beginner 2 (2★), leaving Level 3 as current unlocked
  progression = recordLevelCompletion(progression, 1, 14, 3, '2026-12-18T00:00:00.000Z');
  progression = recordLevelCompletion(progression, 2, 18, 2, '2026-12-18T00:02:00.000Z');

  const tiers = getDifficultyTierSummaries(progression);
  assert.equal(tiers.length, 6);
  assert.deepEqual(
    tiers.map((t) => t.id),
    ['beginner', 'easy', 'medium', 'hard', 'expert', 'master'],
  );

  const totalTierLevels = tiers.reduce((sum, t) => sum + t.totalLevels, 0);
  assert.equal(totalTierLevels, 500);

  const beginner = tiers[0];
  assert.equal(beginner.minLevel, 1);
  assert.equal(beginner.maxLevel, 20);
  assert.equal(beginner.totalLevels, 20);
  assert.equal(beginner.completedCount, 2);
  assert.equal(beginner.unlockedCount, 3);
  assert.equal(beginner.starsEarned, 5);
  assert.equal(beginner.maxStars, 60);
  assert.equal(beginner.threeStarCount, 1);
  assert.equal(beginner.completionPercent, 10);
  assert.equal(beginner.isUnlocked, true);
  assert.equal(beginner.isCompleted, false);
  assert.equal(beginner.containsCurrentLevel, true);

  const easy = tiers[1];
  assert.equal(easy.minLevel, 21);
  assert.equal(easy.maxLevel, 80);
  assert.equal(easy.isUnlocked, false);
  assert.equal(easy.unlockedCount, 0);
  assert.equal(easy.containsCurrentLevel, false);

  // Unlocking into Easy (25) marks Easy unlocked without unlocking Medium (81+)
  progression.highestUnlockedLevel = 25;
  progression.currentLevel = 25;
  const tiersAfter25 = getDifficultyTierSummaries(progression);
  assert.equal(tiersAfter25[1].isUnlocked, true);
  assert.equal(tiersAfter25[1].unlockedCount, 5);
  assert.equal(tiersAfter25[1].containsCurrentLevel, true);
  assert.equal(tiersAfter25[2].isUnlocked, false);
});

test('M15 Phase 2: getLevelCardDescriptor distinguishes current, completed, unlocked, and locked states safely', () => {
  let progression = createInitialModeProgression('ball');
  progression = recordLevelCompletion(progression, 1, 15, 3, '2026-12-18T01:00:00.000Z');
  // Manually allow level 3 unlocked while setting currentLevel back to 2 to verify all 4 states cleanly
  progression.highestUnlockedLevel = 3;
  progression.currentLevel = 2;

  const card1 = getLevelCardDescriptor(progression, 'ball', 1);
  assert.equal(card1.state, 'completed');
  assert.equal(card1.canEnter, true);
  assert.equal(card1.stars, 3);
  assert.equal(card1.bestMoves, 15);
  assert.equal(card1.difficulty, 'beginner');

  const card2 = getLevelCardDescriptor(progression, 'ball', 2);
  assert.equal(card2.state, 'current');
  assert.equal(card2.isCurrent, true);
  assert.equal(card2.canEnter, true);

  const card3 = getLevelCardDescriptor(progression, 'ball', 3);
  assert.equal(card3.state, 'unlocked');
  assert.equal(card3.canEnter, true);
  assert.equal(card3.completed, false);

  const card4 = getLevelCardDescriptor(progression, 'ball', 4);
  assert.equal(card4.state, 'locked');
  assert.equal(card4.canEnter, false);
  assert.equal(card4.unlocked, false);

  // Cannot bypass into higher locked difficulty tiers
  const card450 = getLevelCardDescriptor(progression, 'ball', 450);
  assert.equal(card450.state, 'locked');
  assert.equal(card450.canEnter, false);
  assert.equal(card450.difficulty, 'master');
});

test('M15 Phase 2: computes 10 page summaries across 500 levels and resolves active tier cleanly', () => {
  let progression = createInitialModeProgression('water');
  progression = recordLevelCompletion(progression, 1, 12, 3, '2026-12-18T01:00:00.000Z');

  const pages = getLevelPageSummaries(progression, 50);
  assert.equal(pages.length, 10);
  assert.equal(pages[0].startLevel, 1);
  assert.equal(pages[0].endLevel, 50);
  assert.equal(pages[0].unlockedOnPage, 2);
  assert.equal(pages[0].completedOnPage, 1);
  assert.equal(pages[0].starsOnPage, 3);
  assert.equal(pages[0].hasCurrentLevel, true);

  assert.equal(pages[9].startLevel, 451);
  assert.equal(pages[9].endLevel, 500);
  assert.equal(pages[9].unlockedOnPage, 0);
  assert.equal(pages[9].hasCurrentLevel, false);

  // Selecting Easy (21-80) while viewing Page 1 (1-50) preserves Easy selection cleanly
  assert.equal(resolveActiveTierForPage(1, 50, 'easy', 2), 'easy');
  // Navigating to Page 4 (151-200) drops incompatible 'easy' preference and selects first tier on page ('medium')
  assert.equal(resolveActiveTierForPage(151, 200, 'easy', 2), 'medium');
  // When currentLevel sits on Page 1 and no explicit tier preference, resolves currentLevel tier
  assert.equal(resolveActiveTierForPage(1, 50, null, 25), 'easy');
  assert.equal(DIFFICULTY_TIER_META[5].rangeLabel, '431–500');
});

test('M15 Phase 2: parseLevelJumpInput validates range and non-numeric input safely', () => {
  assert.deepEqual(parseLevelJumpInput('42', 500), { valid: true, levelNumber: 42 });
  assert.deepEqual(parseLevelJumpInput(' 500 ', 500), { valid: true, levelNumber: 500 });
  assert.equal(parseLevelJumpInput('', 500).valid, false);
  assert.equal(parseLevelJumpInput('0', 500).valid, false);
  assert.equal(parseLevelJumpInput('501', 500).valid, false);
  assert.equal(parseLevelJumpInput('-5', 500).valid, false);
  assert.equal(parseLevelJumpInput('12abc', 500).valid, false);
});
