import { buildBallSortCandidate } from '../game/level-generation/ballSortGenerator';
import { validateGeneratedLevelConfiguration } from '../game/level-generation/levelValidator';
import {
  BALL_GENERATOR_VERSION,
  composeAttemptSeed,
  WATER_GENERATOR_VERSION,
} from '../game/level-generation/seededRandom';
import {
  verifyBallSortSolvability,
  verifyWaterSortSolvability,
  type SolverOptions,
} from '../game/level-generation/solvabilitySolver';
import { buildWaterSortCandidate } from '../game/level-generation/waterSortGenerator';
import type {
  EndlessDifficultyBand,
  EndlessGenerationResult,
  EndlessModeActiveRun,
  EndlessModeState,
  EndlessRecentCompletion,
  EndlessSingleModeState,
  EndlessStageCompletionInput,
  EndlessStageCompletionOutcome,
  GeneratedEndlessStage,
} from '../types/endless';
import type { GameMode } from '../types/game';
import type { PlayerProfile } from '../types/profile';
import { generateLocalPlayerId } from '../utils/id';
import {
  ENDLESS_MAX_COLORS,
  ENDLESS_MIN_COLORS,
  getEndlessDifficultyConfig,
  normalizeEndlessStageIndex,
} from './endlessDifficulty';

export const MAX_ENDLESS_RECENT_COMPLETIONS = 12;
export const MAX_ENDLESS_STAGE_CACHE_SIZE = 8;
export const DEFAULT_ENDLESS_MAX_ATTEMPTS = 48;

const VALID_BANDS = new Set<EndlessDifficultyBand>([
  'warmup',
  'steady',
  'challenging',
  'intense',
  'apex',
]);

// maxVisitedStates is the deterministic per-attempt work bound. Keep maxTimeMs
// generous (4,000 ms) so CPU contention or slower mobile CPUs do not prematurely
// time out a valid attempt (e.g., ENDLESS-BALL-bench18-S34 attempt 1 takes
// ~290–344 ms idle) and silently advance to a different board. The async worker
// and cooperative paths still enforce the outer 10,000 ms wall-clock timeout.
const DEFAULT_SOLVER_OPTIONS_WATER: SolverOptions = {
  maxVisitedStates: 18000,
  maxDepth: 72,
  maxTimeMs: 4000,
  depthWeight: 0.35,
};

const DEFAULT_SOLVER_OPTIONS_BALL: SolverOptions = {
  maxVisitedStates: 20000,
  maxDepth: 84,
  maxTimeMs: 4000,
  depthWeight: 0.35,
};

export interface EndlessGenerationOptions {
  maxAttempts?: number;
  solverOptions?: SolverOptions;
  useCache?: boolean;
}

/**
 * Small bounded LRU cache so revisiting an active Endless stage or reopening
 * the screen never re-runs the solver unnecessarily.
 */
const stageCache = new Map<string, GeneratedEndlessStage>();

function cloneStage(stage: GeneratedEndlessStage, fromCache: boolean): GeneratedEndlessStage {
  return {
    ...stage,
    difficultyConfig: { ...stage.difficultyConfig },
    containers: stage.containers.map((c) => [...c]),
    solvability: {
      ...stage.solvability,
      solutionMoves: stage.solvability.solutionMoves.map((m) => ({ ...m })),
    },
    fromCache,
  };
}

export function getCachedEndlessStage(seed: string): GeneratedEndlessStage | null {
  const existing = stageCache.get(seed);
  if (!existing) return null;
  // Refresh LRU recency order.
  stageCache.delete(seed);
  stageCache.set(seed, existing);
  return cloneStage(existing, true);
}

export function cacheEndlessStage(stage: GeneratedEndlessStage): void {
  if (stageCache.has(stage.seed)) {
    stageCache.delete(stage.seed);
  }
  stageCache.set(stage.seed, cloneStage(stage, false));
  while (stageCache.size > MAX_ENDLESS_STAGE_CACHE_SIZE) {
    const oldestKey = stageCache.keys().next().value;
    if (oldestKey === undefined) break;
    stageCache.delete(oldestKey);
  }
}

function getCachedStage(seed: string): GeneratedEndlessStage | null {
  return getCachedEndlessStage(seed);
}

function setCachedStage(stage: GeneratedEndlessStage): void {
  cacheEndlessStage(stage);
}

export function clearEndlessStageCache(): void {
  stageCache.clear();
}

export function getEndlessStageCacheSize(): number {
  return stageCache.size;
}

