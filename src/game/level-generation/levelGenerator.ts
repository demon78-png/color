import type { GameMode, PuzzleColorId } from '../../types/game';
import { getDifficultyConfigForLevel, type ModeDifficultyConfig } from './difficultyConfig';
import { validateGeneratedLevelConfiguration } from './levelValidator';
import {
  BALL_GENERATOR_VERSION,
  composeAttemptSeed,
  WATER_GENERATOR_VERSION,
} from './seededRandom';
import {
  verifyPuzzleSolvability,
  type SolvabilityReport,
  type SolverOptions,
} from './solvabilitySolver';
import {
  buildWaterSortCandidate,
  generateValidatedWaterSortLevel,
} from './waterSortGenerator';
import {
  buildBallSortCandidate,
  generateValidatedBallSortLevel,
} from './ballSortGenerator';

export interface ValidatedGeneratedLevel {
  ok: boolean;
  mode: GameMode;
  levelNumber: number;
  seed: string;
  generatorVersion: string;
  attemptUsed: number;
  containers?: PuzzleColorId[][];
  difficultyConfig: ModeDifficultyConfig;
  parMoves: number;
  solvability: SolvabilityReport | null;
  fromCache?: boolean;
  error?: string;
}

export interface GenerateLevelRequestOptions {
  /** Pre-validated attempt index; ONLY used when `knownGeneratorVersion` matches active version. */
  knownVerifiedAttempt?: number;
  /** Recorded generator version from manifest; mismatched/stale values are rejected. */
  knownGeneratorVersion?: string;
  knownParMoves?: number;
  maxAttempts?: number;
  solverOptions?: SolverOptions;
  forceRegenerate?: boolean;
  disallowedCanonicalKeys?: ReadonlySet<string>;
}

const MAX_CACHE_ENTRIES = 160;
const validatedLevelCache = new Map<string, ValidatedGeneratedLevel>();

export function getGeneratorVersionForMode(mode: GameMode): string {
  return mode === 'water' ? WATER_GENERATOR_VERSION : BALL_GENERATOR_VERSION;
}

export function buildLevelCacheKey(
  mode: GameMode,
  levelNumber: number,
  generatorVersion: string = getGeneratorVersionForMode(mode),
): string {
  return `${mode}:${levelNumber}:${generatorVersion}`;
}

export function clearGeneratedLevelCache(): void {
  validatedLevelCache.clear();
}

export function getCachedGeneratedLevel(
  mode: GameMode,
  levelNumber: number,
  generatorVersion: string = getGeneratorVersionForMode(mode),
): ValidatedGeneratedLevel | undefined {
  const key = buildLevelCacheKey(mode, levelNumber, generatorVersion);
  return validatedLevelCache.get(key);
}

function setCachedGeneratedLevel(entry: ValidatedGeneratedLevel): void {
  if (!entry.ok) return;
  const key = buildLevelCacheKey(entry.mode, entry.levelNumber, entry.generatorVersion);
  if (validatedLevelCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = validatedLevelCache.keys().next().value;
    if (oldestKey !== undefined) {
      validatedLevelCache.delete(oldestKey);
    }
  }
  validatedLevelCache.set(key, entry);
}

/**
 * Generates, validates, and verifies solvability of a procedural level synchronously.
 * A pre-validated manifest attempt is ONLY used when `knownGeneratorVersion` matches the
 * active generator version AND passes full structural/adjacency validation; stale or
 * mismatched manifests never silently supply an unverified board.
 */
