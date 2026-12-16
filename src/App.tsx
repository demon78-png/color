import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import { soundService } from './audio/soundService';
import { OfflineIndicator } from './components/shared/OfflineIndicator';
import { shouldIgnoreKeyboardShortcut } from './game/shared/gameplayPolish';
import { useGameSave } from './hooks/useGameSave';
import { isLevelPlayable } from './progression/levelCatalog';
import { MainMenuScreen } from './screens/MainMenuScreen';
import { clearActiveRun } from './storage/activeRunStorage';
import type { AppScreen, GameMode } from './types/game';

const ModeSelectScreen = lazy(() =>
  import('./screens/ModeSelectScreen').then((m) => ({ default: m.ModeSelectScreen })),
);
const WaterSortScreen = lazy(() =>
  import('./screens/WaterSortScreen').then((m) => ({ default: m.WaterSortScreen })),
);
const BallSortScreen = lazy(() =>
  import('./screens/BallSortScreen').then((m) => ({ default: m.BallSortScreen })),
);
const LevelSelectScreen = lazy(() =>
  import('./screens/LevelSelectScreen').then((m) => ({ default: m.LevelSelectScreen })),
);
const DailyChallengeScreen = lazy(() =>
  import('./screens/DailyChallengeScreen').then((m) => ({ default: m.DailyChallengeScreen })),
);
const RewardsScreen = lazy(() =>
  import('./screens/RewardsScreen').then((m) => ({ default: m.RewardsScreen })),
);
const AchievementsScreen = lazy(() =>
  import('./screens/AchievementsScreen').then((m) => ({ default: m.AchievementsScreen })),
);
const ProfileScreen = lazy(() =>
  import('./screens/ProfileScreen').then((m) => ({ default: m.ProfileScreen })),
);
const SettingsScreen = lazy(() =>
  import('./screens/SettingsScreen').then((m) => ({ default: m.SettingsScreen })),
);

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

