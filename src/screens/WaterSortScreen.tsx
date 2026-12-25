import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Grid3X3, Info, RotateCcw } from 'lucide-react';
import { soundService } from '../audio/soundService';
import { BoosterPurchaseModal } from '../components/game/BoosterPurchaseModal';
import { GameActionDock, type GameActionType } from '../components/game/GameActionDock';
import { GameHudBar } from '../components/game/GameHudBar';
import { PauseMenuModal } from '../components/game/PauseMenuModal';
import { LiveMasteryStrip } from '../components/mastery/LiveMasteryStrip';
import { ModeTutorialOverlay } from '../components/onboarding/ModeTutorialOverlay';
import {
  getLevelMasteryDefinition,
  getLevelMasteryRecord,
  getLiveMasteryStatuses,
} from '../profile/levelMastery';
import { getBoardPanelCosmeticClasses } from '../profile/gameplayCosmetics';
import { resolveCustomizationWithUnlocks } from '../profile/profileCustomization';
import { GameButton } from '../components/shared/GameButton';
import { GlassPanel } from '../components/shared/GlassPanel';
import { ModalDialog } from '../components/shared/ModalDialog';
import { ReducedMotionNotice } from '../components/shared/ReducedMotionNotice';
import {
  WaterSortBoardPreview,
  type ActivePourAnimation,
} from '../components/water-sort/WaterSortBoardPreview';
import { WaterSortVictoryModal } from '../components/water-sort/WaterSortVictoryModal';
import { shouldAutoOpenModeTutorial } from '../onboarding/onboardingConfig';
import type { BoosterConsumeResult } from '../economy/boosterService';
import {
  addExtraBottle,
  canAddExtraBottle,
  createInitialWaterSortState,
  encodeWaterBoardLayoutKey,
  findSuggestedMove,
  formatInvalidPourMessage,
  hasAnyValidWaterMove,
  isBottleCompleted,
  MAX_EXTRA_BOTTLES_PER_RUN,
  restartLevel,
  tapBottle,
  undoMove,
  type WaterSortMove,
  type WaterSortState,
} from '../game/water-sort/waterSortEngine';
import type { BuyAndUseBoosterResult } from '../hooks/useGameSave';
import { useEffectiveReducedMotion } from '../hooks/useEffectiveReducedMotion';
import {
  getLevelProgress,
  getSeededLevelDefinition,
  loadValidatedLevelDefinitionAsync,
  resolvePlayableWaterLevel,
  TOTAL_WATER_LEVELS,
} from '../progression/levelCatalog';
import { hasOpenModal } from '../components/shared/modalFocus';
import { validateGeneratedLevelConfiguration } from '../game/level-generation/levelValidator';
import {
  formatExtraContainerAllowance,
  formatSelectionFeedback,
  getActionAvailabilityInfo,
  getValidWaterDestinationIndices,
  shouldClearAnimationToken,
} from '../game/shared/gameplayFeedback';
import {
  getLiveStarPace,
  HintMoveCache,
  parseGameplayShortcut,
  parsePauseKeyAction,
  resolveArrowNavigationIndex,
  shouldIgnoreKeyboardShortcut,
} from '../game/shared/gameplayPolish';
import {
  computeWaterPourDurationMs,
  computeWaterVictoryDelayMs,
  resolveNextWaterPours,
  type ActiveWaterPourTransfer,
} from '../game/shared/transferAnimation';
import { useActivePlayTimeTracker } from '../hooks/useActivePlayTimeTracker';
import { elapsedMsToRecordSeconds } from '../profile/personalRecords';
import {
  clearActiveRun,
  loadActiveWaterRunWithMeta,
  saveActiveWaterRun,
} from '../storage/activeRunStorage';
import type { BoosterId } from '../types/economy';
import type { SeededLevelDefinition } from '../types/level';
import type { WaterSortCompletionOutcome } from '../systems/profileManager';
import { isLevelFavorited } from '../profile/favoriteLevels';
import {
  createCleanRunIntegrityFlags,
  formatDisqualifiedFlagsLabel,
  hasAnyIntegrityFlag,
  isRunEligibleForPerfect,
  markRunIntegrityFlag,
  sanitizeRunIntegrityFlags,
  type RunIntegrityFlagKey,
  type RunIntegrityFlags,
} from '../profile/perfectLevels';
import type { PlayerProfile } from '../types/profile';

interface WaterSortScreenProps {
  profile: PlayerProfile;
  onCompleteLevel: (
    levelNumber: number,
    movesUsed: number,
    parMoves: number,
    completionTimeSeconds?: number | null,
    runIntegrity?: RunIntegrityFlags | null,
    extraContainersAdded?: number,
  ) => WaterSortCompletionOutcome;
  onUseBooster: (boosterId: BoosterId) => BoosterConsumeResult;
  onBuyAndUseBooster: (boosterId: BoosterId) => BuyAndUseBoosterResult;
  onRecordPlayTime: (deltaSeconds: number) => void;
  onAdvanceToLevel: (levelNumber: number) => void;
  onToggleFavoriteLevel?: (levelNumber: number) => { ok: boolean; favorited: boolean };
  onOpenLevelSelect: () => void;
  onOpenSettings: () => void;
  onReturnMainMenu: () => void;
  onToggleMasterMute?: () => void;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  onPauseStateChange?: (paused: boolean) => void;
  autostartRequested?: boolean;
  tutorialOpenRequest?: number;
  onCompleteTutorial?: () => void;
}

