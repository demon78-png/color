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

test('M4: exposes 500 playable levels per mode while clamping out-of-range requests safely', () => {
  assert.equal(getWaterPlayableCount(), 500);
  assert.equal(getPlayableCountForMode('ball'), 500);

  for (const lvl of [1, 10, 11, 250, 500]) {
    assert.equal(isLevelPlayable('water', lvl), true);
    assert.equal(isLevelPlayable('ball', lvl), true);
  }
  assert.equal(isLevelPlayable('water', 0), false);
  assert.equal(isLevelPlayable('water', 501), false);
  assert.equal(isLevelPlayable('ball', 0), false);
  assert.equal(isLevelPlayable('ball', 501), false);

  // Out-of-bounds requested levels clamp safely within 1..500
  assert.equal(resolvePlayableWaterLevel(11), 11);
  assert.equal(resolvePlayableWaterLevel(999), 500);
  assert.equal(resolvePlayableBallLevel(2), 2);
  assert.equal(resolvePlayableBallLevel(999), 500);

  // Completing Water Sort Level 10 unlocks & advances into playable Level 11
  const profile = createDefaultPlayerProfile('2026-12-12T00:00:00.000Z');
  profile.progression.water.highestUnlockedLevel = 10;
  profile.progression.water.currentLevel = 10;

  const after10 = completeWaterSortLevel(profile, 10, 18, 22, '2026-12-12T02:00:00.000Z');
  assert.equal(after10.profile.progression.water.highestUnlockedLevel, 11);
  assert.equal(after10.profile.progression.water.records[10].completed, true);
  assert.equal(after10.profile.progression.water.records[11].unlocked, true);
  assert.equal(after10.profile.progression.water.currentLevel, 11);

  const select11 = selectModeLevel(after10.profile, 'water', 11);
  assert.equal(select11.progression.water.currentLevel, 11);

  // Locked level beyond highestUnlockedLevel cannot be bypassed
  const attemptLocked50 = selectModeLevel(select11, 'water', 50);
  assert.equal(attemptLocked50.progression.water.currentLevel, 11);

  // Completing Ball Sort Level 1 unlocks & advances cleanly into playable Level 2
  const afterBall1 = completeBallSortLevel(
    profile,
    1,
    17,
    18,
    '2026-12-12T03:00:00.000Z',
  );
  assert.equal(afterBall1.profile.progression.ball.highestUnlockedLevel, 2);
  assert.equal(afterBall1.profile.progression.ball.records[1].completed, true);
  assert.equal(afterBall1.profile.progression.ball.records[2].unlocked, true);
  assert.equal(afterBall1.profile.progression.ball.currentLevel, 2);

  const selectBall2 = selectModeLevel(afterBall1.profile, 'ball', 2);
  assert.equal(selectBall2.progression.ball.currentLevel, 2);

  // Completing Level 500 never overflows past 500 into a blank Level 501
  const at500 = createDefaultPlayerProfile('2026-12-12T04:00:00.000Z');
  at500.progression.ball.highestUnlockedLevel = 500;
  at500.progression.ball.currentLevel = 500;
  const after500 = completeBallSortLevel(at500, 500, 62, 68, '2026-12-12T05:00:00.000Z');
  assert.equal(after500.profile.progression.ball.highestUnlockedLevel, 500);
  assert.equal(after500.profile.progression.ball.currentLevel, 500);
});
