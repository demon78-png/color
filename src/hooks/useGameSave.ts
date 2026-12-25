import { useCallback, useEffect, useRef, useState } from 'react';
import { soundService } from '../audio/soundService';
import {
  consumeBooster as consumeBoosterPure,
  purchaseBooster as purchaseBoosterPure,
  type BoosterConsumeResult,
  type BoosterPurchaseResult,
} from '../economy/boosterService';
import {
  claimDailyReward as claimDailyRewardPure,
  getLocalDateKey,
  type DailyRewardClaimResult,
} from '../rewards/dailyRewardsService';
import {
  completeDailyChallengeInProfile,
  type DailyChallengeCompletionOutcome,
} from '../rewards/dailyChallengeService';
import {
  claimStarChest as claimStarChestPure,
  type StarChestClaimResult,
} from '../rewards/starChestService';
import {
  claimWeeklyAllClearBonus as claimWeeklyAllClearPure,
  claimWeeklyObjectiveReward as claimWeeklyObjectivePure,
  type WeeklyAllClearClaimResult,
  type WeeklyObjectiveClaimResult,
} from '../rewards/weeklyChallengeService';
import {
  completeEndlessStageInProfile,
  restartEndlessRunInProfile,
  startEndlessRunInProfile,
} from '../endless/endlessService';
import { clearAllActiveRuns } from '../storage/activeRunStorage';
import {
  buildImportSaveSummary,
  getSaveExportFilename,
  importSaveToStorage,
  parseAndValidateImportedSave,
  serializeSaveExport,
  triggerSaveFileDownload,
  type ParseImportResult,
} from '../storage/saveExportImport';
import {
  flushPendingProfileSave,
  type FlushSaveResult,
} from '../storage/saveFlushCoordinator';
import {
  loadSavedProfile,
  readSaveEnvelopeFromStorage,
  SAVE_STORAGE_KEY,
  saveProfileToStorage,
} from '../storage/saveSystem';
import {
  claimAllProfileLevelMasteryRewards,
  claimProfileLevelMasteryTiers,
  completeBallSortLevel,
  completeProfileModeTutorial,
  completeWaterSortLevel,
  createDefaultPlayerProfile,
  dismissProfileWelcomeOnboarding,
  recordActivePlayTime,
  resetProfileOnboarding,
  selectModeLevel,
  setActiveGameMode,
  toggleProfileFavoriteLevel,
  tryUpdatePlayerDisplayName,
  updatePlayerSettings,
  updateProfileCustomization,
  type LevelCompletionOutcome,
  type WaterSortCompletionOutcome,
} from '../systems/profileManager';
import type { RunIntegrityFlags } from '../profile/perfectLevels';
import type { BoosterId } from '../types/economy';
import type {
  EndlessStageCompletionInput,
  EndlessStageCompletionOutcome,
} from '../types/endless';
import type { GameMode } from '../types/game';
import type {
  PlayerProfile,
  PlayerSettings,
  ProfileCustomizationState,
} from '../types/profile';
import type { ImportSaveSummary, SaveHealthStatus } from '../types/save';
import { generateLocalPlayerId } from '../utils/id';

export interface BuyAndUseBoosterResult {
  ok: boolean;
  boosterId: BoosterId;
  price: number;
  profile: PlayerProfile;
  error?: string;
}

export interface SaveConflictInfo {
  externalRevision: number;
  externalSavedAtIso: string;
  externalSummary: ImportSaveSummary;
}

