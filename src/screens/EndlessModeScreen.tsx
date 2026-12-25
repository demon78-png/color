import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Flame,
  LayoutDashboard,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { soundService } from '../audio/soundService';
import { BallSortBoardPreview } from '../components/ball-sort/BallSortBoardPreview';
import { EndlessModeDashboard } from '../components/endless/EndlessModeDashboard';
import { BoosterPurchaseModal } from '../components/game/BoosterPurchaseModal';
import { GameActionDock, type GameActionType } from '../components/game/GameActionDock';
import { GameButton } from '../components/shared/GameButton';
import { GlassPanel } from '../components/shared/GlassPanel';
import { ModalDialog } from '../components/shared/ModalDialog';
import { hasOpenModal } from '../components/shared/modalFocus';
import { ProgressBar } from '../components/shared/ProgressBar';
import { ReducedMotionNotice } from '../components/shared/ReducedMotionNotice';
import { StatusBadge } from '../components/shared/StatusBadge';
import { WaterSortBoardPreview } from '../components/water-sort/WaterSortBoardPreview';
import type { BoosterConsumeResult } from '../economy/boosterService';
import { generateEndlessStageAsync } from '../endless/endlessAsyncGenerator';
import { getEndlessModeState } from '../endless/endlessService';
import { getBoardPanelCosmeticClasses } from '../profile/gameplayCosmetics';
import { resolveCustomizationWithUnlocks } from '../profile/profileCustomization';
import {
  addExtraTube,
  canAddExtraTube,
  createInitialBallSortState,
  encodeBallBoardLayoutKey,
  findSuggestedBallMove,
  formatInvalidBallMoveMessage,
  isTubeCompleted,
  MAX_EXTRA_TUBES_PER_RUN,
  restartBallLevel,
  tapTube,
  undoBallMove,
  type BallSortState,
} from '../game/ball-sort/ballSortEngine';
import {
  formatExtraContainerAllowance,
  getActionAvailabilityInfo,
  getValidBallDestinationIndices,
  getValidWaterDestinationIndices,
  shouldClearAnimationToken,
} from '../game/shared/gameplayFeedback';
import {
  HintMoveCache,
  parseGameplayShortcut,
  parsePauseKeyAction,
  shouldIgnoreKeyboardShortcut,
} from '../game/shared/gameplayPolish';
import {
  BALL_TRANSFER_MAX_DURATION_MS,
  computeBallTransferDurationFromRects,
  computeBallTransferDurationMs,
  computeBallVictoryDelayMs,
  computeWaterPourDurationMs,
  computeWaterVictoryDelayMs,
  resolveNextBallTransfers,
  resolveNextWaterPours,
  toBoardLocalRect,
  type ActiveBallTransfer,
  type ActiveWaterPourTransfer,
} from '../game/shared/transferAnimation';
import {
  addExtraBottle,
  canAddExtraBottle,
  createInitialWaterSortState,
  encodeWaterBoardLayoutKey,
  findSuggestedMove,
  formatInvalidPourMessage,
  isBottleCompleted,
  MAX_EXTRA_BOTTLES_PER_RUN,
  restartLevel,
  tapBottle,
  undoMove,
  type WaterSortState,
} from '../game/water-sort/waterSortEngine';
import { useActivePlayTimeTracker } from '../hooks/useActivePlayTimeTracker';
import { useEffectiveReducedMotion } from '../hooks/useEffectiveReducedMotion';
import type { BuyAndUseBoosterResult } from '../hooks/useGameSave';
import {
  clearActiveRun,
  loadActiveBallRun,
  loadActiveWaterRun,
  saveActiveBallRun,
  saveActiveWaterRun,
  type ActiveRunSlot,
} from '../storage/activeRunStorage';
import type { BoosterId } from '../types/economy';
import type {
  EndlessStageCompletionInput,
  EndlessStageCompletionOutcome,
  GeneratedEndlessStage,
} from '../types/endless';
import { PUZZLE_PALETTE, type GameMode } from '../types/game';
import type { PlayerProfile } from '../types/profile';

interface EndlessModeScreenProps {
  profile: PlayerProfile;
  saveConflictDetected: boolean;
  onStartEndlessRun: (mode: GameMode, customRunId?: string) => boolean;
  onCompleteEndlessStage: (
    mode: GameMode,
    input: EndlessStageCompletionInput,
  ) => EndlessStageCompletionOutcome;
  onRestartEndlessRun: (mode: GameMode, customRunId?: string) => boolean;
  onUseBooster: (boosterId: BoosterId) => BoosterConsumeResult;
  onBuyAndUseBooster: (boosterId: BoosterId) => BuyAndUseBoosterResult;
  onRecordPlayTime: (deltaSeconds: number) => void;
  onOpenSettings: () => void;
  onBack: () => void;
  onToggleMasterMute: () => void;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  onPauseStateChange?: (paused: boolean) => void;
}

function getEndlessSlot(mode: GameMode): ActiveRunSlot {
  return mode === 'water' ? 'endless_water' : 'endless_ball';
}

function countSortedContainers(
  containers: readonly (readonly string[])[],
  capacity: number,
  mode: GameMode,
): { sorted: number; total: number } {
  const total = containers.filter((c) => c.length > 0).length;
  let sorted = 0;
  for (const container of containers) {
    if (container.length === 0) continue;
    if (
      mode === 'water'
        ? isBottleCompleted(container as readonly any[], capacity)
        : isTubeCompleted(container as readonly any[], capacity)
    ) {
      sorted += 1;
    }
  }
  return { sorted, total: Math.max(1, total) };
}