export const WaterSortScreen: React.FC<WaterSortScreenProps> = ({
  profile,
  onCompleteLevel,
  onUseBooster,
  onBuyAndUseBooster,
  onRecordPlayTime,
  onAdvanceToLevel,
  onToggleFavoriteLevel,
  onOpenLevelSelect,
  onOpenSettings,
  onReturnMainMenu,
  onToggleMasterMute,
  isFullscreen = false,
  onToggleFullscreen,
  onPauseStateChange,
  autostartRequested = false,
  tutorialOpenRequest = 0,
  onCompleteTutorial,
}) => {
  const requestedLevel = profile.progression.water.currentLevel;
  const initialPlayableLevel = resolvePlayableWaterLevel(requestedLevel);

  const [activeLevelNumber, setActiveLevelNumber] = useState<number>(
    initialPlayableLevel,
  );
  const [overrideLevelDef, setOverrideLevelDef] =
    useState<SeededLevelDefinition | null>(null);
  const [isRetryingGeneration, setIsRetryingGeneration] = useState(false);

  const levelDef = useMemo(() => {
    if (overrideLevelDef && overrideLevelDef.levelNumber === activeLevelNumber) {
      return overrideLevelDef;
    }
    return getSeededLevelDefinition('water', activeLevelNumber);
  }, [activeLevelNumber, overrideLevelDef]);

  const savedLevelRecord = getLevelProgress(
    profile.progression.water,
    activeLevelNumber,
  );

  const boardValidation = useMemo(
    () =>
      validateGeneratedLevelConfiguration(levelDef.previewContainers ?? [], {
        mode: 'water',
        capacity: levelDef.capacity,
      }),
    [levelDef.capacity, levelDef.previewContainers],
  );
  const isPlayableBoard = Boolean(
    levelDef.hasPlayableConfiguration && boardValidation.valid,
  );

  const [{ initialGameState, restoredFromActiveRun, initialRunElapsedMs, initialRunFlags }] = useState(() => {
    const restored = isPlayableBoard
      ? loadActiveWaterRunWithMeta({
          playerId: profile.playerId,
          slot: 'water',
          levelNumber: levelDef.levelNumber,
          seed: levelDef.seed,
          capacity: levelDef.capacity,
          expectedStartingBottles: levelDef.previewContainers ?? [],
        })
      : null;

    const nextInitialState =
      restored?.state ??
      createInitialWaterSortState({
        levelNumber: levelDef.levelNumber,
        capacity: levelDef.capacity,
        bottles: levelDef.previewContainers ?? [],
      });

    return {
      initialGameState: nextInitialState,
      restoredFromActiveRun: restored !== null,
      initialRunElapsedMs: restored?.elapsedActiveMs ?? 0,
      initialRunFlags: sanitizeRunIntegrityFlags(
        restored?.runFlags,
        nextInitialState.extraBottlesAdded,
      ),
    };
  });

  const [gameState, setGameState] = useState<WaterSortState>(initialGameState);
  const [runIntegrityFlags, setRunIntegrityFlags] =
    useState<RunIntegrityFlags>(initialRunFlags);
  const resolvedCustomization = useMemo(
    () => resolveCustomizationWithUnlocks(profile, profile.customization),
    [profile],
  );
  const boardBackdropClass = getBoardPanelCosmeticClasses(
    resolvedCustomization.gameplayBackgroundId,
  );

  const [paused, setPaused] = useState(false);
  const [restartConfirmOpen, setRestartConfirmOpen] = useState(false);
  const [purchasePromptBooster, setPurchasePromptBooster] = useState<BoosterId | null>(
    null,
  );
  const [victoryOpen, setVictoryOpen] = useState(false);
  const [victoryOutcome, setVictoryOutcome] =
    useState<WaterSortCompletionOutcome | null>(null);
  const [tutorialOpen, setTutorialOpen] = useState<boolean>(
    () =>
      Boolean(levelDef.hasPlayableConfiguration && boardValidation.valid) &&
      (tutorialOpenRequest > 0 ||
        shouldAutoOpenModeTutorial(profile, 'water', {
          autostart: autostartRequested,
        })),
  );
  const [tutorialIsReplay, setTutorialIsReplay] = useState<boolean>(() =>
    Boolean(profile.onboarding?.waterTutorialCompleted),
  );
  const lastTutorialRequestRef = useRef<number>(tutorialOpenRequest);

  const [statusNote, setStatusNote] = useState<string>(() =>
    restoredFromActiveRun
      ? `Resumed Level ${levelDef.levelNumber} at ${initialGameState.moves} move${initialGameState.moves === 1 ? '' : 's'}.`
      : requestedLevel !== initialPlayableLevel
        ? `Adjusted Level ${requestedLevel} to playable Level ${initialPlayableLevel}.`
        : 'Tap a bottle to select its top liquid, then tap another bottle to pour.',
  );
  const [pouringMove, setPouringMove] = useState<ActivePourAnimation | null>(null);
  const [activePours, setActivePours] = useState<ActiveWaterPourTransfer[]>([]);
  const [invalidBottleIndex, setInvalidBottleIndex] = useState<number | null>(null);
  const [justCompletedIndex, setJustCompletedIndex] = useState<number | null>(null);
  const [hintMove, setHintMove] = useState<{ fromIndex: number; toIndex: number } | null>(
    null,
  );

  const pourTimersRef = useRef<Map<number, number>>(new Map());
  const invalidTimerRef = useRef<number | null>(null);
  const completeTimerRef = useRef<number | null>(null);
  const victoryTimerRef = useRef<number | null>(null);
  const pourTokenRef = useRef<number>(0);
  const invalidTokenRef = useRef<number>(0);
  const completeTokenRef = useRef<number>(0);
  const animKeyRef = useRef<number>(0);
  const purchaseInFlightRef = useRef<boolean>(false);
  const recordedWinForRunRef = useRef<boolean>(false);
  const hintCacheRef = useRef<HintMoveCache<WaterSortMove>>(new HintMoveCache(32));
  const gameStateRef = useRef<WaterSortState>(gameState);
  gameStateRef.current = gameState;
  const runIntegrityFlagsRef = useRef<RunIntegrityFlags>(runIntegrityFlags);
  runIntegrityFlagsRef.current = runIntegrityFlags;

  const markRunFlag = useCallback((flag: RunIntegrityFlagKey) => {
    const next = markRunIntegrityFlag(runIntegrityFlagsRef.current, flag);
    runIntegrityFlagsRef.current = next;
    setRunIntegrityFlags(next);
  }, []);

  const resetRunFlags = useCallback(() => {
    const clean = createCleanRunIntegrityFlags();
    runIntegrityFlagsRef.current = clean;
    setRunIntegrityFlags(clean);
  }, []);

  const reducedMotion = useEffectiveReducedMotion(profile.settings.reducedMotion);

  const clearPourTimers = useCallback(() => {
    pourTokenRef.current += 1;
    for (const timerId of pourTimersRef.current.values()) {
      window.clearTimeout(timerId);
    }
    pourTimersRef.current.clear();
  }, []);

  const clearTransientTimers = useCallback(() => {
    clearPourTimers();
    invalidTokenRef.current += 1;
    completeTokenRef.current += 1;
    if (invalidTimerRef.current !== null) {
      window.clearTimeout(invalidTimerRef.current);
      invalidTimerRef.current = null;
    }
    if (completeTimerRef.current !== null) {
      window.clearTimeout(completeTimerRef.current);
      completeTimerRef.current = null;
    }
    if (victoryTimerRef.current !== null) {
      window.clearTimeout(victoryTimerRef.current);
      victoryTimerRef.current = null;
    }
  }, [clearPourTimers]);

  useEffect(() => clearTransientTimers, [clearTransientTimers]);

  const handlePourComplete = useCallback((transferId: number) => {
    const timerId = pourTimersRef.current.get(transferId);
    if (timerId !== undefined) {
      window.clearTimeout(timerId);
      pourTimersRef.current.delete(transferId);
    }
    setActivePours((prev) =>
      prev.some((item) => item.id === transferId)
        ? prev.filter((item) => item.id !== transferId)
        : prev,
    );
  }, []);

  useEffect(() => {
    if (paused) {
      clearTransientTimers();
      setPouringMove(null);
      setActivePours([]);
      setInvalidBottleIndex(null);
      setJustCompletedIndex(null);
    }
  }, [clearTransientTimers, paused]);

  useEffect(() => {
    if (tutorialOpenRequest > lastTutorialRequestRef.current) {
      lastTutorialRequestRef.current = tutorialOpenRequest;
      setTutorialIsReplay(true);
      setTutorialOpen(true);
    }
  }, [tutorialOpenRequest]);

  const handleDismissTutorial = useCallback(() => {
    setTutorialOpen(false);
    onCompleteTutorial?.();
  }, [onCompleteTutorial]);

  const {
    flushNow: flushPlayTime,
    getRunElapsedMs,
    resetRunTimer,
  } = useActivePlayTimeTracker({
    active:
      isPlayableBoard &&
      !paused &&
      !tutorialOpen &&
      !restartConfirmOpen &&
      purchasePromptBooster === null &&
      !victoryOpen &&
      !gameState.isCompleted,
    onFlushPlayTime: onRecordPlayTime,
    initialRunElapsedMs,
  });

  useEffect(() => {
    if (!isPlayableBoard) return;
    const current = gameStateRef.current;
    if (current.isCompleted) {
      clearActiveRun('water');
      return;
    }
    if (
      current.moves > 0 ||
      current.extraBottlesAdded > 0 ||
      hasAnyIntegrityFlag(runIntegrityFlags)
    ) {
      saveActiveWaterRun({
        playerId: profile.playerId,
        slot: 'water',
        seed: levelDef.seed,
        state: current,
        elapsedActiveMs: getRunElapsedMs(),
        runFlags: runIntegrityFlags,
      });
    } else {
      clearActiveRun('water');
    }
  }, [
    gameState.bottles,
    gameState.extraBottlesAdded,
    gameState.isCompleted,
    gameState.moves,
    getRunElapsedMs,
    isPlayableBoard,
    levelDef.seed,
    profile.playerId,
    runIntegrityFlags,
  ]);

  const loadBoardForLevel = useCallback(
    (targetLevel: number) => {
      clearTransientTimers();
      clearActiveRun('water');
      const safeLevel = resolvePlayableWaterLevel(targetLevel);
      const def = getSeededLevelDefinition('water', safeLevel);
      const validation = validateGeneratedLevelConfiguration(
        def.previewContainers ?? [],
        { mode: 'water', capacity: def.capacity },
      );
      const playable = Boolean(def.hasPlayableConfiguration && validation.valid);

      recordedWinForRunRef.current = false;
      purchaseInFlightRef.current = false;
      resetRunTimer(0);
      resetRunFlags();
      setOverrideLevelDef(null);
      setActiveLevelNumber(safeLevel);
      setPouringMove(null);
      setActivePours([]);
      setInvalidBottleIndex(null);
      setJustCompletedIndex(null);
      setHintMove(null);
      setVictoryOpen(false);
      setVictoryOutcome(null);
      setRestartConfirmOpen(false);
      setPurchasePromptBooster(null);
      setPaused(false);
      setGameState(
        createInitialWaterSortState({
          levelNumber: def.levelNumber,
          capacity: def.capacity,
          bottles: def.previewContainers ?? [],
        }),
      );
      setStatusNote(
        playable
          ? `Level ${def.levelNumber} ready · Tap a bottle to select and pour matching colours.`
          : `Level ${def.levelNumber} could not be validated cleanly. Retry generation or switch levels.`,
      );
    },
    [clearTransientTimers, resetRunFlags, resetRunTimer],
  );

  const handleRetryGeneration = async () => {
    setIsRetryingGeneration(true);
    try {
      const nextDef = await loadValidatedLevelDefinitionAsync(
        'water',
        activeLevelNumber,
        true,
      );
      setOverrideLevelDef(nextDef);
      if (nextDef.hasPlayableConfiguration && nextDef.previewContainers) {
        recordedWinForRunRef.current = false;
        resetRunTimer(0);
        resetRunFlags();
        clearPourTimers();
        setActivePours([]);
        setPouringMove(null);
        setGameState(
          createInitialWaterSortState({
            levelNumber: nextDef.levelNumber,
            capacity: nextDef.capacity,
            bottles: nextDef.previewContainers,
          }),
        );
        setStatusNote(
          `Level ${nextDef.levelNumber} validated and ready · Tap a bottle to pour.`,
        );
      } else {
        setStatusNote(
          nextDef.generationError ??
            'Validation retry failed. Please select another playable level.',
        );
      }
    } finally {
      setIsRetryingGeneration(false);
    }
  };

  useEffect(() => {
    onPauseStateChange?.(paused);
  }, [paused, onPauseStateChange]);

  const completedIndices = useMemo(
    () =>
      gameState.bottles.map((bottle) =>
        isBottleCompleted(bottle, gameState.capacity),
      ),
    [gameState.bottles, gameState.capacity],
  );

  const validTargetIndices = useMemo(
    () =>
      isPlayableBoard && !gameState.isCompleted
        ? getValidWaterDestinationIndices(
            gameState.bottles,
            gameState.selectedBottleIndex,
            gameState.capacity,
          )
        : [],
    [gameState.bottles, gameState.capacity, gameState.isCompleted, gameState.selectedBottleIndex, isPlayableBoard],
  );

  const hasValidMoves = useMemo(
    () =>
      isPlayableBoard && !gameState.isCompleted
        ? hasAnyValidWaterMove(gameStateRef.current)
        : true,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [gameState.bottles, gameState.capacity, gameState.isCompleted, isPlayableBoard],
  );

  const getCachedSuggestedMove = useCallback((state: WaterSortState): WaterSortMove | null => {
    const key = encodeWaterBoardLayoutKey(state);
    const cached = hintCacheRef.current.get(key);
    if (cached.hit) {
      return cached.move;
    }
    const move = findSuggestedMove(state);
    hintCacheRef.current.set(key, move);
    return move;
  }, []);

  const handleBottleTap = useCallback(
    (bottleIndex: number) => {
      const current = gameStateRef.current;
      if (
        !isPlayableBoard ||
        current.isCompleted ||
        paused ||
        tutorialOpen ||
        restartConfirmOpen ||
        purchasePromptBooster !== null
      ) {
        return;
      }

      setHintMove(null);
      const result = tapBottle(current, bottleIndex);

      if (result.outcome === 'selected' || result.outcome === 'switched_selection') {
        soundService.play('select');
        soundService.pulseHaptic('light');
        setGameState(result.state);
        const topColor =
          result.state.bottles[bottleIndex]?.[result.state.bottles[bottleIndex].length - 1] ?? null;
        const targets = getValidWaterDestinationIndices(
          result.state.bottles,
          bottleIndex,
          result.state.capacity,
        );
        setStatusNote(
          formatSelectionFeedback({
            mode: 'water',
            containerIndex: bottleIndex,
            topColor,
            validTargetCount: targets.length,
            switched: result.outcome === 'switched_selection',
          }),
        );
        return;
      }

      if (result.outcome === 'deselected') {
        soundService.play('deselect');
        soundService.pulseHaptic('light');
        setGameState(result.state);
        setStatusNote('Selection cleared · Choose any bottle to pour.');
        return;
      }

      if (result.outcome === 'invalid_pour') {
        soundService.play('invalid');
        soundService.pulseHaptic('error');
        setGameState(result.state);
        const token = (invalidTokenRef.current += 1);
        setInvalidBottleIndex(bottleIndex);
        if (invalidTimerRef.current !== null) {
          window.clearTimeout(invalidTimerRef.current);
        }
        invalidTimerRef.current = window.setTimeout(
          () => {
            if (shouldClearAnimationToken(invalidTokenRef.current, token)) {
              setInvalidBottleIndex(null);
            }
          },
          reducedMotion ? 80 : 280,
        );
        setStatusNote(formatInvalidPourMessage(result.reason));
        return;
      }

      if (result.outcome === 'poured' && result.move) {
        const move = result.move;
        soundService.play('pour');
        soundService.pulseHaptic('light');
        const durationMs = computeWaterPourDurationMs(move.amount);
        setGameState(result.state);

        if (!reducedMotion) {
          const animKey = (animKeyRef.current += 1);
          const token = pourTokenRef.current;
          const nextTransfer: ActiveWaterPourTransfer = {
            id: animKey,
            fromIndex: move.fromIndex,
            toIndex: move.toIndex,
            color: move.color,
            amount: move.amount,
            capacity: result.state.capacity,
            sourceBeforeLayers: current.bottles[move.fromIndex],
            sourceAfterLayers: result.state.bottles[move.fromIndex],
            destBeforeLayers: current.bottles[move.toIndex],
            destAfterLayers: result.state.bottles[move.toIndex],
            durationMs,
          };
          setPouringMove(null);
          setActivePours((prev) => {
            const nextList = resolveNextWaterPours(prev, nextTransfer);
            const activeIds = new Set(nextList.map((item) => item.id));
            for (const [id, timerId] of pourTimersRef.current.entries()) {
              if (!activeIds.has(id)) {
                window.clearTimeout(timerId);
                pourTimersRef.current.delete(id);
              }
            }
            return nextList;
          });
          // Per-pour safety fallback in case requestAnimationFrame is throttled in a background tab.
          const fallbackTimerId = window.setTimeout(() => {
            pourTimersRef.current.delete(animKey);
            if (shouldClearAnimationToken(pourTokenRef.current, token)) {
              setActivePours((prev) =>
                prev.some((item) => item.id === animKey)
                  ? prev.filter((item) => item.id !== animKey)
                  : prev,
              );
            }
          }, durationMs + 220);
          pourTimersRef.current.set(animKey, fallbackTimerId);
        } else {
          clearPourTimers();
          setActivePours([]);
          setPouringMove(null);
        }

        if (result.state.isCompleted && !recordedWinForRunRef.current) {
          recordedWinForRunRef.current = true;
          clearActiveRun('water');
          const completionTimeSeconds = elapsedMsToRecordSeconds(getRunElapsedMs());
          flushPlayTime();
          const outcome = onCompleteLevel(
            levelDef.levelNumber,
            result.state.moves,
            levelDef.parMoves,
            completionTimeSeconds,
            runIntegrityFlagsRef.current,
            result.state.extraBottlesAdded,
          );
          setVictoryOutcome(outcome);
          setStatusNote(
            `Level ${levelDef.levelNumber} solved in ${result.state.moves} moves!`,
          );

          soundService.pulseHaptic('success');

          if (victoryTimerRef.current !== null) {
            window.clearTimeout(victoryTimerRef.current);
          }
          victoryTimerRef.current = window.setTimeout(
            () => {
              soundService.play('victory');
              setVictoryOpen(true);
            },
            computeWaterVictoryDelayMs(durationMs, reducedMotion),
          );
        } else {
          if (isBottleCompleted(result.state.bottles[move.toIndex], result.state.capacity)) {
            soundService.play('container_complete');
            if (!reducedMotion) {
              const token = (completeTokenRef.current += 1);
              setJustCompletedIndex(move.toIndex);
              if (completeTimerRef.current !== null) {
                window.clearTimeout(completeTimerRef.current);
              }
              completeTimerRef.current = window.setTimeout(() => {
                if (shouldClearAnimationToken(completeTokenRef.current, token)) {
                  setJustCompletedIndex(null);
                }
              }, Math.max(420, durationMs));
            }
          }
          setStatusNote(
            `Poured ${move.amount} unit${move.amount > 1 ? 's' : ''} from Bottle ${move.fromIndex + 1} to Bottle ${move.toIndex + 1}.`,
          );
        }
      }
    },
    [
      clearPourTimers,
      flushPlayTime,
      getRunElapsedMs,
      isPlayableBoard,
      levelDef.levelNumber,
      levelDef.parMoves,
      onCompleteLevel,
      paused,
      purchasePromptBooster,
      reducedMotion,
      restartConfirmOpen,
      tutorialOpen,
    ],
  );

  const executeRestart = useCallback(() => {
    clearTransientTimers();
    clearActiveRun('water');
    recordedWinForRunRef.current = false;
    resetRunTimer(0);
    resetRunFlags();
    setPouringMove(null);
    setActivePours([]);
    setInvalidBottleIndex(null);
    setJustCompletedIndex(null);
    setHintMove(null);
    setVictoryOpen(false);
    setVictoryOutcome(null);
    setRestartConfirmOpen(false);
    setPurchasePromptBooster(null);
    setPaused(false);
    setGameState((prev) => restartLevel(prev));
    setStatusNote(`Level ${levelDef.levelNumber} restarted from the beginning.`);
  }, [clearTransientTimers, levelDef.levelNumber, resetRunFlags, resetRunTimer]);

  const handleRequestRestart = () => {
    if (!isPlayableBoard) return;
    if ((gameState.moves > 0 || gameState.extraBottlesAdded > 0) && !gameState.isCompleted) {
      setPaused(false);
      setRestartConfirmOpen(true);
      return;
    }
    executeRestart();
  };

  const applyUndoAction = useCallback(
    (consumeFirst: boolean) => {
      const undoRes = undoMove(gameStateRef.current);
      if (!undoRes.undone) {
        setStatusNote('Nothing to undo yet.');
        return;
      }
      if (consumeFirst) {
        const consumed = onUseBooster('undo');
        if (!consumed.ok) {
          setPurchasePromptBooster('undo');
          return;
        }
      }
      markRunFlag('undo');
      soundService.play('undo');
      soundService.pulseHaptic('light');
      clearPourTimers();
      invalidTokenRef.current += 1;
      completeTokenRef.current += 1;
      setHintMove(null);
      setPouringMove(null);
      setActivePours([]);
      setInvalidBottleIndex(null);
      setJustCompletedIndex(null);
      setGameState(undoRes.state);
      setStatusNote(`Move undone · Back to ${undoRes.state.moves} moves.`);
    },
    [clearPourTimers, markRunFlag, onUseBooster],
  );

  const applyHintAction = useCallback(
    (consumeFirst: boolean) => {
      const suggestion = getCachedSuggestedMove(gameStateRef.current);
      if (!suggestion) {
        soundService.play('invalid');
        setHintMove(null);
        setStatusNote('No valid pours remain — try Undo, Extra Bottle, or Restart Level.');
        return;
      }
      if (consumeFirst) {
        const consumed = onUseBooster('hint');
        if (!consumed.ok) {
          setPurchasePromptBooster('hint');
          return;
        }
      }
      markRunFlag('hint');
      soundService.play('hint');
      soundService.pulseHaptic('light');
      setHintMove({
        fromIndex: suggestion.fromIndex,
        toIndex: suggestion.toIndex,
      });
      setStatusNote(
        `Hint: Pour Bottle ${suggestion.fromIndex + 1} → Bottle ${suggestion.toIndex + 1}.`,
      );
    },
    [getCachedSuggestedMove, markRunFlag, onUseBooster],
  );

  const applyExtraBottleAction = useCallback(
    (consumeFirst: boolean) => {
      const current = gameStateRef.current;
      const check = canAddExtraBottle(current);
      if (!check.allowed) {
        soundService.play('invalid');
        setStatusNote(
          check.reason === 'limit_reached'
            ? `Maximum ${MAX_EXTRA_BOTTLES_PER_RUN} extra bottles reached for this round.`
            : 'Level already completed.',
        );
        return;
      }
      if (consumeFirst) {
        const consumed = onUseBooster('extra_bottle');
        if (!consumed.ok) {
          setPurchasePromptBooster('extra_bottle');
          return;
        }
      }
      const addedRes = addExtraBottle(current);
      if (!addedRes.added || addedRes.newBottleIndex === null) {
        return;
      }
      markRunFlag('extra');
      soundService.play('extra_container');
      soundService.pulseHaptic('medium');
      clearPourTimers();
      setPouringMove(null);
      setActivePours([]);
      setInvalidBottleIndex(null);
      setHintMove(null);
      setGameState(addedRes.state);
      setStatusNote(
        `Extra Bottle added (Bottle ${addedRes.newBottleIndex + 1}) · Pour any top liquid inside.`,
      );
    },
    [clearPourTimers, markRunFlag, onUseBooster],
  );

  const handleConfirmBoosterPurchase = (boosterId: BoosterId) => {
    if (purchaseInFlightRef.current) return;
    purchaseInFlightRef.current = true;
    try {
      const current = gameStateRef.current;
      if (boosterId === 'undo' && (current.isCompleted || current.history.length === 0)) {
        setPurchasePromptBooster(null);
        return;
      }
      if (boosterId === 'hint' && (current.isCompleted || !getCachedSuggestedMove(current))) {
        setPurchasePromptBooster(null);
        setStatusNote('No valid pours remain — no coins spent.');
        return;
      }
      if (boosterId === 'extra_bottle' && !canAddExtraBottle(current).allowed) {
        setPurchasePromptBooster(null);
        return;
      }

      const res = onBuyAndUseBooster(boosterId);
      if (!res.ok) {
        setStatusNote(res.error ?? 'Could not purchase booster.');
        return;
      }

      setPurchasePromptBooster(null);
      if (boosterId === 'undo') applyUndoAction(false);
      else if (boosterId === 'hint') applyHintAction(false);
      else if (boosterId === 'extra_bottle') applyExtraBottleAction(false);
    } finally {
      purchaseInFlightRef.current = false;
    }
  };

  const handleRequestRestartRef = useRef<() => void>(() => {});
  handleRequestRestartRef.current = handleRequestRestart;

  const handleActionSelect = useCallback(
    (action: GameActionType) => {
      if (!isPlayableBoard) return;
      const current = gameStateRef.current;

      if (action === 'undo') {
        if (current.isCompleted) {
          setStatusNote('Level already completed — replay or continue to the next level.');
          return;
        }
        if (current.history.length === 0) {
          setStatusNote('Nothing to undo yet.');
          return;
        }
        if (profile.boosters.undo > 0) {
          applyUndoAction(true);
        } else {
          setPurchasePromptBooster('undo');
        }
        return;
      }

      if (action === 'restart') {
        handleRequestRestartRef.current();
        return;
      }

      if (action === 'hint') {
        if (current.isCompleted) return;
        const suggestion = getCachedSuggestedMove(current);
        if (!suggestion) {
          setHintMove(null);
          setStatusNote('No valid pours remain — try Undo, Extra Bottle, or Restart Level.');
          return;
        }
        if (profile.boosters.hint > 0) {
          applyHintAction(true);
        } else {
          setPurchasePromptBooster('hint');
        }
        return;
      }

      if (action === 'extra_container') {
        const check = canAddExtraBottle(current);
        if (!check.allowed) {
          setStatusNote(
            check.reason === 'limit_reached'
              ? `Maximum ${MAX_EXTRA_BOTTLES_PER_RUN} extra bottles reached for this round.`
              : 'Level already completed.',
          );
          return;
        }
        if (profile.boosters.extra_bottle > 0) {
          applyExtraBottleAction(true);
        } else {
          setPurchasePromptBooster('extra_bottle');
        }
      }
    },
    [
      applyExtraBottleAction,
      applyHintAction,
      applyUndoAction,
      getCachedSuggestedMove,
      isPlayableBoard,
      profile.boosters.extra_bottle,
      profile.boosters.hint,
      profile.boosters.undo,
    ],
  );

  const nextLevelNumber =
    activeLevelNumber < TOTAL_WATER_LEVELS ? activeLevelNumber + 1 : null;
  const nextLevelPlayable =
    nextLevelNumber !== null &&
    getSeededLevelDefinition('water', nextLevelNumber).hasPlayableConfiguration === true;

  const handleNextLevel = () => {
    if (!nextLevelNumber || !nextLevelPlayable) return;
    onAdvanceToLevel(nextLevelNumber);
    loadBoardForLevel(nextLevelNumber);
  };

  const handleActionSelectRef = useRef<(action: GameActionType) => void>(() => {});
  handleActionSelectRef.current = handleActionSelect;

  useEffect(() => {
    const onScreenKeyDown = (event: KeyboardEvent) => {
      const hasBlockingModal =
        victoryOpen || restartConfirmOpen || purchasePromptBooster !== null || tutorialOpen;
      const activeEl = document.activeElement;

      const pauseAction = parsePauseKeyAction(
        event,
        {
          paused,
          hasBlockingModal,
          hasOpenDialog: hasOpenModal() || paused || hasBlockingModal,
        },
        activeEl,
      );
      if (pauseAction === 'open_pause') {
        event.preventDefault();
        setPaused(true);
        return;
      }
      if (pauseAction === 'toggle_pause') {
        event.preventDefault();
        setPaused((prev) => !prev);
        return;
      }

      if (paused || hasBlockingModal || hasOpenModal()) {
        return;
      }

      if (
        (event.key === 'ArrowLeft' || event.key === 'ArrowRight') &&
        !shouldIgnoreKeyboardShortcut(event, activeEl) &&
        (activeEl === null ||
          activeEl === document.body ||
          activeEl === document.documentElement)
      ) {
        const nextIdx = resolveArrowNavigationIndex(
          event.key,
          null,
          gameStateRef.current.bottles.length,
        );
        if (nextIdx !== null) {
          const btn = document.querySelector<HTMLButtonElement>(
            `[data-testid="water-sort-board"] [data-container-index="${nextIdx}"]`,
          );
          if (btn) {
            event.preventDefault();
            btn.focus();
            return;
          }
        }
      }

      const action = parseGameplayShortcut(
        event,
        gameStateRef.current.bottles.length,
        activeEl,
      );
      if (!action) return;
      if (action.type === 'container') {
        handleBottleTap(action.index);
      } else if (action.type === 'undo') {
        handleActionSelectRef.current('undo');
      } else if (action.type === 'hint') {
        handleActionSelectRef.current('hint');
      } else if (action.type === 'restart') {
        handleActionSelectRef.current('restart');
      }
    };
    const onRequestPause = () => {
      const hasBlockingModal =
        victoryOpen ||
        restartConfirmOpen ||
        purchasePromptBooster !== null ||
        tutorialOpen ||
        hasOpenModal();
      if (!paused && !hasBlockingModal) {
        setPaused(true);
      }
    };
    window.addEventListener('keydown', onScreenKeyDown);
    window.addEventListener('csg:request-pause', onRequestPause);
    return () => {
      window.removeEventListener('keydown', onScreenKeyDown);
      window.removeEventListener('csg:request-pause', onRequestPause);
    };
  }, [
    handleBottleTap,
    paused,
    purchasePromptBooster,
    restartConfirmOpen,
    tutorialOpen,
    victoryOpen,
  ]);

  const bestMovesDisplay =
    victoryOutcome?.profile.progression.water.records[activeLevelNumber]?.bestMoves ??
    savedLevelRecord.bestMoves;
  const bestTimeDisplay =
    victoryOutcome?.profile.progression.water.records[activeLevelNumber]?.bestTimeSeconds ??
    savedLevelRecord.bestTimeSeconds ??
    null;
  const starPace = getLiveStarPace(gameState.moves, levelDef.parMoves);
  const canAddExtra = canAddExtraBottle(gameState).allowed;
  const actionAvailability = useMemo(
    () =>
      getActionAvailabilityInfo({
        mode: 'water',
        isPlayableBoard,
        isCompleted: gameState.isCompleted,
        historyLength: gameState.history.length,
        moves: gameState.moves,
        extraContainersAdded: gameState.extraBottlesAdded,
        maxExtraContainers: MAX_EXTRA_BOTTLES_PER_RUN,
        canAddExtra,
        hasValidMoves,
      }),
    [
      canAddExtra,
      gameState.extraBottlesAdded,
      gameState.history.length,
      gameState.isCompleted,
      gameState.moves,
      hasValidMoves,
      isPlayableBoard,
    ],
  );
  const extraAllowanceLabel = formatExtraContainerAllowance(
    'water',
    gameState.extraBottlesAdded,
    MAX_EXTRA_BOTTLES_PER_RUN,
  );
  const boardInteractionDisabled =
    gameState.isCompleted ||
    paused ||
    tutorialOpen ||
    restartConfirmOpen ||
    purchasePromptBooster !== null;

  const isCurrentLevelFavorited = isLevelFavorited(profile, 'water', levelDef.levelNumber);
  const perfectEligible = isRunEligibleForPerfect(
    runIntegrityFlags,
    gameState.extraBottlesAdded,
  );
  const perfectStatusLabel = perfectEligible
    ? `Perfect Badge eligible — clear in ≤ ${levelDef.parMoves} moves with no Undo, Hint, or Extra Bottle.`
    : `Perfect Badge unavailable (${formatDisqualifiedFlagsLabel(
        runIntegrityFlags,
        gameState.extraBottlesAdded,
      )}). Restart for a clean run.`;
  const liveMasteryStatuses = useMemo(() => {
    const def = getLevelMasteryDefinition('water', levelDef.levelNumber);
    const rec = getLevelMasteryRecord(profile, 'water', levelDef.levelNumber);
    return getLiveMasteryStatuses(
      def,
      rec,
      gameState.moves,
      runIntegrityFlags,
      gameState.extraBottlesAdded,
    );
  }, [gameState.extraBottlesAdded, gameState.moves, levelDef.levelNumber, profile, runIntegrityFlags]);
  const handleToggleCurrentFavorite = onToggleFavoriteLevel
    ? () => {
        onToggleFavoriteLevel(levelDef.levelNumber);
      }
    : undefined;

  return (
    <div className="flex-1 flex flex-col justify-between">
      <GameHudBar
        mode="water"
        levelNumber={levelDef.levelNumber}
        difficulty={levelDef.difficulty}
        moves={gameState.moves}
        coins={profile.coinBalance}
        masterMuted={profile.settings.masterMuted}
        isFullscreen={isFullscreen}
        isFavorited={isCurrentLevelFavorited}
        onToggleMute={onToggleMasterMute}
        onToggleFullscreen={onToggleFullscreen}
        onToggleFavorite={handleToggleCurrentFavorite}
        onOpenPause={() => setPaused(true)}
      />

      <main className="flex-1 w-full max-w-5xl mx-auto px-3 sm:px-6 flex flex-col items-center justify-center gap-2.5 sm:gap-3 py-1.5 animate-screen-enter">
        <GlassPanel
          subtle
          className="px-4 py-2.5 rounded-2xl flex items-center gap-2.5 max-w-xl w-full"
        >
          <Info className="w-4 h-4 text-sky-300 shrink-0" />
          <p
            role="status"
            aria-live="polite"
            className="text-xs sm:text-sm text-slate-200/90 leading-snug"
            data-testid="water-status-note"
          >
            {statusNote}
          </p>
        </GlassPanel>

        {isPlayableBoard && !gameState.isCompleted && !hasValidMoves && (
          <GlassPanel
            subtle
            className="px-4 py-3 rounded-2xl max-w-xl w-full border-amber-400/35 bg-amber-500/10 flex flex-wrap items-center justify-between gap-2.5"
            data-testid="water-dead-end-banner"
          >
            <p className="text-xs sm:text-sm text-amber-100 leading-snug">
              No valid pours remain on this board.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {gameState.history.length > 0 && (
                <GameButton
                  variant="secondary"
                  className="px-3 py-1.5 text-xs"
                  onClick={() => handleActionSelect('undo')}
                >
                  Undo Move
                </GameButton>
              )}
              {canAddExtraBottle(gameState).allowed && (
                <GameButton
                  variant="cyan"
                  className="px-3 py-1.5 text-xs"
                  onClick={() => handleActionSelect('extra_container')}
                >
                  + Extra Bottle
                </GameButton>
              )}
              <GameButton
                variant="ghost"
                className="px-3 py-1.5 text-xs"
                onClick={executeRestart}
              >
                Restart
              </GameButton>
            </div>
          </GlassPanel>
        )}

        <GlassPanel
          className={`w-full px-3 sm:px-8 py-3.5 sm:py-4 ${boardBackdropClass}`.trim()}
          data-gameplay-bg={resolvedCustomization.gameplayBackgroundId}
        >
          {isPlayableBoard ? (
            <>
              <WaterSortBoardPreview
                containers={gameState.bottles}
                capacity={gameState.capacity}
                showColorSymbols={profile.settings.colorblindLabels}
                selectedIndex={gameState.selectedBottleIndex}
                validTargetIndices={validTargetIndices}
                completedIndices={completedIndices}
                justCompletedIndex={justCompletedIndex}
                pouringMove={pouringMove}
                activePours={activePours}
                onPourComplete={handlePourComplete}
                invalidBottleIndex={invalidBottleIndex}
                hintMove={hintMove}
                reducedMotion={reducedMotion}
                disabled={boardInteractionDisabled}
                bottleStyleId={resolvedCustomization.waterBottleStyleId}
                onBottleTap={handleBottleTap}
              />
              <div className="text-center text-xs text-slate-300/75 pt-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
                <span>Seed {levelDef.seed}</span>
                <span aria-hidden="true">·</span>
                <span>{gameState.bottles.length} Bottles</span>
                <span aria-hidden="true">·</span>
                <span>Target Par {levelDef.parMoves} Moves</span>
                <span aria-hidden="true">·</span>
                <span className="text-sky-200/90" data-testid="water-star-pace">
                  {starPace.label}
                </span>
                {savedLevelRecord.bestMoves !== null && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-emerald-300">
                      Best {savedLevelRecord.bestMoves} Moves
                    </span>
                  </>
                )}
                {savedLevelRecord.completed && savedLevelRecord.perfect && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-amber-200 font-medium" data-testid="water-board-perfect-badge">
                      Perfect ✓
                    </span>
                  </>
                )}
              </div>
              <LiveMasteryStrip statuses={liveMasteryStatuses} testIdPrefix="water" />
              <p className="hidden sm:block text-center text-[11px] text-slate-300/85 pt-1.5">
                Keys: 1–0 Select · ←/→ Navigate · Enter/Space Pour · Z Undo · H Hint · R Restart · M Mute · P Pause · F Fullscreen
              </p>
              <ReducedMotionNotice settingReducedMotion={profile.settings.reducedMotion} />
              {gameState.isCompleted && !victoryOpen && (
                <div className="pt-3 flex justify-center">
                  <GameButton variant="cyan" onClick={() => setVictoryOpen(true)}>
                    View Level Results
                  </GameButton>
                </div>
              )}
            </>
          ) : (
            <div className="max-w-lg mx-auto text-center py-8 px-4 space-y-4">
              <h2 className="font-display text-2xl font-bold text-white">
                Level {levelDef.levelNumber} Validation Unavailable
              </h2>
              <p className="text-sm text-slate-300 leading-relaxed">
                {levelDef.generationError ??
                  boardValidation.reason ??
                  'This puzzle configuration could not be validated safely.'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <GameButton
                  variant="cyan"
                  disabled={isRetryingGeneration}
                  onClick={handleRetryGeneration}
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>{isRetryingGeneration ? 'Validating…' : 'Retry Generation'}</span>
                </GameButton>
                <GameButton
                  variant="secondary"
                  onClick={() => {
                    const playableFallback = resolvePlayableWaterLevel(1);
                    onAdvanceToLevel(playableFallback);
                    loadBoardForLevel(playableFallback);
                  }}
                >
                  <span>Play Available Level</span>
                </GameButton>
                <GameButton variant="ghost" onClick={onOpenLevelSelect}>
                  <Grid3X3 className="w-4 h-4" />
                  <span>Level Selection</span>
                </GameButton>
              </div>
            </div>
          )}
        </GlassPanel>
      </main>

      <GameActionDock
        mode="water"
        onActionSelect={handleActionSelect}
        boosterCounts={profile.boosters}
        disabledActions={actionAvailability.disabledActions}
        disabledReasons={actionAvailability.disabledReasons}
        hintActive={hintMove !== null}
        extraAllowanceLabel={extraAllowanceLabel}
      />

      <PauseMenuModal
        open={paused}
        mode="water"
        levelNumber={levelDef.levelNumber}
        movesCount={gameState.moves}
        parMoves={levelDef.parMoves}
        extraUsed={gameState.extraBottlesAdded}
        perfectEligible={perfectEligible}
        perfectStatusLabel={perfectStatusLabel}
        masteryStatuses={liveMasteryStatuses}
        isFavorited={isCurrentLevelFavorited}
        onToggleFavorite={handleToggleCurrentFavorite}
        onResume={() => setPaused(false)}
        onRestartPreview={handleRequestRestart}
        onOpenLevelSelect={() => {
          setPaused(false);
          onOpenLevelSelect();
        }}
        onOpenTutorial={() => {
          setPaused(false);
          setTutorialIsReplay(true);
          setTutorialOpen(true);
        }}
        onOpenSettings={() => {
          setPaused(false);
          onOpenSettings();
        }}
        onReturnMainMenu={() => {
          setPaused(false);
          onReturnMainMenu();
        }}
      />

      <ModalDialog
        open={restartConfirmOpen}
        title="Restart Level?"
        subtitle={`Level ${levelDef.levelNumber} · ${gameState.moves} move${gameState.moves === 1 ? '' : 's'} made`}
        onClose={() => setRestartConfirmOpen(false)}
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-300 leading-relaxed">
            This will reset all bottles back to the starting layout and clear your current undo history. Restarting is always free.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <GameButton
              variant="secondary"
              fullWidth
              className="px-3 text-sm"
              onClick={() => setRestartConfirmOpen(false)}
            >
              Keep Playing
            </GameButton>
            <GameButton
              variant="primary"
              fullWidth
              className="px-3 text-sm"
              onClick={executeRestart}
              data-testid="confirm-restart-btn"
            >
              <RotateCcw className="w-4 h-4 shrink-0" />
              <span>Restart Level</span>
            </GameButton>
          </div>
        </div>
      </ModalDialog>

      <BoosterPurchaseModal
        open={purchasePromptBooster !== null}
        boosterId={purchasePromptBooster}
        coinBalance={profile.coinBalance}
        modeVariant="cyan"
        actionVerb="buy_and_use"
        onConfirm={handleConfirmBoosterPurchase}
        onClose={() => setPurchasePromptBooster(null)}
      />

      <WaterSortVictoryModal
        open={victoryOpen}
        levelNumber={levelDef.levelNumber}
        nextLevelNumber={nextLevelNumber}
        nextLevelPlayable={nextLevelPlayable}
        movesUsed={gameState.moves}
        parMoves={levelDef.parMoves}
        bestMoves={bestMovesDisplay}
        completionTimeSeconds={victoryOutcome?.completionTimeSeconds ?? null}
        bestTimeSeconds={bestTimeDisplay}
        isNewBestMoves={Boolean(victoryOutcome?.isNewBestMoves)}
        isNewBestTime={Boolean(victoryOutcome?.isNewBestTime)}
        isFirstRecord={Boolean(victoryOutcome?.isFirstRecord)}
        starsEarned={victoryOutcome?.starsEarned ?? 1}
        coinsAwarded={victoryOutcome?.coinsAwarded ?? 0}
        firstClearCoinsAwarded={victoryOutcome?.firstClearCoinsAwarded ?? 0}
        starBonusCoinsAwarded={victoryOutcome?.starBonusCoinsAwarded ?? 0}
        xpAwarded={victoryOutcome?.xpAwarded ?? 0}
        leveledUp={victoryOutcome?.leveledUp ?? false}
        currentLevel={victoryOutcome?.currentLevel}
        newlyUnlockedAchievements={victoryOutcome?.newlyUnlockedAchievements}
        perfectEarnedThisRun={Boolean(victoryOutcome?.perfectEarnedThisRun)}
        isNewlyPerfect={Boolean(victoryOutcome?.isNewlyPerfect)}
        alreadyPerfect={Boolean(victoryOutcome?.alreadyPerfect)}
        perfectMissedReasons={victoryOutcome?.perfectMissedReasons}
        masteryOutcome={victoryOutcome?.masteryOutcome}
        isFavorited={isCurrentLevelFavorited}
        reducedMotion={reducedMotion}
        onToggleFavorite={handleToggleCurrentFavorite}
        onNextLevel={handleNextLevel}
        onReplay={executeRestart}
        onDismiss={() => setVictoryOpen(false)}
        onOpenLevelSelect={() => {
          setVictoryOpen(false);
          onOpenLevelSelect();
        }}
        onReturnMainMenu={() => {
          setVictoryOpen(false);
          onReturnMainMenu();
        }}
      />

      <ModeTutorialOverlay
        open={tutorialOpen}
        mode="water"
        colorblindLabels={profile.settings.colorblindLabels}
        reducedMotion={reducedMotion}
        isReplay={tutorialIsReplay}
        onComplete={handleDismissTutorial}
        onSkip={handleDismissTutorial}
      />
    </div>
  );
};