export interface GameSaveState {
  profile: PlayerProfile;
  saveStatus: 'ready' | 'warning';
  saveHealth: SaveHealthStatus;
  saveRevision: number;
  lastSavedAtIso: string | null;
  hasValidBackup: boolean;
  conflictInfo: SaveConflictInfo | null;
  statusMessage: string | null;
  updateSettings: (patch: Partial<PlayerSettings>) => void;
  updateDisplayName: (name: string) => {
    ok: boolean;
    normalized: string;
    error?: string;
  };
  updateCustomization: (patch: Partial<ProfileCustomizationState>) => {
    ok: boolean;
    error?: string;
  };
  dismissWelcomeOnboarding: (options?: { skipped?: boolean }) => void;
  completeModeTutorial: (mode: GameMode) => void;
  resetOnboarding: () => void;
  chooseMode: (mode: GameMode) => void;
  chooseLevel: (mode: GameMode, levelNumber: number) => void;
  toggleFavoriteLevel: (
    mode: GameMode,
    levelNumber: number,
  ) => { ok: boolean; favorited: boolean };
  completeWaterLevel: (
    levelNumber: number,
    movesUsed: number,
    parMoves: number,
    completionTimeSeconds?: number | null,
    runIntegrity?: Partial<RunIntegrityFlags> | null,
    extraContainersAdded?: number,
  ) => WaterSortCompletionOutcome;
  completeBallLevel: (
    levelNumber: number,
    movesUsed: number,
    parMoves: number,
    completionTimeSeconds?: number | null,
    runIntegrity?: Partial<RunIntegrityFlags> | null,
    extraContainersAdded?: number,
  ) => LevelCompletionOutcome;
  completeDailyChallenge: (
    dateKey: string,
    movesUsed: number,
  ) => DailyChallengeCompletionOutcome;
  claimDailyReward: () => DailyRewardClaimResult;
  claimStarChest: (chestId: string) => StarChestClaimResult;
  claimWeeklyObjective: (objectiveId: string) => WeeklyObjectiveClaimResult;
  claimWeeklyAllClear: () => WeeklyAllClearClaimResult;
  claimLevelMasteryTiers: (
    mode: GameMode,
    levelNumber: number,
    tiers?: readonly ('bronze' | 'silver' | 'gold')[],
  ) => { ok: boolean; claimedCount: number; coinsAwarded: number; xpAwarded: number; reason?: string };
  claimAllLevelMasteryRewards: () => {
    ok: boolean;
    claimedCount: number;
    coinsAwarded: number;
    xpAwarded: number;
    reason?: string;
  };
  startEndlessRun: (mode: GameMode, customRunId?: string) => boolean;
  completeEndlessStage: (
    mode: GameMode,
    input: EndlessStageCompletionInput,
  ) => EndlessStageCompletionOutcome;
  restartEndlessRun: (mode: GameMode, customRunId?: string) => boolean;
  buyBooster: (boosterId: BoosterId) => BoosterPurchaseResult;
  useBooster: (boosterId: BoosterId) => BoosterConsumeResult;
  buyAndUseBooster: (boosterId: BoosterId) => BuyAndUseBoosterResult;
  recordPlayTime: (deltaSeconds: number) => void;
  resetLocalProgress: () => void;
  exportSaveData: () => { ok: boolean; filename: string; content: string; error?: string };
  previewImportSave: (rawText: string) => ParseImportResult;
  applyImportedSave: (rawText: string) => { ok: boolean; summary?: ImportSaveSummary; error?: string };
  resolveConflictUseExternal: () => boolean;
  resolveConflictKeepCurrent: () => boolean;
  flushPendingSave: () => FlushSaveResult;
  dismissStatusMessage: () => void;
}

function createTabWriterId(): string {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    return `TAB-${globalThis.crypto.randomUUID().slice(0, 8)}`;
  }
  return `TAB-${generateLocalPlayerId()}`;
}