export function getDefaultEndlessSolverOptions(mode: GameMode): SolverOptions {
  return mode === 'water'
    ? { ...DEFAULT_SOLVER_OPTIONS_WATER }
    : { ...DEFAULT_SOLVER_OPTIONS_BALL };
}

export function buildEndlessSeed(
  mode: GameMode,
  runId: string,
  stageIndex: number,
): string {
  const cleanRunId = runId.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'run';
  const stage = normalizeEndlessStageIndex(stageIndex);
  return `ENDLESS-${mode.toUpperCase()}-${cleanRunId}-S${stage}`;
}

export function createEndlessRunId(prefix: GameMode): string {
  const raw = generateLocalPlayerId().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 12);
  return `${prefix[0]}${raw}`;
}

/**
 * Generates and solver-verifies one Endless Mode stage on demand.
 * Purely deterministic for a given `(mode, runId, stageIndex)` and bounded solver options.
 * Never returns an unverified board as `ok: true`.
 */
export function generateEndlessStage(
  mode: GameMode,
  runId: string,
  stageIndex: number,
  options: EndlessGenerationOptions = {},
): EndlessGenerationResult {
  const startedAt = performance.now();
  const normalizedStage = normalizeEndlessStageIndex(stageIndex);
  const seed = buildEndlessSeed(mode, runId, normalizedStage);
  const useCache = options.useCache !== false;

  if (useCache) {
    const cached = getCachedStage(seed);
    if (cached) {
      return {
        ok: true,
        stage: cached,
        solverVerified: true,
        attemptsUsed: cached.attemptUsed,
        durationMs: Math.max(0, performance.now() - startedAt),
        // Preserve original verification semantics.
      };
    }
  }

  const maxAttempts = Math.max(0, Math.floor(options.maxAttempts ?? DEFAULT_ENDLESS_MAX_ATTEMPTS));
  if (maxAttempts === 0) {
    return {
      ok: false,
      solverVerified: false,
      attemptsUsed: 0,
      durationMs: Math.max(0, performance.now() - startedAt),
      error: 'Generation attempt budget exhausted before attempting any candidate.',
    };
  }

  const difficultyMeta = getEndlessDifficultyConfig(mode, normalizedStage);
  const config = difficultyMeta.config;
  const generatorVersion =
    mode === 'water' ? WATER_GENERATOR_VERSION : BALL_GENERATOR_VERSION;
  const solverOptions =
    options.solverOptions ??
    (mode === 'water' ? DEFAULT_SOLVER_OPTIONS_WATER : DEFAULT_SOLVER_OPTIONS_BALL);

  let lastError = `Unable to verify a solvable Endless ${mode === 'water' ? 'Water' : 'Ball'} Sort puzzle within ${maxAttempts} attempts.`;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const attemptSeed = composeAttemptSeed(seed, generatorVersion, attempt);
    const candidate =
      mode === 'water'
        ? buildWaterSortCandidate(attemptSeed, config)
        : buildBallSortCandidate(attemptSeed, config);

    if (!candidate) {
      lastError = `Candidate violated adjacency or mixing rules (attempt ${attempt}).`;
      continue;
    }

    const validation = validateGeneratedLevelConfiguration(candidate, {
      mode,
      capacity: config.capacity,
      expectedColorCount: config.colorCount,
      expectedEmptyCount: config.emptyContainerCount,
      expectedContainerCount: config.containerCount,
      minColorTransitions: config.minColorTransitions,
      maxAdjacentSameColor: config.maxAdjacentSameColor,
    });

    if (!validation.valid) {
      lastError = validation.reason ?? `Candidate failed configuration validation (attempt ${attempt}).`;
      continue;
    }

    const solvability =
      mode === 'water'
        ? verifyWaterSortSolvability(candidate, config.capacity, solverOptions)
        : verifyBallSortSolvability(candidate, config.capacity, solverOptions);

    if (solvability.status !== 'solvable' || solvability.solutionLength === null) {
      lastError = `Solver returned ${solvability.status} (${solvability.terminationReason}).`;
      continue;
    }

    // Require minimum solver depth for most attempts, gently relaxing on the final 8 attempts
    // to keep bounded generation responsive at apex 11–12 color boards while staying solvable.
    const relaxFloor = attempt > Math.max(1, maxAttempts - 8);
    const requiredMinMoves = relaxFloor
      ? Math.max(4, Math.floor(config.minSolverMoves * 0.65))
      : config.minSolverMoves;

    if (solvability.solutionLength < requiredMinMoves && maxAttempts > 1) {
      lastError = `Candidate too short (${solvability.solutionLength} < ${requiredMinMoves}).`;
      continue;
    }

    const parMoves = Math.max(
      solvability.solutionLength + config.parSlackMoves,
      config.colorCount * 2 + 2,
    );

    const totalMs = Math.max(0, performance.now() - startedAt);
    const stage: GeneratedEndlessStage = {
      mode,
      runId: runId.trim() || 'run',
      stageIndex: normalizedStage,
      seed,
      generatorVersion,
      attemptUsed: attempt,
      difficultyBand: difficultyMeta.band,
      difficultyLabel: difficultyMeta.label,
      difficultyConfig: { ...config },
      containers: candidate,
      capacity: config.capacity,
      parMoves,
      solverVerified: true,
      solvability,
      generationDurationMs: totalMs,
      fromCache: false,
    };

    if (useCache) {
      setCachedStage(stage);
    }

    return {
      ok: true,
      stage: cloneStage(stage, false),
      solverVerified: true,
      attemptsUsed: attempt,
      durationMs: totalMs,
    };
  }

  return {
    ok: false,
    solverVerified: false,
    attemptsUsed: maxAttempts,
    durationMs: Math.max(0, performance.now() - startedAt),
    error: lastError,
  };
}