const ScreenLoadingFallback: React.FC = () => (
  <div
    className="flex-1 min-h-[60vh] flex items-center justify-center p-6"
    role="status"
    aria-live="polite"
  >
    <div className="glass-panel-subtle px-5 py-3 rounded-2xl text-sm text-slate-300">
      Loading puzzle view…
    </div>
  </div>
);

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
    chooseMode,
    chooseLevel,
    completeWaterLevel,
    completeBallLevel,
    completeDailyChallenge,
    claimDailyReward,
    claimStarChest,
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
  const [isPaused, setIsPaused] = useState(false);
  const [pwaUpdateAvailable, setPwaUpdateAvailable] = useState(false);
  const didMountFocusRef = useRef(false);

  const toggleMasterMute = useCallback(() => {
    updateSettings({ masterMuted: !profile.settings.masterMuted });
  }, [profile.settings.masterMuted, updateSettings]);

  // Listen for Service Worker update availability notifications
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onUpdateAvailable = () => setPwaUpdateAvailable(true);
    window.addEventListener('csg:pwa-update-available', onUpdateAvailable);
    return () => window.removeEventListener('csg:pwa-update-available', onUpdateAvailable);
  }, []);

  // Expose live state for automated browser checks and accessibility inspection
  useEffect(() => {
    if (screen === 'water_sort' || screen === 'ball_sort' || screen === 'daily_challenge') {
      document.body.dataset.state = isPaused ? 'paused' : 'playing';
    } else if (screen === 'main_menu') {
      document.body.dataset.state = 'title';
    } else {
      document.body.dataset.state = screen;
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
    if (typeof window === 'undefined') return;
    const onGlobalKeyDown = (event: KeyboardEvent) => {
      if (shouldIgnoreKeyboardShortcut(event, document.activeElement)) {
        return;
      }
      if (event.key.toLowerCase() === 'm') {
        toggleMasterMute();
      }
    };
    window.addEventListener('keydown', onGlobalKeyDown);
    return () => window.removeEventListener('keydown', onGlobalKeyDown);
  }, [toggleMasterMute]);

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
      setIsPaused(false);
      setReturnScreen(screen);
      setScreen(next);
    },
    [screen],
  );

  const handleStartMode = useCallback(
    (mode: GameMode) => {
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
      if (profile.progression[mode].currentLevel !== levelNumber) {
        clearActiveRun(mode);
      }
      chooseLevel(mode, levelNumber);
      setIsPaused(false);
      setScreen(mode === 'water' ? 'water_sort' : 'ball_sort');
    },
    [chooseLevel, profile.progression],
  );

  const handleBackFromSettings = useCallback(() => {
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

  return (
    <div className="app-backdrop min-h-screen w-full text-slate-100 flex flex-col">
      <OfflineIndicator />

      {pwaUpdateAvailable && (
        <div
          role="status"
          data-testid="pwa-update-banner"
          className="w-full bg-sky-950/90 border-b border-sky-400/30 px-4 py-2 flex items-center justify-between gap-3 text-xs sm:text-sm text-sky-100"
        >
          <span>A newer offline version is ready. Active puzzles are saved automatically before reload.</span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                flushPendingSave();
                window.dispatchEvent(new CustomEvent('csg:pwa-apply-update'));
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-sky-500/25 hover:bg-sky-500/40 border border-sky-300/35 text-xs font-semibold text-white cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Reload</span>
            </button>
            <button
              type="button"
              onClick={() => setPwaUpdateAvailable(false)}
              aria-label="Dismiss update notice"
              className="w-7 h-7 rounded-lg hover:bg-white/10 flex items-center justify-center cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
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
                className="text-xs font-semibold text-amber-300 hover:text-amber-200 underline underline-offset-4 cursor-pointer"
              >
                Resolve in Settings
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={dismissStatusMessage}
            aria-label="Dismiss notice"
            className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <Suspense fallback={<ScreenLoadingFallback />}>
        {screen === 'main_menu' && (
          <MainMenuScreen
            profile={profile}
            onNavigate={navigateTo}
            onStartMode={handleStartMode}
            onToggleMasterMute={toggleMasterMute}
          />
        )}

        {screen === 'mode_select' && (
          <ModeSelectScreen
            profile={profile}
            onBack={() => setScreen('main_menu')}
            onStartMode={handleStartMode}
            onOpenLevelSelect={handleOpenLevelSelect}
          />
        )}

        {screen === 'water_sort' && (
          <WaterSortScreen
            profile={profile}
            onCompleteLevel={completeWaterLevel}
            onUseBooster={useBooster}
            onBuyAndUseBooster={buyAndUseBooster}
            onRecordPlayTime={recordPlayTime}
            onAdvanceToLevel={(lvl) => chooseLevel('water', lvl)}
            onOpenLevelSelect={() => handleOpenLevelSelect('water')}
            onOpenSettings={() => navigateTo('settings')}
            onReturnMainMenu={() => setScreen('main_menu')}
            onToggleMasterMute={toggleMasterMute}
            onPauseStateChange={setIsPaused}
          />
        )}

        {screen === 'ball_sort' && (
          <BallSortScreen
            profile={profile}
            onCompleteLevel={completeBallLevel}
            onUseBooster={useBooster}
            onBuyAndUseBooster={buyAndUseBooster}
            onRecordPlayTime={recordPlayTime}
            onAdvanceToLevel={(lvl) => chooseLevel('ball', lvl)}
            onOpenLevelSelect={() => handleOpenLevelSelect('ball')}
            onOpenSettings={() => navigateTo('settings')}
            onReturnMainMenu={() => setScreen('main_menu')}
            onToggleMasterMute={toggleMasterMute}
            onPauseStateChange={setIsPaused}
          />
        )}

        {screen === 'level_select' && (
          <LevelSelectScreen
            profile={profile}
            initialMode={levelSelectInitialMode}
            onBack={() => setScreen('main_menu')}
            onSelectLevel={handleSelectLevel}
          />
        )}

        {screen === 'daily_challenge' && (
          <DailyChallengeScreen
            profile={profile}
            onCompleteDailyChallenge={completeDailyChallenge}
            onUseBooster={useBooster}
            onBuyAndUseBooster={buyAndUseBooster}
            onRecordPlayTime={recordPlayTime}
            onOpenSettings={() => navigateTo('settings')}
            onBack={() => setScreen('main_menu')}
            onToggleMasterMute={toggleMasterMute}
            onPauseStateChange={setIsPaused}
          />
        )}

        {screen === 'rewards' && (
          <RewardsScreen
            profile={profile}
            onClaimDailyReward={claimDailyReward}
            onClaimStarChest={claimStarChest}
            onBuyBooster={buyBooster}
            onBack={() => setScreen('main_menu')}
          />
        )}

        {screen === 'achievements' && (
          <AchievementsScreen
            profile={profile}
            onBack={() => setScreen('main_menu')}
          />
        )}

        {screen === 'profile' && (
          <ProfileScreen
            profile={profile}
            onBack={() => setScreen('main_menu')}
            onUpdateDisplayName={updateDisplayName}
          />
        )}

        {screen === 'settings' && (
          <SettingsScreen
            profile={profile}
            saveHealth={saveHealth}
            saveRevision={saveRevision}
            lastSavedAtIso={lastSavedAtIso}
            hasValidBackup={hasValidBackup}
            conflictInfo={conflictInfo}
            onBack={handleBackFromSettings}
            onUpdateSettings={updateSettings}
            onResetProfile={resetLocalProgress}
            onExportSave={exportSaveData}
            onPreviewImportSave={previewImportSave}
            onApplyImportedSave={applyImportedSave}
            onResolveConflictUseExternal={resolveConflictUseExternal}
            onResolveConflictKeepCurrent={resolveConflictKeepCurrent}
          />
        )}
      </Suspense>
    </div>
  );
}
