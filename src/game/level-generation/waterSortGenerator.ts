import { PUZZLE_PALETTE, type PuzzleColorId } from '../../types/game';
import { getDifficultyConfigForLevel, type ModeDifficultyConfig } from './difficultyConfig';
import { validateGeneratedLevelConfiguration } from './levelValidator';
import { composeAttemptSeed, createSeededRng, WATER_GENERATOR_VERSION } from './seededRandom';
import {
  encodeCanonicalBoardKey,
  verifyWaterSortSolvability,
  type SolvabilityReport,
  type SolverOptions,
} from './solvabilitySolver';

const ALL_PALETTE_COLORS = Object.keys(PUZZLE_PALETTE) as PuzzleColorId[];

export interface GeneratedWaterSortResult {
  ok: boolean;
  levelNumber: number;
  seed: string;
  generatorVersion: string;
  attemptUsed: number;
  containers?: PuzzleColorId[][];
  difficultyConfig: ModeDifficultyConfig;
  parMoves: number;
  solvability: SolvabilityReport | null;
  error?: string;
}

export interface WaterSortGenerationOptions {
  maxAttempts?: number;
  startingAttempt?: number;
  solverOptions?: SolverOptions;
  disallowedCanonicalKeys?: ReadonlySet<string>;
}

/**
 * Deterministically builds a single Water Sort candidate board for a given
 * attempt seed while obeying color quotas, capacity, and adjacency constraints.
 */
export function buildWaterSortCandidate(
  attemptSeed: string,
  config: ModeDifficultyConfig,
): PuzzleColorId[][] {
  const rng = createSeededRng(attemptSeed);
  const selectedColors = rng.shuffle(ALL_PALETTE_COLORS).slice(0, config.colorCount);

  const pool: PuzzleColorId[] = [];
  for (let pass = 0; pass < config.mixingPasses; pass += 1) {
    // Interleave shuffled waves to prevent trivial clustered runs
    const wave = rng.shuffle(selectedColors);
    if (pool.length === 0) {
      for (let copy = 0; copy < config.capacity; copy += 1) {
        pool.push(...rng.shuffle(wave));
      }
    }
  }

  const remaining = new Map<PuzzleColorId, number>();
  for (const c of selectedColors) {
    remaining.set(c, config.capacity);
  }

  const bottles: PuzzleColorId[][] = Array.from(
    { length: config.colorCount },
    () => [],
  );

  // Fill layer-by-layer (bottom -> top) selecting valid remaining colors while limiting
  // identical stacked layers per config.maxAdjacentSameColor
  for (let slot = 0; slot < config.capacity; slot += 1) {
    const order = rng.shuffle(
      Array.from({ length: config.colorCount }, (_, i) => i),
    );
    for (const bottleIdx of order) {
      const bottle = bottles[bottleIdx];
      const candidates = selectedColors.filter((c) => (remaining.get(c) ?? 0) > 0);
      const filtered = candidates.filter((c) => {
        if (bottle.length === 0) return true;
        let run = 0;
        for (let k = bottle.length - 1; k >= 0 && bottle[k] === c; k -= 1) {
          run += 1;
        }
        return run < config.maxAdjacentSameColor;
      });
      const chosen =
        filtered.length > 0 ? rng.pick(filtered) : rng.pick(candidates);
      bottle.push(chosen);
      remaining.set(chosen, (remaining.get(chosen) ?? 1) - 1);
    }
  }

  // Ensure no filled bottle starts pure monochrome
  for (let b = 0; b < bottles.length; b += 1) {
    const stack = bottles[b];
    if (stack.every((c) => c === stack[0])) {
      const swapTarget = (b + 1) % bottles.length;
      const topIdx = stack.length - 1;
      const tmp = bottles[b][topIdx];
      bottles[b][topIdx] = bottles[swapTarget][0];
      bottles[swapTarget][0] = tmp;
    }
  }

  for (let e = 0; e < config.emptyContainerCount; e += 1) {
    bottles.push([]);
  }

  return bottles;
}

export function generateValidatedWaterSortLevel(
  levelNumber: number,
  seed: string,
  options: WaterSortGenerationOptions = {},
): GeneratedWaterSortResult {
  const difficultyConfig = getDifficultyConfigForLevel('water', levelNumber);
  const maxAttempts = options.maxAttempts ?? 40;
  const startAttempt = options.startingAttempt ?? 1;
  let lastSolvability: SolvabilityReport | null = null;
  let lastReason = 'Unable to generate a validated Water Sort level within attempt budget.';

  for (let offset = 0; offset < maxAttempts; offset += 1) {
    const attempt = startAttempt + offset;
    const attemptSeed = composeAttemptSeed(seed, WATER_GENERATOR_VERSION, attempt);
    const candidate = buildWaterSortCandidate(attemptSeed, difficultyConfig);

    if (options.disallowedCanonicalKeys?.has(encodeCanonicalBoardKey(candidate))) {
      lastReason = 'Duplicate board layout rejected.';
      continue;
    }

    const validation = validateGeneratedLevelConfiguration(candidate, {
      mode: 'water',
      capacity: difficultyConfig.capacity,
      expectedColorCount: difficultyConfig.colorCount,
      expectedEmptyCount: difficultyConfig.emptyContainerCount,
      expectedContainerCount: difficultyConfig.containerCount,
      minColorTransitions: difficultyConfig.minColorTransitions,
    });

    if (!validation.valid) {
      lastReason = validation.reason ?? 'Configuration failed validation.';
      continue;
    }

    const solvability = verifyWaterSortSolvability(
      candidate,
      difficultyConfig.capacity,
      options.solverOptions,
    );
    lastSolvability = solvability;

    if (solvability.status !== 'solvable' || solvability.solutionLength === null) {
      lastReason = `Solver returned ${solvability.status} (${solvability.terminationReason}).`;
      continue;
    }

    // Require non-trivial minimum move length after early beginner warmup
    const minReqMoves =
      startAttempt === attempt && offset >= maxAttempts - 5
        ? Math.max(4, Math.floor(difficultyConfig.minSolverMoves * 0.7))
        : difficultyConfig.minSolverMoves;

    if (solvability.solutionLength < minReqMoves && maxAttempts > 1) {
      lastReason = `Candidate too short (${solvability.solutionLength} < ${minReqMoves}).`;
      continue;
    }

    const parMoves = Math.max(
      solvability.solutionLength + difficultyConfig.parSlackMoves,
      difficultyConfig.colorCount * 2 + 2,
    );

    return {
      ok: true,
      levelNumber,
      seed,
      generatorVersion: WATER_GENERATOR_VERSION,
      attemptUsed: attempt,
      containers: candidate,
      difficultyConfig,
      parMoves,
      solvability,
    };
  }

  return {
    ok: false,
    levelNumber,
    seed,
    generatorVersion: WATER_GENERATOR_VERSION,
    attemptUsed: startAttempt + maxAttempts - 1,
    difficultyConfig,
    parMoves: difficultyConfig.colorCount * 4 + 4,
    solvability: lastSolvability,
    error: lastReason,
  };
}