export function createInitialEndlessSingleModeState(): EndlessSingleModeState {
  return {
    activeRun: null,
    bestStreak: 0,
    totalCompleted: 0,
    highestStageReached: 0,
    bestMovesByColorCount: {},
    lastCompletedAtIso: null,
    recentCompletions: [],
  };
}

export function createInitialEndlessModeState(): EndlessModeState {
  return {
    water: createInitialEndlessSingleModeState(),
    ball: createInitialEndlessSingleModeState(),
  };
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sanitizeNonNegInt(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.floor(value));
}

function sanitizeActiveRun(
  mode: GameMode,
  raw: unknown,
): EndlessModeActiveRun | null {
  if (!isPlainRecord(raw)) return null;
  if (typeof raw.runId !== 'string' || raw.runId.trim().length === 0) return null;
  const runId = raw.runId.trim().slice(0, 40);
  const stageIndex = normalizeEndlessStageIndex(
    typeof raw.stageIndex === 'number' ? raw.stageIndex : 1,
  );
  const currentStreak = sanitizeNonNegInt(raw.currentStreak, 0);
  const expectedSeed = buildEndlessSeed(mode, runId, stageIndex);
  const currentSeed =
    typeof raw.currentSeed === 'string' && raw.currentSeed.trim().length > 0
      ? raw.currentSeed.trim().slice(0, 96)
      : expectedSeed;
  const nowIso = new Date().toISOString();
  const startedAtIso =
    typeof raw.startedAtIso === 'string' && raw.startedAtIso.trim().length > 0
      ? raw.startedAtIso.trim()
      : nowIso;
  const updatedAtIso =
    typeof raw.updatedAtIso === 'string' && raw.updatedAtIso.trim().length > 0
      ? raw.updatedAtIso.trim()
      : startedAtIso;

  return {
    runId,
    stageIndex,
    currentStreak,
    currentSeed,
    startedAtIso,
    updatedAtIso,
  };
}

function sanitizeBestMovesMap(raw: unknown): Record<string, number> {
  if (!isPlainRecord(raw)) return {};
  const result: Record<string, number> = {};
  for (const [key, value] of Object.entries(raw)) {
    const colorCount = Number(key);
    if (
      !Number.isInteger(colorCount) ||
      colorCount < ENDLESS_MIN_COLORS ||
      colorCount > ENDLESS_MAX_COLORS
    ) {
      continue;
    }
    if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
      result[String(colorCount)] = Math.floor(value);
    }
  }
  return result;
}

function sanitizeRecentCompletion(raw: unknown): EndlessRecentCompletion | null {
  if (!isPlainRecord(raw)) return null;
  if (typeof raw.runId !== 'string' || raw.runId.trim().length === 0) return null;
  if (typeof raw.seed !== 'string' || raw.seed.trim().length === 0) return null;
  if (typeof raw.completedAtIso !== 'string' || raw.completedAtIso.trim().length === 0) {
    return null;
  }
  const band =
    typeof raw.difficultyBand === 'string' &&
    VALID_BANDS.has(raw.difficultyBand as EndlessDifficultyBand)
      ? (raw.difficultyBand as EndlessDifficultyBand)
      : 'warmup';
  const colorCount = Math.min(
    ENDLESS_MAX_COLORS,
    Math.max(ENDLESS_MIN_COLORS, sanitizeNonNegInt(raw.colorCount, ENDLESS_MIN_COLORS)),
  );
  return {
    runId: raw.runId.trim().slice(0, 40),
    stageIndex: normalizeEndlessStageIndex(
      typeof raw.stageIndex === 'number' ? raw.stageIndex : 1,
    ),
    seed: raw.seed.trim().slice(0, 96),
    difficultyBand: band,
    colorCount,
    movesUsed: Math.max(1, sanitizeNonNegInt(raw.movesUsed, 1)),
    parMoves: Math.max(1, sanitizeNonNegInt(raw.parMoves, 1)),
    solverMoves: Math.max(1, sanitizeNonNegInt(raw.solverMoves, 1)),
    completedAtIso: raw.completedAtIso.trim(),
  };
}

