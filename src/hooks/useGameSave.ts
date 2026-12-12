import { useCallback, useEffect, useState } from 'react';
import { loadSavedProfile, saveProfileToStorage } from '../storage/saveSystem';
import {
  completeBallSortLevel,
  completeWaterSortLevel,
  createDefaultPlayerProfile,
  selectModeLevel,
  setActiveGameMode,
  updatePlayerDisplayName,
  updatePlayerSettings,
  type LevelCompletionOutcome,
  type WaterSortCompletionOutcome,
} from '../systems/profileManager';
import type { GameMode } from '../types/game';
import type { PlayerProfile, PlayerSettings } from '../types/profile';

export interface GameSaveState {
  profile: PlayerProfile;
  saveStatus: 'ready' | 'warning';
  statusMessage: string | null;
  updateSettings: (patch: Partial<PlayerSettings>) => void;
  updateDisplayName: (name: string) => void;
  chooseMode: (mode: GameMode) => void;
  chooseLevel: (mode: GameMode, levelNumber: number) => void;
  completeWaterLevel: (
    levelNumber: number,
    movesUsed: number,
    parMoves: number,
  ) => WaterSortCompletionOutcome;
  completeBallLevel: (
    levelNumber: number,
    movesUsed: number,
    parMoves: number,
  ) => LevelCompletionOutcome;
  resetLocalProgress: () => void;
  dismissStatusMessage: () => void;
}

export function useGameSave(): GameSaveState {
  const [initialLoad] = useState(() => loadSavedProfile());
  const [profile, setProfile] = useState<PlayerProfile>(initialLoad.profile);
  const [statusMessage, setStatusMessage] = useState<string | null>(
    initialLoad.warning ?? null,
  );
  const [saveStatus, setSaveStatus] = useState<'ready' | 'warning'>(
    initialLoad.ok ? 'ready' : 'warning',
  );

  const persistProfile = useCallback((next: PlayerProfile) => {
    setProfile(next);
    const result = saveProfileToStorage(next);
    if (!result.ok) {
      setSaveStatus('warning');
      setStatusMessage(result.error ?? 'Could not persist local save.');
    } else {
      setSaveStatus('ready');
    }
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle(
      'reduce-motion',
      profile.settings.reducedMotion,
    );
  }, [profile.settings.reducedMotion]);

  const updateSettings = useCallback(
    (patch: Partial<PlayerSettings>) => {
      persistProfile(updatePlayerSettings(profile, patch));
    },
    [persistProfile, profile],
  );

  const updateDisplayName = useCallback(
    (name: string) => {
      persistProfile(updatePlayerDisplayName(profile, name));
    },
    [persistProfile, profile],
  );

  const chooseMode = useCallback(
    (mode: GameMode) => {
      persistProfile(setActiveGameMode(profile, mode));
    },
    [persistProfile, profile],
  );

  const chooseLevel = useCallback(
    (mode: GameMode, levelNumber: number) => {
      persistProfile(selectModeLevel(profile, mode, levelNumber));
    },
    [persistProfile, profile],
  );

  const completeWaterLevel = useCallback(
    (levelNumber: number, movesUsed: number, parMoves: number) => {
      const outcome = completeWaterSortLevel(
        profile,
        levelNumber,
        movesUsed,
        parMoves,
      );
      persistProfile(outcome.profile);
      return outcome;
    },
    [persistProfile, profile],
  );

  const completeBallLevel = useCallback(
    (levelNumber: number, movesUsed: number, parMoves: number) => {
      const outcome = completeBallSortLevel(
        profile,
        levelNumber,
        movesUsed,
        parMoves,
      );
      persistProfile(outcome.profile);
      return outcome;
    },
    [persistProfile, profile],
  );

  const resetLocalProgress = useCallback(() => {
    const fresh = createDefaultPlayerProfile();
    persistProfile(fresh);
    setStatusMessage('Local profile reset with a fresh Player ID.');
  }, [persistProfile]);

  const dismissStatusMessage = useCallback(() => {
    setStatusMessage(null);
  }, []);

  return {
    profile,
    saveStatus,
    statusMessage,
    updateSettings,
    updateDisplayName,
    chooseMode,
    chooseLevel,
    completeWaterLevel,
    completeBallLevel,
    resetLocalProgress,
    dismissStatusMessage,
  };
}
