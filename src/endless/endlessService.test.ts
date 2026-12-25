import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  getDifficultyConfigForLevel,
  LEVEL_DIFFICULTY_RANGES,
} from '../game/level-generation/difficultyConfig';
import {
  createInitialBallSortState,
  tapTube,
} from '../game/ball-sort/ballSortEngine';
import {
  createInitialWaterSortState,
  tapBottle,
} from '../game/water-sort/waterSortEngine';
import {
  clearActiveRun,
  loadActiveBallRun,
  loadActiveWaterRun,
  saveActiveBallRun,
  saveActiveWaterRun,
} from '../storage/activeRunStorage';
import {
  importSaveToStorage,
  parseAndValidateImportedSave,
  serializeSaveExport,
} from '../storage/saveExportImport';
import {
  loadSavedProfile,
  saveProfileToStorage,
  type StorageAdapter,
} from '../storage/saveSystem';
import { createDefaultPlayerProfile } from '../systems/profileManager';
import {
  ENDLESS_EMPTY_CONTAINERS,
  ENDLESS_MAX_COLORS,
  ENDLESS_MIN_COLORS,
  getEndlessDifficultyBand,
  getEndlessDifficultyConfig,
} from './endlessDifficulty';
import {
  buildEndlessSeed,
  clearEndlessStageCache,
  completeEndlessStageInProfile,
  generateEndlessStage,
  getEndlessModeState,
  getEndlessStageCacheSize,
  MAX_ENDLESS_RECENT_COMPLETIONS,
  MAX_ENDLESS_STAGE_CACHE_SIZE,
  restartEndlessRunInProfile,
  sanitizeEndlessModeState,
  startEndlessRunInProfile,
} from './endlessService';

