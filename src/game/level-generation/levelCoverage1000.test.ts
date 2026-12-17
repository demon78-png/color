import test from 'node:test';
import assert from 'node:assert/strict';
import { CURATED_WATER_SORT_LEVELS } from '../../progression/waterSortLevels';
import {
  BALL_LEVEL_1_CURATED,
  getPlayableCountForMode,
  getSeededLevelDefinition,
  isLevelPlayable,
  TOTAL_BALL_LEVELS,
  TOTAL_WATER_LEVELS,
} from '../../progression/levelCatalog';
import { applyBallMove, createInitialBallSortState } from '../ball-sort/ballSortEngine';
import { applyMove, createInitialWaterSortState } from '../water-sort/waterSortEngine';
import { getDifficultyConfigForLevel } from './difficultyConfig';
import { clearGeneratedLevelCache } from './levelGenerator';
import { validateGeneratedLevelConfiguration } from './levelValidator';
import {
  verifyBallSortSolvability,
  verifyWaterSortSolvability,
} from './solvabilitySolver';

test('exhaustive 1,000-level verification: all 500 Water Sort and 500 Ball Sort levels validate, solve, and stay deterministic', () => {
  assert.equal(getPlayableCountForMode('water'), TOTAL_WATER_LEVELS);
  assert.equal(getPlayableCountForMode('ball'), TOTAL_BALL_LEVELS);

  // Boundary guards outside 1..500
  assert.equal(isLevelPlayable('water', 0), false);
  assert.equal(isLevelPlayable('water', 501), false);
  assert.equal(isLevelPlayable('ball', 0), false);
  assert.equal(isLevelPlayable('ball', 501), false);

  // Verify ALL 500 Water Sort levels
  for (let lvl = 1; lvl <= TOTAL_WATER_LEVELS; lvl += 1) {
    assert.equal(isLevelPlayable('water', lvl), true, `Water Sort Level ${lvl} must be playable`);
    const def = getSeededLevelDefinition('water', lvl);
    assert.equal(def.hasPlayableConfiguration, true);
    assert.ok(def.previewContainers, `Water Sort Level ${lvl} missing containers`);

    if (lvl <= 10) {
      assert.deepEqual(
        def.previewContainers,
        CURATED_WATER_SORT_LEVELS[lvl],
        `Curated Water Sort Level ${lvl} must remain unchanged`,
      );
    } else {
      const diff = getDifficultyConfigForLevel('water', lvl);
      assert.equal(def.difficulty, diff.tier);
      assert.equal(def.colorCount, diff.colorCount);
      assert.equal(def.containerCount, diff.containerCount);
      assert.equal(def.emptyContainerCount, diff.emptyContainerCount);
    }

    const waterDiff = lvl > 10 ? getDifficultyConfigForLevel('water', lvl) : null;
    const validation = validateGeneratedLevelConfiguration(def.previewContainers, {
      mode: 'water',
      capacity: def.capacity,
      maxAdjacentSameColor: waterDiff?.maxAdjacentSameColor,
      minColorTransitions: waterDiff?.minColorTransitions,
    });
    assert.equal(
      validation.valid,
      true,
      `Water Sort Level ${lvl} failed structural validation: ${validation.reason}`,
    );

    const solvability = verifyWaterSortSolvability(
      def.previewContainers,
      def.capacity,
      { maxVisitedStates: 25000, maxDepth: 120, maxTimeMs: 1000 },
    );
    assert.equal(
      solvability.status,
      'solvable',
      `Water Sort Level ${lvl} failed solvability (${solvability.terminationReason})`,
    );

    // Sample engine-replay check across each difficulty tier
    if (lvl === 11 || lvl === 50 || lvl === 150 || lvl === 250 || lvl === 400 || lvl === 500) {
      let state = createInitialWaterSortState({
        levelNumber: lvl,
        capacity: def.capacity,
        bottles: def.previewContainers,
      });
      for (const step of solvability.solutionMoves) {
        const res = applyMove(state, step.fromIndex, step.toIndex);
        assert.equal(res.valid, true);
        state = res.state;
      }
      assert.equal(state.isCompleted, true, `Water Sort Level ${lvl} solution failed engine replay`);
    }
  }

  // Verify ALL 500 Ball Sort levels
  for (let lvl = 1; lvl <= TOTAL_BALL_LEVELS; lvl += 1) {
    assert.equal(isLevelPlayable('ball', lvl), true, `Ball Sort Level ${lvl} must be playable`);
    const def = getSeededLevelDefinition('ball', lvl);
    assert.equal(def.hasPlayableConfiguration, true);
    assert.ok(def.previewContainers, `Ball Sort Level ${lvl} missing containers`);

    if (lvl === 1) {
      assert.deepEqual(
        def.previewContainers,
        BALL_LEVEL_1_CURATED,
        'Curated Ball Sort Level 1 must remain unchanged',
      );
    } else {
      const diff = getDifficultyConfigForLevel('ball', lvl);
      assert.equal(def.difficulty, diff.tier);
      assert.equal(def.colorCount, diff.colorCount);
      assert.equal(def.containerCount, diff.containerCount);
      assert.equal(def.emptyContainerCount, diff.emptyContainerCount);
    }

    const ballDiff = lvl > 1 ? getDifficultyConfigForLevel('ball', lvl) : null;
    const validation = validateGeneratedLevelConfiguration(def.previewContainers, {
      mode: 'ball',
      capacity: def.capacity,
      maxAdjacentSameColor: ballDiff?.maxAdjacentSameColor,
      minColorTransitions: ballDiff?.minColorTransitions,
    });
    assert.equal(
      validation.valid,
      true,
      `Ball Sort Level ${lvl} failed structural validation: ${validation.reason}`,
    );

    const solvability = verifyBallSortSolvability(
      def.previewContainers,
      def.capacity,
      { maxVisitedStates: 25000, maxDepth: 120, maxTimeMs: 1000 },
    );
    assert.equal(
      solvability.status,
      'solvable',
      `Ball Sort Level ${lvl} failed solvability (${solvability.terminationReason})`,
    );

    // Sample engine-replay check across each difficulty tier
    if (lvl === 2 || lvl === 50 || lvl === 150 || lvl === 250 || lvl === 400 || lvl === 500) {
      let state = createInitialBallSortState({
        levelNumber: lvl,
        capacity: def.capacity,
        tubes: def.previewContainers,
      });
      for (const step of solvability.solutionMoves) {
        assert.equal(step.amount, 1);
        const res = applyBallMove(state, step.fromIndex, step.toIndex);
        assert.equal(res.valid, true);
        state = res.state;
      }
      assert.equal(state.isCompleted, true, `Ball Sort Level ${lvl} solution failed engine replay`);
    }
  }

  // Confirm determinism after cache clear on representative levels across both modes
  const sampleBefore = [11, 80, 180, 320, 430, 500].map((lvl) => ({
    water: getSeededLevelDefinition('water', lvl).previewContainers,
    ball: getSeededLevelDefinition('ball', lvl).previewContainers,
  }));
  clearGeneratedLevelCache();
  const sampleAfter = [11, 80, 180, 320, 430, 500].map((lvl) => ({
    water: getSeededLevelDefinition('water', lvl).previewContainers,
    ball: getSeededLevelDefinition('ball', lvl).previewContainers,
  }));
  assert.deepEqual(sampleBefore, sampleAfter);
});
