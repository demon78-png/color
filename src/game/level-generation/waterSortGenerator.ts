import { PUZZLE_PALETTE, type PuzzleColorId } from '../../types/game';
import { getDifficultyConfigForLevel, type ModeDifficultyConfig } from './difficultyConfig';
import {
  countMaxAdjacentSameColor,
  getContainerMaxAdjacentSameColor,
  validateGeneratedLevelConfiguration,
} from './levelValidator';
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
 * Deterministically builds a single Water Sort candidate board for a given
 * attempt seed by applying `config.mixingPasses` liquid-layer mixing passes
 * while strictly enforcing `config.maxAdjacentSameColor` without unrestricted
 * fallbacks. Returns `null` if the candidate cannot satisfy all constraints.
 */
export function buildWaterSortCandidate(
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

  // Start from grouped monochrome bottles so every mixing pass performs real dispersion.
  const bottles: PuzzleColorId[][] = selectedColors.map((color) =>
    Array.from({ length: config.capacity }, () => color),
  );

  const slots: Array<{ containerIdx: number; slotIdx: number }> = [];
  for (let b = 0; b < config.colorCount; b += 1) {
    for (let s = 0; s < config.capacity; s += 1) {
      slots.push({ containerIdx: b, slotIdx: s });
    }
  }

  // Execute `config.mixingPasses` deterministic Water Sort mixing passes:
  // 1) Cross-bottle liquid-unit swaps constrained locally by maxAdjacentSameColor.
  // 2) Vertical bottle layer rotations when adjacency limits remain intact.
  for (let pass = 0; pass < config.mixingPasses; pass += 1) {
    const sweepOrder = rng.shuffle(slots);
    const partnerPool = rng.shuffle(slots);

    for (let i = 0; i < sweepOrder.length; i += 1) {
      const a = sweepOrder[i];
      const colorA = bottles[a.containerIdx][a.slotIdx];

      for (let j = 0; j < partnerPool.length; j += 1) {
        const b = partnerPool[(i + j) % partnerPool.length];
        if (b.containerIdx === a.containerIdx) continue;

        const colorB = bottles[b.containerIdx][b.slotIdx];
        if (colorA === colorB) continue;

        const runA = getRunAtSlot(bottles[a.containerIdx], a.slotIdx, colorB);
        const runB = getRunAtSlot(bottles[b.containerIdx], b.slotIdx, colorA);

        if (
          runA <= config.maxAdjacentSameColor &&
          runB <= config.maxAdjacentSameColor
        ) {
          bottles[a.containerIdx][a.slotIdx] = colorB;
          bottles[b.containerIdx][b.slotIdx] = colorA;
          break;
        }
      }
    }

    // Rotate a shuffled subset of bottle columns to interleave bottom and top liquid layers
    const bottleIndices = rng.shuffle(
      Array.from({ length: config.colorCount }, (_, idx) => idx),
    );
    const shiftCount = Math.max(1, Math.floor(config.colorCount / 2));
    for (let k = 0; k < shiftCount; k += 1) {
      const bottle = bottles[bottleIndices[k]];
      const rotated = [...bottle.slice(1), bottle[0]];
      if (getContainerMaxAdjacentSameColor(rotated) <= config.maxAdjacentSameColor) {
        bottles[bottleIndices[k]] = rotated;
      }
    }
  }

  // Strictly reject any candidate that violates maxAdjacentSameColor or remains monochrome
  if (countMaxAdjacentSameColor(bottles) > config.maxAdjacentSameColor) {
    return null;
  }

  for (const bottle of bottles) {
    if (bottle.every((c) => c === bottle[0])) {
      return null;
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
  const maxAttempts = options.maxAttempts ?? 80;
  const startAttempt = options.startingAttempt ?? 1;
  let lastSolvability: SolvabilityReport | null = null;
  let lastReason = 'Unable to generate a validated Water Sort level within attempt budget.';

  for (let offset = 0; offset < maxAttempts; offset += 1) {
    const attempt = startAttempt + offset;
    const attemptSeed = composeAttemptSeed(seed, WATER_GENERATOR_VERSION, attempt);
    const candidate = buildWaterSortCandidate(attemptSeed, difficultyConfig);

    if (!candidate) {
      lastReason = `Candidate violated maxAdjacentSameColor (${difficultyConfig.maxAdjacentSameColor}) or mixing constraints.`;
      continue;
    }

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
      maxAdjacentSameColor: difficultyConfig.maxAdjacentSameColor,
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
