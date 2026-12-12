import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDeterministicLevelSeed,
  createInitialModeProgression,
  getDifficultyForLevel,
  getLevelProgress,
  getModeSummaryStats,
  getPlayableCountForMode,
  getSeededLevelDefinition,
  getWaterPlayableCount,
  isLevelPlayable,
  recordLevelCompletion,
  resolvePlayableBallLevel,
  resolvePlayableWaterLevel,
  TOTAL_BALL_LEVELS,
  TOTAL_WATER_LEVELS,
} from './levelCatalog';
import {
  completeBallSortLevel,
  completeWaterSortLevel,
  createDefaultPlayerProfile,
  selectModeLevel,
} from '../systems/profileManager';

test('supports at least 500 levels in both Water Sort and Ball Sort independently', () => {
  assert.ok(TOTAL_WATER_LEVELS >= 500);
  assert.ok(TOTAL_BALL_LEVELS >= 500);

  const waterProg = createInitialModeProgression('water');
  const ballProg = createInitialModeProgression('ball');

  assert.equal(waterProg.totalConfiguredLevels, TOTAL_WATER_LEVELS);
  assert.equal(ballProg.totalConfiguredLevels, TOTAL_BALL_LEVELS);
  assert.equal(waterProg.highestUnlockedLevel, 1);
  assert.equal(ballProg.highestUnlockedLevel, 1);
});

test('seeded level definitions are deterministic and cover all difficulty tiers', () => {
  const w1 = getSeededLevelDefinition('water', 1);
  const w1Repeat = getSeededLevelDefinition('water', 1);
  const b1 = getSeededLevelDefinition('ball', 1);
  const w500 = getSeededLevelDefinition('water', 500);

  assert.equal(w1.seed, w1Repeat.seed);
  assert.notEqual(w1.seed, b1.seed);
  assert.equal(w1.difficulty, 'beginner');
  assert.equal(getDifficultyForLevel(50), 'easy');
  assert.equal(getDifficultyForLevel(120), 'medium');
  assert.equal(getDifficultyForLevel(250), 'hard');
  assert.equal(getDifficultyForLevel(380), 'expert');
  assert.equal(w500.difficulty, 'master');
  assert.ok(Array.isArray(w1.previewContainers) && w1.previewContainers.length === 6);
  assert.ok(Array.isArray(b1.previewContainers) && b1.previewContainers.length === 6);
  assert.equal(buildDeterministicLevelSeed('water', 42), buildDeterministicLevelSeed('water', 42));
});

test('completing a level unlocks the next level and preserves best stars/moves', () => {
  const initial = createInitialModeProgression('water');
  assert.equal(getLevelProgress(initial, 1).unlocked, true);
  assert.equal(getLevelProgress(initial, 2).unlocked, false);

  const after1 = recordLevelCompletion(initial, 1, 14, 2, '2026-12-12T00:00:00.000Z');
  assert.equal(after1.highestUnlockedLevel, 2);
  assert.equal(after1.currentLevel, 2);
  assert.equal(getLevelProgress(after1, 1).completed, true);
  assert.equal(getLevelProgress(after1, 1).stars, 2);
  assert.equal(getLevelProgress(after1, 1).bestMoves, 14);
  assert.equal(getLevelProgress(after1, 2).unlocked, true);

  // Replaying level 1 with fewer moves and 3 stars improves record without regressing unlocked level
  const afterReplay = recordLevelCompletion(after1, 1, 10, 3, '2026-12-12T01:00:00.000Z');
  assert.equal(afterReplay.highestUnlockedLevel, 2);
  assert.equal(getLevelProgress(afterReplay, 1).stars, 3);
  assert.equal(getLevelProgress(afterReplay, 1).bestMoves, 10);

  const summary = getModeSummaryStats(afterReplay);
  assert.equal(summary.completedCount, 1);
  assert.equal(summary.totalStars, 3);
  assert.equal(summary.maxStars, TOTAL_WATER_LEVELS * 3);
});

test('prevents entering unplayable Water Sort levels while preserving 500-level catalog and progression records', () => {
  assert.equal(getWaterPlayableCount(), 10);
  for (let lvl = 1; lvl <= 10; lvl += 1) {
    assert.equal(isLevelPlayable('water', lvl), true);
  }
  assert.equal(isLevelPlayable('water', 11), false);
  assert.equal(isLevelPlayable('water', 500), false);

  // Unplayable saved levels safely resolve to the nearest playable level rather than blank boards
  assert.equal(resolvePlayableWaterLevel(11), 10);
  assert.equal(resolvePlayableWaterLevel(250), 10);
  assert.equal(resolvePlayableWaterLevel(5), 5);

  // Completing Level 10 unlocks Level 11 in progression but keeps currentLevel on playable Level 10
  const profile = createDefaultPlayerProfile('2026-12-12T00:00:00.000Z');
  profile.progression.water.highestUnlockedLevel = 10;
  profile.progression.water.currentLevel = 10;

  const after10 = completeWaterSortLevel(profile, 10, 18, 22, '2026-12-12T02:00:00.000Z');
  assert.equal(after10.profile.progression.water.highestUnlockedLevel, 11);
  assert.equal(after10.profile.progression.water.records[10].completed, true);
  assert.equal(after10.profile.progression.water.records[11].unlocked, true);
  assert.equal(after10.profile.progression.water.currentLevel, 10);

  // Attempting to select unplayable Water Sort level 11 does not switch currentLevel to 11
  const attemptSelect11 = selectModeLevel(after10.profile, 'water', 11);
  assert.equal(attemptSelect11.progression.water.currentLevel, 10);

  // Selecting playable Water Sort level 4 still succeeds cleanly
  const select4 = selectModeLevel(attemptSelect11, 'water', 4);
  assert.equal(select4.progression.water.currentLevel, 4);
});

test('19 & 20. enables Ball Sort Level 1 cleanly while keeping Levels 2-500 unplayable and safe from blank boards', () => {
  assert.equal(getPlayableCountForMode('ball'), 1);
  assert.equal(isLevelPlayable('ball', 1), true);
  assert.equal(isLevelPlayable('ball', 2), false);
  assert.equal(isLevelPlayable('ball', 11), false);
  assert.equal(isLevelPlayable('ball', 500), false);

  // Any saved or requested unplayable Ball Sort level resolves safely back to Level 1
  assert.equal(resolvePlayableBallLevel(1), 1);
  assert.equal(resolvePlayableBallLevel(2), 1);
  assert.equal(resolvePlayableBallLevel(42), 1);

  // Completing Ball Sort Level 1 unlocks Level 2 in progression but never advances currentLevel onto unplayable Level 2
  const initialProfile = createDefaultPlayerProfile('2026-12-12T00:00:00.000Z');
  const afterBall1 = completeBallSortLevel(
    initialProfile,
    1,
    17,
    18,
    '2026-12-12T03:00:00.000Z',
  );
  assert.equal(afterBall1.profile.progression.ball.highestUnlockedLevel, 2);
  assert.equal(afterBall1.profile.progression.ball.records[1].completed, true);
  assert.equal(afterBall1.profile.progression.ball.records[2].unlocked, true);
  assert.equal(afterBall1.profile.progression.ball.currentLevel, 1);

  // Selecting unplayable Ball Sort Level 2 refuses entry and keeps currentLevel at 1
  const attemptBall2 = selectModeLevel(afterBall1.profile, 'ball', 2);
  assert.equal(attemptBall2.progression.ball.currentLevel, 1);
});