export const EndlessModeScreen: React.FC<EndlessModeScreenProps> = ({
  profile,
  saveConflictDetected,
  onStartEndlessRun,
  onCompleteEndlessStage,
  onRestartEndlessRun,
  onUseBooster,
  onBuyAndUseBooster,
  onRecordPlayTime,
  onOpenSettings,
  onBack,
  onToggleMasterMute,
  isFullscreen = false,
  onToggleFullscreen,
  onPauseStateChange,
}) => {
  const reducedMotion = useEffectiveReducedMotion(profile.settings.reducedMotion);
  const endlessState = useMemo(() => getEndlessModeState(profile), [profile]);
  const endlessStateRef = useRef(endlessState);
  endlessStateRef.current = endlessState;

  const [viewMode, setViewMode] = useState<'dashboard' | 'playing'>('dashboard');
  const [activeMode, setActiveMode] = useState<GameMode>('water');
  const [activeStage, setActiveStage] = useState<GeneratedEndlessStage | null>(null);
  const [generationError, setGenerationError] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);

  const [waterState, setWaterState] = useState<WaterSortState>(() =>
    createInitialWaterSortState({ levelNumber: 1, bottles: [], capacity: 4 }),
  );
  const [ballState, setBallState] = useState<BallSortState>(() =>
    createInitialBallSortState({ levelNumber: 1, tubes: [], capacity: 4 }),
  );
  const waterStateRef = useRef(waterState);
  waterStateRef.current = waterState;
  const ballStateRef = useRef(ballState);
  ballStateRef.current = ballState;

  const [paused, setPaused] = useState(false);
  const [restartRunModalMode, setRestartRunModalMode] = useState<GameMode | null>(null);
  const [restartStageConfirmOpen, setRestartStageConfirmOpen] = useState(false);
  const [purchasePromptBooster, setPurchasePromptBooster] = useState<BoosterId | null>(null);
  const [victoryOutcome, setVictoryOutcome] = useState<EndlessStageCompletionOutcome | null>(null);
  const [victoryOpen, setVictoryOpen] = useState(false);
  const [statusNote, setStatusNote] = useState<string>('');
  const [hintMove, setHintMove] = useState<{ fromIndex: number; toIndex: number } | null>(null);
  const [invalidContainerIndex, setInvalidContainerIndex] = useState<number | null>(null);
  const [justCompletedIndex, setJustCompletedIndex] = useState<number | null>(null);
  const [activePours, setActivePours] = useState<ActiveWaterPourTransfer[]>([]);
  const [activeBallTransfers, setActiveBallTransfers] = useState<ActiveBallTransfer[]>([]);

  const hintCacheRef = useRef(
    new HintMoveCache<{ fromIndex: number; toIndex: number }>(),
  );
  const recordedWinRef = useRef(false);
  const animKeyRef = useRef(0);
  const animTokenRef = useRef(0);
  const ballMoveTokenRef = useRef(0);
  const invalidTokenRef = useRef(0);
  const completeTokenRef = useRef(0);
  const pourTimersRef = useRef<Map<number, number>>(new Map());
  const ballTransferTimersRef = useRef<Map<number, number>>(new Map());
  const invalidTimerRef = useRef<number | null>(null);
  const completeTimerRef = useRef<number | null>(null);
  const victoryTimerRef = useRef<number | null>(null);
  const generationAbortRef = useRef<AbortController | null>(null);
  const activeGenerationRequestRef = useRef(0);

  const isWater = activeMode === 'water';
  const currentSlot = getEndlessSlot(activeMode);
  const currentMoves = isWater ? waterState.moves : ballState.moves;
  const currentCompleted = isWater ? waterState.isCompleted : ballState.isCompleted;
  const extraContainersUsed = isWater ? waterState.extraBottlesAdded : ballState.extraTubesAdded;
  const maxExtraContainers = isWater ? MAX_EXTRA_BOTTLES_PER_RUN : MAX_EXTRA_TUBES_PER_RUN;
  const currentModeState = endlessState[activeMode];
  const resolvedCustomization = useMemo(
    () => resolveCustomizationWithUnlocks(profile, profile.customization),
    [profile],
  );
  const boardBackdropClass = getBoardPanelCosmeticClasses(
    resolvedCustomization.gameplayBackgroundId,
  );

  const clearPourTimers = useCallback(() => {
    for (const timerId of pourTimersRef.current.values()) {
      window.clearTimeout(timerId);
    }
    pourTimersRef.current.clear();
  }, []);

  const clearBallTransferTimers = useCallback(() => {
    for (const timerId of ballTransferTimersRef.current.values()) {
      window.clearTimeout(timerId);
    }
    ballTransferTimersRef.current.clear();
  }, []);

  const clearTransientTimers = useCallback(() => {
    animTokenRef.current += 1;
    ballMoveTokenRef.current += 1;
    invalidTokenRef.current += 1;
    completeTokenRef.current += 1;
    clearPourTimers();
    clearBallTransferTimers();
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
    if (generationAbortRef.current !== null) {
      generationAbortRef.current.abort();
      generationAbortRef.current = null;
    }
  }, [clearBallTransferTimers, clearPourTimers]);

  useEffect(() => {
    return () => {
      activeGenerationRequestRef.current += 1;
      clearTransientTimers();
    };
  }, [clearTransientTimers]);

  useEffect(() => {
    onPauseStateChange?.(paused && viewMode === 'playing');
  }, [onPauseStateChange, paused, viewMode]);

  useEffect(() => {
    return () => {
      onPauseStateChange?.(false);
    };
  }, [onPauseStateChange]);

  const loadAndOpenStage = useCallback(
    (mode: GameMode, runId: string, stageIndex: number) => {
      clearTransientTimers();
      hintCacheRef.current.clear();
      recordedWinRef.current = false;
      setActiveMode(mode);
      setViewMode('playing');
      setPaused(false);
      setVictoryOpen(false);
      setVictoryOutcome(null);
      setRestartStageConfirmOpen(false);
      setPurchasePromptBooster(null);
      setHintMove(null);
      setInvalidContainerIndex(null);
      setJustCompletedIndex(null);
      setActivePours([]);
      setActiveBallTransfers([]);
      setGenerationError(null);
      setActiveStage(null);
      setIsGenerating(true);

      const requestId = (activeGenerationRequestRef.current += 1);
      const controller = new AbortController();
      generationAbortRef.current = controller;

      void (async () => {
        const result = await generateEndlessStageAsync(mode, runId, stageIndex, {
          signal: controller.signal,
        });
        if (
          controller.signal.aborted ||
          result.cancelled ||
          activeGenerationRequestRef.current !== requestId
        ) {
          return;
        }
        if (generationAbortRef.current === controller) {
          generationAbortRef.current = null;
        }

        if (!result.ok || !result.stage || !result.solverVerified) {
          setIsGenerating(false);
          setGenerationError(
            result.error ??
              'Could not verify a solvable puzzle within safe limits. Please retry.',
          );
          return;
        }

        const stage = result.stage;
        const slot = getEndlessSlot(mode);
        if (mode === 'water') {
          const restored = loadActiveWaterRun({
            playerId: profile.playerId,
            slot,
            levelNumber: stage.stageIndex,
            seed: stage.seed,
            capacity: stage.capacity,
            expectedStartingBottles: stage.containers,
          });
          setWaterState(
            restored ??
              createInitialWaterSortState({
                levelNumber: stage.stageIndex,
                bottles: stage.containers,
                capacity: stage.capacity,
              }),
          );
          setStatusNote(
            restored
              ? `Resumed Endless Water Stage ${stage.stageIndex} (${restored.moves} moves).`
              : `Stage ${stage.stageIndex} ready · ${stage.difficultyLabel} (${stage.difficultyConfig.colorCount} colors).`,
          );
        } else {
          const restored = loadActiveBallRun({
            playerId: profile.playerId,
            slot,
            levelNumber: stage.stageIndex,
            seed: stage.seed,
            capacity: stage.capacity,
            expectedStartingTubes: stage.containers,
          });
          setBallState(
            restored ??
              createInitialBallSortState({
                levelNumber: stage.stageIndex,
                tubes: stage.containers,
                capacity: stage.capacity,
              }),
          );
          setStatusNote(
            restored
              ? `Resumed Endless Ball Stage ${stage.stageIndex} (${restored.moves} moves).`
              : `Stage ${stage.stageIndex} ready · ${stage.difficultyLabel} (${stage.difficultyConfig.colorCount} colors).`,
          );
        }

        setActiveStage(stage);
        setIsGenerating(false);
      })();
    },
    [clearTransientTimers, profile.playerId],
  );

  // Persist active mid-stage progress to its isolated endless_* slot only.
  useEffect(() => {
    if (viewMode !== 'playing' || !activeStage || activeStage.mode !== activeMode) return;
    if (isWater) {
      const current = waterStateRef.current;
      if (current.isCompleted) {
        clearActiveRun(currentSlot);
        return;
      }
      if (current.moves > 0 || current.extraBottlesAdded > 0) {
        saveActiveWaterRun({
          playerId: profile.playerId,
          slot: currentSlot,
          seed: activeStage.seed,
          state: current,
        });
      } else {
        clearActiveRun(currentSlot);
      }
    } else {
      const current = ballStateRef.current;
      if (current.isCompleted) {
        clearActiveRun(currentSlot);
        return;
      }
      if (current.moves > 0 || current.extraTubesAdded > 0) {
        saveActiveBallRun({
          playerId: profile.playerId,
          slot: currentSlot,
          seed: activeStage.seed,
          state: current,
        });
      } else {
        clearActiveRun(currentSlot);
      }
    }
  }, [
    activeMode,
    activeStage,
    ballState.extraTubesAdded,
    ballState.isCompleted,
    ballState.moves,
    ballState.tubes,
    currentSlot,
    isWater,
    profile.playerId,
    viewMode,
    waterState.bottles,
    waterState.extraBottlesAdded,
    waterState.isCompleted,
    waterState.moves,
  ]);

  const { flushNow: flushPlayTime } = useActivePlayTimeTracker({
    active:
      viewMode === 'playing' &&
      !isGenerating &&
      !generationError &&
      Boolean(activeStage) &&
      !paused &&
      !restartStageConfirmOpen &&
      restartRunModalMode === null &&
      purchasePromptBooster === null &&
      !victoryOpen &&
      !currentCompleted,
    onFlushPlayTime: onRecordPlayTime,
  });

  const handleStartOrContinue = useCallback(
    (mode: GameMode) => {
      if (saveConflictDetected) return;
      const existing = endlessStateRef.current[mode].activeRun;
      if (existing) {
        loadAndOpenStage(mode, existing.runId, existing.stageIndex);
        return;
      }
      const ok = onStartEndlessRun(mode);
      if (!ok) return;
      // Read the newly persisted runId from the saved profile on next tick via ref fallback.
      const latestState = getEndlessModeState(profile);
      const run = endlessStateRef.current[mode].activeRun ?? latestState[mode].activeRun;
      if (run) {
        loadAndOpenStage(mode, run.runId, run.stageIndex);
      } else {
        setPendingStartMode(mode);
      }
    },
    [loadAndOpenStage, onStartEndlessRun, profile, saveConflictDetected],
  );

  // Handles freshly created activeRun immediately after React commits updated profile prop.
  const [pendingStartMode, setPendingStartMode] = useState<GameMode | null>(null);
  useEffect(() => {
    if (!pendingStartMode) return;
    const run = endlessState[pendingStartMode].activeRun;
    if (run) {
      setPendingStartMode(null);
      loadAndOpenStage(pendingStartMode, run.runId, run.stageIndex);
    }
  }, [endlessState, loadAndOpenStage, pendingStartMode]);

  const handleConfirmRestartRun = useCallback(() => {
    if (!restartRunModalMode) return;
    const mode = restartRunModalMode;
    setRestartRunModalMode(null);
    clearActiveRun(getEndlessSlot(mode));
    const ok = onRestartEndlessRun(mode);
    if (!ok) return;
    if (viewMode === 'playing' && activeMode === mode) {
      setPendingStartMode(mode);
    } else {
      setStatusNote(
        `Restarted ${mode === 'water' ? 'Water' : 'Ball'} Sort Endless run. Best streak preserved.`,
      );
    }
  }, [activeMode, onRestartEndlessRun, restartRunModalMode, viewMode]);

  const handleReturnToDashboard = useCallback(() => {
    flushPlayTime();
    activeGenerationRequestRef.current += 1;
    clearTransientTimers();
    setPaused(false);
    setVictoryOpen(false);
    setRestartStageConfirmOpen(false);
    setPurchasePromptBooster(null);
    setActivePours([]);
    setActiveBallTransfers([]);
    setHintMove(null);
    setViewMode('dashboard');
  }, [clearTransientTimers, flushPlayTime]);

  const handleVictory = useCallback(
    (movesUsed: number, delayMs: number) => {
      if (recordedWinRef.current || !activeStage) return;
      recordedWinRef.current = true;
      flushPlayTime();
      clearActiveRun(currentSlot);

      const outcome = onCompleteEndlessStage(activeMode, {
        runId: activeStage.runId,
        stageIndex: activeStage.stageIndex,
        seed: activeStage.seed,
        difficultyBand: activeStage.difficultyBand,
        colorCount: activeStage.difficultyConfig.colorCount,
        movesUsed,
        parMoves: activeStage.parMoves,
        solverMoves: activeStage.solvability.solutionLength ?? movesUsed,
      });
      setVictoryOutcome(outcome);
      soundService.play('victory');
      soundService.pulseHaptic('success');

      if (victoryTimerRef.current !== null) window.clearTimeout(victoryTimerRef.current);
      victoryTimerRef.current = window.setTimeout(() => {
        victoryTimerRef.current = null;
        setVictoryOpen(true);
      }, Math.max(0, delayMs));
    },
    [activeMode, activeStage, currentSlot, flushPlayTime, onCompleteEndlessStage],
  );

  const handleBottleTap = useCallback(
    (bottleIndex: number) => {
      const current = waterStateRef.current;
      if (current.isCompleted || paused || !activeStage) return;
      setHintMove(null);
      const result = tapBottle(current, bottleIndex);

      if (result.outcome === 'selected') {
        soundService.play('select');
        soundService.pulseHaptic('light');
        setWaterState(result.state);
        setStatusNote(`Bottle ${bottleIndex + 1} selected · Choose a destination bottle.`);
        return;
      }
      if (result.outcome === 'switched_selection') {
        soundService.play('select');
        soundService.pulseHaptic('light');
        setWaterState(result.state);
        setStatusNote(`Switched selection to Bottle ${bottleIndex + 1}.`);
        return;
      }
      if (result.outcome === 'deselected') {
        soundService.play('deselect');
        setWaterState(result.state);
        setStatusNote('Selection cleared.');
        return;
      }
      if (result.outcome === 'invalid_pour') {
        soundService.play('invalid');
        soundService.pulseHaptic('error');
        setWaterState(result.state);
        setInvalidContainerIndex(bottleIndex);
        if (invalidTimerRef.current !== null) window.clearTimeout(invalidTimerRef.current);
        const invalidToken = (invalidTokenRef.current += 1);
        invalidTimerRef.current = window.setTimeout(
          () => {
            if (!shouldClearAnimationToken(invalidTokenRef.current, invalidToken)) return;
            invalidTimerRef.current = null;
            setInvalidContainerIndex(null);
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
        setWaterState(result.state);

        if (!reducedMotion) {
          const animKey = (animKeyRef.current += 1);
          const token = animTokenRef.current;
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
          const fallbackTimerId = window.setTimeout(() => {
            pourTimersRef.current.delete(animKey);
            if (animTokenRef.current === token) {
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
        }

        if (result.state.isCompleted) {
          handleVictory(
            result.state.moves,
            computeWaterVictoryDelayMs(durationMs, reducedMotion),
          );
        } else {
          if (isBottleCompleted(result.state.bottles[move.toIndex], result.state.capacity)) {
            soundService.play('container_complete');
            if (!reducedMotion) {
              setJustCompletedIndex(move.toIndex);
              if (completeTimerRef.current !== null) window.clearTimeout(completeTimerRef.current);
              const completeToken = (completeTokenRef.current += 1);
              completeTimerRef.current = window.setTimeout(
                () => {
                  if (!shouldClearAnimationToken(completeTokenRef.current, completeToken)) return;
                  completeTimerRef.current = null;
                  setJustCompletedIndex(null);
                },
                Math.max(420, durationMs),
              );
            }
          }
          setStatusNote(
            `Poured ${move.amount} unit${move.amount > 1 ? 's' : ''} from Bottle ${move.fromIndex + 1} to Bottle ${move.toIndex + 1}.`,
          );
        }
      }
    },
    [activeStage, clearPourTimers, handleVictory, paused, reducedMotion],
  );

  const handleTubeTap = useCallback(
    (tubeIndex: number) => {
      const current = ballStateRef.current;
      if (current.isCompleted || paused || !activeStage) return;
      setHintMove(null);
      const result = tapTube(current, tubeIndex);

      if (result.outcome === 'selected') {
        soundService.play('select');
        soundService.pulseHaptic('light');
        setBallState(result.state);
        setStatusNote(`Tube ${tubeIndex + 1} selected · Choose a destination tube.`);
        return;
      }
      if (result.outcome === 'switched_selection') {
        soundService.play('select');
        soundService.pulseHaptic('light');
        setBallState(result.state);
        setStatusNote(`Switched selection to Tube ${tubeIndex + 1}.`);
        return;
      }
      if (result.outcome === 'deselected') {
        soundService.play('deselect');
        setBallState(result.state);
        setStatusNote('Selection cleared.');
        return;
      }
      if (result.outcome === 'invalid_move') {
        soundService.play('invalid');
        soundService.pulseHaptic('error');
        setBallState(result.state);
        setInvalidContainerIndex(tubeIndex);
        if (invalidTimerRef.current !== null) window.clearTimeout(invalidTimerRef.current);
        const invalidToken = (invalidTokenRef.current += 1);
        invalidTimerRef.current = window.setTimeout(
          () => {
            if (!shouldClearAnimationToken(invalidTokenRef.current, invalidToken)) return;
            invalidTimerRef.current = null;
            setInvalidContainerIndex(null);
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
            const localSrc = toBoardLocalRect(
              boardRect,
              srcSvg.getBoundingClientRect(),
              boardEl.clientWidth || boardEl.offsetWidth,
              boardEl.clientHeight || boardEl.offsetHeight,
            );
            const localDst = toBoardLocalRect(
              boardRect,
              dstSvg.getBoundingClientRect(),
              boardEl.clientWidth || boardEl.offsetWidth,
              boardEl.clientHeight || boardEl.offsetHeight,
            );
            if (localSrc && localDst) {
              durationMs = computeBallTransferDurationFromRects(localSrc, localDst);
            }
          }
        }
        setBallState(result.state);

        if (!reducedMotion) {
          const animKey = (animKeyRef.current += 1);
          const token = ballMoveTokenRef.current;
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
          const fallbackDelayMs = Math.max(durationMs, BALL_TRANSFER_MAX_DURATION_MS) + 220;
          const timerId = window.setTimeout(() => {
            ballTransferTimersRef.current.delete(animKey);
            if (ballMoveTokenRef.current === token) {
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
        }

        if (result.state.isCompleted) {
          handleVictory(
            result.state.moves,
            computeBallVictoryDelayMs(durationMs, reducedMotion),
          );
        } else {
          if (isTubeCompleted(result.state.tubes[move.toIndex], result.state.capacity)) {
            soundService.play('container_complete');
            if (!reducedMotion) {
              setJustCompletedIndex(move.toIndex);
              if (completeTimerRef.current !== null) window.clearTimeout(completeTimerRef.current);
              const completeToken = (completeTokenRef.current += 1);
              completeTimerRef.current = window.setTimeout(
                () => {
                  if (!shouldClearAnimationToken(completeTokenRef.current, completeToken)) return;
                  completeTimerRef.current = null;
                  setJustCompletedIndex(null);
                },
                Math.max(420, durationMs),
              );
            }
          }
          const colorName = PUZZLE_PALETTE[move.color].label;
          setStatusNote(
            `Moved ${colorName} ball from Tube ${move.fromIndex + 1} to Tube ${move.toIndex + 1}.`,
          );
        }
      }
    },
    [activeStage, clearBallTransferTimers, handleVictory, paused, reducedMotion],
  );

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

  const executeRestartStage = useCallback(() => {
    clearTransientTimers();
    clearActiveRun(currentSlot);
    recordedWinRef.current = false;
    setActivePours([]);
    setActiveBallTransfers([]);
    setInvalidContainerIndex(null);
    setJustCompletedIndex(null);
    setHintMove(null);
    setVictoryOpen(false);
    setVictoryOutcome(null);
    setRestartStageConfirmOpen(false);
    setPurchasePromptBooster(null);
    setPaused(false);
    if (isWater) {
      setWaterState((prev) => restartLevel(prev));
    } else {
      setBallState((prev) => restartBallLevel(prev));
    }
    setStatusNote(`Stage ${activeStage?.stageIndex ?? 1} reset. Your run streak is intact.`);
  }, [activeStage?.stageIndex, clearTransientTimers, currentSlot, isWater]);

  const applyUndoAction = useCallback(
    (consumeFirst: boolean) => {
      if (isWater) {
        const res = undoMove(waterStateRef.current);
        if (!res.undone) {
          setStatusNote('Nothing to undo yet.');
          return;
        }
        if (consumeFirst && !onUseBooster('undo').ok) {
          setPurchasePromptBooster('undo');
          return;
        }
        animTokenRef.current += 1;
        clearPourTimers();
        setActivePours([]);
        setHintMove(null);
        setWaterState(res.state);
      } else {
        const res = undoBallMove(ballStateRef.current);
        if (!res.undone) {
          setStatusNote('Nothing to undo yet.');
          return;
        }
        if (consumeFirst && !onUseBooster('undo').ok) {
          setPurchasePromptBooster('undo');
          return;
        }
        ballMoveTokenRef.current += 1;
        clearBallTransferTimers();
        setActiveBallTransfers([]);
        setHintMove(null);
        setBallState(res.state);
      }
      soundService.play('undo');
      soundService.pulseHaptic('light');
      setStatusNote('Last move undone.');
    },
    [clearBallTransferTimers, clearPourTimers, isWater, onUseBooster],
  );

  const applyHintAction = useCallback(
    (consumeFirst: boolean) => {
      if (isWater) {
        const current = waterStateRef.current;
        const boardKey = encodeWaterBoardLayoutKey(current);
        const cached = hintCacheRef.current.get(boardKey);
        let suggestion = cached.hit ? cached.move : null;
        if (!cached.hit) {
          const found = findSuggestedMove(current);
          suggestion = found ? { fromIndex: found.fromIndex, toIndex: found.toIndex } : null;
          hintCacheRef.current.set(boardKey, suggestion);
        }
        if (!suggestion) {
          setStatusNote('No suggested move available. Try Undo or Extra Bottle.');
          return;
        }
        if (consumeFirst && !onUseBooster('hint').ok) {
          setPurchasePromptBooster('hint');
          return;
        }
        setHintMove({ fromIndex: suggestion.fromIndex, toIndex: suggestion.toIndex });
        setStatusNote(
          `Hint: Pour Bottle ${suggestion.fromIndex + 1} into Bottle ${suggestion.toIndex + 1}.`,
        );
      } else {
        const current = ballStateRef.current;
        const boardKey = encodeBallBoardLayoutKey(current);
        const cached = hintCacheRef.current.get(boardKey);
        let suggestion = cached.hit ? cached.move : null;
        if (!cached.hit) {
          const found = findSuggestedBallMove(current);
          suggestion = found ? { fromIndex: found.fromIndex, toIndex: found.toIndex } : null;
          hintCacheRef.current.set(boardKey, suggestion);
        }
        if (!suggestion) {
          setStatusNote('No suggested move available. Try Undo or Extra Tube.');
          return;
        }
        if (consumeFirst && !onUseBooster('hint').ok) {
          setPurchasePromptBooster('hint');
          return;
        }
        setHintMove({ fromIndex: suggestion.fromIndex, toIndex: suggestion.toIndex });
        setStatusNote(
          `Hint: Move Tube ${suggestion.fromIndex + 1} ball into Tube ${suggestion.toIndex + 1}.`,
        );
      }
      soundService.play('hint');
      soundService.pulseHaptic('light');
    },
    [isWater, onUseBooster],
  );

  const applyExtraContainerAction = useCallback(
    (consumeFirst: boolean) => {
      const boosterId: BoosterId = isWater ? 'extra_bottle' : 'extra_tube';
      if (isWater) {
        if (!canAddExtraBottle(waterStateRef.current).allowed) {
          setStatusNote(`Maximum ${MAX_EXTRA_BOTTLES_PER_RUN} extra bottles already added.`);
          return;
        }
        if (consumeFirst && !onUseBooster(boosterId).ok) {
          setPurchasePromptBooster(boosterId);
          return;
        }
        setWaterState((prev) => addExtraBottle(prev).state);
        setStatusNote('Added an extra empty bottle.');
      } else {
        if (!canAddExtraTube(ballStateRef.current).allowed) {
          setStatusNote(`Maximum ${MAX_EXTRA_TUBES_PER_RUN} extra tubes already added.`);
          return;
        }
        if (consumeFirst && !onUseBooster(boosterId).ok) {
          setPurchasePromptBooster(boosterId);
          return;
        }
        setBallState((prev) => addExtraTube(prev).state);
        setStatusNote('Added an extra empty tube.');
      }
      soundService.play('extra_container');
      soundService.pulseHaptic('success');
      setHintMove(null);
    },
    [isWater, onUseBooster],
  );

  const handleActionSelect = useCallback(
    (action: GameActionType) => {
      if (paused || currentCompleted || !activeStage) return;
      if (action === 'restart') {
        if (currentMoves > 0 || extraContainersUsed > 0) {
          setRestartStageConfirmOpen(true);
        } else {
          executeRestartStage();
        }
        return;
      }
      if (action === 'undo') {
        applyUndoAction(true);
        return;
      }
      if (action === 'hint') {
        applyHintAction(true);
        return;
      }
      applyExtraContainerAction(true);
    },
    [
      activeStage,
      applyExtraContainerAction,
      applyHintAction,
      applyUndoAction,
      currentCompleted,
      currentMoves,
      executeRestartStage,
      extraContainersUsed,
      paused,
    ],
  );

  const handleConfirmPurchaseAndUse = useCallback(
    (boosterId: BoosterId) => {
      const outcome = onBuyAndUseBooster(boosterId);
      if (!outcome.ok) return;
      setPurchasePromptBooster(null);
      if (boosterId === 'undo') {
        applyUndoAction(false);
      } else if (boosterId === 'hint') {
        applyHintAction(false);
      } else {
        applyExtraContainerAction(false);
      }
    },
    [applyExtraContainerAction, applyHintAction, applyUndoAction, onBuyAndUseBooster],
  );

  // Keyboard shortcuts during active Endless gameplay
  useEffect(() => {
    if (viewMode !== 'playing' || !activeStage) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const pauseAction = parsePauseKeyAction(event, {
        paused,
        hasBlockingModal:
          victoryOpen ||
          restartStageConfirmOpen ||
          restartRunModalMode !== null ||
          purchasePromptBooster !== null,
        hasOpenDialog: hasOpenModal(),
      });
      if (pauseAction === 'toggle_pause') {
        event.preventDefault();
        setPaused((prev) => !prev);
        return;
      }
      if (pauseAction === 'open_pause') {
        event.preventDefault();
        setPaused(true);
        return;
      }
      if (
        paused ||
        hasOpenModal() ||
        victoryOpen ||
        restartStageConfirmOpen ||
        restartRunModalMode !== null ||
        purchasePromptBooster !== null ||
        shouldIgnoreKeyboardShortcut(event)
      ) {
        return;
      }
      const containerCount = isWater
        ? waterStateRef.current.bottles.length
        : ballStateRef.current.tubes.length;
      const action = parseGameplayShortcut(event, containerCount);
      if (!action) return;
      if (action.type === 'undo') {
        event.preventDefault();
        handleActionSelect('undo');
      } else if (action.type === 'hint') {
        event.preventDefault();
        handleActionSelect('hint');
      } else if (action.type === 'restart') {
        event.preventDefault();
        handleActionSelect('restart');
      } else if (action.type === 'container') {
        event.preventDefault();
        if (isWater) {
          handleBottleTap(action.index);
        } else {
          handleTubeTap(action.index);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeStage,
    handleActionSelect,
    handleBottleTap,
    handleTubeTap,
    isWater,
    paused,
    purchasePromptBooster,
    restartRunModalMode,
    restartStageConfirmOpen,
    viewMode,
    victoryOpen,
  ]);

  const validTargetIndices = useMemo(() => {
    if (!activeStage) return [];
    if (isWater) {
      if (waterState.selectedBottleIndex === null) return [];
      return getValidWaterDestinationIndices(
        waterState.bottles,
        waterState.selectedBottleIndex,
        waterState.capacity,
      );
    }
    if (ballState.selectedTubeIndex === null) return [];
    return getValidBallDestinationIndices(
      ballState.tubes,
      ballState.selectedTubeIndex,
      ballState.capacity,
    );
  }, [
    activeStage,
    ballState.capacity,
    ballState.selectedTubeIndex,
    ballState.tubes,
    isWater,
    waterState.bottles,
    waterState.capacity,
    waterState.selectedBottleIndex,
  ]);

  const completedIndices = useMemo(() => {
    if (isWater) {
      return waterState.bottles.map((b) => isBottleCompleted(b, waterState.capacity));
    }
    return ballState.tubes.map((t) => isTubeCompleted(t, ballState.capacity));
  }, [ballState.capacity, ballState.tubes, isWater, waterState.bottles, waterState.capacity]);

  const progress = useMemo(() => {
    const containers = isWater ? waterState.bottles : ballState.tubes;
    const capacity = isWater ? waterState.capacity : ballState.capacity;
    return countSortedContainers(containers, capacity, activeMode);
  }, [activeMode, ballState.capacity, ballState.tubes, isWater, waterState.bottles, waterState.capacity]);

  const availability = useMemo(
    () =>
      getActionAvailabilityInfo({
        mode: activeMode,
        isPlayableBoard: Boolean(activeStage) && !generationError && !isGenerating,
        isCompleted: currentCompleted,
        historyLength: isWater ? waterState.history.length : ballState.history.length,
        moves: currentMoves,
        extraContainersAdded: extraContainersUsed,
        maxExtraContainers,
        canAddExtra: isWater
          ? canAddExtraBottle(waterState).allowed
          : canAddExtraTube(ballState).allowed,
      }),
    [
      activeMode,
      activeStage,
      ballState,
      currentCompleted,
      currentMoves,
      extraContainersUsed,
      generationError,
      isGenerating,
      isWater,
      maxExtraContainers,
      waterState,
    ],
  );

  const handleNextStage = useCallback(() => {
    const activeRun = endlessStateRef.current[activeMode].activeRun;
    if (activeRun) {
      loadAndOpenStage(activeMode, activeRun.runId, activeRun.stageIndex);
    } else if (victoryOutcome) {
      loadAndOpenStage(activeMode, activeStage?.runId ?? 'run', victoryOutcome.nextStageIndex);
    }
  }, [activeMode, activeStage?.runId, loadAndOpenStage, victoryOutcome]);

  return (
    <div className="w-full min-h-[100dvh] flex flex-col">
      {viewMode === 'dashboard' ? (
        <EndlessModeDashboard
          endlessState={endlessState}
          saveConflictDetected={saveConflictDetected}
          onStartOrContinue={handleStartOrContinue}
          onRequestRestartRun={(mode) => setRestartRunModalMode(mode)}
          onBack={onBack}
          onOpenSettings={onOpenSettings}
        />
      ) : (
        <div
          className="w-full max-w-5xl mx-auto px-3 sm:px-6 py-4 sm:py-6 flex-1 flex flex-col gap-4"
          data-testid={`endless-play-${activeMode}`}
        >
          {/* Compact gameplay header */}
          <header className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <GameButton
                variant="ghost"
                size="sm"
                onClick={handleReturnToDashboard}
                data-testid="endless-to-dashboard-btn"
                aria-label="Back to Endless dashboard"
              >
                <LayoutDashboard className="w-4 h-4" />
                <span className="hidden sm:inline">Endless</span>
              </GameButton>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="font-display text-lg sm:text-xl font-bold text-white truncate">
                    {isWater ? 'Water Endless' : 'Ball Endless'} · Stage{' '}
                    {activeStage?.stageIndex ?? currentModeState.activeRun?.stageIndex ?? 1}
                  </h1>
                  {activeStage && (
                    <StatusBadge tone={isWater ? 'success' : 'accent'}>
                      {activeStage.difficultyLabel}
                    </StatusBadge>
                  )}
                </div>
                {activeStage && (
                  <p className="text-[11px] text-slate-400 font-mono-num truncate">
                    {activeStage.seed}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <GameButton
                variant="ghost"
                size="sm"
                onClick={onToggleMasterMute}
                aria-label={profile.settings.masterMuted ? 'Unmute audio' : 'Mute audio'}
              >
                {profile.settings.masterMuted ? (
                  <VolumeX className="w-4 h-4" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </GameButton>
              {onToggleFullscreen && (
                <GameButton
                  variant="ghost"
                  size="sm"
                  onClick={onToggleFullscreen}
                  aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                >
                  {isFullscreen ? (
                    <Minimize2 className="w-4 h-4" />
                  ) : (
                    <Maximize2 className="w-4 h-4" />
                  )}
                </GameButton>
              )}
              <GameButton
                variant="secondary"
                size="sm"
                disabled={isGenerating || Boolean(generationError)}
                onClick={() => setPaused(true)}
                data-testid="endless-pause-btn"
                aria-label="Pause Endless game"
              >
                <Pause className="w-4 h-4" />
                <span className="hidden sm:inline">Pause</span>
              </GameButton>
            </div>
          </header>

          {/* Compact HUD strip */}
          <GlassPanel className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 border-white/10">
            <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm font-mono-num">
              <span className="inline-flex items-center gap-1.5 text-amber-200 font-semibold">
                <Flame className="w-4 h-4 text-amber-300" aria-hidden="true" />
                Streak {currentModeState.activeRun?.currentStreak ?? 0}
              </span>
              <span className="text-slate-300">
                Best {currentModeState.bestStreak}
              </span>
              <span className="text-white font-semibold" data-testid="endless-move-count">
                Moves {currentMoves}
              </span>
              {activeStage && (
                <span className="text-slate-300">Par {activeStage.parMoves}</span>
              )}
            </div>
            <div className="w-full sm:w-44">
              <ProgressBar
                value={progress.sorted}
                max={progress.total}
                label="Sorted containers progress"
                size="xs"
                barClassName={
                  isWater
                    ? 'bg-gradient-to-r from-sky-400 to-cyan-300'
                    : 'bg-gradient-to-r from-purple-400 to-fuchsia-400'
                }
              />
            </div>
          </GlassPanel>

          <ReducedMotionNotice settingReducedMotion={profile.settings.reducedMotion} />

          {/* Main puzzle stage */}
          <GlassPanel
            className={`flex-1 min-h-[340px] p-4 sm:p-6 flex flex-col items-center justify-center relative overflow-hidden ${boardBackdropClass}`.trim()}
            data-gameplay-bg={resolvedCustomization.gameplayBackgroundId}
          >
            {isGenerating ? (
              <div className="text-center space-y-3 py-10" role="status" data-testid="endless-generating">
                <RefreshCw className="w-7 h-7 text-sky-300 animate-spin mx-auto" />
                <p className="font-display text-lg font-semibold text-white">
                  Generating Stage {currentModeState.activeRun?.stageIndex ?? 1}…
                </p>
                <p className="text-xs text-slate-300">
                  Verifying deterministic solvability before opening the board.
                </p>
              </div>
            ) : generationError ? (
              <div
                className="max-w-md text-center space-y-4 py-8"
                role="alert"
                data-testid="endless-generation-error"
              >
                <AlertTriangle className="w-8 h-8 text-amber-300 mx-auto" />
                <div className="space-y-1">
                  <h2 className="font-display text-lg font-bold text-white">
                    Stage Verification Incomplete
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                    {generationError}
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  <GameButton
                    variant={isWater ? 'cyan' : 'violet'}
                    onClick={() => {
                      const run = endlessStateRef.current[activeMode].activeRun;
                      if (run) loadAndOpenStage(activeMode, run.runId, run.stageIndex);
                    }}
                  >
                    <RefreshCw className="w-4 h-4" />
                    <span>Retry Stage</span>
                  </GameButton>
                  <GameButton variant="secondary" onClick={handleReturnToDashboard}>
                    <ArrowLeft className="w-4 h-4" />
                    <span>Back to Endless</span>
                  </GameButton>
                </div>
              </div>
            ) : activeStage ? (
              <div className="w-full flex flex-col items-center gap-4">
                {isWater ? (
                  <WaterSortBoardPreview
                    containers={waterState.bottles}
                    capacity={waterState.capacity}
                    showColorSymbols={profile.settings.colorblindLabels}
                    selectedIndex={waterState.selectedBottleIndex}
                    validTargetIndices={validTargetIndices}
                    completedIndices={completedIndices}
                    justCompletedIndex={justCompletedIndex}
                    activePours={activePours}
                    onPourComplete={handlePourComplete}
                    invalidBottleIndex={invalidContainerIndex}
                    hintMove={hintMove}
                    reducedMotion={reducedMotion}
                    disabled={paused || currentCompleted}
                    bottleStyleId={resolvedCustomization.waterBottleStyleId}
                    onBottleTap={handleBottleTap}
                  />
                ) : (
                  <BallSortBoardPreview
                    containers={ballState.tubes}
                    capacity={ballState.capacity}
                    showColorSymbols={profile.settings.colorblindLabels}
                    selectedIndex={ballState.selectedTubeIndex}
                    validTargetIndices={validTargetIndices}
                    completedIndices={completedIndices}
                    justCompletedIndex={justCompletedIndex}
                    activeBallTransfers={activeBallTransfers}
                    onBallTransferComplete={handleBallTransferComplete}
                    invalidTubeIndex={invalidContainerIndex}
                    hintMove={hintMove}
                    reducedMotion={reducedMotion}
                    disabled={paused || currentCompleted}
                    tubeStyleId={resolvedCustomization.ballTubeStyleId}
                    ballSkinId={resolvedCustomization.ballSkinId}
                    onTubeTap={handleTubeTap}
                  />
                )}

                <p
                  className="text-xs text-slate-300/90 text-center min-h-[1.25rem]"
                  role="status"
                  aria-live="polite"
                >
                  {statusNote}
                </p>
              </div>
            ) : null}
          </GlassPanel>

          {/* Action dock */}
          {activeStage && !generationError && !isGenerating && (
            <GameActionDock
              mode={activeMode}
              onActionSelect={handleActionSelect}
              disabledActions={{
                ...availability.disabledActions,
                undo: availability.disabledActions.undo || paused,
                restart: availability.disabledActions.restart || paused,
                hint: availability.disabledActions.hint || paused,
                extra_container: availability.disabledActions.extra_container || paused,
              }}
              disabledReasons={availability.disabledReasons}
              boosterCounts={profile.boosters}
              hintActive={hintMove !== null}
              extraAllowanceLabel={formatExtraContainerAllowance(
                activeMode,
                extraContainersUsed,
                maxExtraContainers,
              )}
            />
          )}
        </div>
      )}

      {/* Pause Modal */}
      <ModalDialog
        open={paused && viewMode === 'playing'}
        title="Game Paused"
        subtitle={`Endless ${isWater ? 'Water' : 'Ball'} · Stage ${activeStage?.stageIndex ?? 1}`}
        onClose={() => setPaused(false)}
      >
        <div className="space-y-3" data-testid="endless-pause-modal">
          <GameButton variant="primary" fullWidth onClick={() => setPaused(false)}>
            <Play className="w-4 h-4 fill-current" />
            <span>Resume</span>
          </GameButton>
          <GameButton
            variant="secondary"
            fullWidth
            onClick={() => {
              setPaused(false);
              setRestartStageConfirmOpen(true);
            }}
          >
            <RotateCcw className="w-4 h-4" />
            <span>Restart Stage (Keep Streak)</span>
          </GameButton>
          <GameButton
            variant="secondary"
            fullWidth
            onClick={() => {
              setPaused(false);
              setRestartRunModalMode(activeMode);
            }}
          >
            <RotateCcw className="w-4 h-4" />
            <span>Restart Entire Run</span>
          </GameButton>
          <GameButton variant="ghost" fullWidth onClick={handleReturnToDashboard}>
            <LayoutDashboard className="w-4 h-4" />
            <span>Endless Dashboard</span>
          </GameButton>
        </div>
      </ModalDialog>

      {/* Restart Stage Confirmation */}
      <ModalDialog
        open={restartStageConfirmOpen}
        title="Restart Current Stage?"
        subtitle="Your Endless streak stays intact"
        onClose={() => setRestartStageConfirmOpen(false)}
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-300 leading-relaxed">
            This resets the board for Stage {activeStage?.stageIndex ?? 1} back to its starting layout without affecting your current streak.
          </p>
          <div className="flex items-center justify-end gap-2.5">
            <GameButton variant="ghost" onClick={() => setRestartStageConfirmOpen(false)}>
              Cancel
            </GameButton>
            <GameButton variant="primary" onClick={executeRestartStage}>
              Restart Stage
            </GameButton>
          </div>
        </div>
      </ModalDialog>

      {/* Restart Run Confirmation */}
      <ModalDialog
        open={restartRunModalMode !== null}
        title={`Restart ${restartRunModalMode === 'water' ? 'Water' : 'Ball'} Endless Run?`}
        subtitle="Resets current streak to 0"
        onClose={() => setRestartRunModalMode(null)}
      >
        <div className="space-y-4" data-testid="endless-restart-run-modal">
          <p className="text-sm text-slate-300 leading-relaxed">
            This starts a fresh Stage 1 run with a new deterministic seed and resets your active streak to 0. Your Best Streak and Total Solved records are preserved.
          </p>
          <div className="flex items-center justify-end gap-2.5">
            <GameButton
              variant="ghost"
              data-testid="endless-restart-run-cancel"
              onClick={() => setRestartRunModalMode(null)}
            >
              Cancel
            </GameButton>
            <GameButton
              variant="primary"
              data-testid="endless-restart-run-confirm"
              onClick={handleConfirmRestartRun}
            >
              Restart Run
            </GameButton>
          </div>
        </div>
      </ModalDialog>

      {/* Stage Clear Modal */}
      <ModalDialog
        open={victoryOpen}
        title={`Stage ${victoryOutcome?.completedStageIndex ?? activeStage?.stageIndex ?? 1} Cleared`}
        subtitle={victoryOutcome?.isNewBestStreak ? 'New Best Streak!' : 'Endless streak extended'}
        onClose={handleReturnToDashboard}
      >
        <div className="space-y-4" data-testid="endless-victory-modal">
          <div className="grid grid-cols-3 gap-2.5 text-center">
            <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3">
              <div className="text-[11px] uppercase tracking-wider text-slate-400">Streak</div>
              <div className="font-display text-xl font-bold text-amber-200 font-mono-num">
                {victoryOutcome?.currentStreak ?? currentModeState.activeRun?.currentStreak ?? 0}
              </div>
            </div>
            <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3">
              <div className="text-[11px] uppercase tracking-wider text-slate-400">Best</div>
              <div className="font-display text-xl font-bold text-white font-mono-num flex items-center justify-center gap-1">
                <Trophy className="w-4 h-4 text-amber-300" aria-hidden="true" />
                {victoryOutcome?.bestStreak ?? currentModeState.bestStreak}
              </div>
            </div>
            <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3">
              <div className="text-[11px] uppercase tracking-wider text-slate-400">Moves</div>
              <div className="font-display text-xl font-bold text-white font-mono-num">
                {currentMoves}
              </div>
            </div>
          </div>

          <p className="text-xs text-slate-300 text-center flex items-center justify-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
            <span>Endless progress saved separately from standard levels.</span>
          </p>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <GameButton
              variant={isWater ? 'cyan' : 'violet'}
              fullWidth
              data-testid="endless-next-stage-btn"
              onClick={handleNextStage}
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Play Stage {victoryOutcome?.nextStageIndex ?? (activeStage?.stageIndex ?? 1) + 1}</span>
            </GameButton>
            <GameButton variant="secondary" fullWidth onClick={handleReturnToDashboard}>
              Dashboard
            </GameButton>
          </div>
        </div>
      </ModalDialog>

      {/* Booster Purchase Prompt */}
      <BoosterPurchaseModal
        open={purchasePromptBooster !== null}
        boosterId={purchasePromptBooster}
        coinBalance={profile.coinBalance}
        modeVariant={isWater ? 'cyan' : 'violet'}
        actionVerb="buy_and_use"
        onConfirm={handleConfirmPurchaseAndUse}
        onClose={() => setPurchasePromptBooster(null)}
      />
    </div>
  );
};
