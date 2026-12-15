import { PUZZLE_PALETTE, type GameMode, type PuzzleColorId } from '../../types/game';
import { canMoveBall, isBallLevelVictory } from '../ball-sort/ballSortEngine';
import { canPour, isLevelVictory } from '../water-sort/waterSortEngine';

export interface LevelValidationRules {
  mode: GameMode;
  capacity: number;
  expectedColorCount?: number;
  expectedEmptyCount?: number;
  expectedContainerCount?: number;
  minColorTransitions?: number;
  maxAdjacentSameColor?: number;
}

export interface LevelValidationMetrics {
  containerCount: number;
  emptyContainerCount: number;
  filledContainerCount: number;
  distinctColorCount: number;
  totalUnits: number;
  colorTransitions: number;
  maxAdjacentSameColorObserved: number;
  legalOpeningMoves: number;
  colorCounts: Partial<Record<PuzzleColorId, number>>;
}

export interface LevelConfigurationValidationResult {
  valid: boolean;
  reason?: string;
  metrics: LevelValidationMetrics;
}

const VALID_COLOR_IDS = new Set<string>(Object.keys(PUZZLE_PALETTE));

export function getContainerMaxAdjacentSameColor(
  container: readonly PuzzleColorId[],
): number {
  if (container.length === 0) return 0;
  let maxRun = 1;
  let currentRun = 1;
  for (let i = 1; i < container.length; i += 1) {
    if (container[i] === container[i - 1]) {
      currentRun += 1;
      if (currentRun > maxRun) {
        maxRun = currentRun;
      }
    } else {
      currentRun = 1;
    }
  }
  return maxRun;
}

export function countMaxAdjacentSameColor(
  containers: readonly (readonly PuzzleColorId[])[],
): number {
  let maxRun = 0;
  for (const container of containers) {
    const run = getContainerMaxAdjacentSameColor(container);
    if (run > maxRun) {
      maxRun = run;
    }
  }
  return maxRun;
}

export function countBoardColorTransitions(
  containers: readonly (readonly PuzzleColorId[])[],
): number {
  let transitions = 0;
  for (const container of containers) {
    if (container.length === 0) continue;
    transitions += 1;
    for (let i = 1; i < container.length; i += 1) {
      if (container[i] !== container[i - 1]) {
        transitions += 1;
      }
    }
  }
  return transitions;
}

export function countLegalOpeningMoves(
  mode: GameMode,
  containers: readonly (readonly PuzzleColorId[])[],
  capacity: number,
): number {
  let legal = 0;
  for (let from = 0; from < containers.length; from += 1) {
    for (let to = 0; to < containers.length; to += 1) {
      if (from === to) continue;
      if (mode === 'water') {
        if (canPour(containers, from, to, capacity).valid) legal += 1;
      } else if (canMoveBall(containers, from, to, capacity).valid) {
        legal += 1;
      }
    }
  }
  return legal;
}

