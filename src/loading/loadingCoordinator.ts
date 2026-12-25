import type { AppScreen } from '../types/game';

export type LoadingAccent = 'indigo' | 'cyan' | 'violet' | 'amber' | 'emerald';

/**
 * Formats loading failures cleanly for players without exposing raw module URLs
 * or internal file paths.
 */
export function formatLoadingErrorMessage(rawMessage: string, fallbackTitle: string): string {
  const trimmed = rawMessage.trim();
  if (!trimmed) {
    return `${fallbackTitle} could not finish loading. Please check your connection and try again.`;
  }
  if (/dynamically imported module|failed to fetch|networkerror|chunkloaderror/i.test(trimmed)) {
    return 'A network or cache interruption stopped this screen from loading. Check your connection and tap Retry.';
  }
  return trimmed;
}

export interface ScreenLoadingMeta {
  title: string;
  message: string;
  announcement: string;
  accent: LoadingAccent;
  isMajorSection: boolean;
}

export const SCREEN_LOADING_META: Record<AppScreen, ScreenLoadingMeta> = {
  main_menu: {
    title: 'Color Sorting Game',
    message: 'Preparing your puzzle experience…',
    announcement: 'Preparing Color Sorting Game main menu.',
    accent: 'indigo',
    isMajorSection: false,
  },
  mode_select: {
    title: 'Choose Mode',
    message: 'Preparing Water Sort & Ball Sort…',
    announcement: 'Loading game mode selection.',
    accent: 'indigo',
    isMajorSection: false,
  },
  water_sort: {
    title: 'Water Sort',
    message: 'Preparing your bottles & liquids…',
    announcement: 'Loading Water Sort gameplay.',
    accent: 'cyan',
    isMajorSection: true,
  },
  ball_sort: {
    title: 'Ball Sort',
    message: 'Preparing your tubes & spheres…',
    announcement: 'Loading Ball Sort gameplay.',
    accent: 'violet',
    isMajorSection: true,
  },
  level_select: {
    title: 'Level Selection',
    message: 'Preparing your 1,000 levels…',
    announcement: 'Loading level selection catalog.',
    accent: 'indigo',
    isMajorSection: true,
  },
  daily_challenge: {
    title: 'Daily Challenge',
    message: 'Preparing today’s challenge…',
    announcement: 'Loading Daily Challenge.',
    accent: 'amber',
    isMajorSection: true,
  },
  weekly_challenge: {
    title: 'Weekly Challenges',
    message: 'Loading this week’s objectives…',
    announcement: 'Loading Weekly Challenges.',
    accent: 'indigo',
    isMajorSection: true,
  },
  endless_mode: {
    title: 'Endless Mode',
    message: 'Preparing your endless puzzle run…',
    announcement: 'Loading Endless Mode.',
    accent: 'emerald',
    isMajorSection: true,
  },
  level_mastery: {
    title: 'Level Mastery',
    message: 'Loading Bronze, Silver & Gold objectives…',
    announcement: 'Loading Level Mastery Dashboard.',
    accent: 'amber',
    isMajorSection: true,
  },
  rewards: {
    title: 'Rewards & Shop',
    message: 'Opening your rewards & boosters…',
    announcement: 'Loading Rewards and Shop.',
    accent: 'amber',
    isMajorSection: false,
  },
  achievements: {
    title: 'Achievements',
    message: 'Checking your milestones…',
    announcement: 'Loading Achievements.',
    accent: 'emerald',
    isMajorSection: false,
  },
  profile: {
    title: 'Player Profile',
    message: 'Loading your profile & stats…',
    announcement: 'Loading Player Profile.',
    accent: 'indigo',
    isMajorSection: false,
  },
  settings: {
    title: 'Settings',
    message: 'Opening preferences & save tools…',
    announcement: 'Loading Settings.',
    accent: 'indigo',
    isMajorSection: false,
  },
};

export interface StartupPhaseInput {
  saveRestored: boolean;
  initialScreen: AppScreen;
  screenReady: boolean;
  errorMessage?: string | null;
}

export interface StartupPhaseState {
  phase: 'restoring' | 'preparing' | 'ready' | 'error';
  message: string;
  shouldShowLoader: boolean;
}

/**
 * Computes an honest startup phase message strictly from real lifecycle flags.
 * Never fabricates percentage progress or delays ready screens.
 */
