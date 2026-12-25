import type { ModeDifficultyConfig } from '../game/level-generation/difficultyConfig';
import type { EndlessDifficultyBand, EndlessDifficultyMeta } from '../types/endless';
import type { GameMode } from '../types/game';
import type { DifficultyCategory } from '../types/level';

export const ENDLESS_CONTAINER_CAPACITY = 4;
export const ENDLESS_EMPTY_CONTAINERS = 2;
export const ENDLESS_MIN_COLORS = 4;
export const ENDLESS_MAX_COLORS = 12;

export const ENDLESS_BAND_LABELS: Record<EndlessDifficultyBand, string> = {
  warmup: 'Warmup',
  steady: 'Steady',
  challenging: 'Challenging',
  intense: 'Intense',
  apex: 'Apex',
};

function mapBandToCategory(band: EndlessDifficultyBand): DifficultyCategory {
  switch (band) {
    case 'warmup':
      return 'beginner';
    case 'steady':
      return 'easy';
    case 'challenging':
      return 'medium';
    case 'intense':
      return 'hard';
    case 'apex':
      return 'expert';
  }
}

export function normalizeEndlessStageIndex(stageIndex: number): number {
  if (!Number.isFinite(stageIndex) || stageIndex < 1) {
    return 1;
  }
  return Math.floor(stageIndex);
}

/**
 * Deterministic difficulty band mapping for Endless Mode.
 * Starts approachable and progresses gradually into bounded high-complexity tiers.
 */
export function getEndlessDifficultyBand(stageIndex: number): EndlessDifficultyBand {
  const stage = normalizeEndlessStageIndex(stageIndex);
  if (stage <= 3) return 'warmup';
  if (stage <= 8) return 'steady';
  if (stage <= 16) return 'challenging';
  if (stage <= 28) return 'intense';
  return 'apex';
}

/**
 * Computes a bounded, monotonic, deterministic difficulty configuration for an Endless stage.
 * Intentionally decoupled from `difficultyConfig.ts` so standard 1–500 levels are untouched.
 *
 * Progression schedule (both modes share container caps, with mode-specific solver targets):
 * - Stages 1–2:   4 colors, 2 empty (cap 4) — gentle onboarding
 * - Stages 3–4:   5 colors, 2 empty
 * - Stages 5–7:   6 colors, 2 empty
 * - Stages 8–10:  7 colors, 2 empty
 * - Stages 11–14: 8 colors, 2 empty
 * - Stages 15–19: 9 colors, 2 empty
 * - Stages 20–25: 10 colors, 2 empty
 * - Stages 26–32: 11 colors, 2 empty
 * - Stages 33+:   12 colors, 2 empty (hard cap matching PUZZLE_PALETTE)
 */
export function getEndlessDifficultyConfig(
  mode: GameMode,
  stageIndex: number,
): EndlessDifficultyMeta {
  const stage = normalizeEndlessStageIndex(stageIndex);
  const band = getEndlessDifficultyBand(stage);

  let colorCount: number;
  if (stage <= 2) {
    colorCount = 4;
  } else if (stage <= 4) {
    colorCount = 5;
  } else if (stage <= 7) {
    colorCount = 6;
  } else if (stage <= 10) {
    colorCount = 7;
  } else if (stage <= 14) {
    colorCount = 8;
  } else if (stage <= 19) {
    colorCount = 9;
  } else if (stage <= 25) {
    colorCount = 10;
  } else if (stage <= 32) {
    colorCount = 11;
  } else {
    colorCount = ENDLESS_MAX_COLORS;
  }

  // Keep early warmup boards readable with occasional paired layers, then tighten gradually.
  const maxAdjacentSameColor = stage <= 3 ? 2 : 1;

  // Bounded mixing passes ramp smoothly without producing unplayable churn or slow generation.
  const mixingPasses =
    stage <= 2
      ? 2
      : stage <= 6
        ? 3
        : stage <= 12
          ? 4
          : stage <= 22
            ? 5
            : stage <= 34
              ? 6
              : 7;

  // Mode-specific minimum solver move targets reflect single-ball lifts vs multi-layer pours.
  const waterMinMoves = Math.min(
    28,
    5 + Math.floor((stage - 1) * 0.75) + Math.max(0, colorCount - 4),
  );
  const ballMinMoves = Math.min(
    36,
    8 + Math.floor((stage - 1) * 0.9) + Math.max(0, colorCount - 4),
  );
  const minSolverMoves = mode === 'water' ? waterMinMoves : ballMinMoves;

  // Keep transition requirements strictly feasible for the generator's mixing constraints.
  const maxPossibleTransitions = colorCount * ENDLESS_CONTAINER_CAPACITY;
  const targetTransitions =
    stage <= 3
      ? Math.round(colorCount * 2.2)
      : stage <= 10
        ? Math.round(colorCount * 2.9)
        : Math.round(colorCount * 3.25);
  const minColorTransitions = Math.max(
    colorCount + 2,
    Math.min(maxPossibleTransitions - Math.min(2, Math.floor(colorCount / 4)), targetTransitions),
  );

  // Fair par slack scales gently with color count without altering standard-level par formulas.
  const parSlackMoves = mode === 'water' ? Math.min(10, 4 + Math.floor(colorCount / 2)) : Math.min(12, 5 + Math.floor(colorCount / 2));

  const config: ModeDifficultyConfig = {
    mode,
    levelNumber: stage,
    tier: mapBandToCategory(band),
    capacity: ENDLESS_CONTAINER_CAPACITY,
    colorCount,
    emptyContainerCount: ENDLESS_EMPTY_CONTAINERS,
    containerCount: colorCount + ENDLESS_EMPTY_CONTAINERS,
    maxAdjacentSameColor,
    minColorTransitions,
    minSolverMoves,
    parSlackMoves,
    mixingPasses,
  };

  return {
    band,
    label: ENDLESS_BAND_LABELS[band],
    stageIndex: stage,
    config,
  };
}
