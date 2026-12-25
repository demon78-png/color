import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Grid3X3, Info, RotateCcw } from 'lucide-react';
import { soundService } from '../audio/soundService';
import { BallSortBoardPreview } from '../components/ball-sort/BallSortBoardPreview';
import { BallSortVictoryModal } from '../components/ball-sort/BallSortVictoryModal';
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
import { shouldAutoOpenModeTutorial } from '../onboarding/onboardingConfig';
import type { BoosterConsumeResult } from '../economy/boosterService';
import {
  addExtraTube,
  canAddExtraTube,
  createInitialBallSortState,
  encodeBallBoardLayoutKey,
  findSuggestedBallMove,
  formatInvalidBallMoveMessage,
  hasAnyValidBallMove,
  isTubeCompleted,
  MAX_EXTRA_TUBES_PER_RUN,
  restartBallLevel,
  tapTube,
  undoBallMove,
  type BallSortMove,
  type BallSortState,
} from '../game/ball-sort/ballSortEngine';
import type { BuyAndUseBoosterResult } from '../hooks/useGameSave';
import { useEffectiveReducedMotion } from '../hooks/useEffectiveReducedMotion';
import {
  getLevelProgress,
  getSeededLevelDefinition,
  loadValidatedLevelDefinitionAsync,
  resolvePlayableBallLevel,
  TOTAL_BALL_LEVELS,
} from '../progression/levelCatalog';
import { hasOpenModal } from '../components/shared/modalFocus';
import { validateGeneratedLevelConfiguration } from '../game/level-generation/levelValidator';
import {
  formatExtraContainerAllowance,
  formatSelectionFeedback,
  getActionAvailabilityInfo,
  getValidBallDestinationIndices,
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
  BALL_TRANSFER_MAX_DURATION_MS,
  computeBallTransferDurationFromRects,
  computeBallTransferDurationMs,
  computeBallVictoryDelayMs,
  resolveNextBallTransfers,
  toBoardLocalRect,
  type ActiveBallTransfer,
} from '../game/shared/transferAnimation';
import { useActivePlayTimeTracker } from '../hooks/useActivePlayTimeTracker';
import { elapsedMsToRecordSeconds } from '../profile/personalRecords';
import {
  clearActiveRun,
  loadActiveBallRunWithMeta,
  saveActiveBallRun,
} from '../storage/activeRunStorage';
import type { BoosterId } from '../types/economy';
import type { SeededLevelDefinition } from '../types/level';
import type { LevelCompletionOutcome } from '../systems/profileManager';
import { PUZZLE_PALETTE } from '../types/game';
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

interface BallSortScreenProps {
  profile: PlayerProfile;
  onCompleteLevel: (
    levelNumber: number,
    movesUsed: number,
    parMoves: number,
    completionTimeSeconds?: number | null,
    runIntegrity?: RunIntegrityFlags | null,
    extraContainersAdded?: number,
  ) => LevelCompletionOutcome;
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

export const BallSortScreen: React.FC<BallSortScreenProps> = ({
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
  const requestedLevel = profile.progression.ball.currentLevel;
  const initialPlayableLevel = resolvePlayableBallLevel(requestedLevel);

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
    return getSeededLevelDefinition('ball', activeLevelNumber);
  }, [activeLevelNumber, overrideLevelDef]);

  const savedLevelRecord = getLevelProgress(
    profile.progression.ball,
    activeLevelNumber,
  );

  const boardValidation = useMemo(
    () =>
      validateGeneratedLevelConfiguration(levelDef.previewContainers ?? [], {
        mode: 'ball',
        capacity: levelDef.capacity,
      }),
    [levelDef.capacity, levelDef.previewContainers],
  );
  const isPlayableBoard = Boolean(
    levelDef.hasPlayableConfiguration && boardValidation.valid,
  );

