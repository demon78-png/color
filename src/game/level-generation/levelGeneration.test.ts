import test from 'node:test';
import assert from 'node:assert/strict';
import type { PuzzleColorId } from '../../types/game';
import {
  applyBallMove,
  createInitialBallSortState,
} from '../ball-sort/ballSortEngine';
import {
  applyMove,
  createInitialWaterSortState,
} from '../water-sort/waterSortEngine';
import {
  getDifficultyConfigForLevel,
  getDifficultyTierForLevel,
} from './difficultyConfig';
import {
  buildLevelCacheKey,
  clearGeneratedLevelCache,
  generateAndValidateLevel,
  generateAndValidateLevelAsync,
} from './levelGenerator';
import { validateGeneratedLevelConfiguration } from './levelValidator';
import {
  BALL_GENERATOR_VERSION,
  composeAttemptSeed,
  createSeededRng,
  WATER_GENERATOR_VERSION,
} from './seededRandom';
import {
  verifyBallSortSolvability,
  verifyWaterSortSolvability,
} from './solvabilitySolver';
import { generateValidatedBallSortLevel } from './ballSortGenerator';
import { generateValidatedWaterSortLevel } from './waterSortGenerator';

test('deterministic PRNG produces identical sequences for the same seed and differs across seeds', () => {
  const a1 = createSeededRng('WS-0042-1234');
  const a2 = createSeededRng('WS-0042-1234');
  const b = createSeededRng('WS-0043-1234');

  const seqA1 = Array.from({ length: 12 }, () => a1.nextInt(0, 1000));
  const seqA2 = Array.from({ length: 12 }, () => a2.nextInt(0, 1000));
  const seqB = Array.from({ length: 12 }, () => b.nextInt(0, 1000));

  assert.deepEqual(seqA1, seqA2);
  assert.notDeepEqual(seqA1, seqB);
  assert.notEqual(
    composeAttemptSeed('WS-0011-0001', WATER_GENERATOR_VERSION, 1),
    composeAttemptSeed('WS-0011-0001', BALL_GENERATOR_VERSION, 1),
  );
});

test('difficulty configuration covers all 6 tiers and scales multi-dimensionally', () => {
  assert.equal(getDifficultyTierForLevel(1), 'beginner');
  assert.equal(getDifficultyTierForLevel(20), 'beginner');
  assert.equal(getDifficultyTierForLevel(21), 'easy');
  assert.equal(getDifficultyTierForLevel(80), 'easy');
  assert.equal(getDifficultyTierForLevel(81), 'medium');
  assert.equal(getDifficultyTierForLevel(180), 'medium');
  assert.equal(getDifficultyTierForLevel(181), 'hard');
  assert.equal(getDifficultyTierForLevel(320), 'hard');
  assert.equal(getDifficultyTierForLevel(321), 'expert');
  assert.equal(getDifficultyTierForLevel(430), 'expert');
  assert.equal(getDifficultyTierForLevel(431), 'master');
  assert.equal(getDifficultyTierForLevel(500), 'master');

  const wBeg = getDifficultyConfigForLevel('water', 5);
  const wMed = getDifficultyConfigForLevel('water', 140);
  const wMaster = getDifficultyConfigForLevel('water', 500);
  assert.ok(wBeg.colorCount < wMed.colorCount && wMed.colorCount < wMaster.colorCount);
  assert.ok(wBeg.minSolverMoves < wMed.minSolverMoves && wMed.minSolverMoves < wMaster.minSolverMoves);
  assert.ok(wBeg.mixingPasses < wMed.mixingPasses && wMed.mixingPasses < wMaster.mixingPasses);

  const bBeg = getDifficultyConfigForLevel('ball', 5);
  const bMaster = getDifficultyConfigForLevel('ball', 500);
  assert.ok(bBeg.minSolverMoves < bMaster.minSolverMoves);
  assert.equal(bMaster.emptyContainerCount, 2);
});

test('configuration validator rejects malformed, unbalanced, and already-solved boards', () => {
  // Wrong color count (3 crimson vs 5 azure)
  const badCounts = validateGeneratedLevelConfiguration(
    [
      ['crimson', 'crimson', 'crimson', 'azure'],
      ['azure', 'azure', 'azure', 'azure'],
      [],
      [],
    ],
    { mode: 'water', capacity: 4 },
  );
  assert.equal(badCounts.valid, false);

  // Unknown color ID
  const unknownColor = validateGeneratedLevelConfiguration(
    [
      ['crimson', 'crimson', 'crimson', 'not_a_color' as PuzzleColorId],
      [],
    ],
    { mode: 'ball', capacity: 4 },
  );
  assert.equal(unknownColor.valid, false);

  // Over capacity
  const overCapacity = validateGeneratedLevelConfiguration(
    [
      ['crimson', 'crimson', 'crimson', 'crimson', 'azure'],
      ['azure', 'azure', 'azure', 'crimson', 'teal'],
      [],
    ],
    { mode: 'water', capacity: 4 },
  );
  assert.equal(overCapacity.valid, false);

  // Already solved
  const alreadySolved = validateGeneratedLevelConfiguration(
    [
      ['crimson', 'crimson', 'crimson', 'crimson'],
      ['azure', 'azure', 'azure', 'azure'],
      [],
      [],
    ],
    { mode: 'ball', capacity: 4 },
  );
  assert.equal(alreadySolved.valid, false);
});

