import type { AppScreen } from '../types/game';

export type BackResolution =
  | { action: 'dismiss_modal' }
  | { action: 'open_pause' }
  | { action: 'navigate'; target: AppScreen }
  | { action: 'allow_exit' };

export interface BackResolutionInput {
  screen: AppScreen;
  returnScreen: AppScreen;
  isPaused: boolean;
  hasOpenModal: boolean;
}

const GAMEPLAY_SCREENS: ReadonlySet<AppScreen> = new Set<AppScreen>([
  'water_sort',
  'ball_sort',
  'daily_challenge',
]);

export function isGameplayScreen(screen: AppScreen): boolean {
  return GAMEPLAY_SCREENS.has(screen);
}

/**
 * Pure Android/Browser Back-button resolution policy:
 * 1. Close the topmost open dialog/overlay if one is visible.
 * 2. Pause an active unpaused puzzle instead of abandoning progress.
 * 3. Return from Settings to the originating gameplay screen (or Main Menu).
 * 4. Return from any other secondary screen (or paused gameplay) to Main Menu.
 * 5. Allow native browser/PWA exit only when already idle on Main Menu with no open modal.
 */
export function resolvePlatformBackAction(
  input: BackResolutionInput,
): BackResolution {
  if (input.hasOpenModal) {
    return { action: 'dismiss_modal' };
  }

  if (isGameplayScreen(input.screen) && !input.isPaused) {
    return { action: 'open_pause' };
  }

  if (input.screen === 'settings') {
    const target = isGameplayScreen(input.returnScreen)
      ? input.returnScreen
      : 'main_menu';
    return { action: 'navigate', target };
  }

  if (input.screen !== 'main_menu') {
    return { action: 'navigate', target: 'main_menu' };
  }

  return { action: 'allow_exit' };
}

/**
 * Returns true while an in-app Back guard entry should be armed in browser history
 * so hardware/gesture Back on Android PWA or mobile browsers performs an in-app action
 * instead of immediately closing the application.
 */
export function shouldArmBackGuard(input: {
  screen: AppScreen;
  isPaused: boolean;
  hasOpenModal: boolean;
}): boolean {
  return input.screen !== 'main_menu' || input.isPaused || input.hasOpenModal;
}

export type BackGuardPhase = 'idle' | 'armed' | 'disarming';

export type BackGuardSyncCommand =
  | { type: 'none' }
  | { type: 'adopt_armed' }
  | { type: 'push_guard' }
  | { type: 'disarm_via_history_back' }
  | { type: 'mark_idle' };

export function isBackGuardHistoryState(state: unknown): boolean {
  return (
    typeof state === 'object' &&
    state !== null &&
    (state as Record<string, unknown>).csgBackGuard === true
  );
}

/**
 * Pure state-machine transition deciding whether browser history should push,
 * adopt, or clean up the in-app Back guard entry so duplicate or stale
 * history entries never accumulate across UI and hardware Back flows.
 */
export function resolveBackGuardSync(params: {
  phase: BackGuardPhase;
  shouldArm: boolean;
  currentStateIsGuard: boolean;
}): BackGuardSyncCommand {
  const { phase, shouldArm, currentStateIsGuard } = params;

  if (phase === 'disarming') {
    return { type: 'none' };
  }

  if (shouldArm) {
    if (phase === 'armed') {
      return { type: 'none' };
    }
    return currentStateIsGuard
      ? { type: 'adopt_armed' }
      : { type: 'push_guard' };
  }

  if (phase === 'armed') {
    return currentStateIsGuard
      ? { type: 'disarm_via_history_back' }
      : { type: 'mark_idle' };
  }

  return { type: 'none' };
}

export function consumePopStateTransition(phase: BackGuardPhase): {
  kind: 'suppressed_disarm' | 'handle_back';
  nextPhase: BackGuardPhase;
} {
  if (phase === 'disarming') {
    return { kind: 'suppressed_disarm', nextPhase: 'idle' };
  }
  return { kind: 'handle_back', nextPhase: 'idle' };
}