  const [{ initialGameState, restoredFromActiveRun, initialRunElapsedMs, initialRunFlags }] = useState(() => {
    const restored = isPlayableBoard
      ? loadActiveBallRunWithMeta({
          playerId: profile.playerId,
          slot: 'ball',
          levelNumber: levelDef.levelNumber,
          seed: levelDef.seed,
          capacity: levelDef.capacity,
          expectedStartingTubes: levelDef.previewContainers ?? [],
        })
      : null;

    const nextInitialState =
      restored?.state ??
      createInitialBallSortState({
        levelNumber: levelDef.levelNumber,
        capacity: levelDef.capacity,
        tubes: levelDef.previewContainers ?? [],
      });

    return {
      initialGameState: nextInitialState,
      restoredFromActiveRun: restored !== null,
      initialRunElapsedMs: restored?.elapsedActiveMs ?? 0,
      initialRunFlags: sanitizeRunIntegrityFlags(
        restored?.runFlags,
        nextInitialState.extraTubesAdded,
      ),
    };
  });

  const [gameState, setGameState] = useState<BallSortState>(initialGameState);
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
    useState<LevelCompletionOutcome | null>(null);
  const [tutorialOpen, setTutorialOpen] = useState<boolean>(
    () =>
      Boolean(levelDef.hasPlayableConfiguration && boardValidation.valid) &&
      (tutorialOpenRequest > 0 ||
        shouldAutoOpenModeTutorial(profile, 'ball', {
          autostart: autostartRequested,
        })),
  );
  const [tutorialIsReplay, setTutorialIsReplay] = useState<boolean>(() =>
    Boolean(profile.onboarding?.ballTutorialCompleted),
  );
  const lastTutorialRequestRef = useRef<number>(tutorialOpenRequest);

  const [statusNote, setStatusNote] = useState<string>(() =>
    restoredFromActiveRun
      ? `Resumed Level ${levelDef.levelNumber} at ${initialGameState.moves} move${initialGameState.moves === 1 ? '' : 's'}.`
      : requestedLevel !== initialPlayableLevel
        ? `Adjusted Level ${requestedLevel} to playable Level ${initialPlayableLevel}.`
        : 'Tap a tube to lift its top ball, then tap an empty or matching tube to move.',
  );
  const [movedToIndex, setMovedToIndex] = useState<number | null>(null);
  const [moveAnimationKey, setMoveAnimationKey] = useState<number>(0);
  const [activeBallTransfers, setActiveBallTransfers] = useState<ActiveBallTransfer[]>([]);
  const [invalidTubeIndex, setInvalidTubeIndex] = useState<number | null>(null);
  const [justCompletedIndex, setJustCompletedIndex] = useState<number | null>(null);
  const [hintMove, setHintMove] = useState<{ fromIndex: number; toIndex: number } | null>(
    null,
  );

  const ballTransferTimersRef = useRef<Map<number, number>>(new Map());
  const invalidTimerRef = useRef<number | null>(null);
  const completeTimerRef = useRef<number | null>(null);
  const victoryTimerRef = useRef<number | null>(null);
  const moveTokenRef = useRef<number>(0);
  const invalidTokenRef = useRef<number>(0);
  const completeTokenRef = useRef<number>(0);
  const animKeyRef = useRef<number>(0);
  const purchaseInFlightRef = useRef<boolean>(false);
  const recordedWinForRunRef = useRef<boolean>(false);
  const hintCacheRef = useRef<HintMoveCache<BallSortMove>>(new HintMoveCache(32));
  const gameStateRef = useRef<BallSortState>(gameState);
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

  const clearBallTransferTimers = useCallback(() => {
    moveTokenRef.current += 1;
    for (const timerId of ballTransferTimersRef.current.values()) {
      window.clearTimeout(timerId);
    }
    ballTransferTimersRef.current.clear();
  }, []);

  const clearTransientTimers = useCallback(() => {
    clearBallTransferTimers();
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
  }, [clearBallTransferTimers]);

  useEffect(() => clearTransientTimers, [clearTransientTimers]);

