import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, RefreshCw, X } from 'lucide-react';
import { soundService } from './audio/soundService';
import { SectionErrorBoundary } from './components/loading/SectionErrorBoundary';
import { SectionLoadingView } from './components/loading/SectionLoadingView';
import { StartupLoadingScreen } from './components/loading/StartupLoadingScreen';
import { WelcomeOnboardingModal } from './components/onboarding/WelcomeOnboardingModal';
import { OfflineIndicator } from './components/shared/OfflineIndicator';
import {
  dismissTopmostModal,
  getOpenModalCount,
  hasOpenModal,
  subscribeModalStack,
} from './components/shared/modalFocus';
import { shouldIgnoreKeyboardShortcut } from './game/shared/gameplayPolish';
import { useEffectiveReducedMotion } from './hooks/useEffectiveReducedMotion';
import { useGameSave } from './hooks/useGameSave';
import {
  getLazyScreenComponent,
  isScreenModuleReady,
  resetLazyScreenComponent,
} from './loading/lazyScreens';
import {
  resolveStartupPhase,
  SCREEN_LOADING_META,
  shouldUseFullStartupFallback,
} from './loading/loadingCoordinator';
import {
  consumePopStateTransition,
  isBackGuardHistoryState,
  resolveBackGuardSync,
  resolvePlatformBackAction,
  shouldArmBackGuard,
  type BackGuardPhase,
} from './navigation/backNavigation';
import { shouldShowWelcomeOnboarding } from './onboarding/onboardingConfig';
import {
  getCosmeticLookups,
  resolveCustomizationWithUnlocks,
} from './profile/profileCustomization';
import { applyDocumentTheme } from './profile/themeService';
import { isLevelPlayable } from './progression/levelCatalog';
import { MainMenuScreen } from './screens/MainMenuScreen';
import { clearActiveRun } from './storage/activeRunStorage';
import { attemptPwaUpdateWithFlush } from './storage/saveFlushCoordinator';
import type { AppScreen, GameMode } from './types/game';
import {
  isCurrentlyFullscreen,
  isFullscreenSupported,
  toggleDocumentFullscreen,
} from './utils/fullscreen';

const SESSION_SCREEN_KEY = 'color_sorting_session_screen_v1';

function resolveInitialScreen(): AppScreen {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      return 'water_sort';
    }
    try {
      const savedScreen = window.sessionStorage.getItem(SESSION_SCREEN_KEY);
      if (
        savedScreen === 'water_sort' ||
        savedScreen === 'ball_sort' ||
        savedScreen === 'daily_challenge'
      ) {
        return savedScreen;
      }
    } catch {
      // Ignore sessionStorage restrictions
    }
  }
  return 'main_menu';
}