function createMemoryStorage(): StorageAdapter {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

describe('Endless Mode — Difficulty Progression', () => {
  it('starts gently and scales monotonically within strict bounds for both modes', () => {
    let prevWaterColors = 0;
    let prevBallColors = 0;
    let prevWaterMinMoves = 0;
    let prevBallMinMoves = 0;

    for (let stage = 1; stage <= 60; stage += 1) {
      const w = getEndlessDifficultyConfig('water', stage);
      const b = getEndlessDifficultyConfig('ball', stage);

      assert.equal(w.config.capacity, 4);
      assert.equal(b.config.capacity, 4);
      assert.equal(w.config.emptyContainerCount, ENDLESS_EMPTY_CONTAINERS);
      assert.equal(b.config.emptyContainerCount, ENDLESS_EMPTY_CONTAINERS);
      assert.ok(w.config.colorCount >= ENDLESS_MIN_COLORS && w.config.colorCount <= ENDLESS_MAX_COLORS);
      assert.ok(b.config.colorCount >= ENDLESS_MIN_COLORS && b.config.colorCount <= ENDLESS_MAX_COLORS);
      assert.equal(w.config.containerCount, w.config.colorCount + ENDLESS_EMPTY_CONTAINERS);
      assert.equal(b.config.containerCount, b.config.colorCount + ENDLESS_EMPTY_CONTAINERS);

      assert.ok(w.config.colorCount >= prevWaterColors);
      assert.ok(b.config.colorCount >= prevBallColors);
      assert.ok(w.config.minSolverMoves >= prevWaterMinMoves);
      assert.ok(b.config.minSolverMoves >= prevBallMinMoves);
      // Mode-specific solver targets remain distinct.
      assert.ok(b.config.minSolverMoves > w.config.minSolverMoves);

      prevWaterColors = w.config.colorCount;
      prevBallColors = b.config.colorCount;
      prevWaterMinMoves = w.config.minSolverMoves;
      prevBallMinMoves = b.config.minSolverMoves;
    }

    assert.equal(getEndlessDifficultyBand(1), 'warmup');
    assert.equal(getEndlessDifficultyBand(5), 'steady');
    assert.equal(getEndlessDifficultyBand(12), 'challenging');
    assert.equal(getEndlessDifficultyBand(22), 'intense');
    assert.equal(getEndlessDifficultyBand(35), 'apex');
    assert.equal(getEndlessDifficultyConfig('water', 100).config.colorCount, ENDLESS_MAX_COLORS);
  });

  it('does not alter standard difficultyConfig.ts ranges or configs', () => {
    assert.equal(LEVEL_DIFFICULTY_RANGES.beginner.minLevel, 1);
    assert.equal(LEVEL_DIFFICULTY_RANGES.master.maxLevel, 500);
    const stdWater1 = getDifficultyConfigForLevel('water', 1);
    const stdBall500 = getDifficultyConfigForLevel('ball', 500);
    assert.equal(stdWater1.levelNumber, 1);
    assert.equal(stdBall500.levelNumber, 500);
  });
});

describe('Endless Mode — Deterministic Generation & Solvability', () => {
  it('reproduces identical Water and Ball puzzles from the same seed', () => {
    clearEndlessStageCache();

    const waterA = generateEndlessStage('water', 'det-run-1', 3, { useCache: false });
    const waterB = generateEndlessStage('water', 'det-run-1', 3, { useCache: false });
    assert.equal(waterA.ok, true);
    assert.equal(waterB.ok, true);
    assert.equal(waterA.solverVerified, true);
    assert.equal(waterB.solverVerified, true);
    assert.equal(waterA.stage?.seed, waterB.stage?.seed);
    assert.equal(waterA.stage?.parMoves, waterB.stage?.parMoves);
    assert.equal(waterA.stage?.attemptUsed, waterB.stage?.attemptUsed);
    assert.deepEqual(waterA.stage?.containers, waterB.stage?.containers);
    assert.deepEqual(
      waterA.stage?.solvability.solutionMoves,
      waterB.stage?.solvability.solutionMoves,
    );

    const ballA = generateEndlessStage('ball', 'det-run-2', 4, { useCache: false });
    const ballB = generateEndlessStage('ball', 'det-run-2', 4, { useCache: false });
    assert.equal(ballA.ok, true);
    assert.equal(ballB.ok, true);
    assert.equal(ballA.solverVerified, true);
    assert.equal(ballB.solverVerified, true);
    assert.equal(ballA.stage?.seed, ballB.stage?.seed);
    assert.equal(ballA.stage?.parMoves, ballB.stage?.parMoves);
    assert.deepEqual(ballA.stage?.containers, ballB.stage?.containers);
  });

  it('returns safe failure without throwing when attempt or solver budget is exhausted', () => {
    clearEndlessStageCache();

    const zeroAttempts = generateEndlessStage('water', 'fail-run', 1, {
      maxAttempts: 0,
      useCache: false,
    });
    assert.equal(zeroAttempts.ok, false);
    assert.equal(zeroAttempts.solverVerified, false);
    assert.equal(zeroAttempts.attemptsUsed, 0);
    assert.ok(zeroAttempts.error);

    const tinyBudget = generateEndlessStage('ball', 'fail-run-2', 35, {
      maxAttempts: 2,
      solverOptions: { maxVisitedStates: 2, maxDepth: 2, maxTimeMs: 50 },
      useCache: false,
    });
    assert.equal(tinyBudget.ok, false);
    assert.equal(tinyBudget.solverVerified, false);
    assert.equal(tinyBudget.stage, undefined);
    assert.ok(tinyBudget.error);
  });

  it('bounds stage LRU cache to MAX_ENDLESS_STAGE_CACHE_SIZE', () => {
    clearEndlessStageCache();
    for (let s = 1; s <= MAX_ENDLESS_STAGE_CACHE_SIZE + 3; s += 1) {
      const res = generateEndlessStage('water', 'cache-run', s);
      assert.equal(res.ok, true);
    }
    assert.equal(getEndlessStageCacheSize(), MAX_ENDLESS_STAGE_CACHE_SIZE);

    const hit = generateEndlessStage('water', 'cache-run', MAX_ENDLESS_STAGE_CACHE_SIZE + 3);
    assert.equal(hit.ok, true);
    assert.equal(hit.stage?.fromCache, true);
  });

  it('verifies solvability across bounded multi-band sample of Water & Ball stages', () => {
    clearEndlessStageCache();
    const sampleStages = [1, 2, 3, 4, 6, 8, 10, 12, 15, 18, 22, 26, 30, 34];

    for (const mode of ['water', 'ball'] as const) {
      for (const stageIndex of sampleStages) {
        const res = generateEndlessStage(mode, `qa-${mode}`, stageIndex, {
          useCache: false,
        });
        assert.equal(
          res.ok,
          true,
          `Expected ${mode} stage ${stageIndex} to generate cleanly, got: ${res.error}`,
        );
        assert.equal(res.solverVerified, true);
        assert.equal(res.stage?.solvability.status, 'solvable');
        assert.ok((res.stage?.solvability.solutionLength ?? 0) >= 4);
      }
    }
  });
});

describe('Endless Mode — Records, Isolation & Persistence', () => {
  it('keeps Water and Ball runs independent and isolates all standard rewards/progression', () => {
    const base = createDefaultPlayerProfile();
    const beforeCoins = base.coinBalance;
    const beforeWaterProg = JSON.stringify(base.progression.water);
    const beforeBallProg = JSON.stringify(base.progression.ball);
    const beforeStats = JSON.stringify(base.statistics);
    const beforeAchievements = JSON.stringify(base.achievements);
    const beforeDaily = JSON.stringify(base.dailyChallenge);
    const beforeWeekly = JSON.stringify(base.weeklyChallenges);
    const beforeXp = JSON.stringify(base.xpProgression);

    let profile = startEndlessRunInProfile(base, 'water', {
      runId: 'w-run-1',
      nowIso: '2026-12-20T10:00:00.000Z',
    });
    profile = startEndlessRunInProfile(profile, 'ball', {
      runId: 'b-run-1',
      nowIso: '2026-12-20T10:01:00.000Z',
    });

    const wSeed1 = buildEndlessSeed('water', 'w-run-1', 1);
    const wWin1 = completeEndlessStageInProfile(profile, 'water', {
      runId: 'w-run-1',
      stageIndex: 1,
      seed: wSeed1,
      difficultyBand: 'warmup',
      colorCount: 4,
      movesUsed: 9,
      parMoves: 14,
      solverMoves: 7,
      completedAtIso: '2026-12-20T10:05:00.000Z',
    });
    assert.equal(wWin1.ok, true);
    assert.equal(wWin1.currentStreak, 1);
    assert.equal(wWin1.bestStreak, 1);
    assert.equal(wWin1.isNewBestStreak, true);
    assert.equal(wWin1.nextStageIndex, 2);

    // Duplicate completion must be rejected cleanly.
    const dup = completeEndlessStageInProfile(wWin1.profile, 'water', {
      runId: 'w-run-1',
      stageIndex: 1,
      seed: wSeed1,
      difficultyBand: 'warmup',
      colorCount: 4,
      movesUsed: 9,
      parMoves: 14,
      solverMoves: 7,
    });
    assert.equal(dup.ok, false);

    // Ball mode remains untouched at streak 0 / stage 1.
    const afterWater = getEndlessModeState(wWin1.profile);
    assert.equal(afterWater.ball.activeRun?.stageIndex, 1);
    assert.equal(afterWater.ball.activeRun?.currentStreak, 0);
    assert.equal(afterWater.ball.totalCompleted, 0);

    // Strict isolation from standard game systems.
    assert.equal(wWin1.profile.coinBalance, beforeCoins);
    assert.equal(JSON.stringify(wWin1.profile.progression.water), beforeWaterProg);
    assert.equal(JSON.stringify(wWin1.profile.progression.ball), beforeBallProg);
    assert.equal(JSON.stringify(wWin1.profile.statistics), beforeStats);
    assert.equal(JSON.stringify(wWin1.profile.achievements), beforeAchievements);
    assert.equal(JSON.stringify(wWin1.profile.dailyChallenge), beforeDaily);
    assert.equal(JSON.stringify(wWin1.profile.weeklyChallenges), beforeWeekly);
    assert.equal(JSON.stringify(wWin1.profile.xpProgression), beforeXp);

    // Restarting resets active streak to 0 while preserving Best Streak & Total Completed.
    const restarted = restartEndlessRunInProfile(wWin1.profile, 'water', {
      runId: 'w-run-2',
      nowIso: '2026-12-20T10:10:00.000Z',
    });
    const afterRestart = getEndlessModeState(restarted);
    assert.equal(afterRestart.water.activeRun?.runId, 'w-run-2');
    assert.equal(afterRestart.water.activeRun?.stageIndex, 1);
    assert.equal(afterRestart.water.activeRun?.currentStreak, 0);
    assert.equal(afterRestart.water.bestStreak, 1);
    assert.equal(afterRestart.water.totalCompleted, 1);
    assert.equal(afterRestart.water.recentCompletions.length, 1);
  });

  it('caps recent completions history at MAX_ENDLESS_RECENT_COMPLETIONS', () => {
    let profile = startEndlessRunInProfile(createDefaultPlayerProfile(), 'water', {
      runId: 'cap-run',
    });
    for (let s = 1; s <= MAX_ENDLESS_RECENT_COMPLETIONS + 4; s += 1) {
      const outcome = completeEndlessStageInProfile(profile, 'water', {
        runId: 'cap-run',
        stageIndex: s,
        seed: buildEndlessSeed('water', 'cap-run', s),
        difficultyBand: getEndlessDifficultyBand(s),
        colorCount: getEndlessDifficultyConfig('water', s).config.colorCount,
        movesUsed: 10 + s,
        parMoves: 16 + s,
        solverMoves: 8 + s,
        completedAtIso: `2026-12-20T10:${String(s).padStart(2, '0')}:00.000Z`,
      });
      assert.equal(outcome.ok, true);
      profile = outcome.profile;
    }
    const state = getEndlessModeState(profile);
    assert.equal(state.water.recentCompletions.length, MAX_ENDLESS_RECENT_COMPLETIONS);
    assert.equal(state.water.totalCompleted, MAX_ENDLESS_RECENT_COMPLETIONS + 4);
  });

  it('persists active runs in isolated endless_water and endless_ball slots without colliding with standard slots', () => {
    const adapter = createMemoryStorage();
    const waterStage = generateEndlessStage('water', 'slot-w', 1).stage!;
    const ballStage = generateEndlessStage('ball', 'slot-b', 1).stage!;

    let waterRun = createInitialWaterSortState({
      levelNumber: 1,
      bottles: waterStage.containers,
      capacity: waterStage.capacity,
    });
    const firstWMove = waterStage.solvability.solutionMoves[0];
    waterRun = tapBottle(waterRun, firstWMove.fromIndex).state;
    waterRun = tapBottle(waterRun, firstWMove.toIndex).state;
    assert.equal(waterRun.moves, 1);

    let ballRun = createInitialBallSortState({
      levelNumber: 1,
      tubes: ballStage.containers,
      capacity: ballStage.capacity,
    });
    const firstBMove = ballStage.solvability.solutionMoves[0];
    ballRun = tapTube(ballRun, firstBMove.fromIndex).state;
    ballRun = tapTube(ballRun, firstBMove.toIndex).state;
    assert.equal(ballRun.moves, 1);

    saveActiveWaterRun(
      { playerId: 'p1', slot: 'endless_water', seed: waterStage.seed, state: waterRun },
      adapter,
    );
    saveActiveBallRun(
      { playerId: 'p1', slot: 'endless_ball', seed: ballStage.seed, state: ballRun },
      adapter,
    );

    const restoredW = loadActiveWaterRun(
      {
        playerId: 'p1',
        slot: 'endless_water',
        levelNumber: 1,
        seed: waterStage.seed,
        capacity: waterStage.capacity,
        expectedStartingBottles: waterStage.containers,
      },
      adapter,
    );
    const restoredB = loadActiveBallRun(
      {
        playerId: 'p1',
        slot: 'endless_ball',
        levelNumber: 1,
        seed: ballStage.seed,
        capacity: ballStage.capacity,
        expectedStartingTubes: ballStage.containers,
      },
      adapter,
    );
    assert.equal(restoredW?.moves, 1);
    assert.equal(restoredB?.moves, 1);

    // Standard slots remain empty.
    const standardCheck = loadActiveWaterRun(
      {
        playerId: 'p1',
        slot: 'water',
        levelNumber: 1,
        seed: waterStage.seed,
        capacity: waterStage.capacity,
        expectedStartingBottles: waterStage.containers,
      },
      adapter,
    );
    assert.equal(standardCheck, null);

    clearActiveRun('endless_water', adapter);
    assert.equal(
      loadActiveWaterRun(
        {
          playerId: 'p1',
          slot: 'endless_water',
          levelNumber: 1,
          seed: waterStage.seed,
          capacity: waterStage.capacity,
          expectedStartingBottles: waterStage.containers,
        },
        adapter,
      ),
      null,
    );
    // Clearing endless_water does not affect endless_ball.
    assert.equal(
      loadActiveBallRun(
        {
          playerId: 'p1',
          slot: 'endless_ball',
          levelNumber: 1,
          seed: ballStage.seed,
          capacity: ballStage.capacity,
          expectedStartingTubes: ballStage.containers,
        },
        adapter,
      )?.moves,
      1,
    );
  });

  it('round-trips endless state through saveSystem, export/import, and sanitizes malformed payloads', () => {
    const adapter = createMemoryStorage();
    let profile = createDefaultPlayerProfile();
    // Legacy save without endless stays undefined cleanly.
    delete profile.endless;
    assert.equal(saveProfileToStorage(profile, adapter).ok, true);
    const legacyLoaded = loadSavedProfile(adapter);
    assert.equal(legacyLoaded.profile.endless, undefined);

    // Populate endless and round-trip.
    profile = startEndlessRunInProfile(profile, 'water', { runId: 'rt-1' });
    const win = completeEndlessStageInProfile(profile, 'water', {
      runId: 'rt-1',
      stageIndex: 1,
      seed: buildEndlessSeed('water', 'rt-1', 1),
      difficultyBand: 'warmup',
      colorCount: 4,
      movesUsed: 8,
      parMoves: 13,
      solverMoves: 6,
      completedAtIso: '2026-12-20T12:00:00.000Z',
    });
    assert.equal(saveProfileToStorage(win.profile, adapter).ok, true);
    const loaded = loadSavedProfile(adapter);
    assert.deepEqual(loaded.profile.endless, win.profile.endless);

    // Export / Import round-trip.
    const serialized = serializeSaveExport(win.profile, 2, '2026-12-20T12:00:00.000Z');
    const parsed = parseAndValidateImportedSave(serialized);
    assert.equal(parsed.ok, true);
    const importAdapter = createMemoryStorage();
    const imported = importSaveToStorage(serialized, importAdapter);
    assert.equal(imported.ok, true);
    assert.deepEqual(loadSavedProfile(importAdapter).profile.endless, win.profile.endless);

    // Malformed endless payload sanitizes safely.
    const sanitized = sanitizeEndlessModeState({
      water: {
        activeRun: { runId: '', stageIndex: -5, currentStreak: 'bad' },
        bestStreak: -2,
        totalCompleted: null,
        bestMovesByColorCount: { 2: 5, 4: 8, 99: 1 },
        recentCompletions: [null, { broken: true }],
      },
      ball: 'not-an-object',
    });
    assert.equal(sanitized.water.activeRun, null);
    assert.equal(sanitized.water.bestStreak, 0);
    assert.equal(sanitized.water.totalCompleted, 0);
    assert.deepEqual(sanitized.water.bestMovesByColorCount, { '4': 8 });
    assert.equal(sanitized.water.recentCompletions.length, 0);
    assert.equal(sanitized.ball.activeRun, null);
  });
});