export function resolveStartupPhase(input: StartupPhaseInput): StartupPhaseState {
  if (input.errorMessage && input.errorMessage.trim().length > 0) {
    return {
      phase: 'error',
      message: input.errorMessage.trim(),
      shouldShowLoader: true,
    };
  }
  if (!input.saveRestored) {
    return {
      phase: 'restoring',
      message: 'Restoring your progress…',
      shouldShowLoader: true,
    };
  }
  if (!input.screenReady) {
    return {
      phase: 'preparing',
      message:
        input.initialScreen === 'main_menu'
          ? 'Preparing your puzzle experience…'
          : SCREEN_LOADING_META[input.initialScreen].message,
      shouldShowLoader: true,
    };
  }
  return {
    phase: 'ready',
    message: 'Almost ready…',
    shouldShowLoader: false,
  };
}

export function shouldAnimateLoadingArtwork(
  settingReducedMotion: boolean,
  systemPrefersReducedMotion: boolean,
): boolean {
  return !settingReducedMotion && !systemPrefersReducedMotion;
}

export function shouldUseFullStartupFallback(
  screen: AppScreen,
  isInitialColdLoad: boolean,
  isAlreadyReady: boolean,
): boolean {
  if (isAlreadyReady) return false;
  return isInitialColdLoad && screen !== 'main_menu';
}

export interface SectionLoaderResult<T> {
  status: 'ready' | 'cancelled' | 'error';
  value?: T;
  error?: string;
}

export interface SectionLoaderRegistry<T> {
  load: (screen: AppScreen, factory: () => Promise<T>) => Promise<SectionLoaderResult<T>>;
  isReady: (screen: AppScreen) => boolean;
  getCached: (screen: AppScreen) => T | undefined;
  getError: (screen: AppScreen) => string | null;
  getInFlightCount: () => number;
  reset: (screen: AppScreen) => void;
  dispose: () => void;
}

/**
 * Pure async coordinator that deduplicates concurrent section loads, skips
 * loading when already cached, cancels stale resolutions, permits safe retries
 * after errors, and cleans up safely on unmount/dispose.
 */
export function createSectionLoaderRegistry<T>(): SectionLoaderRegistry<T> {
  const readyCache = new Map<AppScreen, T>();
  const inFlight = new Map<AppScreen, { promise: Promise<T>; token: number }>();
  const lastErrors = new Map<AppScreen, string>();
  const requestTokens = new Map<AppScreen, number>();
  let disposed = false;

  const bumpToken = (screen: AppScreen): number => {
    const next = (requestTokens.get(screen) ?? 0) + 1;
    requestTokens.set(screen, next);
    return next;
  };

  return {
    async load(screen: AppScreen, factory: () => Promise<T>): Promise<SectionLoaderResult<T>> {
      if (disposed) {
        return { status: 'cancelled' };
      }
      if (readyCache.has(screen)) {
        return { status: 'ready', value: readyCache.get(screen) };
      }

      let entry = inFlight.get(screen);
      let token: number;
      if (entry) {
        token = entry.token;
      } else {
        token = bumpToken(screen);
        lastErrors.delete(screen);
        let promise: Promise<T>;
        try {
          promise = Promise.resolve(factory());
        } catch (syncErr) {
          promise = Promise.reject(syncErr);
        }
        entry = { promise, token };
        inFlight.set(screen, entry);
      }

      try {
        const value = await entry.promise;
        if (inFlight.get(screen)?.promise === entry.promise) {
          inFlight.delete(screen);
        }
        if (disposed || requestTokens.get(screen) !== token) {
          return { status: 'cancelled' };
        }
        readyCache.set(screen, value);
        lastErrors.delete(screen);
        return { status: 'ready', value };
      } catch (err) {
        if (inFlight.get(screen)?.promise === entry.promise) {
          inFlight.delete(screen);
        }
        if (disposed || requestTokens.get(screen) !== token) {
          return { status: 'cancelled' };
        }
        const message =
          err instanceof Error && err.message.trim().length > 0
            ? err.message.trim()
            : `Could not load ${SCREEN_LOADING_META[screen].title}.`;
        lastErrors.set(screen, message);
        return { status: 'error', error: message };
      }
    },

    isReady(screen: AppScreen): boolean {
      return readyCache.has(screen);
    },

    getCached(screen: AppScreen): T | undefined {
      return readyCache.get(screen);
    },

    getError(screen: AppScreen): string | null {
      return lastErrors.get(screen) ?? null;
    },

    getInFlightCount(): number {
      return inFlight.size;
    },

    reset(screen: AppScreen): void {
      bumpToken(screen);
      readyCache.delete(screen);
      inFlight.delete(screen);
      lastErrors.delete(screen);
    },

    dispose(): void {
      disposed = true;
      inFlight.clear();
      requestTokens.clear();
    },
  };
}