export default function App() {
  const {
    profile,
    saveHealth,
    saveRevision,
    lastSavedAtIso,
    hasValidBackup,
    conflictInfo,
    statusMessage,
    updateSettings,
    updateDisplayName,
    updateCustomization,
    dismissWelcomeOnboarding,
    completeModeTutorial,
    resetOnboarding,
    chooseMode,
    chooseLevel,
    toggleFavoriteLevel,
    completeWaterLevel,
    completeBallLevel,
    completeDailyChallenge,
    claimDailyReward,
    claimStarChest,
    claimWeeklyObjective,
    claimWeeklyAllClear,
    claimLevelMasteryTiers,
    claimAllLevelMasteryRewards,
    startEndlessRun,
    completeEndlessStage,
    restartEndlessRun,
    buyBooster,
    useBooster,
    buyAndUseBooster,
    recordPlayTime,
    resetLocalProgress,
    exportSaveData,
    previewImportSave,
    applyImportedSave,
    resolveConflictUseExternal,
    resolveConflictKeepCurrent,
    flushPendingSave,
    dismissStatusMessage,
  } = useGameSave();

  const [screen, setScreen] = useState<AppScreen>(resolveInitialScreen);
  const [returnScreen, setReturnScreen] = useState<AppScreen>('main_menu');
  const [levelSelectInitialMode, setLevelSelectInitialMode] = useState<GameMode>(
    profile.activeMode,
  );
  const [profileInitialTarget, setProfileInitialTarget] = useState<{
    tab: 'overview' | 'records' | 'achievements' | 'customize';
    customizeCategory?: 'avatar' | 'frame' | 'background' | 'theme' | 'title' | 'badge';
  }>({ tab: 'overview' });
  const [isPaused, setIsPaused] = useState(false);
  const [replayWelcomeOpen, setReplayWelcomeOpen] = useState(false);
  const [tutorialRequests, setTutorialRequests] = useState<{
    water: number;
    ball: number;
  }>({ water: 0, ball: 0 });
  const [openModalCount, setOpenModalCount] = useState(() => getOpenModalCount());
  const [popHandledRevision, setPopHandledRevision] = useState(0);
  const [sectionRetryKey, setSectionRetryKey] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(() => isCurrentlyFullscreen());
  const fullscreenSupported = isFullscreenSupported();
  const effectiveReducedMotion = useEffectiveReducedMotion(profile.settings.reducedMotion);
  const [pwaUpdateAvailable, setPwaUpdateAvailable] = useState(false);
  const [pwaUpdateBusy, setPwaUpdateBusy] = useState(false);
  const [pwaUpdateBlocked, setPwaUpdateBlocked] = useState<{
    reason: 'conflict' | 'failed';
    message: string;
  } | null>(null);
  const isInitialColdLoadRef = useRef<boolean>(true);
  const autostartRequestedRef = useRef<boolean>(
    typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('autostart') === '1',
  );
  const didMountFocusRef = useRef(false);
  const backGuardPhaseRef = useRef<BackGuardPhase>('idle');
  const screenRef = useRef<AppScreen>(screen);
  const returnScreenRef = useRef<AppScreen>(returnScreen);
  const isPausedRef = useRef<boolean>(isPaused);

  screenRef.current = screen;
  returnScreenRef.current = returnScreen;
  isPausedRef.current = isPaused;

  const toggleMasterMute = useCallback(() => {
    updateSettings({ masterMuted: !profile.settings.masterMuted });
  }, [profile.settings.masterMuted, updateSettings]);

  const handleToggleFullscreen = useCallback(() => {
    void toggleDocumentFullscreen().then((next) => {
      setIsFullscreen(next);
    });
  }, []);

  // Listen for Service Worker update availability notifications
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onUpdateAvailable = () => {
      setPwaUpdateAvailable(true);
    };
    window.addEventListener('csg:pwa-update-available', onUpdateAvailable);
    return () => window.removeEventListener('csg:pwa-update-available', onUpdateAvailable);
  }, []);

  // Clear blocked warning once underlying conflict or storage warning resolves
  useEffect(() => {
    if (!pwaUpdateBlocked) return;
    if (pwaUpdateBlocked.reason === 'conflict' && !conflictInfo && saveHealth === 'saved') {
      setPwaUpdateBlocked(null);
    } else if (pwaUpdateBlocked.reason === 'failed' && saveHealth === 'saved') {
      setPwaUpdateBlocked(null);
    }
  }, [conflictInfo, pwaUpdateBlocked, saveHealth]);

  // Expose live state for automated browser checks and accessibility inspection
  useEffect(() => {
    if (screen === 'water_sort' || screen === 'ball_sort' || screen === 'daily_challenge') {
      document.body.dataset.state = isPaused ? 'paused' : 'playing';
    } else if (screen === 'main_menu') {
      document.body.dataset.state = 'title';
    } else {
      document.body.dataset.state = screen;
    }
    if (isInitialColdLoadRef.current && (screen === 'main_menu' || isScreenModuleReady(screen))) {
      isInitialColdLoadRef.current = false;
    }
  }, [screen, isPaused]);

  // Pause background music cleanly while pause overlay is active
  useEffect(() => {
    soundService.configure({}, { isPaused });
  }, [isPaused]);

  // Unlock Web Audio cleanly on the first user gesture & support [M] mute shortcut
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const unlockOnce = () => {
      soundService.unlockFromGesture();
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };

    window.addEventListener('pointerdown', unlockOnce, { passive: true });
    window.addEventListener('keydown', unlockOnce);

    return () => {
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };
  }, []);

  useEffect(() => {
    return subscribeModalStack(() => {
      setOpenModalCount(getOpenModalCount());
    });
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onFullscreenChange = () => {
      setIsFullscreen(isCurrentlyFullscreen());
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const shouldArm = shouldArmBackGuard({
      screen,
      isPaused,
      hasOpenModal: openModalCount > 0,
    });
    const command = resolveBackGuardSync({
      phase: backGuardPhaseRef.current,
      shouldArm,
      currentStateIsGuard: isBackGuardHistoryState(window.history.state),
    });

    if (command.type === 'adopt_armed') {
      backGuardPhaseRef.current = 'armed';
      return;
    }

    if (command.type === 'mark_idle') {
      backGuardPhaseRef.current = 'idle';
      return;
    }

    if (command.type === 'push_guard') {
      try {
        window.history.pushState({ csgBackGuard: true }, '', window.location.href);
        backGuardPhaseRef.current = 'armed';
      } catch {
        // Ignore restricted history contexts
      }
      return;
    }

    if (command.type === 'disarm_via_history_back') {
      try {
        backGuardPhaseRef.current = 'disarming';
        window.history.back();
      } catch {
        backGuardPhaseRef.current = 'idle';
      }
    }
  }, [isPaused, openModalCount, popHandledRevision, screen]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPopState = () => {
      const transition = consumePopStateTransition(backGuardPhaseRef.current);
      backGuardPhaseRef.current = transition.nextPhase;
      setPopHandledRevision((rev) => rev + 1);

      if (transition.kind === 'suppressed_disarm') {
        return;
      }

      const resolution = resolvePlatformBackAction({
        screen: screenRef.current,
        returnScreen: returnScreenRef.current,
        isPaused: isPausedRef.current,
        hasOpenModal: hasOpenModal(),
      });

      if (resolution.action === 'dismiss_modal') {
        dismissTopmostModal();
        return;
      }

      if (resolution.action === 'open_pause') {
        window.dispatchEvent(new CustomEvent('csg:request-pause'));
        return;
      }

      if (resolution.action === 'navigate') {
        setIsPaused(false);
        setScreen(resolution.target);
      }
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onGlobalKeyDown = (event: KeyboardEvent) => {
      if (shouldIgnoreKeyboardShortcut(event, document.activeElement)) {
        return;
      }
      const lower = event.key.toLowerCase();
      if (lower === 'm') {
        toggleMasterMute();
      } else if (lower === 'f' && fullscreenSupported) {
        event.preventDefault();
        handleToggleFullscreen();
      }
    };
    window.addEventListener('keydown', onGlobalKeyDown);
    return () => window.removeEventListener('keydown', onGlobalKeyDown);
  }, [fullscreenSupported, handleToggleFullscreen, toggleMasterMute]);

  const activeTheme = getCosmeticLookups(
    resolveCustomizationWithUnlocks(profile, profile.customization),
  ).theme;

  useEffect(() => {
    applyDocumentTheme(activeTheme.id, activeTheme.themeColorHex);
  }, [activeTheme.id, activeTheme.themeColorHex]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });

    if (!didMountFocusRef.current) {
      didMountFocusRef.current = true;
      return;
    }

    let cancelled = false;
    let observer: MutationObserver | null = null;
    let timeoutId: number | null = null;

    const tryFocusHeading = (): boolean => {
      if (cancelled) return true;
      const heading = document.querySelector<HTMLElement>('header h1, main h1');
      if (!heading) return false;
      heading.setAttribute('tabindex', '-1');
      heading.classList.add('outline-none');
      heading.focus({ preventScroll: true });
      return true;
    };

    const rafId = window.requestAnimationFrame(() => {
      if (!tryFocusHeading() && document.body) {
        observer = new MutationObserver(() => {
          if (tryFocusHeading()) {
            observer?.disconnect();
            observer = null;
          }
        });
        observer.observe(document.body, { childList: true, subtree: true });
        timeoutId = window.setTimeout(() => {
          observer?.disconnect();
          observer = null;
        }, 1500);
      }
    });

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      observer?.disconnect();
      if (timeoutId !== null) window.clearTimeout(timeoutId);
    };
  }, [screen]);

  // Persist active puzzle screen across refreshes within the same browser tab
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      if (
        screen === 'water_sort' ||
        screen === 'ball_sort' ||
        screen === 'daily_challenge'
      ) {
        window.sessionStorage.setItem(SESSION_SCREEN_KEY, screen);
      } else if (screen !== 'settings') {
        window.sessionStorage.removeItem(SESSION_SCREEN_KEY);
      }
    } catch {
      // Non-fatal
    }
  }, [screen]);

  const navigateTo = useCallback(
    (next: AppScreen) => {
      if (next === 'profile') {
        setProfileInitialTarget({ tab: 'overview' });
      }
      setIsPaused(false);
      setReturnScreen(screen);
      setScreen(next);
    },
    [screen],
  );

  const handleOpenThemes = useCallback(() => {
    setProfileInitialTarget({ tab: 'customize', customizeCategory: 'theme' });
    setIsPaused(false);
    setReturnScreen(screen);
    setScreen('profile');
  }, [screen]);

  const handleStartMode = useCallback(
    (mode: GameMode) => {
      setTutorialRequests((prev) => (prev[mode] === 0 ? prev : { ...prev, [mode]: 0 }));
      chooseMode(mode);
      setIsPaused(false);
      setReturnScreen(screen);
      setScreen(mode === 'water' ? 'water_sort' : 'ball_sort');
    },
    [chooseMode, screen],
  );

  const handleOpenLevelSelect = useCallback(
    (mode: GameMode) => {
      setLevelSelectInitialMode(mode);
      navigateTo('level_select');
    },
    [navigateTo],
  );

  const handleSelectLevel = useCallback(
    (mode: GameMode, levelNumber: number) => {
      if (!isLevelPlayable(mode, levelNumber)) {
        return;
      }
      setTutorialRequests((prev) => (prev[mode] === 0 ? prev : { ...prev, [mode]: 0 }));
      if (profile.progression[mode].currentLevel !== levelNumber) {
        clearActiveRun(mode);
      }
      chooseLevel(mode, levelNumber);
      setIsPaused(false);
      setScreen(mode === 'water' ? 'water_sort' : 'ball_sort');
    },
    [chooseLevel, profile.progression],
  );

  const handleApplyPwaUpdate = useCallback(async () => {
    if (pwaUpdateBusy) return;
    setPwaUpdateBusy(true);
    setPwaUpdateBlocked(null);
    try {
      const outcome = await attemptPwaUpdateWithFlush({
        flushPendingSave,
        applyUpdate: () => {
          window.dispatchEvent(new CustomEvent('csg:pwa-apply-update'));
        },
      });
      if (!outcome.reloaded && outcome.blockedReason && outcome.bannerMessage) {
        setPwaUpdateBlocked({
          reason: outcome.blockedReason,
          message: outcome.bannerMessage,
        });
      }
    } finally {
      setPwaUpdateBusy(false);
    }
  }, [flushPendingSave, pwaUpdateBusy]);

  const handleBackFromSettings = useCallback(() => {
    setIsPaused(false);
    if (
      returnScreen === 'water_sort' ||
      returnScreen === 'ball_sort' ||
      returnScreen === 'daily_challenge'
    ) {
      setScreen(returnScreen);
    } else {
      setScreen('main_menu');
    }
  }, [returnScreen]);

  const returnToMainMenu = useCallback(() => {
    setIsPaused(false);
    setScreen('main_menu');
  }, []);

  const handleOpenTutorialForMode = useCallback(
    (mode: GameMode) => {
      setTutorialRequests((prev) => ({
        ...prev,
        [mode]: prev[mode] + 1,
      }));
      chooseMode(mode);
      setIsPaused(false);
      setReturnScreen(screen);
      setScreen(mode === 'water' ? 'water_sort' : 'ball_sort');
    },
    [chooseMode, screen],
  );

  const handleStartFromWelcome = useCallback(
    (mode: GameMode, withTutorial: boolean) => {
      if (!replayWelcomeOpen) {
        dismissWelcomeOnboarding({ skipped: false });
      }
      setReplayWelcomeOpen(false);
      if (withTutorial) {
        handleOpenTutorialForMode(mode);
      } else {
        handleStartMode(mode);
      }
    },
    [
      dismissWelcomeOnboarding,
      handleOpenTutorialForMode,
      handleStartMode,
      replayWelcomeOpen,
    ],
  );

  const handleSkipWelcome = useCallback(() => {
    if (!replayWelcomeOpen) {
      dismissWelcomeOnboarding({ skipped: true });
    }
    setReplayWelcomeOpen(false);
  }, [dismissWelcomeOnboarding, replayWelcomeOpen]);

  const handleRetrySectionLoad = useCallback(() => {
    resetLazyScreenComponent(screenRef.current);
    setSectionRetryKey((prev) => prev + 1);
  }, []);

  const showWelcomeModal =
    screen === 'main_menu' &&
    (replayWelcomeOpen ||
      shouldShowWelcomeOnboarding(profile, {
        autostart: autostartRequestedRef.current,
      }));

  const useStartupFallback = shouldUseFullStartupFallback(
    screen,
    isInitialColdLoadRef.current,
    isScreenModuleReady(screen),
  );
  const startupPhase = resolveStartupPhase({
    saveRestored: true,
    initialScreen: screen,
    screenReady: isScreenModuleReady(screen),
  });
  const loadingFallback = useStartupFallback ? (
    <StartupLoadingScreen
      message={startupPhase.message}
      accent={SCREEN_LOADING_META[screen].accent}
      reducedMotion={effectiveReducedMotion}
    />
  ) : (
    <SectionLoadingView screen={screen} reducedMotion={effectiveReducedMotion} />
  );

  const ModeSelectScreen =
    screen === 'mode_select' ? getLazyScreenComponent('mode_select') : null;
  const WaterSortScreen =
    screen === 'water_sort' ? getLazyScreenComponent('water_sort') : null;
  const BallSortScreen =
    screen === 'ball_sort' ? getLazyScreenComponent('ball_sort') : null;
  const LevelSelectScreen =
    screen === 'level_select' ? getLazyScreenComponent('level_select') : null;
  const DailyChallengeScreen =
    screen === 'daily_challenge' ? getLazyScreenComponent('daily_challenge') : null;
  const WeeklyChallengeScreen =
    screen === 'weekly_challenge' ? getLazyScreenComponent('weekly_challenge') : null;
  const EndlessModeScreen =
    screen === 'endless_mode' ? getLazyScreenComponent('endless_mode') : null;
  const LevelMasteryScreen =
    screen === 'level_mastery' ? getLazyScreenComponent('level_mastery') : null;
  const RewardsScreen =
    screen === 'rewards' ? getLazyScreenComponent('rewards') : null;
  const AchievementsScreen =
    screen === 'achievements' ? getLazyScreenComponent('achievements') : null;
  const ProfileScreen =
    screen === 'profile' ? getLazyScreenComponent('profile') : null;
  const SettingsScreen =
    screen === 'settings' ? getLazyScreenComponent('settings') : null;

  return (
    <div className="app-backdrop min-h-[100dvh] w-full text-slate-100 flex flex-col safe-area-shell">
      <OfflineIndicator />

      {pwaUpdateAvailable && (
        <div
          role={pwaUpdateBlocked ? 'alert' : 'status'}
          data-testid="pwa-update-banner"
          className={`w-full border-b px-4 py-2 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 sm:gap-3 text-xs sm:text-sm ${
            pwaUpdateBlocked
              ? 'bg-amber-950/95 border-amber-400/40 text-amber-100'
              : 'bg-sky-950/90 border-sky-400/30 text-sky-100'
          }`}
        >
          <div className="flex items-start sm:items-center gap-2 min-w-0 flex-1">
            {pwaUpdateBlocked && (
              <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5 sm:mt-0" />
            )}
            <span
              data-testid={pwaUpdateBlocked ? 'pwa-update-blocked-notice' : 'pwa-update-ready-notice'}
              className="leading-snug"
            >
              {pwaUpdateBlocked
                ? pwaUpdateBlocked.message
                : 'A newer offline version is ready. Active puzzles are saved automatically before reload.'}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {pwaUpdateBlocked?.reason === 'conflict' && screen !== 'settings' && (
              <button
                type="button"
                data-testid="pwa-resolve-conflict-btn"
                onClick={() => navigateTo('settings')}
                className="min-h-[36px] px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 border border-amber-300/40 text-xs font-semibold text-amber-100 cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
              >
                Resolve in Settings
              </button>
            )}
            <button
              type="button"
              disabled={pwaUpdateBusy}
              data-testid="pwa-update-action-btn"
              onClick={() => {
                void handleApplyPwaUpdate();
              }}
              className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg border text-xs font-semibold text-white cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 disabled:opacity-60 ${
                pwaUpdateBlocked
                  ? 'bg-amber-500/30 hover:bg-amber-500/45 border-amber-300/45'
                  : 'bg-sky-500/25 hover:bg-sky-500/40 border-sky-300/35'
              }`}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${pwaUpdateBusy ? 'animate-spin' : ''}`} />
              <span>{pwaUpdateBlocked ? 'Retry Update' : 'Reload'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setPwaUpdateAvailable(false);
                setPwaUpdateBlocked(null);
              }}
              aria-label="Dismiss update notice"
              className="w-9 h-9 rounded-lg hover:bg-white/10 flex items-center justify-center shrink-0 cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          data-testid="global-status-banner"
          className="w-full bg-indigo-950/90 border-b border-indigo-400/25 px-4 py-2 flex items-center justify-between gap-3 text-xs sm:text-sm text-indigo-100"
        >
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <span>{statusMessage}</span>
            {conflictInfo && screen !== 'settings' && (
              <button
                type="button"
                onClick={() => navigateTo('settings')}
                className="inline-flex items-center min-h-[36px] px-2 -my-1 rounded-lg text-xs font-semibold text-amber-300 hover:text-amber-200 hover:bg-white/8 underline underline-offset-4 cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
              >
                Resolve in Settings
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={dismissStatusMessage}
            aria-label="Dismiss notice"
            className="w-9 h-9 rounded-lg hover:bg-white/10 flex items-center justify-center shrink-0 cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <SectionErrorBoundary
        screen={screen}
        retryKey={sectionRetryKey}
        onRetry={handleRetrySectionLoad}
        onReturnMainMenu={returnToMainMenu}
      >
        <Suspense fallback={loadingFallback}>
          {screen === 'main_menu' && (
            <MainMenuScreen
              profile={profile}
              onNavigate={navigateTo}
              onStartMode={handleStartMode}
              onToggleMasterMute={toggleMasterMute}
            />
          )}

          {ModeSelectScreen && (
            <ModeSelectScreen
              profile={profile}
              onBack={returnToMainMenu}
              onStartMode={handleStartMode}
              onOpenLevelSelect={handleOpenLevelSelect}
              onOpenTutorial={handleOpenTutorialForMode}
            />
          )}

          {WaterSortScreen && (
            <WaterSortScreen
            profile={profile}
            onCompleteLevel={completeWaterLevel}
            onUseBooster={useBooster}
            onBuyAndUseBooster={buyAndUseBooster}
            onRecordPlayTime={recordPlayTime}
            onAdvanceToLevel={(lvl: number) => chooseLevel('water', lvl)}
            onToggleFavoriteLevel={(lvl: number) => toggleFavoriteLevel('water', lvl)}
            onOpenLevelSelect={() => handleOpenLevelSelect('water')}
            onOpenSettings={() => navigateTo('settings')}
            onReturnMainMenu={returnToMainMenu}
            onToggleMasterMute={toggleMasterMute}
            isFullscreen={isFullscreen}
            onToggleFullscreen={fullscreenSupported ? handleToggleFullscreen : undefined}
            onPauseStateChange={setIsPaused}
            autostartRequested={autostartRequestedRef.current}
            tutorialOpenRequest={tutorialRequests.water}
            onCompleteTutorial={() => {
              setTutorialRequests((prev) => (prev.water === 0 ? prev : { ...prev, water: 0 }));
              completeModeTutorial('water');
            }}
          />
        )}

          {BallSortScreen && (
            <BallSortScreen
            profile={profile}
            onCompleteLevel={completeBallLevel}
            onUseBooster={useBooster}
            onBuyAndUseBooster={buyAndUseBooster}
            onRecordPlayTime={recordPlayTime}
            onAdvanceToLevel={(lvl: number) => chooseLevel('ball', lvl)}
            onToggleFavoriteLevel={(lvl: number) => toggleFavoriteLevel('ball', lvl)}
            onOpenLevelSelect={() => handleOpenLevelSelect('ball')}
            onOpenSettings={() => navigateTo('settings')}
            onReturnMainMenu={returnToMainMenu}
            onToggleMasterMute={toggleMasterMute}
            isFullscreen={isFullscreen}
            onToggleFullscreen={fullscreenSupported ? handleToggleFullscreen : undefined}
            onPauseStateChange={setIsPaused}
            autostartRequested={autostartRequestedRef.current}
            tutorialOpenRequest={tutorialRequests.ball}
            onCompleteTutorial={() => {
              setTutorialRequests((prev) => (prev.ball === 0 ? prev : { ...prev, ball: 0 }));
              completeModeTutorial('ball');
            }}
          />
        )}

          {LevelSelectScreen && (
            <LevelSelectScreen
            profile={profile}
            initialMode={levelSelectInitialMode}
            onBack={returnToMainMenu}
            onSelectLevel={handleSelectLevel}
            onToggleFavoriteLevel={toggleFavoriteLevel}
            onOpenMastery={() => navigateTo('level_mastery')}
            onClaimMastery={claimLevelMasteryTiers}
          />
        )}

          {DailyChallengeScreen && (
            <DailyChallengeScreen
            profile={profile}
            onCompleteDailyChallenge={completeDailyChallenge}
            onUseBooster={useBooster}
            onBuyAndUseBooster={buyAndUseBooster}
            onRecordPlayTime={recordPlayTime}
            onOpenSettings={() => navigateTo('settings')}
            onOpenWeeklyChallenges={() => navigateTo('weekly_challenge')}
            onBack={returnToMainMenu}
            onToggleMasterMute={toggleMasterMute}
            isFullscreen={isFullscreen}
            onToggleFullscreen={fullscreenSupported ? handleToggleFullscreen : undefined}
            onPauseStateChange={setIsPaused}
            saveConflictDetected={Boolean(conflictInfo)}
          />
        )}

          {WeeklyChallengeScreen && (
            <WeeklyChallengeScreen
              profile={profile}
              saveConflictDetected={Boolean(conflictInfo)}
              onClaimObjective={claimWeeklyObjective}
              onClaimAllClear={claimWeeklyAllClear}
              onStartMode={handleStartMode}
              onNavigate={navigateTo}
              onBack={returnToMainMenu}
            />
          )}

          {EndlessModeScreen && (
            <EndlessModeScreen
              profile={profile}
              saveConflictDetected={Boolean(conflictInfo)}
              onStartEndlessRun={startEndlessRun}
              onCompleteEndlessStage={completeEndlessStage}
              onRestartEndlessRun={restartEndlessRun}
              onUseBooster={useBooster}
              onBuyAndUseBooster={buyAndUseBooster}
              onRecordPlayTime={recordPlayTime}
              onOpenSettings={() => navigateTo('settings')}
              onBack={returnToMainMenu}
              onToggleMasterMute={toggleMasterMute}
              isFullscreen={isFullscreen}
              onToggleFullscreen={fullscreenSupported ? handleToggleFullscreen : undefined}
              onPauseStateChange={setIsPaused}
            />
          )}

          {LevelMasteryScreen && (
            <LevelMasteryScreen
              profile={profile}
              initialMode={levelSelectInitialMode}
              onSelectLevel={handleSelectLevel}
              onClaimMastery={claimLevelMasteryTiers}
              onClaimAllMastery={claimAllLevelMasteryRewards}
              onBack={returnToMainMenu}
            />
          )}

          {RewardsScreen && (
            <RewardsScreen
            profile={profile}
            onClaimDailyReward={claimDailyReward}
            onClaimStarChest={claimStarChest}
            onBuyBooster={buyBooster}
            onBack={returnToMainMenu}
          />
        )}

          {AchievementsScreen && (
            <AchievementsScreen
            profile={profile}
            onBack={returnToMainMenu}
          />
        )}

          {ProfileScreen && (
            <ProfileScreen
            profile={profile}
            initialTab={profileInitialTarget.tab}
            initialCustomizeCategory={profileInitialTarget.customizeCategory}
            onBack={returnToMainMenu}
            onUpdateDisplayName={updateDisplayName}
            onUpdateCustomization={updateCustomization}
            onOpenMastery={() => navigateTo('level_mastery')}
          />
        )}

          {SettingsScreen && (
            <SettingsScreen
              profile={profile}
              saveHealth={saveHealth}
              saveRevision={saveRevision}
              lastSavedAtIso={lastSavedAtIso}
              hasValidBackup={hasValidBackup}
              conflictInfo={conflictInfo}
              onBack={handleBackFromSettings}
              onOpenThemes={handleOpenThemes}
              onUpdateSettings={updateSettings}
              onReplayWelcome={() => {
                setIsPaused(false);
                setReplayWelcomeOpen(true);
                setScreen('main_menu');
              }}
              onReplayModeTutorial={handleOpenTutorialForMode}
              onResetOnboarding={resetOnboarding}
              onResetProfile={resetLocalProgress}
              onExportSave={exportSaveData}
              onPreviewImportSave={previewImportSave}
              onApplyImportedSave={applyImportedSave}
              onResolveConflictUseExternal={resolveConflictUseExternal}
              onResolveConflictKeepCurrent={resolveConflictKeepCurrent}
            />
          )}
        </Suspense>
      </SectionErrorBoundary>

      <WelcomeOnboardingModal
        open={showWelcomeModal}
        defaultMode={profile.activeMode}
        colorblindLabels={profile.settings.colorblindLabels}
        reducedMotion={effectiveReducedMotion}
        isReplay={replayWelcomeOpen}
        onStartMode={handleStartFromWelcome}
        onSkip={handleSkipWelcome}
      />
    </div>
  );
}