export function useGameSave(): GameSaveState {
  const [initialLoad] = useState(() => loadSavedProfile());
  const [profile, setProfile] = useState<PlayerProfile>(initialLoad.profile);
  const profileRef = useRef<PlayerProfile>(initialLoad.profile);
  const tabWriterIdRef = useRef<string>(createTabWriterId());
  const revisionRef = useRef<number>(initialLoad.saveRevision);
  const pendingFlushRef = useRef<boolean>(false);

  const [saveRevision, setSaveRevision] = useState<number>(initialLoad.saveRevision);
  const [lastSavedAtIso, setLastSavedAtIso] = useState<string | null>(
    initialLoad.savedAtIso ?? null,
  );
  const [hasValidBackup, setHasValidBackup] = useState<boolean>(
    initialLoad.hasValidBackup,
  );
  const [conflictInfo, setConflictInfo] = useState<SaveConflictInfo | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(
    initialLoad.warning ?? null,
  );
  const [saveHealth, setSaveHealth] = useState<SaveHealthStatus>(() => {
    if (initialLoad.source === 'backup_recovered') return 'backup_recovered';
    if (!initialLoad.ok) return 'warning';
    return 'saved';
  });
  const [saveStatus, setSaveStatus] = useState<'ready' | 'warning'>(
    initialLoad.ok ? 'ready' : 'warning',
  );

  const conflictActiveRef = useRef<boolean>(false);
  const weeklyClaimInFlightRef = useRef<boolean>(false);

  const persistProfile = useCallback(
    (
      next: PlayerProfile,
      options: { forceOverwrite?: boolean; skipIfUnchanged?: boolean } = {},
    ): boolean => {
      profileRef.current = next;
      setProfile(next);

      if (conflictActiveRef.current && !options.forceOverwrite) {
        pendingFlushRef.current = true;
        return false;
      }

      const result = saveProfileToStorage(next, undefined, {
        expectedRevision: revisionRef.current,
        writerId: tabWriterIdRef.current,
        forceOverwrite: options.forceOverwrite,
        skipIfUnchanged: options.skipIfUnchanged ?? false,
      });

      if (result.conflictDetected) {
        conflictActiveRef.current = true;
        pendingFlushRef.current = true;
        const latest = readSaveEnvelopeFromStorage();
        if (latest.ok && latest.envelope) {
          setConflictInfo({
            externalRevision: result.externalRevision ?? latest.envelope.saveRevision ?? 1,
            externalSavedAtIso: latest.envelope.savedAtIso,
            externalSummary: buildImportSaveSummary(latest.envelope),
          });
        }
        setSaveHealth('conflict');
        setSaveStatus('warning');
        setStatusMessage(
          'Another open tab updated your save. Open Settings to reload the newer save or keep this tab’s progress.',
        );
        return false;
      }

      if (!result.ok) {
        pendingFlushRef.current = true;
        setSaveHealth('warning');
        setSaveStatus('warning');
        setStatusMessage(
          result.error ?? 'Could not persist local save; keeping progress in memory.',
        );
        return false;
      }

      pendingFlushRef.current = false;
      conflictActiveRef.current = false;
      setConflictInfo(null);
      revisionRef.current = result.saveRevision;
      setSaveRevision(result.saveRevision);
      if (result.savedAtIso) {
        setLastSavedAtIso(result.savedAtIso);
      }
      if (result.backupWritten) {
        setHasValidBackup(true);
      }
      setSaveHealth('saved');
      setSaveStatus('ready');
      return true;
    },
    [],
  );

  const flushPendingSave = useCallback((): FlushSaveResult => {
    const flushResult = flushPendingProfileSave({
      profile: profileRef.current,
      pendingFlush: pendingFlushRef.current,
      conflictActive: conflictActiveRef.current,
      expectedRevision: revisionRef.current,
      writerId: tabWriterIdRef.current,
    });

    if (flushResult.status === 'saved') {
      pendingFlushRef.current = false;
      conflictActiveRef.current = false;
      setConflictInfo(null);
      revisionRef.current = flushResult.saveRevision;
      setSaveRevision(flushResult.saveRevision);
      if (flushResult.savedAtIso) setLastSavedAtIso(flushResult.savedAtIso);
      if (flushResult.backupWritten) setHasValidBackup(true);
      setSaveHealth('saved');
      setSaveStatus('ready');
      return flushResult;
    }

    if (flushResult.status === 'conflict') {
      conflictActiveRef.current = true;
      const latest = readSaveEnvelopeFromStorage();
      if (latest.ok && latest.envelope) {
        setConflictInfo({
          externalRevision:
            flushResult.externalRevision ?? latest.envelope.saveRevision ?? 1,
          externalSavedAtIso: latest.envelope.savedAtIso,
          externalSummary: buildImportSaveSummary(latest.envelope),
        });
      }
      setSaveHealth('conflict');
      setSaveStatus('warning');
      setStatusMessage(
        'Another open tab updated your save. Open Settings to reload the newer save or keep this tab’s progress.',
      );
      return flushResult;
    }

    if (flushResult.status === 'failed') {
      pendingFlushRef.current = true;
      setSaveHealth('warning');
      setSaveStatus('warning');
      setStatusMessage(
        flushResult.error ??
          'Could not persist local save; keeping progress in memory.',
      );
      return flushResult;
    }

    return flushResult;
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle(
      'reduce-motion',
      profile.settings.reducedMotion,
    );
  }, [profile.settings.reducedMotion]);

  useEffect(() => {
    soundService.configure({
      masterMuted: profile.settings.masterMuted,
      soundEnabled: profile.settings.soundEnabled,
      musicEnabled: profile.settings.musicEnabled,
      hapticsEnabled: profile.settings.hapticsEnabled,
    });
  }, [
    profile.settings.masterMuted,
    profile.settings.soundEnabled,
    profile.settings.musicEnabled,
    profile.settings.hapticsEnabled,
  ]);

  useEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;

    const onVisibilityChange = () => {
      const visible = document.visibilityState === 'visible';
      soundService.configure({}, { pageVisible: visible });
      if (!visible) {
        flushPendingSave();
      }
    };
    const onWindowBlur = () => {
      soundService.configure({}, { windowFocused: false });
    };
    const onWindowFocus = () => {
      soundService.configure({}, { windowFocused: true });
    };
    const onPageHide = () => {
      soundService.configure({}, { pageVisible: false });
      flushPendingSave();
    };
    const onBeforeUnload = () => flushPendingSave();

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('focus', onWindowFocus);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('beforeunload', onBeforeUnload);

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('blur', onWindowBlur);
      window.removeEventListener('focus', onWindowFocus);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, [flushPendingSave]);

  // Detect external updates from another browser tab without auto-merging or duplicating rewards
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const onStorageChange = (event: StorageEvent) => {
      if (event.key !== SAVE_STORAGE_KEY || !event.newValue) {
        return;
      }
      const latest = readSaveEnvelopeFromStorage();
      if (!latest.ok || !latest.envelope) {
        return;
      }
      const env = latest.envelope;
      const incomingRevision = env.saveRevision ?? 0;
      if (
        env.lastWriterId !== tabWriterIdRef.current &&
        incomingRevision > revisionRef.current
      ) {
        conflictActiveRef.current = true;
        setConflictInfo({
          externalRevision: incomingRevision,
          externalSavedAtIso: env.savedAtIso,
          externalSummary: buildImportSaveSummary(env),
        });
        setSaveHealth('conflict');
        setSaveStatus('warning');
        setStatusMessage(
          'Another open tab updated your save. Open Settings to reload the newer save or keep this tab’s progress.',
        );
      }
    };

    window.addEventListener('storage', onStorageChange);
    return () => window.removeEventListener('storage', onStorageChange);
  }, []);

  const updateSettings = useCallback(
    (patch: Partial<PlayerSettings>) => {
      persistProfile(updatePlayerSettings(profileRef.current, patch));
    },
    [persistProfile],
  );

  const updateDisplayName = useCallback(
    (name: string) => {
      const result = tryUpdatePlayerDisplayName(profileRef.current, name);
      if (result.ok) {
        persistProfile(result.profile);
      }
      return {
        ok: result.ok,
        normalized: result.normalized,
        error: result.error,
      };
    },
    [persistProfile],
  );

  const updateCustomization = useCallback(
    (patch: Partial<ProfileCustomizationState>) => {
      const result = updateProfileCustomization(profileRef.current, patch);
      if (result.ok) {
        persistProfile(result.profile);
      }
      return {
        ok: result.ok,
        error: result.error,
      };
    },
    [persistProfile],
  );

  const dismissWelcomeOnboarding = useCallback(
    (options: { skipped?: boolean } = {}) => {
      persistProfile(dismissProfileWelcomeOnboarding(profileRef.current, options));
    },
    [persistProfile],
  );

  const completeModeTutorial = useCallback(
    (mode: GameMode) => {
      persistProfile(completeProfileModeTutorial(profileRef.current, mode));
    },
    [persistProfile],
  );

  const resetOnboarding = useCallback(() => {
    persistProfile(resetProfileOnboarding(profileRef.current));
  }, [persistProfile]);

  const chooseMode = useCallback(
    (mode: GameMode) => {
      persistProfile(setActiveGameMode(profileRef.current, mode));
    },
    [persistProfile],
  );

  const chooseLevel = useCallback(
    (mode: GameMode, levelNumber: number) => {
      persistProfile(selectModeLevel(profileRef.current, mode, levelNumber));
    },
    [persistProfile],
  );

  const toggleFavoriteLevel = useCallback(
    (mode: GameMode, levelNumber: number) => {
      const result = toggleProfileFavoriteLevel(profileRef.current, mode, levelNumber);
      if (!result.valid) {
        return { ok: false, favorited: false };
      }
      persistProfile(result.profile);
      return { ok: true, favorited: result.favorited };
    },
    [persistProfile],
  );

  const detectExternalConflictForWrite = useCallback((): boolean => {
    const latest = readSaveEnvelopeFromStorage();
    const externalRevision =
      latest.ok && latest.envelope?.saveRevision ? latest.envelope.saveRevision : 0;

    if (
      conflictActiveRef.current ||
      (latest.ok &&
        latest.envelope &&
        externalRevision > revisionRef.current &&
        latest.envelope.lastWriterId !== tabWriterIdRef.current)
    ) {
      if (!conflictActiveRef.current && latest.ok && latest.envelope) {
        conflictActiveRef.current = true;
        pendingFlushRef.current = true;
        setConflictInfo({
          externalRevision,
          externalSavedAtIso: latest.envelope.savedAtIso,
          externalSummary: buildImportSaveSummary(latest.envelope),
        });
        setSaveHealth('conflict');
        setSaveStatus('warning');
        setStatusMessage(
          'Another open tab updated your save. Open Settings to reload the newer save or keep this tab’s progress.',
        );
      }
      return true;
    }
    return false;
  }, []);

  const claimLevelMasteryTiers = useCallback(
    (
      mode: GameMode,
      levelNumber: number,
      tiers?: readonly ('bronze' | 'silver' | 'gold')[],
    ) => {
      if (detectExternalConflictForWrite()) {
        return {
          ok: false,
          claimedCount: 0,
          coinsAwarded: 0,
          xpAwarded: 0,
          profile: profileRef.current,
          reason: 'Save conflict detected in another open tab. Resolve it in Settings first.',
        };
      }
      const outcome = claimProfileLevelMasteryTiers(
        profileRef.current,
        mode,
        levelNumber,
        tiers,
      );
      if (outcome.ok) {
        persistProfile(outcome.profile);
      }
      return outcome;
    },
    [detectExternalConflictForWrite, persistProfile],
  );

  const claimAllLevelMasteryRewards = useCallback(() => {
    if (detectExternalConflictForWrite()) {
      return {
        ok: false,
        claimedCount: 0,
        coinsAwarded: 0,
        xpAwarded: 0,
        profile: profileRef.current,
        reason: 'Save conflict detected in another open tab. Resolve it in Settings first.',
      };
    }
    const outcome = claimAllProfileLevelMasteryRewards(profileRef.current);
    if (outcome.ok) {
      persistProfile(outcome.profile);
    }
    return outcome;
  }, [detectExternalConflictForWrite, persistProfile]);

  const completeWaterLevel = useCallback(
    (
      levelNumber: number,
      movesUsed: number,
      parMoves: number,
      completionTimeSeconds?: number | null,
      runIntegrity?: Partial<RunIntegrityFlags> | null,
      extraContainersAdded?: number,
    ) => {
      const outcome = completeWaterSortLevel(
        profileRef.current,
        levelNumber,
        movesUsed,
        parMoves,
        undefined,
        completionTimeSeconds,
        runIntegrity,
        extraContainersAdded,
      );
      if (detectExternalConflictForWrite()) {
        return {
          ...outcome,
          coinsAwarded: 0,
          firstClearCoinsAwarded: 0,
          starBonusCoinsAwarded: 0,
          achievementCoinsAwarded: 0,
          masteryCoinsAwarded: 0,
          xpAwarded: 0,
          profile: profileRef.current,
        };
      }
      persistProfile(outcome.profile);
      return outcome;
    },
    [detectExternalConflictForWrite, persistProfile],
  );

  const completeBallLevel = useCallback(
    (
      levelNumber: number,
      movesUsed: number,
      parMoves: number,
      completionTimeSeconds?: number | null,
      runIntegrity?: Partial<RunIntegrityFlags> | null,
      extraContainersAdded?: number,
    ) => {
      const outcome = completeBallSortLevel(
        profileRef.current,
        levelNumber,
        movesUsed,
        parMoves,
        undefined,
        completionTimeSeconds,
        runIntegrity,
        extraContainersAdded,
      );
      if (detectExternalConflictForWrite()) {
        return {
          ...outcome,
          coinsAwarded: 0,
          firstClearCoinsAwarded: 0,
          starBonusCoinsAwarded: 0,
          achievementCoinsAwarded: 0,
          masteryCoinsAwarded: 0,
          xpAwarded: 0,
          profile: profileRef.current,
        };
      }
      persistProfile(outcome.profile);
      return outcome;
    },
    [detectExternalConflictForWrite, persistProfile],
  );

  const completeDailyChallenge = useCallback(
    (dateKey: string, movesUsed: number): DailyChallengeCompletionOutcome => {
      const current = profileRef.current;
      const latest = readSaveEnvelopeFromStorage();
      const externalRevision =
        latest.ok && latest.envelope?.saveRevision ? latest.envelope.saveRevision : 0;

      if (
        conflictActiveRef.current ||
        (latest.ok &&
          latest.envelope &&
          externalRevision > revisionRef.current &&
          latest.envelope.lastWriterId !== tabWriterIdRef.current)
      ) {
        if (!conflictActiveRef.current && latest.ok && latest.envelope) {
          conflictActiveRef.current = true;
          pendingFlushRef.current = true;
          setConflictInfo({
            externalRevision,
            externalSavedAtIso: latest.envelope.savedAtIso,
            externalSummary: buildImportSaveSummary(latest.envelope),
          });
          setSaveHealth('conflict');
          setSaveStatus('warning');
          setStatusMessage(
            'Another open tab updated your save. Open Settings to reload the newer save or keep this tab’s progress.',
          );
        }
        return {
          ok: false,
          profile: current,
          dateKey,
          coinsAwarded: 0,
          alreadyClaimedToday: false,
          streakCount: current.dailyChallenge?.streakCount ?? 0,
          bestStreak: current.dailyChallenge?.bestStreak ?? 0,
          totalCompleted: current.dailyChallenge?.totalCompleted ?? 0,
          achievementCoinsAwarded: 0,
          newlyUnlockedAchievements: [],
          xpAwarded: 0,
          error:
            'Another open tab already updated your save. Open Settings to sync before claiming today’s Daily Challenge reward.',
          errorCode: 'save_conflict',
        };
      }

      const outcome = completeDailyChallengeInProfile(
        current,
        dateKey,
        movesUsed,
        undefined,
        getLocalDateKey(),
      );
      if (outcome.ok) {
        const persisted = persistProfile(outcome.profile);
        if (!persisted && conflictActiveRef.current) {
          return {
            ok: false,
            profile: current,
            dateKey,
            coinsAwarded: 0,
            alreadyClaimedToday: false,
            streakCount: current.dailyChallenge?.streakCount ?? 0,
            bestStreak: current.dailyChallenge?.bestStreak ?? 0,
            totalCompleted: current.dailyChallenge?.totalCompleted ?? 0,
            achievementCoinsAwarded: 0,
            newlyUnlockedAchievements: [],
            xpAwarded: 0,
            error:
              'Another open tab already updated your save. Open Settings to sync before claiming today’s Daily Challenge reward.',
            errorCode: 'save_conflict',
          };
        }
      }
      return outcome;
    },
    [persistProfile],
  );

  const claimDailyReward = useCallback(() => {
    const result = claimDailyRewardPure(profileRef.current);
    if (result.ok) {
      persistProfile(result.profile);
    }
    return result;
  }, [persistProfile]);

  const claimStarChest = useCallback(
    (chestId: string) => {
      const result = claimStarChestPure(profileRef.current, chestId);
      if (result.ok) {
        persistProfile(result.profile);
      }
      return result;
    },
    [persistProfile],
  );

  const checkExternalSaveConflict = useCallback((): boolean => {
    const latest = readSaveEnvelopeFromStorage();
    const externalRevision =
      latest.ok && latest.envelope?.saveRevision ? latest.envelope.saveRevision : 0;

    if (
      conflictActiveRef.current ||
      (latest.ok &&
        latest.envelope &&
        externalRevision > revisionRef.current &&
        latest.envelope.lastWriterId !== tabWriterIdRef.current)
    ) {
      if (!conflictActiveRef.current && latest.ok && latest.envelope) {
        conflictActiveRef.current = true;
        pendingFlushRef.current = true;
        setConflictInfo({
          externalRevision,
          externalSavedAtIso: latest.envelope.savedAtIso,
          externalSummary: buildImportSaveSummary(latest.envelope),
        });
        setSaveHealth('conflict');
        setSaveStatus('warning');
        setStatusMessage(
          'Another open tab updated your save. Open Settings to reload the newer save or keep this tab’s progress.',
        );
      }
      return true;
    }
    return false;
  }, []);

  const claimWeeklyObjective = useCallback(
    (objectiveId: string): WeeklyObjectiveClaimResult => {
      const current = profileRef.current;
      if (weeklyClaimInFlightRef.current) {
        return {
          ok: false,
          profile: current,
          objectiveId,
          coinsAwarded: 0,
          xpAwarded: 0,
          leveledUp: false,
          previousLevel: 1,
          currentLevel: 1,
          error: 'Claim already in progress. Please wait a moment.',
        };
      }
      if (checkExternalSaveConflict()) {
        return claimWeeklyObjectivePure(current, objectiveId, new Date(), {
          saveConflictDetected: true,
        });
      }

      weeklyClaimInFlightRef.current = true;
      try {
        const result = claimWeeklyObjectivePure(current, objectiveId, new Date());
        if (!result.ok) {
          return result;
        }
        const persisted = persistProfile(result.profile);
        if (!persisted) {
          profileRef.current = current;
          setProfile(current);
          return {
            ok: false,
            profile: current,
            objectiveId,
            coinsAwarded: 0,
            xpAwarded: 0,
            leveledUp: false,
            previousLevel: result.previousLevel,
            currentLevel: result.previousLevel,
            error: conflictActiveRef.current
              ? 'Another open tab updated your save. Open Settings to resolve the conflict before claiming.'
              : 'Could not save your reward locally. Please free storage space and try again.',
            errorCode: conflictActiveRef.current ? 'save_conflict' : undefined,
          };
        }
        return result;
      } finally {
        weeklyClaimInFlightRef.current = false;
      }
    },
    [checkExternalSaveConflict, persistProfile],
  );

  const claimWeeklyAllClear = useCallback((): WeeklyAllClearClaimResult => {
    const current = profileRef.current;
    if (weeklyClaimInFlightRef.current) {
      return {
        ok: false,
        profile: current,
        weekStartKey: '',
        coinsAwarded: 0,
        xpAwarded: 0,
        boostersAwarded: {},
        leveledUp: false,
        previousLevel: 1,
        currentLevel: 1,
        error: 'Claim already in progress. Please wait a moment.',
      };
    }
    if (checkExternalSaveConflict()) {
      return claimWeeklyAllClearPure(current, new Date(), {
        saveConflictDetected: true,
      });
    }

    weeklyClaimInFlightRef.current = true;
    try {
      const result = claimWeeklyAllClearPure(current, new Date());
      if (!result.ok) {
        return result;
      }
      const persisted = persistProfile(result.profile);
      if (!persisted) {
        profileRef.current = current;
        setProfile(current);
        return {
          ok: false,
          profile: current,
          weekStartKey: result.weekStartKey,
          coinsAwarded: 0,
          xpAwarded: 0,
          boostersAwarded: {},
          leveledUp: false,
          previousLevel: result.previousLevel,
          currentLevel: result.previousLevel,
          error: conflictActiveRef.current
            ? 'Another open tab updated your save. Open Settings to resolve the conflict before claiming.'
            : 'Could not save your bonus locally. Please free storage space and try again.',
          errorCode: conflictActiveRef.current ? 'save_conflict' : undefined,
        };
      }
      return result;
    } finally {
      weeklyClaimInFlightRef.current = false;
    }
  }, [checkExternalSaveConflict, persistProfile]);

  const startEndlessRun = useCallback(
    (mode: GameMode, customRunId?: string): boolean => {
      if (checkExternalSaveConflict()) return false;
      const current = profileRef.current;
      const next = startEndlessRunInProfile(current, mode, { runId: customRunId });
      if (next === current) return true;
      const persisted = persistProfile(next);
      if (!persisted) {
        profileRef.current = current;
        setProfile(current);
        return false;
      }
      return true;
    },
    [checkExternalSaveConflict, persistProfile],
  );

  const completeEndlessStage = useCallback(
    (mode: GameMode, input: EndlessStageCompletionInput): EndlessStageCompletionOutcome => {
      const current = profileRef.current;
      if (checkExternalSaveConflict()) {
        return {
          ok: false,
          profile: current,
          mode,
          completedStageIndex: input.stageIndex,
          nextStageIndex: input.stageIndex,
          nextSeed: input.seed,
          currentStreak: current.endless?.[mode].activeRun?.currentStreak ?? 0,
          bestStreak: current.endless?.[mode].bestStreak ?? 0,
          isNewBestStreak: false,
          totalCompleted: current.endless?.[mode].totalCompleted ?? 0,
          error:
            'Another open tab updated your save. Open Settings to sync before recording this Endless stage.',
        };
      }
      const outcome = completeEndlessStageInProfile(current, mode, input);
      if (!outcome.ok) return outcome;
      const persisted = persistProfile(outcome.profile);
      if (!persisted) {
        profileRef.current = current;
        setProfile(current);
        return {
          ok: false,
          profile: current,
          mode,
          completedStageIndex: input.stageIndex,
          nextStageIndex: input.stageIndex,
          nextSeed: input.seed,
          currentStreak: current.endless?.[mode].activeRun?.currentStreak ?? 0,
          bestStreak: current.endless?.[mode].bestStreak ?? 0,
          isNewBestStreak: false,
          totalCompleted: current.endless?.[mode].totalCompleted ?? 0,
          error: conflictActiveRef.current
            ? 'Another open tab updated your save. Open Settings to resolve the conflict.'
            : 'Could not save your Endless Mode progress locally.',
        };
      }
      return outcome;
    },
    [checkExternalSaveConflict, persistProfile],
  );

  const restartEndlessRun = useCallback(
    (mode: GameMode, customRunId?: string): boolean => {
      if (checkExternalSaveConflict()) return false;
      const current = profileRef.current;
      const next = restartEndlessRunInProfile(current, mode, { runId: customRunId });
      const persisted = persistProfile(next);
      if (!persisted) {
        profileRef.current = current;
        setProfile(current);
        return false;
      }
      return true;
    },
    [checkExternalSaveConflict, persistProfile],
  );

  const buyBooster = useCallback(
    (boosterId: BoosterId) => {
      const result = purchaseBoosterPure(profileRef.current, boosterId);
      if (result.ok) {
        persistProfile(result.profile);
      }
      return result;
    },
    [persistProfile],
  );

  const useBooster = useCallback(
    (boosterId: BoosterId) => {
      const result = consumeBoosterPure(profileRef.current, boosterId);
      if (result.ok) {
        persistProfile(result.profile);
      }
      return result;
    },
    [persistProfile],
  );

  const buyAndUseBooster = useCallback(
    (boosterId: BoosterId): BuyAndUseBoosterResult => {
      const purchase = purchaseBoosterPure(profileRef.current, boosterId);
      if (!purchase.ok) {
        return {
          ok: false,
          boosterId,
          price: purchase.price,
          profile: profileRef.current,
          error: purchase.error,
        };
      }
      const consumed = consumeBoosterPure(purchase.profile, boosterId);
      if (!consumed.ok) {
        persistProfile(purchase.profile);
        return {
          ok: false,
          boosterId,
          price: purchase.price,
          profile: purchase.profile,
          error: consumed.error,
        };
      }
      persistProfile(consumed.profile);
      return {
        ok: true,
        boosterId,
        price: purchase.price,
        profile: consumed.profile,
      };
    },
    [persistProfile],
  );

  const recordPlayTime = useCallback(
    (deltaSeconds: number) => {
      const next = recordActivePlayTime(profileRef.current, deltaSeconds);
      if (next !== profileRef.current) {
        persistProfile(next);
      }
    },
    [persistProfile],
  );

  const resetLocalProgress = useCallback(() => {
    const fresh = createDefaultPlayerProfile();
    clearAllActiveRuns();
    conflictActiveRef.current = false;
    setConflictInfo(null);
    persistProfile(fresh, { forceOverwrite: true });
    setStatusMessage('Local profile reset with a fresh Player ID.');
  }, [persistProfile]);

  const exportSaveData = useCallback(() => {
    const now = new Date();
    const filename = getSaveExportFilename(now);
    const content = serializeSaveExport(
      profileRef.current,
      revisionRef.current,
      now.toISOString(),
    );
    const downloaded = triggerSaveFileDownload(content, filename);
    if (downloaded) {
      setStatusMessage(`Exported local save backup (${filename}).`);
    }
    return {
      ok: downloaded,
      filename,
      content,
      error: downloaded ? undefined : 'Browser download could not be initiated.',
    };
  }, []);

  const previewImportSave = useCallback((rawText: string) => {
    return parseAndValidateImportedSave(rawText);
  }, []);

  const applyImportedSave = useCallback((rawText: string) => {
    const res = importSaveToStorage(rawText, undefined, tabWriterIdRef.current);
    if (!res.ok || !res.envelope) {
      return {
        ok: false,
        error: res.error ?? 'Could not validate imported save file.',
      };
    }

    clearAllActiveRuns();
    conflictActiveRef.current = false;
    pendingFlushRef.current = false;
    setConflictInfo(null);
    profileRef.current = res.envelope.profile;
    setProfile(res.envelope.profile);
    const nextRev = res.saveResult?.saveRevision ?? revisionRef.current + 1;
    revisionRef.current = nextRev;
    setSaveRevision(nextRev);
    setLastSavedAtIso(res.saveResult?.savedAtIso ?? res.envelope.savedAtIso);
    if (res.saveResult?.backupWritten) {
      setHasValidBackup(true);
    }
    setSaveHealth('saved');
    setSaveStatus('ready');
    setStatusMessage(
      `Imported save for ${res.envelope.profile.displayName} (${res.envelope.profile.coinBalance} coins).`,
    );

    return {
      ok: true,
      summary: res.summary,
    };
  }, []);

  const resolveConflictUseExternal = useCallback(() => {
    const reloaded = loadSavedProfile();
    if (!reloaded.ok && reloaded.source !== 'backup_recovered') {
      return false;
    }
    clearAllActiveRuns();
    conflictActiveRef.current = false;
    pendingFlushRef.current = false;
    setConflictInfo(null);
    profileRef.current = reloaded.profile;
    setProfile(reloaded.profile);
    revisionRef.current = reloaded.saveRevision;
    setSaveRevision(reloaded.saveRevision);
    setLastSavedAtIso(reloaded.savedAtIso ?? null);
    setHasValidBackup(reloaded.hasValidBackup);
    setSaveHealth('saved');
    setSaveStatus('ready');
    setStatusMessage('Reloaded newer local save from your other open tab.');
    return true;
  }, []);

  const resolveConflictKeepCurrent = useCallback(() => {
    conflictActiveRef.current = false;
    setConflictInfo(null);
    const saved = persistProfile(profileRef.current, { forceOverwrite: true });
    if (saved) {
      setStatusMessage('Kept this tab’s progress and updated your local save.');
    }
    return saved;
  }, [persistProfile]);

  const dismissStatusMessage = useCallback(() => {
    setStatusMessage(null);
  }, []);

  return {
    profile,
    saveStatus,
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
  };
}