test('solvability solvers accept solvable boards, reject deadlocked unsolvable boards, and report limits as validation_incomplete', () => {
  // Water Sort solvable board verified step-by-step against waterSortEngine
  const waterBoard: PuzzleColorId[][] = [
    ['crimson', 'azure', 'amber', 'emerald'],
    ['emerald', 'crimson', 'azure', 'amber'],
    ['amber', 'emerald', 'crimson', 'azure'],
    ['azure', 'amber', 'emerald', 'crimson'],
    [],
    [],
  ];
  const waterSol = verifyWaterSortSolvability(waterBoard, 4);
  assert.equal(waterSol.status, 'solvable');
  assert.ok(waterSol.solutionLength && waterSol.solutionLength > 0);

  let wsState = createInitialWaterSortState({
    levelNumber: 1,
    capacity: 4,
    bottles: waterBoard,
  });
  for (const step of waterSol.solutionMoves) {
    const res = applyMove(wsState, step.fromIndex, step.toIndex);
    assert.equal(res.valid, true, 'Every Water Sort solver step must be legal in engine');
    wsState = res.state;
  }
  assert.equal(wsState.isCompleted, true);

  // Ball Sort solvable board verified step-by-step against ballSortEngine
  const ballBoard: PuzzleColorId[][] = [
    ['violet', 'teal', 'gold', 'coral'],
    ['coral', 'violet', 'teal', 'gold'],
    ['gold', 'coral', 'violet', 'teal'],
    ['teal', 'gold', 'coral', 'violet'],
    [],
    [],
  ];
  const ballSol = verifyBallSortSolvability(ballBoard, 4);
  assert.equal(ballSol.status, 'solvable');
  assert.ok(ballSol.solutionLength && ballSol.solutionLength > 0);

  let bsState = createInitialBallSortState({
    levelNumber: 1,
    capacity: 4,
    tubes: ballBoard,
  });
  for (const step of ballSol.solutionMoves) {
    assert.equal(step.amount, 1, 'Ball Sort solver must always move strictly 1 ball');
    const res = applyBallMove(bsState, step.fromIndex, step.toIndex);
    assert.equal(res.valid, true, 'Every Ball Sort solver step must be legal in engine');
    bsState = res.state;
  }
  assert.equal(bsState.isCompleted, true);

  // Truly unsolvable board: capacity 4, 0 empty containers, incompatible alternating tops
  const unsolvableBoard: PuzzleColorId[][] = [
    ['crimson', 'azure', 'crimson', 'azure'],
    ['azure', 'crimson', 'azure', 'crimson'],
  ];
  const unsolvWater = verifyWaterSortSolvability(unsolvableBoard, 4);
  const unsolvBall = verifyBallSortSolvability(unsolvableBoard, 4);
  assert.equal(unsolvWater.status, 'unsolvable');
  assert.equal(unsolvBall.status, 'unsolvable');

  // Search budget limit -> MUST return 'validation_incomplete', NEVER 'unsolvable'
  const incompleteWater = verifyWaterSortSolvability(waterBoard, 4, {
    maxVisitedStates: 2,
  });
  assert.equal(incompleteWater.status, 'validation_incomplete');
  assert.equal(incompleteWater.terminationReason, 'max_states_reached');

  const incompleteBall = verifyBallSortSolvability(ballBoard, 4, {
    maxDepth: 2,
  });
  assert.equal(incompleteBall.status, 'validation_incomplete');
});

test('procedural generators are deterministic across modes, cache cleanly, and verify asynchronously', async () => {
  clearGeneratedLevelCache();

  const wA = generateValidatedWaterSortLevel(25, 'WS-0025-ABCD');
  const wB = generateValidatedWaterSortLevel(25, 'WS-0025-ABCD');
  const wC = generateValidatedWaterSortLevel(26, 'WS-0026-EF01');
  assert.equal(wA.ok, true);
  assert.deepEqual(wA.containers, wB.containers);
  assert.notDeepEqual(wA.containers, wC.containers);

  const bA = generateValidatedBallSortLevel(44, 'BS-0044-1234');
  const bB = generateValidatedBallSortLevel(44, 'BS-0044-1234');
  const bC = generateValidatedBallSortLevel(45, 'BS-0045-5678');
  assert.equal(bA.ok, true);
  assert.deepEqual(bA.containers, bB.containers);
  assert.notDeepEqual(bA.containers, bC.containers);

  // Cache hit & key separation by mode + generator version
  assert.notEqual(buildLevelCacheKey('water', 25), buildLevelCacheKey('ball', 25));
  const first = generateAndValidateLevel('water', 25, 'WS-0025-ABCD');
  const second = generateAndValidateLevel('water', 25, 'WS-0025-ABCD');
  assert.equal(first.ok, true);
  assert.equal(second.fromCache, true);
  assert.deepEqual(first.containers, second.containers);

  // Async generator completes cleanly without blocking
  clearGeneratedLevelCache();
  const asyncBall = await generateAndValidateLevelAsync('ball', 120, 'BS-0120-TEST');
  assert.equal(asyncBall.ok, true);
  assert.ok(asyncBall.containers && asyncBall.containers.length > 0);
  assert.equal(asyncBall.solvability?.status, 'solvable');
});
