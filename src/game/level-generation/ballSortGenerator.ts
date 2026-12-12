import { PUZZLE_PALETTE, type PuzzleColorId } from '../../types/game';
import { getDifficultyConfigForLevel, type ModeDifficultyConfig } from './difficultyConfig';
import { validateGeneratedLevelConfiguration } from './levelValidator';
import { BALL_GENERATOR_VERSION, composeAttemptSeed, createSeededRng } from './seededRandom';
import {
  encodeCanonicalBoardKey,
  verifyBallSortSolvability,
  type SolvabilityReport,
  type SolverOptions,
} from './solvabilitySolver';

const ALL_PALETTE_COLORS = Object.keys(PUZZLE_PALETTE) as PuzzleColorId[];

export interface GeneratedBallSortResult {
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

export interface BallSortGenerationOptions {
  maxAttempts?: number;
  startingAttempt?: number;
  solverOptions?: SolverOptions;
  disallowedCanonicalKeys?: ReadonlySet<string>;
}

/**
 * Deterministically builds a single Ball Sort candidate tube board while honoring
 * exact ball counts, tube capacity, empty tube count, and layer mixing.
 */
export function buildBallSortCandidate(
  attemptSeed: string,
  config: ModeDifficultyConfig,
): PuzzleColorId[][] {
  const rng = createSeededRng(attemptSeed);
  const selectedColors = rng.shuffle(ALL_PALETTE_COLORS).slice(0, config.colorCount);

  const remaining = new Map<PuzzleColorId, number>();
  for (const c of selectedColors) {
    remaining.set(c, config.capacity);
  }

  const tubes: PuzzleColorId[][] = Array.from(
    { length: config.colorCount },
    () => [],
  );

  // Deal balls bottom -> top across tubes so colors mix across all depths
  for (let slot = 0; slot < config.capacity; slot += 1) {
    const tubeOrder = rng.shuffle(
      Array.from({ length: config.colorCount }, (_, i) => i),
    );
    for (const tubeIdx of tubeOrder) {
      const tube = tubes[tubeIdx];
      const candidates = selectedColors.filter((c) => (remaining.get(c) ?? 0) > 0);
      const filtered = candidates.filter((c) => {
        if (tube.length === 0) return true;
        let run = 0;
        for (let k = tube.length - 1; k >= 0 && tube[k] === c; k -= 1) {
          run += 1;
        }
        return run < config.maxAdjacentSameColor;
      });
      const chosen =
        filtered.length > 0 ? rng.pick(filtered) : rng.pick(candidates);
      tube.push(chosen);
      remaining.set(chosen, (remaining.get(chosen) ?? 1) - 1);
    }
  }

  // Ensure no filled tube starts already completed
  for (let t = 0; t < tubes.length; t += 1) {
    const stack = tubes[t];
    if (stack.every((c) => c === stack[0])) {
      const swapTarget = (t + 1) % tubes.length;
      const topIdx = stack.length - 1;
      const tmp = tubes[t][topIdx];
      tubes[t][topIdx] = tubes[swapTarget][0];
      tubes[swapTarget][0] = tmp;
    }
  }

  for (let e = 0; e < config.emptyContainerCount; e += 1) {
    tubes.push([]);
  }

  return tubes;
}

export function generateValidatedBallSortLevel(
  levelNumber: number,
  seed: string,
  options: BallSortGenerationOptions = {},
): GeneratedBallSortResult {
  const difficultyConfig = getDifficultyConfigForLevel('ball', levelNumber);
  const maxAttempts = options.maxAttempts ?? 40;
  const startAttempt = options.startingAttempt ?? 1;
  let lastSolvability: SolvabilityReport | null = null;
  let lastReason = 'Unable to generate a validated Ball Sort level within attempt budget.';

  for (let offset = 0; offset < maxAttempts; offset += 1) {
    const attempt = startAttempt + offset;
    const attemptSeed = composeAttemptSeed(seed, BALL_GENERATOR_VERSION, attempt);
    const candidate = buildBallSortCandidate(attemptSeed, difficultyConfig);

    if (options.disallowedCanonicalKeys?.has(encodeCanonicalBoardKey(candidate))) {
      lastReason = 'Duplicate board layout rejected.';
      continue;
    }

    const validation = validateGeneratedLevelConfiguration(candidate, {
      mode: 'ball',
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

    const solvability = verifyBallSortSolvability(
      candidate,
      difficultyConfig.capacity,
      options.solverOptions,
    );
    lastSolvability = solvability;

    if (solvability.status !== 'solvable' || solvability.solutionLength === null) {
      lastReason = `Solver returned ${solvability.status} (${solvability.terminationReason}).`;
      continue;
    }

    const minReqMoves =
      startAttempt === attempt && offset >= maxAttempts - 5
        ? Math.max(5, Math.floor(difficultyConfig.minSolverMoves * 0.7))
        : difficultyConfig.minSolverMoves;

    if (solvability.solutionLength < minReqMoves && maxAttempts > 1) {
      lastReason = `Candidate too short (${solvability.solutionLength} < ${minReqMoves}).`;
      continue;
    }

    const parMoves = Math.max(
      solvability.solutionLength + difficultyConfig.parSlackMoves,
      difficultyConfig.colorCount * 3 + 2,
    );

    return {
      ok: true,
      levelNumber,
      seed,
      generatorVersion: BALL_GENERATOR_VERSION,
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
    generatorVersion: BALL_GENERATOR_VERSION,
    attemptUsed: startAttempt + maxAttempts - 1,
    difficultyConfig,
    parMoves: difficultyConfig.colorCount * 4 + 6,
    solvability: lastSolvability,
    error: lastReason,
  };
}
