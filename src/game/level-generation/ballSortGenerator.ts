import { PUZZLE_PALETTE, type PuzzleColorId } from '../../types/game';
import { getDifficultyConfigForLevel, type ModeDifficultyConfig } from './difficultyConfig';
import {
  countMaxAdjacentSameColor,
  validateGeneratedLevelConfiguration,
} from './levelValidator';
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

function getRunAtSlot(
  container: readonly PuzzleColorId[],
  slotIdx: number,
  color: PuzzleColorId,
): number {
  let run = 1;
  for (let i = slotIdx - 1; i >= 0 && container[i] === color; i -= 1) {
    run += 1;
  }
  for (let i = slotIdx + 1; i < container.length && container[i] === color; i += 1) {
    run += 1;
  }
  return run;
}

/**
 * Deterministically builds a single Ball Sort candidate tube board by applying
 * `config.mixingPasses` ball-mixing passes while strictly honoring exact ball counts,
 * tube capacity, empty tube count, and `config.maxAdjacentSameColor` without
 * unrestricted fallbacks. Returns `null` if any constraint cannot be satisfied.
 */
export function buildBallSortCandidate(
  attemptSeed: string,
  config: ModeDifficultyConfig,
): PuzzleColorId[][] | null {
  if (
    config.mixingPasses < 1 ||
    config.maxAdjacentSameColor < 1 ||
    config.colorCount < 2 ||
    config.capacity < 2
  ) {
    return null;
  }

  const rng = createSeededRng(attemptSeed);
  const selectedColors = rng.shuffle(ALL_PALETTE_COLORS).slice(0, config.colorCount);

  // Start from grouped monochrome tubes so every mixing pass meaningfully disperses balls.
  const tubes: PuzzleColorId[][] = selectedColors.map((color) =>
    Array.from({ length: config.capacity }, () => color),
  );

  const slots: Array<{ containerIdx: number; slotIdx: number }> = [];
  for (let t = 0; t < config.colorCount; t += 1) {
    for (let s = 0; s < config.capacity; s += 1) {
      slots.push({ containerIdx: t, slotIdx: s });
    }
  }

  const upperSlots = slots.filter(
    (entry) => entry.slotIdx >= Math.floor(config.capacity / 2),
  );

  // Execute `config.mixingPasses` deterministic Ball Sort mixing passes:
  // 1) Cross-tube ball swaps across all depths constrained by maxAdjacentSameColor.
  // 2) Upper-layer ball exchanges simulating top-accessible tube shuffling.
  for (let pass = 0; pass < config.mixingPasses; pass += 1) {
    const sweepOrder = rng.shuffle(slots);
    const partnerPool = rng.shuffle(slots);

    for (let i = 0; i < sweepOrder.length; i += 1) {
      const a = sweepOrder[i];
      const ballA = tubes[a.containerIdx][a.slotIdx];

      for (let j = 0; j < partnerPool.length; j += 1) {
        const b = partnerPool[(i + j) % partnerPool.length];
        if (b.containerIdx === a.containerIdx) continue;

        const ballB = tubes[b.containerIdx][b.slotIdx];
        if (ballA === ballB) continue;

        const runA = getRunAtSlot(tubes[a.containerIdx], a.slotIdx, ballB);
        const runB = getRunAtSlot(tubes[b.containerIdx], b.slotIdx, ballA);

        if (
          runA <= config.maxAdjacentSameColor &&
          runB <= config.maxAdjacentSameColor
        ) {
          tubes[a.containerIdx][a.slotIdx] = ballB;
          tubes[b.containerIdx][b.slotIdx] = ballA;
          break;
        }
      }
    }

    const upperOrder = rng.shuffle(upperSlots);
    const upperPartners = rng.shuffle(upperSlots);
    for (let i = 0; i < upperOrder.length; i += 1) {
      const a = upperOrder[i];
      const ballA = tubes[a.containerIdx][a.slotIdx];

      for (let j = 0; j < upperPartners.length; j += 1) {
        const b = upperPartners[(i + j) % upperPartners.length];
        if (b.containerIdx === a.containerIdx) continue;

        const ballB = tubes[b.containerIdx][b.slotIdx];
        if (ballA === ballB) continue;

        const runA = getRunAtSlot(tubes[a.containerIdx], a.slotIdx, ballB);
        const runB = getRunAtSlot(tubes[b.containerIdx], b.slotIdx, ballA);

        if (
          runA <= config.maxAdjacentSameColor &&
          runB <= config.maxAdjacentSameColor
        ) {
          tubes[a.containerIdx][a.slotIdx] = ballB;
          tubes[b.containerIdx][b.slotIdx] = ballA;
          break;
        }
      }
    }
  }

  // Strictly reject any candidate that violates maxAdjacentSameColor or remains solved
  if (countMaxAdjacentSameColor(tubes) > config.maxAdjacentSameColor) {
    return null;
  }

  for (const tube of tubes) {
    if (tube.every((c) => c === tube[0])) {
      return null;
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
  const maxAttempts = options.maxAttempts ?? 80;
  const startAttempt = options.startingAttempt ?? 1;
  let lastSolvability: SolvabilityReport | null = null;
  let lastReason = 'Unable to generate a validated Ball Sort level within attempt budget.';

  for (let offset = 0; offset < maxAttempts; offset += 1) {
    const attempt = startAttempt + offset;
    const attemptSeed = composeAttemptSeed(seed, BALL_GENERATOR_VERSION, attempt);
    const candidate = buildBallSortCandidate(attemptSeed, difficultyConfig);

    if (!candidate) {
      lastReason = `Candidate violated maxAdjacentSameColor (${difficultyConfig.maxAdjacentSameColor}) or mixing constraints.`;
      continue;
    }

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
      maxAdjacentSameColor: difficultyConfig.maxAdjacentSameColor,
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
