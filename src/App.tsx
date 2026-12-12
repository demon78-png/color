import { useCallback, useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useGameSave } from './hooks/useGameSave';
import { isLevelPlayable } from './progression/levelCatalog';
import { AchievementsScreen } from './screens/AchievementsScreen';
import { BallSortScreen } from './screens/BallSortScreen';
import { DailyChallengeScreen } from './screens/DailyChallengeScreen';
import { LevelSelectScreen } from './screens/LevelSelectScreen';
import { MainMenuScreen } from './screens/MainMenuScreen';
import { ModeSelectScreen } from './screens/ModeSelectScreen';
import { ProfileScreen } from './screens/ProfileScreen';
import { RewardsScreen } from './screens/RewardsScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { WaterSortScreen } from './screens/WaterSortScreen';
import type { AppScreen, GameMode } from './types/game';

function resolveInitialScreen(): AppScreen {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      return 'water_sort';
    }
  }
  return 'main_menu';
}

export default function App() {
  const {
    profile,
    statusMessage,
    updateSettings,
    updateDisplayName,
    chooseMode,
    chooseLevel,
    completeWaterLevel,
    completeBallLevel,
    resetLocalProgress,
    dismissStatusMessage,
  } = useGameSave();

  const [screen, setScreen] = useState<AppScreen>(resolveInitialScreen);
  const [returnScreen, setReturnScreen] = useState<AppScreen>('main_menu');
  const [levelSelectInitialMode, setLevelSelectInitialMode] = useState<GameMode>(
    profile.activeMode,
  );
  const [isPaused, setIsPaused] = useState(false);

  // Expose live state for automated browser checks and accessibility inspection
  useEffect(() => {
    if (screen === 'water_sort' || screen === 'ball_sort') {
      document.body.dataset.state = isPaused ? 'paused' : 'playing';
    } else if (screen === 'main_menu') {
      document.body.dataset.state = 'title';
    } else {
      document.body.dataset.state = screen;
    }
  }, [screen, isPaused]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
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
      chooseLevel(mode, levelNumber);
      setIsPaused(false);
      setScreen(mode === 'water' ? 'water_sort' : 'ball_sort');
    },
    [chooseLevel],
  );

  const handleBackFromSettings = useCallback(() => {
    if (returnScreen === 'water_sort' || returnScreen === 'ball_sort') {
      setScreen(returnScreen);
    } else {
      setScreen('main_menu');
    }
  }, [returnScreen]);

  return (
    <div className="app-backdrop min-h-screen w-full text-slate-100 flex flex-col">
      {statusMessage && (
        <div
          role="status"
          className="w-full bg-indigo-950/90 border-b border-indigo-400/25 px-4 py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm text-indigo-100"
        >
          <span>{statusMessage}</span>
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

      {screen === 'main_menu' && (
        <MainMenuScreen
          profile={profile}
          onNavigate={navigateTo}
          onStartMode={handleStartMode}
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
          onAdvanceToLevel={(lvl) => chooseLevel('water', lvl)}
          onOpenLevelSelect={() => handleOpenLevelSelect('water')}
          onOpenSettings={() => navigateTo('settings')}
          onReturnMainMenu={() => setScreen('main_menu')}
          onPauseStateChange={setIsPaused}
        />
      )}

      {screen === 'ball_sort' && (
        <BallSortScreen
          profile={profile}
          onCompleteLevel={completeBallLevel}
          onAdvanceToLevel={(lvl) => chooseLevel('ball', lvl)}
          onOpenLevelSelect={() => handleOpenLevelSelect('ball')}
          onOpenSettings={() => navigateTo('settings')}
          onReturnMainMenu={() => setScreen('main_menu')}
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
          onBack={() => setScreen('main_menu')}
        />
      )}

      {screen === 'rewards' && (
        <RewardsScreen
          profile={profile}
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
          onBack={handleBackFromSettings}
          onUpdateSettings={updateSettings}
          onResetProfile={resetLocalProgress}
        />
      )}
    </div>
  );
}