export function validateGeneratedLevelConfiguration(
  containers: readonly (readonly PuzzleColorId[])[],
  rules: LevelValidationRules,
): LevelConfigurationValidationResult {
  const {
    mode,
    capacity,
    expectedColorCount,
    expectedEmptyCount,
    expectedContainerCount,
    minColorTransitions,
    maxAdjacentSameColor,
  } = rules;

  const colorCounts: Partial<Record<PuzzleColorId, number>> = {};
  let emptyContainerCount = 0;
  let filledContainerCount = 0;
  let totalUnits = 0;

  if (!Number.isInteger(capacity) || capacity <= 0) {
    return {
      valid: false,
      reason: 'Container capacity must be a positive integer.',
      metrics: {
        containerCount: containers.length,
        emptyContainerCount: 0,
        filledContainerCount: 0,
        distinctColorCount: 0,
        totalUnits: 0,
        colorTransitions: 0,
        maxAdjacentSameColorObserved: 0,
        legalOpeningMoves: 0,
        colorCounts,
      },
    };
  }

  for (let i = 0; i < containers.length; i += 1) {
    const container = containers[i];
    if (!Array.isArray(container)) {
      return {
        valid: false,
        reason: `Container ${i + 1} is malformed.`,
        metrics: {
          containerCount: containers.length,
          emptyContainerCount,
          filledContainerCount,
          distinctColorCount: Object.keys(colorCounts).length,
          totalUnits,
          colorTransitions: 0,
          maxAdjacentSameColorObserved: 0,
          legalOpeningMoves: 0,
          colorCounts,
        },
      };
    }

    if (container.length > capacity) {
      return {
        valid: false,
        reason: `Container ${i + 1} exceeds capacity ${capacity} (${container.length}).`,
        metrics: {
          containerCount: containers.length,
          emptyContainerCount,
          filledContainerCount,
          distinctColorCount: Object.keys(colorCounts).length,
          totalUnits,
          colorTransitions: 0,
          maxAdjacentSameColorObserved: 0,
          legalOpeningMoves: 0,
          colorCounts,
        },
      };
    }

    if (container.length === 0) {
      emptyContainerCount += 1;
      continue;
    }

    if (container.length !== capacity) {
      return {
        valid: false,
        reason: `Filled container ${i + 1} has ${container.length} units instead of ${capacity}.`,
        metrics: {
          containerCount: containers.length,
          emptyContainerCount,
          filledContainerCount,
          distinctColorCount: Object.keys(colorCounts).length,
          totalUnits,
          colorTransitions: 0,
          maxAdjacentSameColorObserved: 0,
          legalOpeningMoves: 0,
          colorCounts,
        },
      };
    }

    filledContainerCount += 1;
    for (const rawUnit of container as readonly unknown[]) {
      if (typeof rawUnit !== 'string' || !VALID_COLOR_IDS.has(rawUnit)) {
        return {
          valid: false,
          reason: `Unknown PuzzleColorId "${String(rawUnit)}" in container ${i + 1}.`,
          metrics: {
            containerCount: containers.length,
            emptyContainerCount,
            filledContainerCount,
            distinctColorCount: Object.keys(colorCounts).length,
            totalUnits,
            colorTransitions: 0,
            maxAdjacentSameColorObserved: 0,
            legalOpeningMoves: 0,
            colorCounts,
          },
        };
      }
      const unit = rawUnit as PuzzleColorId;
      colorCounts[unit] = (colorCounts[unit] ?? 0) + 1;
      totalUnits += 1;
    }
  }

  const distinctColorCount = Object.keys(colorCounts).length;
  const colorTransitions = countBoardColorTransitions(containers);
  const maxAdjacentSameColorObserved = countMaxAdjacentSameColor(containers);
  const legalOpeningMoves = countLegalOpeningMoves(mode, containers, capacity);

  const metrics: LevelValidationMetrics = {
    containerCount: containers.length,
    emptyContainerCount,
    filledContainerCount,
    distinctColorCount,
    totalUnits,
    colorTransitions,
    maxAdjacentSameColorObserved,
    legalOpeningMoves,
    colorCounts,
  };

  if (
    expectedContainerCount !== undefined &&
    containers.length !== expectedContainerCount
  ) {
    return {
      valid: false,
      reason: `Expected ${expectedContainerCount} containers, got ${containers.length}.`,
      metrics,
    };
  }

  if (expectedEmptyCount !== undefined && emptyContainerCount !== expectedEmptyCount) {
    return {
      valid: false,
      reason: `Expected ${expectedEmptyCount} empty containers, got ${emptyContainerCount}.`,
      metrics,
    };
  }

  if (filledContainerCount === 0) {
    return {
      valid: false,
      reason: 'Board has no filled containers.',
      metrics,
    };
  }

  if (expectedColorCount !== undefined && distinctColorCount !== expectedColorCount) {
    return {
      valid: false,
      reason: `Expected ${expectedColorCount} distinct colours, got ${distinctColorCount}.`,
      metrics,
    };
  }

  for (const [color, count] of Object.entries(colorCounts)) {
    if (count !== capacity) {
      return {
        valid: false,
        reason: `Colour "${color}" appears ${count} times instead of ${capacity}.`,
        metrics,
      };
    }
  }

  const alreadySolved =
    mode === 'water'
      ? isLevelVictory(containers, capacity)
      : isBallLevelVictory(containers, capacity);

  if (alreadySolved) {
    return {
      valid: false,
      reason: 'Generated configuration must not start already solved.',
      metrics,
    };
  }

  if (legalOpeningMoves === 0) {
    return {
      valid: false,
      reason: 'Generated configuration has no legal opening moves.',
      metrics,
    };
  }

  if (
    maxAdjacentSameColor !== undefined &&
    maxAdjacentSameColorObserved > maxAdjacentSameColor
  ) {
    return {
      valid: false,
      reason: `Adjacent identical colour run (${maxAdjacentSameColorObserved}) exceeds maxAdjacentSameColor (${maxAdjacentSameColor}).`,
      metrics,
    };
  }

  if (minColorTransitions !== undefined && colorTransitions < minColorTransitions) {
    return {
      valid: false,
      reason: `Mixing complexity too low (${colorTransitions} < ${minColorTransitions}).`,
      metrics,
    };
  }

  return { valid: true, metrics };
}
