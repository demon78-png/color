import { canMoveBall } from '../ball-sort/ballSortEngine';
import { canPour } from '../water-sort/waterSortEngine';
import { PUZZLE_PALETTE, type GameMode, type PuzzleColorId } from '../../types/game';
import type { GameActionType } from '../../components/game/GameActionDock';

/**
 * Returns every destination bottle index that is legally pourable from `selectedIndex`.
 * Delegates strictly to the Water Sort engine's `canPour` rule validator so puzzle rules
 * are never duplicated or altered.
 */
export function getValidWaterDestinationIndices(
  bottles: readonly (readonly PuzzleColorId[])[],
  selectedIndex: number | null,
  capacity: number,
): number[] {
  if (
    selectedIndex === null ||
    !Number.isInteger(selectedIndex) ||
    selectedIndex < 0 ||
    selectedIndex >= bottles.length
  ) {
    return [];
  }

  const targets: number[] = [];
  for (let i = 0; i < bottles.length; i += 1) {
    if (i === selectedIndex) continue;
    if (canPour(bottles, selectedIndex, i, capacity).valid) {
      targets.push(i);
    }
  }
  return targets;
}

/**
 * Returns every destination tube index that can legally accept the top ball from `selectedIndex`.
 * Delegates strictly to the Ball Sort engine's `canMoveBall` rule validator so puzzle rules
 * are never duplicated or altered.
 */
export function getValidBallDestinationIndices(
  tubes: readonly (readonly PuzzleColorId[])[],
  selectedIndex: number | null,
  capacity: number,
): number[] {
  if (
    selectedIndex === null ||
    !Number.isInteger(selectedIndex) ||
    selectedIndex < 0 ||
    selectedIndex >= tubes.length
  ) {
    return [];
  }

  const targets: number[] = [];
  for (let i = 0; i < tubes.length; i += 1) {
    if (i === selectedIndex) continue;
    if (canMoveBall(tubes, selectedIndex, i, capacity).valid) {
      targets.push(i);
    }
  }
  return targets;
}

/**
 * Produces clear, screen-reader-friendly status text whenever a container is selected
 * or selection switches to another container.
 */
export function formatSelectionFeedback(options: {
  mode: GameMode;
  containerIndex: number;
  topColor: PuzzleColorId | null;
  validTargetCount: number;
  switched: boolean;
}): string {
  const { mode, containerIndex, topColor, validTargetCount, switched } = options;
  const containerLabel = mode === 'water' ? 'Bottle' : 'Tube';
  const actionVerb = mode === 'water' ? 'pour' : 'drop';
  const colorName = topColor ? PUZZLE_PALETTE[topColor].label : 'Unknown';
  const prefix = switched
    ? `Switched to ${containerLabel} ${containerIndex + 1} (${colorName})`
    : `${containerLabel} ${containerIndex + 1} selected (${colorName})`;

  if (validTargetCount === 0) {
    return `${prefix} · No valid ${actionVerb} targets right now — pick another ${containerLabel.toLowerCase()} or tap again to deselect.`;
  }

  const targetWord = validTargetCount === 1 ? 'target' : 'targets';
  return `${prefix} · ${validTargetCount} valid ${actionVerb} ${targetWord} highlighted.`;
}

export interface ActionAvailabilityResult {
  disabledActions: Record<GameActionType, boolean>;
  disabledReasons: Partial<Record<GameActionType, string>>;
}

/**
 * Computes consistent disabled flags and human-readable unavailability explanations
 * for the shared gameplay action dock across Water Sort and Ball Sort.
 */
export function getActionAvailabilityInfo(options: {
  mode: GameMode;
  isPlayableBoard: boolean;
  isCompleted: boolean;
  historyLength: number;
  moves: number;
  extraContainersAdded: number;
  maxExtraContainers: number;
  canAddExtra: boolean;
  hasValidMoves?: boolean;
}): ActionAvailabilityResult {
  const {
    mode,
    isPlayableBoard,
    isCompleted,
    historyLength,
    moves,
    extraContainersAdded,
    maxExtraContainers,
    canAddExtra,
    hasValidMoves = true,
  } = options;

  const containerWord = mode === 'water' ? 'bottle' : 'tube';
  const disabledActions: Record<GameActionType, boolean> = {
    undo: false,
    restart: false,
    hint: false,
    extra_container: false,
  };
  const disabledReasons: Partial<Record<GameActionType, string>> = {};

  if (!isPlayableBoard) {
    const reason = 'Board unavailable';
    return {
      disabledActions: {
        undo: true,
        restart: true,
        hint: true,
        extra_container: true,
      },
      disabledReasons: {
        undo: reason,
        restart: reason,
        hint: reason,
        extra_container: reason,
      },
    };
  }

  if (isCompleted) {
    disabledActions.undo = true;
    disabledReasons.undo = 'Level complete';
    disabledActions.hint = true;
    disabledReasons.hint = 'Level complete';
    disabledActions.extra_container = true;
    disabledReasons.extra_container = 'Level complete';
  } else {
    if (historyLength === 0) {
      disabledActions.undo = true;
      disabledReasons.undo = 'No moves yet';
    }
    if (!hasValidMoves) {
      disabledActions.hint = true;
      disabledReasons.hint = 'No valid moves left';
    }
    if (!canAddExtra) {
      disabledActions.extra_container = true;
      disabledReasons.extra_container =
        extraContainersAdded >= maxExtraContainers
          ? `Max ${maxExtraContainers} extra ${containerWord}s used`
          : `Extra ${containerWord} unavailable`;
    }
  }

  if (moves === 0 && extraContainersAdded === 0 && !isCompleted) {
    disabledActions.restart = true;
    disabledReasons.restart = 'Already at start';
  }

  return { disabledActions, disabledReasons };
}

/**
 * Checks whether a timeout callback's captured token still matches the latest
 * animation token so rapid consecutive interactions never prematurely clear a newer animation.
 */
export function shouldClearAnimationToken(
  activeToken: number,
  callbackToken: number,
): boolean {
  return activeToken === callbackToken;
}

/**
 * Pure helper describing whether an extra container button tooltip should remind
 * the player of remaining allowance.
 */
export function formatExtraContainerAllowance(
  mode: GameMode,
  added: number,
  max: number,
): string {
  const remaining = Math.max(0, max - added);
  const label = mode === 'water' ? 'bottle' : 'tube';
  if (remaining === 0) {
    return `Limit reached (${added}/${max} extra ${label}s used)`;
  }
  return `${remaining} of ${max} extra ${label}${remaining === 1 ? '' : 's'} remaining`;
}