  const handleBallTransferComplete = useCallback((transferId: number) => {
    const timerId = ballTransferTimersRef.current.get(transferId);
    if (timerId !== undefined) {
      window.clearTimeout(timerId);
      ballTransferTimersRef.current.delete(transferId);
    }
    setActiveBallTransfers((prev) =>
      prev.some((item) => item.id === transferId)
        ? prev.filter((item) => item.id !== transferId)
        : prev,
    );
  }, []);

  useEffect(() => {
    if (paused) {
      clearTransientTimers();
      setMovedToIndex(null);
      setActiveBallTransfers([]);
      setInvalidTubeIndex(null);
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
      clearActiveRun('ball');
      return;
    }
    if (
      current.moves > 0 ||
      current.extraTubesAdded > 0 ||
      hasAnyIntegrityFlag(runIntegrityFlags)
    ) {
      saveActiveBallRun({
        playerId: profile.playerId,
        slot: 'ball',
        seed: levelDef.seed,
        state: current,
        elapsedActiveMs: getRunElapsedMs(),
        runFlags: runIntegrityFlags,
      });
    } else {
      clearActiveRun('ball');
    }
  }, [
    gameState.extraTubesAdded,
    gameState.isCompleted,
    gameState.moves,
    gameState.tubes,
    getRunElapsedMs,
    isPlayableBoard,
    levelDef.seed,
    profile.playerId,
    runIntegrityFlags,
  ]);

  const loadBoardForLevel = useCallback(
    (targetLevel: number) => {
      clearTransientTimers();
      clearActiveRun('ball');
      const safeLevel = resolvePlayableBallLevel(targetLevel);
      const def = getSeededLevelDefinition('ball', safeLevel);
      const validation = validateGeneratedLevelConfiguration(
        def.previewContainers ?? [],
        { mode: 'ball', capacity: def.capacity },
      );
      const playable = Boolean(def.hasPlayableConfiguration && validation.valid);

      recordedWinForRunRef.current = false;
      purchaseInFlightRef.current = false;
      resetRunTimer(0);
      resetRunFlags();
      setOverrideLevelDef(null);
      setActiveLevelNumber(safeLevel);
      setMovedToIndex(null);
      setActiveBallTransfers([]);
      setInvalidTubeIndex(null);
      setJustCompletedIndex(null);
      setHintMove(null);
      setVictoryOpen(false);
      setVictoryOutcome(null);
      setRestartConfirmOpen(false);
      setPurchasePromptBooster(null);
      setPaused(false);
      setGameState(
        createInitialBallSortState({
          levelNumber: def.levelNumber,
          capacity: def.capacity,
          tubes: def.previewContainers ?? [],
        }),
      );
      setStatusNote(
        playable
          ? `Level ${def.levelNumber} ready · Tap a tube to lift and move matching balls.`
          : `Level ${def.levelNumber} could not be validated cleanly. Retry generation or switch levels.`,
      );
    },
    [clearTransientTimers, resetRunFlags, resetRunTimer],
  );