function sanitizeSingleModeState(
  mode: GameMode,
  raw: unknown,
): EndlessSingleModeState {
  if (!isPlainRecord(raw)) {
    return createInitialEndlessSingleModeState();
  }
  const activeRun = sanitizeActiveRun(mode, raw.activeRun);
  const totalCompleted = sanitizeNonNegInt(raw.totalCompleted, 0);
  const bestStreak = Math.max(
    sanitizeNonNegInt(raw.bestStreak, 0),
    activeRun?.currentStreak ?? 0,
  );
  const highestStageReached = Math.max(
    sanitizeNonNegInt(raw.highestStageReached, 0),
    activeRun?.stageIndex ?? 0,
  );
  const recentCompletions: EndlessRecentCompletion[] = [];
  if (Array.isArray(raw.recentCompletions)) {
    for (const entry of raw.recentCompletions) {
      const sanitized = sanitizeRecentCompletion(entry);
      if (sanitized) {
        recentCompletions.push(sanitized);
      }
      if (recentCompletions.length >= MAX_ENDLESS_RECENT_COMPLETIONS) break;
    }
  }
  const lastCompletedAtIso =
    typeof raw.lastCompletedAtIso === 'string' && raw.lastCompletedAtIso.trim().length > 0
      ? raw.lastCompletedAtIso.trim()
      : null;

  return {
    activeRun,
    bestStreak,
    totalCompleted,
    highestStageReached,
    bestMovesByColorCount: sanitizeBestMovesMap(raw.bestMovesByColorCount),
    lastCompletedAtIso,
    recentCompletions,
  };
}

export function sanitizeEndlessModeState(raw: unknown): EndlessModeState {
  if (!isPlainRecord(raw)) {
    return createInitialEndlessModeState();
  }
  return {
    water: sanitizeSingleModeState('water', raw.water),
    ball: sanitizeSingleModeState('ball', raw.ball),
  };
}

export function getEndlessModeState(profile: PlayerProfile): EndlessModeState {
  return profile.endless
    ? sanitizeEndlessModeState(profile.endless)
    : createInitialEndlessModeState();
}

export function startEndlessRunInProfile(
  profile: PlayerProfile,
  mode: GameMode,
  options: { runId?: string; nowIso?: string } = {},
): PlayerProfile {
  const endless = getEndlessModeState(profile);
  const nowIso = options.nowIso ?? new Date().toISOString();
  const existing = endless[mode];
  if (existing.activeRun) {
    return profile;
  }
  const runId = (options.runId?.trim() || createEndlessRunId(mode)).slice(0, 40);
  const activeRun: EndlessModeActiveRun = {
    runId,
    stageIndex: 1,
    currentStreak: 0,
    currentSeed: buildEndlessSeed(mode, runId, 1),
    startedAtIso: nowIso,
    updatedAtIso: nowIso,
  };

  return {
    ...profile,
    lastActiveIso: nowIso,
    endless: {
      ...endless,
      [mode]: {
        ...existing,
        activeRun,
        highestStageReached: Math.max(existing.highestStageReached, 1),
      },
    },
  };
}

export function restartEndlessRunInProfile(
  profile: PlayerProfile,
  mode: GameMode,
  options: { runId?: string; nowIso?: string } = {},
): PlayerProfile {
  const endless = getEndlessModeState(profile);
  const nowIso = options.nowIso ?? new Date().toISOString();
  const existing = endless[mode];
  const runId = (options.runId?.trim() || createEndlessRunId(mode)).slice(0, 40);

  const activeRun: EndlessModeActiveRun = {
    runId,
    stageIndex: 1,
    currentStreak: 0,
    currentSeed: buildEndlessSeed(mode, runId, 1),
    startedAtIso: nowIso,
    updatedAtIso: nowIso,
  };

  return {
    ...profile,
    lastActiveIso: nowIso,
    endless: {
      ...endless,
      [mode]: {
        ...existing,
        activeRun,
        highestStageReached: Math.max(existing.highestStageReached, 1),
      },
    },
  };
}