export function generateAndValidateLevel(
  mode: GameMode,
  levelNumber: number,
  seed: string,
  options: GenerateLevelRequestOptions = {},
): ValidatedGeneratedLevel {
  const generatorVersion = getGeneratorVersionForMode(mode);
  const cacheKey = buildLevelCacheKey(mode, levelNumber, generatorVersion);

  if (!options.forceRegenerate) {
    const cached = validatedLevelCache.get(cacheKey);
    if (cached && cached.seed === seed) {
      return { ...cached, fromCache: true };
    }
  }

  const hasMatchingManifestVersion =
    typeof options.knownGeneratorVersion === 'string' &&
    options.knownGeneratorVersion === generatorVersion;

  const isManifestFastPath =
    hasMatchingManifestVersion &&
    typeof options.knownVerifiedAttempt === 'number' &&
    options.knownVerifiedAttempt >= 1;

  if (isManifestFastPath && options.knownVerifiedAttempt !== undefined) {
    const attempt = options.knownVerifiedAttempt;
    const difficultyConfig = getDifficultyConfigForLevel(mode, levelNumber);
    const attemptSeed = composeAttemptSeed(seed, generatorVersion, attempt);
    const containers =
      mode === 'water'
        ? buildWaterSortCandidate(attemptSeed, difficultyConfig)
        : buildBallSortCandidate(attemptSeed, difficultyConfig);

    if (containers) {
      const validation = validateGeneratedLevelConfiguration(containers, {
        mode,
        capacity: difficultyConfig.capacity,
        expectedColorCount: difficultyConfig.colorCount,
        expectedEmptyCount: difficultyConfig.emptyContainerCount,
        expectedContainerCount: difficultyConfig.containerCount,
        minColorTransitions: difficultyConfig.minColorTransitions,
        maxAdjacentSameColor: difficultyConfig.maxAdjacentSameColor,
      });

      if (validation.valid) {
        const wrapped: ValidatedGeneratedLevel = {
          ok: true,
          mode,
          levelNumber,
          seed,
          generatorVersion,
          attemptUsed: attempt,
          containers,
          difficultyConfig,
          parMoves:
            typeof options.knownParMoves === 'number'
              ? options.knownParMoves
              : difficultyConfig.colorCount * 4 + difficultyConfig.parSlackMoves,
          solvability: null,
          fromCache: false,
        };
        setCachedGeneratedLevel(wrapped);
        return wrapped;
      }
    }
  }

  const result =
    mode === 'water'
      ? generateValidatedWaterSortLevel(levelNumber, seed, {
          startingAttempt: 1,
          maxAttempts: options.maxAttempts,
          solverOptions: options.solverOptions,
          disallowedCanonicalKeys: options.disallowedCanonicalKeys,
        })
      : generateValidatedBallSortLevel(levelNumber, seed, {
          startingAttempt: 1,
          maxAttempts: options.maxAttempts,
          solverOptions: options.solverOptions,
          disallowedCanonicalKeys: options.disallowedCanonicalKeys,
        });

  const wrapped: ValidatedGeneratedLevel = {
    ok: result.ok,
    mode,
    levelNumber: result.levelNumber,
    seed: result.seed,
    generatorVersion: result.generatorVersion,
    attemptUsed: result.attemptUsed,
    containers: result.containers?.map((c) => [...c]),
    difficultyConfig: result.difficultyConfig,
    parMoves:
      hasMatchingManifestVersion && typeof options.knownParMoves === 'number' && result.ok
        ? options.knownParMoves
        : result.parMoves,
    solvability: result.solvability,
    fromCache: false,
    error: result.error,
  };

  if (wrapped.ok) {
    setCachedGeneratedLevel(wrapped);
  }

  return wrapped;
}

/**
 * Asynchronous / UI-non-blocking wrapper that yields to the macrotask queue between
 * candidate attempts when full solver search is needed on-demand.
 */
export async function generateAndValidateLevelAsync(
  mode: GameMode,
  levelNumber: number,
  seed: string,
  options: GenerateLevelRequestOptions = {},
): Promise<ValidatedGeneratedLevel> {
  const generatorVersion = getGeneratorVersionForMode(mode);
  const cacheKey = buildLevelCacheKey(mode, levelNumber, generatorVersion);

  if (!options.forceRegenerate) {
    const cached = validatedLevelCache.get(cacheKey);
    if (cached && cached.seed === seed) {
      return { ...cached, fromCache: true };
    }
  }

  if (
    typeof options.knownGeneratorVersion === 'string' &&
    options.knownGeneratorVersion === generatorVersion &&
    typeof options.knownVerifiedAttempt === 'number' &&
    options.knownVerifiedAttempt >= 1
  ) {
    return generateAndValidateLevel(mode, levelNumber, seed, options);
  }

  const maxAttempts = options.maxAttempts ?? 80;
  let lastResult: ValidatedGeneratedLevel | null = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    if (attempt > 1) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }

    const attemptResult =
      mode === 'water'
        ? generateValidatedWaterSortLevel(levelNumber, seed, {
            startingAttempt: attempt,
            maxAttempts: 1,
            solverOptions: options.solverOptions,
            disallowedCanonicalKeys: options.disallowedCanonicalKeys,
          })
        : generateValidatedBallSortLevel(levelNumber, seed, {
            startingAttempt: attempt,
            maxAttempts: 1,
            solverOptions: options.solverOptions,
            disallowedCanonicalKeys: options.disallowedCanonicalKeys,
          });

    const normalized: ValidatedGeneratedLevel = {
      ok: attemptResult.ok,
      mode,
      levelNumber,
      seed,
      generatorVersion,
      attemptUsed: attempt,
      containers: attemptResult.containers?.map((c) => [...c]),
      difficultyConfig: attemptResult.difficultyConfig,
      parMoves: attemptResult.parMoves,
      solvability: attemptResult.solvability,
      fromCache: false,
      error: attemptResult.error,
    };

    lastResult = normalized;
    if (normalized.ok) {
      setCachedGeneratedLevel(normalized);
      return normalized;
    }
  }

  return (
    lastResult ?? {
      ok: false,
      mode,
      levelNumber,
      seed,
      generatorVersion,
      attemptUsed: maxAttempts,
      difficultyConfig: getDifficultyConfigForLevel(mode, levelNumber),
      parMoves: 20,
      solvability: null,
      error: 'Level generation failed.',
    }
  );
}

/**
 * Validates and verifies solvability of any curated or externally supplied board.
 */
export function verifyCuratedLevelConfiguration(
  mode: GameMode,
  levelNumber: number,
  containers: readonly (readonly PuzzleColorId[])[],
  capacity: number,
  solverOptions?: SolverOptions,
): {
  validConfig: boolean;
  solvability: SolvabilityReport;
  reason?: string;
} {
  const validation = validateGeneratedLevelConfiguration(containers, {
    mode,
    capacity,
  });
  const solvability = verifyPuzzleSolvability(mode, containers, capacity, solverOptions);
  return {
    validConfig: validation.valid,
    solvability,
    reason: validation.reason,
  };
}