  const handleRetryGeneration = async () => {
    setIsRetryingGeneration(true);
    try {
      const nextDef = await loadValidatedLevelDefinitionAsync(
        'ball',
        activeLevelNumber,
        true,
      );
      setOverrideLevelDef(nextDef);
      if (nextDef.hasPlayableConfiguration && nextDef.previewContainers) {
        recordedWinForRunRef.current = false;
        resetRunTimer(0);
        resetRunFlags();
        clearBallTransferTimers();
        setActiveBallTransfers([]);
        setMovedToIndex(null);
        setGameState(
          createInitialBallSortState({
            levelNumber: nextDef.levelNumber,
            capacity: nextDef.capacity,
            tubes: nextDef.previewContainers,
          }),
        );
        setStatusNote(
          `Level ${nextDef.levelNumber} validated and ready · Tap a tube to move.`,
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
      gameState.tubes.map((tube) => isTubeCompleted(tube, gameState.capacity)),
    [gameState.tubes, gameState.capacity],
  );

  const validTargetIndices = useMemo(
    () =>
      isPlayableBoard && !gameState.isCompleted
        ? getValidBallDestinationIndices(
            gameState.tubes,
            gameState.selectedTubeIndex,
            gameState.capacity,
          )
        : [],
    [gameState.capacity, gameState.isCompleted, gameState.selectedTubeIndex, gameState.tubes, isPlayableBoard],
  );

  const hasValidMoves = useMemo(
    () =>
      isPlayableBoard && !gameState.isCompleted
        ? hasAnyValidBallMove(gameStateRef.current)
        : true,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [gameState.capacity, gameState.isCompleted, gameState.tubes, isPlayableBoard],
  );

  const getCachedSuggestedMove = useCallback((state: BallSortState): BallSortMove | null => {
    const key = encodeBallBoardLayoutKey(state);
    const cached = hintCacheRef.current.get(key);
    if (cached.hit) {
      return cached.move;
    }
    const move = findSuggestedBallMove(state);
    hintCacheRef.current.set(key, move);
    return move;
  }, []);

  const handleTubeTap = useCallback(
    (tubeIndex: number) => {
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
      const result = tapTube(current, tubeIndex);

      if (result.outcome === 'selected' || result.outcome === 'switched_selection') {
        soundService.play('select');
        soundService.pulseHaptic('light');
        setGameState(result.state);
        const topColor =
          result.state.tubes[tubeIndex]?.[result.state.tubes[tubeIndex].length - 1] ?? null;
        const targets = getValidBallDestinationIndices(
          result.state.tubes,
          tubeIndex,
          result.state.capacity,
        );
        setStatusNote(
          formatSelectionFeedback({
            mode: 'ball',
            containerIndex: tubeIndex,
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
        setStatusNote('Selection cleared · Choose any tube to move a ball.');
        return;
      }

      if (result.outcome === 'invalid_move') {
        soundService.play('invalid');
        soundService.pulseHaptic('error');
        setGameState(result.state);
        const token = (invalidTokenRef.current += 1);
        setInvalidTubeIndex(tubeIndex);
        if (invalidTimerRef.current !== null) {
          window.clearTimeout(invalidTimerRef.current);
        }
        invalidTimerRef.current = window.setTimeout(
          () => {
            if (shouldClearAnimationToken(invalidTokenRef.current, token)) {
              setInvalidTubeIndex(null);
            }
          },
          reducedMotion ? 80 : 280,
        );
        setStatusNote(formatInvalidBallMoveMessage(result.reason));
        return;
      }

      if (result.outcome === 'moved' && result.move) {
        const move = result.move;
        soundService.play('ball_move');
        soundService.pulseHaptic('light');
        const distanceEstimatePx = Math.abs(move.toIndex - move.fromIndex) * 98;
        let durationMs = computeBallTransferDurationMs(distanceEstimatePx);
        const boardEl = document.querySelector<HTMLElement>('[data-testid="ball-sort-board"]');
        if (boardEl) {
          const srcSvg = boardEl.querySelector<SVGSVGElement>(
            `[data-container-index="${move.fromIndex}"] svg`,
          );
          const dstSvg = boardEl.querySelector<SVGSVGElement>(
            `[data-container-index="${move.toIndex}"] svg`,
          );
          if (srcSvg && dstSvg) {
            const boardRect = boardEl.getBoundingClientRect();
            const layoutW = boardEl.clientWidth || boardEl.offsetWidth;
            const layoutH = boardEl.clientHeight || boardEl.offsetHeight;
            const localSrc = toBoardLocalRect(boardRect, srcSvg.getBoundingClientRect(), layoutW, layoutH);
            const localDst = toBoardLocalRect(boardRect, dstSvg.getBoundingClientRect(), layoutW, layoutH);
            if (localSrc && localDst) {
              durationMs = computeBallTransferDurationFromRects(localSrc, localDst);
            }
          }
        }
        setGameState(result.state);

        if (!reducedMotion) {
          const animKey = (animKeyRef.current += 1);
          const token = moveTokenRef.current;
          const nextTransfer: ActiveBallTransfer = {
            id: animKey,
            fromIndex: move.fromIndex,
            toIndex: move.toIndex,
            color: move.color,
            capacity: result.state.capacity,
            fromBallIndex: Math.max(0, current.tubes[move.fromIndex].length - 1),
            toBallIndex: Math.max(0, result.state.tubes[move.toIndex].length - 1),
            wasSourceSelected: current.selectedTubeIndex === move.fromIndex,
            durationMs,
          };
          setMoveAnimationKey(animKey);
          setMovedToIndex(null);
          setActiveBallTransfers((prev) => {
            const nextList = resolveNextBallTransfers(prev, nextTransfer);
            const activeIds = new Set(nextList.map((item) => item.id));
            for (const [id, timerId] of ballTransferTimersRef.current.entries()) {
              if (!activeIds.has(id)) {
                window.clearTimeout(timerId);
                ballTransferTimersRef.current.delete(id);
              }
            }
            return nextList;
          });
          // Safety fallback in case requestAnimationFrame is throttled in a background tab.
          // Uses the max possible measured Euclidean duration so wrapped-row jumps never time out early.
          const fallbackDelayMs = Math.max(durationMs, BALL_TRANSFER_MAX_DURATION_MS) + 220;
          const timerId = window.setTimeout(() => {
            ballTransferTimersRef.current.delete(animKey);
            if (shouldClearAnimationToken(moveTokenRef.current, token)) {
              setActiveBallTransfers((prev) =>
                prev.some((item) => item.id === animKey)
                  ? prev.filter((item) => item.id !== animKey)
                  : prev,
              );
            }
          }, fallbackDelayMs);
          ballTransferTimersRef.current.set(animKey, timerId);
        } else {
          clearBallTransferTimers();
          setActiveBallTransfers([]);
          setMovedToIndex(null);
        }

        if (result.state.isCompleted && !recordedWinForRunRef.current) {
          recordedWinForRunRef.current = true;
          clearActiveRun('ball');
          const completionTimeSeconds = elapsedMsToRecordSeconds(getRunElapsedMs());
          flushPlayTime();
          const outcome = onCompleteLevel(
            levelDef.levelNumber,
            result.state.moves,
            levelDef.parMoves,
            completionTimeSeconds,
            runIntegrityFlagsRef.current,
            result.state.extraTubesAdded,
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
            computeBallVictoryDelayMs(durationMs, reducedMotion),
          );
        } else {
          if (isTubeCompleted(result.state.tubes[move.toIndex], result.state.capacity)) {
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
          const colorName = PUZZLE_PALETTE[move.color].label;
          setStatusNote(
            `Moved ${colorName} ball from Tube ${move.fromIndex + 1} to Tube ${move.toIndex + 1}.`,
          );
        }
      }
    },
    [
      clearBallTransferTimers,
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
    clearActiveRun('ball');
    recordedWinForRunRef.current = false;
    resetRunTimer(0);
    resetRunFlags();
    setMovedToIndex(null);
    setActiveBallTransfers([]);
    setInvalidTubeIndex(null);
    setJustCompletedIndex(null);
    setHintMove(null);
    setVictoryOpen(false);
    setVictoryOutcome(null);
    setRestartConfirmOpen(false);
    setPurchasePromptBooster(null);
    setPaused(false);
    setGameState((prev) => restartBallLevel(prev));
    setStatusNote(`Level ${levelDef.levelNumber} restarted from the beginning.`);
  }, [clearTransientTimers, levelDef.levelNumber, resetRunFlags, resetRunTimer]);

  const handleRequestRestart = () => {
    if (!isPlayableBoard) return;
    if ((gameState.moves > 0 || gameState.extraTubesAdded > 0) && !gameState.isCompleted) {
      setPaused(false);
      setRestartConfirmOpen(true);
      return;
    }
    executeRestart();
  };

  const applyUndoAction = useCallback(
    (consumeFirst: boolean) => {
      const undoRes = undoBallMove(gameStateRef.current);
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
      clearBallTransferTimers();
      invalidTokenRef.current += 1;
      completeTokenRef.current += 1;
      setHintMove(null);
      setMovedToIndex(null);
      setActiveBallTransfers([]);
      setInvalidTubeIndex(null);
      setJustCompletedIndex(null);
      setGameState(undoRes.state);
      setStatusNote(`Move undone · Back to ${undoRes.state.moves} moves.`);
    },
    [clearBallTransferTimers, markRunFlag, onUseBooster],
  );

  const applyHintAction = useCallback(
    (consumeFirst: boolean) => {
      const suggestion = getCachedSuggestedMove(gameStateRef.current);
      if (!suggestion) {
        soundService.play('invalid');
        setHintMove(null);
        setStatusNote('No valid moves remain — try Undo, Extra Tube, or Restart Level.');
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
        `Hint: Move Tube ${suggestion.fromIndex + 1} → Tube ${suggestion.toIndex + 1}.`,
      );
    },
    [getCachedSuggestedMove, markRunFlag, onUseBooster],
  );

  const applyExtraTubeAction = useCallback(
    (consumeFirst: boolean) => {
      const current = gameStateRef.current;
      const check = canAddExtraTube(current);
      if (!check.allowed) {
        soundService.play('invalid');
        setStatusNote(
          check.reason === 'limit_reached'
            ? `Maximum ${MAX_EXTRA_TUBES_PER_RUN} extra tubes reached for this round.`
            : 'Level already completed.',
        );
        return;
      }
      if (consumeFirst) {
        const consumed = onUseBooster('extra_tube');
        if (!consumed.ok) {
          setPurchasePromptBooster('extra_tube');
          return;
        }
      }
      const addedRes = addExtraTube(current);
      if (!addedRes.added || addedRes.newTubeIndex === null) {
        return;
      }
      markRunFlag('extra');
      soundService.play('extra_container');
      soundService.pulseHaptic('medium');
      clearBallTransferTimers();
      setMovedToIndex(null);
      setActiveBallTransfers([]);
      setInvalidTubeIndex(null);
      setHintMove(null);
      setGameState(addedRes.state);
      setStatusNote(
        `Extra Tube added (Tube ${addedRes.newTubeIndex + 1}) · Move any top ball inside.`,
      );
    },
    [clearBallTransferTimers, markRunFlag, onUseBooster],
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
        setStatusNote('No valid moves remain — no coins spent.');
        return;
      }
      if (boosterId === 'extra_tube' && !canAddExtraTube(current).allowed) {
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
      else if (boosterId === 'extra_tube') applyExtraTubeAction(false);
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
          setStatusNote('Level already completed — replay or open Level Selection.');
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
          setStatusNote('No valid moves remain — try Undo, Extra Tube, or Restart Level.');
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
        const check = canAddExtraTube(current);
        if (!check.allowed) {
          setStatusNote(
            check.reason === 'limit_reached'
              ? `Maximum ${MAX_EXTRA_TUBES_PER_RUN} extra tubes reached for this round.`
              : 'Level already completed.',
          );
          return;
        }
        if (profile.boosters.extra_tube > 0) {
          applyExtraTubeAction(true);
        } else {
          setPurchasePromptBooster('extra_tube');
        }
      }
    },
    [
      applyExtraTubeAction,
      applyHintAction,
      applyUndoAction,
      getCachedSuggestedMove,
      isPlayableBoard,
      profile.boosters.extra_tube,
      profile.boosters.hint,
      profile.boosters.undo,
    ],
  );

  const nextLevelNumber =
    activeLevelNumber < TOTAL_BALL_LEVELS ? activeLevelNumber + 1 : null;
  const nextLevelPlayable =
    nextLevelNumber !== null &&
    getSeededLevelDefinition('ball', nextLevelNumber).hasPlayableConfiguration === true;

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
          gameStateRef.current.tubes.length,
        );
        if (nextIdx !== null) {
          const btn = document.querySelector<HTMLButtonElement>(
            `[data-testid="ball-sort-board"] [data-container-index="${nextIdx}"]`,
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
        gameStateRef.current.tubes.length,
        activeEl,
      );
      if (!action) return;
      if (action.type === 'container') {
        handleTubeTap(action.index);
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
    handleTubeTap,
    paused,
    purchasePromptBooster,
    restartConfirmOpen,
    tutorialOpen,
    victoryOpen,
  ]);

  const bestMovesDisplay =
    victoryOutcome?.profile.progression.ball.records[activeLevelNumber]?.bestMoves ??
    savedLevelRecord.bestMoves;
  const bestTimeDisplay =
    victoryOutcome?.profile.progression.ball.records[activeLevelNumber]?.bestTimeSeconds ??
    savedLevelRecord.bestTimeSeconds ??
    null;
  const starPace = getLiveStarPace(gameState.moves, levelDef.parMoves);
  const canAddExtra = canAddExtraTube(gameState).allowed;
  const actionAvailability = useMemo(
    () =>
      getActionAvailabilityInfo({
        mode: 'ball',
        isPlayableBoard,
        isCompleted: gameState.isCompleted,
        historyLength: gameState.history.length,
        moves: gameState.moves,
        extraContainersAdded: gameState.extraTubesAdded,
        maxExtraContainers: MAX_EXTRA_TUBES_PER_RUN,
        canAddExtra,
        hasValidMoves,
      }),
    [
      canAddExtra,
      gameState.extraTubesAdded,
      gameState.history.length,
      gameState.isCompleted,
      gameState.moves,
      hasValidMoves,
      isPlayableBoard,
    ],
  );
  const extraAllowanceLabel = formatExtraContainerAllowance(
    'ball',
    gameState.extraTubesAdded,
    MAX_EXTRA_TUBES_PER_RUN,
  );
  const boardInteractionDisabled =
    gameState.isCompleted ||
    paused ||
    tutorialOpen ||
    restartConfirmOpen ||
    purchasePromptBooster !== null;

  const isCurrentLevelFavorited = isLevelFavorited(profile, 'ball', levelDef.levelNumber);
  const perfectEligible = isRunEligibleForPerfect(
    runIntegrityFlags,
    gameState.extraTubesAdded,
  );
  const perfectStatusLabel = perfectEligible
    ? `Perfect Badge eligible — clear in ≤ ${levelDef.parMoves} moves with no Undo, Hint, or Extra Tube.`
    : `Perfect Badge unavailable (${formatDisqualifiedFlagsLabel(
        runIntegrityFlags,
        gameState.extraTubesAdded,
      )}). Restart for a clean run.`;
  const liveMasteryStatuses = useMemo(() => {
    const def = getLevelMasteryDefinition('ball', levelDef.levelNumber);
    const rec = getLevelMasteryRecord(profile, 'ball', levelDef.levelNumber);
    return getLiveMasteryStatuses(
      def,
      rec,
      gameState.moves,
      runIntegrityFlags,
      gameState.extraTubesAdded,
    );
  }, [gameState.extraTubesAdded, gameState.moves, levelDef.levelNumber, profile, runIntegrityFlags]);
  const handleToggleCurrentFavorite = onToggleFavoriteLevel
    ? () => {
        onToggleFavoriteLevel(levelDef.levelNumber);
      }
    : undefined;

  return (
    <div className="flex-1 flex flex-col justify-between">
      <GameHudBar
        mode="ball"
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
          <Info className="w-4 h-4 text-purple-300 shrink-0" />
          <p
            role="status"
            aria-live="polite"
            className="text-xs sm:text-sm text-slate-200/90 leading-snug"
            data-testid="ball-status-note"
          >
            {statusNote}
          </p>
        </GlassPanel>

        {isPlayableBoard && !gameState.isCompleted && !hasValidMoves && (
          <GlassPanel
            subtle
            className="px-4 py-3 rounded-2xl max-w-xl w-full border-amber-400/35 bg-amber-500/10 flex flex-wrap items-center justify-between gap-2.5"
            data-testid="ball-dead-end-banner"
          >
            <p className="text-xs sm:text-sm text-amber-100 leading-snug">
              No valid moves remain on this board.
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
              {canAddExtraTube(gameState).allowed && (
                <GameButton
                  variant="violet"
                  className="px-3 py-1.5 text-xs"
                  onClick={() => handleActionSelect('extra_container')}
                >
                  + Extra Tube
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
              <BallSortBoardPreview
                containers={gameState.tubes}
                capacity={gameState.capacity}
                showColorSymbols={profile.settings.colorblindLabels}
                selectedIndex={gameState.selectedTubeIndex}
                validTargetIndices={validTargetIndices}
                completedIndices={completedIndices}
                justCompletedIndex={justCompletedIndex}
                movedToIndex={movedToIndex}
                moveAnimationKey={moveAnimationKey}
                activeBallTransfers={activeBallTransfers}
                onBallTransferComplete={handleBallTransferComplete}
                invalidTubeIndex={invalidTubeIndex}
                hintMove={hintMove}
                reducedMotion={reducedMotion}
                disabled={boardInteractionDisabled}
                tubeStyleId={resolvedCustomization.ballTubeStyleId}
                ballSkinId={resolvedCustomization.ballSkinId}
                onTubeTap={handleTubeTap}
              />
              <div className="text-center text-xs text-slate-300/75 pt-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
                <span>Seed {levelDef.seed}</span>
                <span aria-hidden="true">·</span>
                <span>{gameState.tubes.length} Tubes</span>
                <span aria-hidden="true">·</span>
                <span>Target Par {levelDef.parMoves} Moves</span>
                <span aria-hidden="true">·</span>
                <span className="text-purple-200/90" data-testid="ball-star-pace">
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
                    <span className="text-amber-200 font-medium" data-testid="ball-board-perfect-badge">
                      Perfect ✓
                    </span>
                  </>
                )}
              </div>
              <LiveMasteryStrip statuses={liveMasteryStatuses} testIdPrefix="ball" />
              <p className="hidden sm:block text-center text-[11px] text-slate-300/85 pt-1.5">
                Keys: 1–0 Select · ←/→ Navigate · Enter/Space Move · Z Undo · H Hint · R Restart · M Mute · P Pause · F Fullscreen
              </p>
              <ReducedMotionNotice settingReducedMotion={profile.settings.reducedMotion} />
              {gameState.isCompleted && !victoryOpen && (
                <div className="pt-3 flex justify-center">
                  <GameButton variant="violet" onClick={() => setVictoryOpen(true)}>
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
                  variant="violet"
                  disabled={isRetryingGeneration}
                  onClick={handleRetryGeneration}
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>{isRetryingGeneration ? 'Validating…' : 'Retry Generation'}</span>
                </GameButton>
                <GameButton
                  variant="secondary"
                  onClick={() => {
                    const playableFallback = resolvePlayableBallLevel(1);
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
        mode="ball"
        onActionSelect={handleActionSelect}
        boosterCounts={profile.boosters}
        disabledActions={actionAvailability.disabledActions}
        disabledReasons={actionAvailability.disabledReasons}
        hintActive={hintMove !== null}
        extraAllowanceLabel={extraAllowanceLabel}
      />

      <PauseMenuModal
        open={paused}
        mode="ball"
        levelNumber={levelDef.levelNumber}
        movesCount={gameState.moves}
        parMoves={levelDef.parMoves}
        extraUsed={gameState.extraTubesAdded}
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
            This will reset all tubes back to the starting layout and clear your current undo history. Restarting is always free.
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
              variant="violet"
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
        modeVariant="violet"
        actionVerb="buy_and_use"
        onConfirm={handleConfirmBoosterPurchase}
        onClose={() => setPurchasePromptBooster(null)}
      />

      <BallSortVictoryModal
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
        mode="ball"
        colorblindLabels={profile.settings.colorblindLabels}
        reducedMotion={reducedMotion}
        isReplay={tutorialIsReplay}
        onComplete={handleDismissTutorial}
        onSkip={handleDismissTutorial}
      />
    </div>
  );
};