/**
 * Records an Endless Mode stage completion strictly inside `profile.endless`.
 * Intentionally does NOT touch standard 1–500 progression, stars, coins, XP,
 * achievements, Daily Challenge, or Weekly Challenges.
 */
export function completeEndlessStageInProfile(
  profile: PlayerProfile,
  mode: GameMode,
  input: EndlessStageCompletionInput,
): EndlessStageCompletionOutcome {
  const endless = getEndlessModeState(profile);
  const existing = endless[mode];
  const nowIso = input.completedAtIso ?? new Date().toISOString();
  const activeRun = existing.activeRun;

  if (!activeRun) {
    return {
      ok: false,
      profile,
      mode,
      completedStageIndex: input.stageIndex,
      nextStageIndex: input.stageIndex,
      nextSeed: input.seed,
      currentStreak: 0,
      bestStreak: existing.bestStreak,
      isNewBestStreak: false,
      totalCompleted: existing.totalCompleted,
      error: 'No active Endless run found for this mode.',
    };
  }

  if (
    activeRun.runId !== input.runId ||
    activeRun.stageIndex !== input.stageIndex ||
    activeRun.currentSeed !== input.seed
  ) {
    return {
      ok: false,
      profile,
      mode,
      completedStageIndex: input.stageIndex,
      nextStageIndex: activeRun.stageIndex,
      nextSeed: activeRun.currentSeed,
      currentStreak: activeRun.currentStreak,
      bestStreak: existing.bestStreak,
      isNewBestStreak: false,
      totalCompleted: existing.totalCompleted,
      error: 'This Endless stage has already been recorded or superseded by a newer run.',
    };
  }

  const nextStreak = activeRun.currentStreak + 1;
  const isNewBestStreak = nextStreak > existing.bestStreak;
  const nextBestStreak = Math.max(existing.bestStreak, nextStreak);
  const nextTotalCompleted = existing.totalCompleted + 1;
  const nextStageIndex = activeRun.stageIndex + 1;
  const nextSeed = buildEndlessSeed(mode, activeRun.runId, nextStageIndex);
  const movesUsed = Math.max(1, Math.floor(input.movesUsed));
  const colorKey = String(
    Math.min(ENDLESS_MAX_COLORS, Math.max(ENDLESS_MIN_COLORS, Math.floor(input.colorCount))),
  );
  const prevBestMoves = existing.bestMovesByColorCount[colorKey];
  const nextBestMovesByColorCount =
    prevBestMoves === undefined || movesUsed < prevBestMoves
      ? { ...existing.bestMovesByColorCount, [colorKey]: movesUsed }
      : existing.bestMovesByColorCount;

  const recentEntry: EndlessRecentCompletion = {
    runId: activeRun.runId,
    stageIndex: activeRun.stageIndex,
    seed: activeRun.currentSeed,
    difficultyBand: input.difficultyBand,
    colorCount: Number(colorKey),
    movesUsed,
    parMoves: Math.max(1, Math.floor(input.parMoves)),
    solverMoves: Math.max(1, Math.floor(input.solverMoves)),
    completedAtIso: nowIso,
  };

  const nextRecent = [recentEntry, ...existing.recentCompletions].slice(
    0,
    MAX_ENDLESS_RECENT_COMPLETIONS,
  );

  const nextProfile: PlayerProfile = {
    ...profile,
    lastActiveIso: nowIso,
    endless: {
      ...endless,
      [mode]: {
        activeRun: {
          ...activeRun,
          stageIndex: nextStageIndex,
          currentStreak: nextStreak,
          currentSeed: nextSeed,
          updatedAtIso: nowIso,
        },
        bestStreak: nextBestStreak,
        totalCompleted: nextTotalCompleted,
        highestStageReached: Math.max(existing.highestStageReached, nextStageIndex),
        bestMovesByColorCount: nextBestMovesByColorCount,
        lastCompletedAtIso: nowIso,
        recentCompletions: nextRecent,
      },
    },
  };

  return {
    ok: true,
    profile: nextProfile,
    mode,
    completedStageIndex: activeRun.stageIndex,
    nextStageIndex,
    nextSeed,
    currentStreak: nextStreak,
    bestStreak: nextBestStreak,
    isNewBestStreak,
    totalCompleted: nextTotalCompleted,
  };
}
