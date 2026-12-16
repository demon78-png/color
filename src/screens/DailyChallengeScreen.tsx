import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Coins,
  Flame,
  Info,
  Pause,
  RotateCcw,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { soundService } from '../audio/soundService';
import { BallSortBoardPreview } from '../components/ball-sort/BallSortBoardPreview';
import { BoosterPurchaseModal } from '../components/game/BoosterPurchaseModal';
import { GameActionDock, type GameActionType } from '../components/game/GameActionDock';
import { CoinDisplay } from '../components/shared/CoinDisplay';
import { GameButton } from '../components/shared/GameButton';
import { GlassPanel } from '../components/shared/GlassPanel';
import { ModalDialog } from '../components/shared/ModalDialog';
import { hasOpenModal } from '../components/shared/modalFocus';
import {
  WaterSortBoardPreview,
  type ActivePourAnimation,
} from '../components/water-sort/WaterSortBoardPreview';
import type { BoosterConsumeResult } from '../economy/boosterService';
import { DAILY_CHALLENGE_COIN_REWARD } from '../economy/economyConfig';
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
import {
  getLiveStarPace,
  parseGameplayShortcut,
  parsePauseKeyAction,
  resolveArrowNavigationIndex,
  shouldIgnoreKeyboardShortcut,
} from '../game/shared/gameplayPolish';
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
import { useActivePlayTimeTracker } from '../hooks/useActivePlayTimeTracker';
import type { BuyAndUseBoosterResult } from '../hooks/useGameSave';
import {
  getDailyChallengeDefinition,
  getDailyChallengeStatus,
  type DailyChallengeCompletionOutcome,
} from '../rewards/dailyChallengeService';
import {
  clearActiveRun,
  loadActiveBallRun,
  loadActiveWaterRun,
  saveActiveBallRun,
  saveActiveWaterRun,
} from '../storage/activeRunStorage';
import type { BoosterId } from '../types/economy';
import { PUZZLE_PALETTE } from '../types/game';
import type { PlayerProfile } from '../types/profile';

interface DailyChallengeScreenProps {
  profile: PlayerProfile;
  onCompleteDailyChallenge: (
    dateKey: string,
    movesUsed: number,
  ) => DailyChallengeCompletionOutcome;
  onUseBooster: (boosterId: BoosterId) => BoosterConsumeResult;
  onBuyAndUseBooster: (boosterId: BoosterId) => BuyAndUseBoosterResult;
  onRecordPlayTime: (deltaSeconds: number) => void;
  onOpenSettings: () => void;
  onBack: () => void;
  onToggleMasterMute?: () => void;
  onPauseStateChange?: (paused: boolean) => void;
}

const DAILY_RUN_SYNTHETIC_LEVEL = 1;

export const DailyChallengeScreen: React.FC<DailyChallengeScreenProps> = ({
  profile,
  onCompleteDailyChallenge,
  onUseBooster,
  onBuyAndUseBooster,
  onRecordPlayTime,
  onOpenSettings,
  onBack,
  onToggleMasterMute,
  onPauseStateChange,
}) => {
  const dailyDef = useMemo(() => getDailyChallengeDefinition(), []);
  const challengeStatus = useMemo(() => getDailyChallengeStatus(profile), [profile]);
  const isWater = dailyDef.mode === 'water';

  const [{ initialWaterState, initialBallState, restoredFromRun }] = useState(() => {
    if (dailyDef.mode === 'water') {
      const restored = loadActiveWaterRun({
        playerId: profile.playerId,
        slot: 'daily_challenge',
        levelNumber: DAILY_RUN_SYNTHETIC_LEVEL,
        seed: dailyDef.seed,
        dateKey: dailyDef.dateKey,
        capacity: dailyDef.capacity,
        expectedStartingBottles: dailyDef.containers,
      });
      return {
        initialWaterState:
          restored ??
          createInitialWaterSortState({
            levelNumber: DAILY_RUN_SYNTHETIC_LEVEL,
            capacity: dailyDef.capacity,
            bottles: dailyDef.containers,
          }),
        initialBallState: createInitialBallSortState({
          levelNumber: DAILY_RUN_SYNTHETIC_LEVEL,
          capacity: dailyDef.capacity,
          tubes: [],
        }),
        restoredFromRun: restored !== null,
      };
    }

    const restoredBall = loadActiveBallRun({
      playerId: profile.playerId,
      slot: 'daily_challenge',
      levelNumber: DAILY_RUN_SYNTHETIC_LEVEL,
      seed: dailyDef.seed,
      dateKey: dailyDef.dateKey,
      capacity: dailyDef.capacity,
      expectedStartingTubes: dailyDef.containers,
    });
    return {
      initialWaterState: createInitialWaterSortState({
        levelNumber: DAILY_RUN_SYNTHETIC_LEVEL,
        capacity: dailyDef.capacity,
        bottles: [],
      }),
      initialBallState:
        restoredBall ??
        createInitialBallSortState({
          levelNumber: DAILY_RUN_SYNTHETIC_LEVEL,
          capacity: dailyDef.capacity,
          tubes: dailyDef.containers,
        }),
      restoredFromRun: restoredBall !== null,
    };
  });

  const [waterState, setWaterState] = useState<WaterSortState>(initialWaterState);
  const [ballState, setBallState] = useState<BallSortState>(initialBallState);

  const [paused, setPaused] = useState(false);
  const [restartConfirmOpen, setRestartConfirmOpen] = useState(false);
  const [purchasePromptBooster, setPurchasePromptBooster] = useState<BoosterId | null>(null);
  const [victoryOpen, setVictoryOpen] = useState(false);
  const [victoryOutcome, setVictoryOutcome] =
    useState<DailyChallengeCompletionOutcome | null>(null);

  const [statusNote, setStatusNote] = useState<string>(() => {
    const activeMoves = isWater ? initialWaterState.moves : initialBallState.moves;
    if (restoredFromRun) {
      return `Resumed Daily Challenge (${dailyDef.dateKey}) at ${activeMoves} move${activeMoves === 1 ? '' : 's'}.`;
    }
    if (challengeStatus.completedToday) {
      return `Today's +${DAILY_CHALLENGE_COIN_REWARD} coin reward is claimed — replay anytime for practice.`;
    }
    return isWater
      ? `Solve today's Water Sort challenge to earn +${DAILY_CHALLENGE_COIN_REWARD} coins.`
      : `Solve today's Ball Sort challenge to earn +${DAILY_CHALLENGE_COIN_REWARD} coins.`;
  });

  const [pouringMove, setPouringMove] = useState<ActivePourAnimation | null>(null);
  const [movedToIndex, setMovedToIndex] = useState<number | null>(null);
  const [invalidContainerIndex, setInvalidContainerIndex] = useState<number | null>(null);
  const [justCompletedIndex, setJustCompletedIndex] = useState<number | null>(null);
  const [hintMove, setHintMove] = useState<{ fromIndex: number; toIndex: number } | null>(null);

  const animTimerRef = useRef<number | null>(null);
  const invalidTimerRef = useRef<number | null>(null);
  const completeTimerRef = useRef<number | null>(null);
  const victoryTimerRef = useRef<number | null>(null);
  const recordedWinRef = useRef<boolean>(false);
  const waterHintCacheRef = useRef<{ key: string; move: WaterSortMove | null } | null>(null);
  const ballHintCacheRef = useRef<{ key: string; move: BallSortMove | null } | null>(null);

  const waterStateRef = useRef<WaterSortState>(waterState);
  waterStateRef.current = waterState;
  const ballStateRef = useRef<BallSortState>(ballState);
  ballStateRef.current = ballState;

  const reducedMotion = profile.settings.reducedMotion;
  const currentMoves = isWater ? waterState.moves : ballState.moves;
  const currentCompleted = isWater ? waterState.isCompleted : ballState.isCompleted;
  const currentContainerCount = isWater
    ? waterState.bottles.length
    : ballState.tubes.length;
  const currentHistoryLength = isWater
    ? waterState.history.length
    : ballState.history.length;
  const extraContainersUsed = isWater
    ? waterState.extraBottlesAdded
    : ballState.extraTubesAdded;

  const clearTransientTimers = useCallback(() => {
    if (animTimerRef.current !== null) {
      window.clearTimeout(animTimerRef.current);
      animTimerRef.current = null;
    }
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
  }, []);

  useEffect(() => clearTransientTimers, [clearTransientTimers]);

  useEffect(() => {
    onPauseStateChange?.(paused);
  }, [paused, onPauseStateChange]);

  useEffect(() => {
    if (isWater) {
      if (waterState.isCompleted) {
        clearActiveRun('daily_challenge');
        return;
      }
      if (waterState.moves > 0 || waterState.extraBottlesAdded > 0) {
        saveActiveWaterRun({
          playerId: profile.playerId,
          slot: 'daily_challenge',
          seed: dailyDef.seed,
          dateKey: dailyDef.dateKey,
          state: waterState,
        });
      } else {
        clearActiveRun('daily_challenge');
      }
    } else {
      if (ballState.isCompleted) {
        clearActiveRun('daily_challenge');
        return;
      }
      if (ballState.moves > 0 || ballState.extraTubesAdded > 0) {
        saveActiveBallRun({
          playerId: profile.playerId,
          slot: 'daily_challenge',
          seed: dailyDef.seed,
          dateKey: dailyDef.dateKey,
          state: ballState,
        });
      } else {
        clearActiveRun('daily_challenge');
      }
    }
  }, [ballState, dailyDef.dateKey, dailyDef.seed, isWater, profile.playerId, waterState]);

  const { flushNow: flushPlayTime } = useActivePlayTimeTracker({
    active:
      !paused &&
      !restartConfirmOpen &&
      purchasePromptBooster === null &&
      !victoryOpen &&
      !currentCompleted,
    onFlushPlayTime: onRecordPlayTime,
  });

  const waterCompletedIndices = useMemo(
    () =>
      isWater
        ? waterState.bottles.map((b) => isBottleCompleted(b, waterState.capacity))
        : [],
    [isWater, waterState.bottles, waterState.capacity],
  );

  const ballCompletedIndices = useMemo(
    () =>
      !isWater ? ballState.tubes.map((t) => isTubeCompleted(t, ballState.capacity)) : [],
    [ballState.capacity, ballState.tubes, isWater],
  );

  const hasValidMoves = useMemo(() => {
    if (currentCompleted) return true;
    return isWater ? hasAnyValidWaterMove(waterState) : hasAnyValidBallMove(ballState);
  }, [ballState, currentCompleted, isWater, waterState]);

  const getCachedHintMove = useCallback((): { fromIndex: number; toIndex: number } | null => {
    if (isWater) {
      const state = waterStateRef.current;
      const key = encodeWaterBoardLayoutKey(state);
      if (waterHintCacheRef.current?.key === key) {
        return waterHintCacheRef.current.move;
      }
      const move = findSuggestedMove(state);
      waterHintCacheRef.current = { key, move };
      return move;
    }
    const state = ballStateRef.current;
    const key = encodeBallBoardLayoutKey(state);
    if (ballHintCacheRef.current?.key === key) {
      return ballHintCacheRef.current.move;
    }
    const move = findSuggestedBallMove(state);
    ballHintCacheRef.current = { key, move };
    return move;
  }, [isWater]);

  const handleVictory = useCallback(
    (movesUsed: number) => {
      if (recordedWinRef.current) return;
      recordedWinRef.current = true;
      clearActiveRun('daily_challenge');
      flushPlayTime();
      const outcome = onCompleteDailyChallenge(dailyDef.dateKey, movesUsed);
      setVictoryOutcome(outcome);
      setStatusNote(
        outcome.coinsAwarded > 0
          ? `Daily Challenge complete in ${movesUsed} moves! +${outcome.coinsAwarded} coins earned.`
          : `Daily Challenge solved in ${movesUsed} moves (daily reward already claimed).`,
      );
      if (victoryTimerRef.current !== null) {
        window.clearTimeout(victoryTimerRef.current);
      }
      victoryTimerRef.current = window.setTimeout(
        () => {
          soundService.play('victory');
          soundService.pulseHaptic('success');
          setVictoryOpen(true);
        },
        reducedMotion ? 20 : 260,
      );
    },
    [dailyDef.dateKey, flushPlayTime, onCompleteDailyChallenge, reducedMotion],
  );

  const handleBottleTap = useCallback(
    (bottleIndex: number) => {
      const current = waterStateRef.current;
      if (current.isCompleted || paused) return;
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
        invalidTimerRef.current = window.setTimeout(
          () => setInvalidContainerIndex(null),
          reducedMotion ? 80 : 280,
        );
        setStatusNote(formatInvalidPourMessage(result.reason));
        return;
      }
      if (result.outcome === 'poured' && result.move) {
        const move = result.move;
        soundService.play('pour');
        soundService.pulseHaptic('light');
        setWaterState(result.state);

        if (!reducedMotion) {
          setPouringMove({ fromIndex: move.fromIndex, toIndex: move.toIndex, color: move.color });
          if (animTimerRef.current !== null) window.clearTimeout(animTimerRef.current);
          animTimerRef.current = window.setTimeout(() => setPouringMove(null), 260);
        }

        if (result.state.isCompleted) {
          handleVictory(result.state.moves);
        } else {
          if (isBottleCompleted(result.state.bottles[move.toIndex], result.state.capacity)) {
            soundService.play('container_complete');
            if (!reducedMotion) {
              setJustCompletedIndex(move.toIndex);
              if (completeTimerRef.current !== null) window.clearTimeout(completeTimerRef.current);
              completeTimerRef.current = window.setTimeout(() => setJustCompletedIndex(null), 420);
            }
          }
          setStatusNote(
            `Poured ${move.amount} unit${move.amount > 1 ? 's' : ''} from Bottle ${move.fromIndex + 1} to Bottle ${move.toIndex + 1}.`,
          );
        }
      }
    },
    [handleVictory, paused, reducedMotion],
  );

  const handleTubeTap = useCallback(
    (tubeIndex: number) => {
      const current = ballStateRef.current;
      if (current.isCompleted || paused) return;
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
        invalidTimerRef.current = window.setTimeout(
          () => setInvalidContainerIndex(null),
          reducedMotion ? 80 : 280,
        );
        setStatusNote(formatInvalidBallMoveMessage(result.reason));
        return;
      }
      if (result.outcome === 'moved' && result.move) {
        const move = result.move;
        soundService.play('ball_move');
        soundService.pulseHaptic('light');
        setBallState(result.state);

        if (!reducedMotion) {
          setMovedToIndex(move.toIndex);
          if (animTimerRef.current !== null) window.clearTimeout(animTimerRef.current);
          animTimerRef.current = window.setTimeout(() => setMovedToIndex(null), 240);
        }

        if (result.state.isCompleted) {
          handleVictory(result.state.moves);
        } else {
          if (isTubeCompleted(result.state.tubes[move.toIndex], result.state.capacity)) {
            soundService.play('container_complete');
            if (!reducedMotion) {
              setJustCompletedIndex(move.toIndex);
              if (completeTimerRef.current !== null) window.clearTimeout(completeTimerRef.current);
              completeTimerRef.current = window.setTimeout(() => setJustCompletedIndex(null), 420);
            }
          }
          const colorName = PUZZLE_PALETTE[move.color].label;
          setStatusNote(
            `Moved ${colorName} ball from Tube ${move.fromIndex + 1} to Tube ${move.toIndex + 1}.`,
          );
        }
      }
    },
    [handleVictory, paused, reducedMotion],
  );

  const executeRestart = useCallback(() => {
    clearTransientTimers();
    clearActiveRun('daily_challenge');
    recordedWinRef.current = false;
    setPouringMove(null);
    setMovedToIndex(null);
    setInvalidContainerIndex(null);
    setJustCompletedIndex(null);
    setHintMove(null);
    setVictoryOpen(false);
    setVictoryOutcome(null);
    setRestartConfirmOpen(false);
    setPurchasePromptBooster(null);
    setPaused(false);
    if (isWater) {
      setWaterState((prev) => restartLevel(prev));
    } else {
      setBallState((prev) => restartBallLevel(prev));
    }
    setStatusNote(`Daily Challenge (${dailyDef.dateKey}) restarted.`);
  }, [clearTransientTimers, dailyDef.dateKey, isWater]);

  const handleRequestRestart = () => {
    if ((currentMoves > 0 || extraContainersUsed > 0) && !currentCompleted) {
      setPaused(false);
      setRestartConfirmOpen(true);
      return;
    }
    executeRestart();
  };

  const applyUndoAction = useCallback(
    (consumeFirst: boolean) => {
      if (isWater) {
        const res = undoMove(waterState);
        if (!res.undone) {
          setStatusNote('Nothing to undo yet.');
          return;
        }
        if (consumeFirst && !onUseBooster('undo').ok) {
          setPurchasePromptBooster('undo');
          return;
        }
        soundService.play('undo');
        soundService.pulseHaptic('light');
        setHintMove(null);
        setPouringMove(null);
        setWaterState(res.state);
        setStatusNote(`Move undone · Back to ${res.state.moves} moves.`);
      } else {
        const res = undoBallMove(ballState);
        if (!res.undone) {
          setStatusNote('Nothing to undo yet.');
          return;
        }
        if (consumeFirst && !onUseBooster('undo').ok) {
          setPurchasePromptBooster('undo');
          return;
        }
        soundService.play('undo');
        soundService.pulseHaptic('light');
        setHintMove(null);
        setMovedToIndex(null);
        setBallState(res.state);
        setStatusNote(`Move undone · Back to ${res.state.moves} moves.`);
      }
    },
    [ballState, isWater, onUseBooster, waterState],
  );

  const applyHintAction = useCallback(
    (consumeFirst: boolean) => {
      const suggestion = getCachedHintMove();
      if (!suggestion) {
        soundService.play('invalid');
        setHintMove(null);
        setStatusNote(
          isWater
            ? 'No valid pours remain — try Undo, Extra Bottle, or Restart.'
            : 'No valid moves remain — try Undo, Extra Tube, or Restart.',
        );
        return;
      }
      if (consumeFirst && !onUseBooster('hint').ok) {
        setPurchasePromptBooster('hint');
        return;
      }
      soundService.play('hint');
      soundService.pulseHaptic('light');
      setHintMove(suggestion);
      setStatusNote(
        isWater
          ? `Hint: Pour Bottle ${suggestion.fromIndex + 1} → Bottle ${suggestion.toIndex + 1}.`
          : `Hint: Move Tube ${suggestion.fromIndex + 1} → Tube ${suggestion.toIndex + 1}.`,
      );
    },
    [getCachedHintMove, isWater, onUseBooster],
  );

  const applyExtraContainerAction = useCallback(
    (consumeFirst: boolean) => {
      const boosterId: BoosterId = isWater ? 'extra_bottle' : 'extra_tube';
      if (isWater) {
        const check = canAddExtraBottle(waterState);
        if (!check.allowed) {
          soundService.play('invalid');
          setStatusNote(
            check.reason === 'limit_reached'
              ? `Maximum ${MAX_EXTRA_BOTTLES_PER_RUN} extra bottles reached for this round.`
              : 'Challenge already completed.',
          );
          return;
        }
        if (consumeFirst && !onUseBooster(boosterId).ok) {
          setPurchasePromptBooster(boosterId);
          return;
        }
        const addedRes = addExtraBottle(waterState);
        if (!addedRes.added || addedRes.newBottleIndex === null) return;
        soundService.play('extra_container');
        soundService.pulseHaptic('medium');
        setHintMove(null);
        setWaterState(addedRes.state);
        setStatusNote(`Extra Bottle added (Bottle ${addedRes.newBottleIndex + 1}).`);
      } else {
        const check = canAddExtraTube(ballState);
        if (!check.allowed) {
          soundService.play('invalid');
          setStatusNote(
            check.reason === 'limit_reached'
              ? `Maximum ${MAX_EXTRA_TUBES_PER_RUN} extra tubes reached for this round.`
              : 'Challenge already completed.',
          );
          return;
        }
        if (consumeFirst && !onUseBooster(boosterId).ok) {
          setPurchasePromptBooster(boosterId);
          return;
        }
        const addedRes = addExtraTube(ballState);
        if (!addedRes.added || addedRes.newTubeIndex === null) return;
        soundService.play('extra_container');
        soundService.pulseHaptic('medium');
        setHintMove(null);
        setBallState(addedRes.state);
        setStatusNote(`Extra Tube added (Tube ${addedRes.newTubeIndex + 1}).`);
      }
    },
    [ballState, isWater, onUseBooster, waterState],
  );

  const handleConfirmBoosterPurchase = (boosterId: BoosterId) => {
    if (boosterId === 'undo' && (currentCompleted || currentHistoryLength === 0)) {
      setPurchasePromptBooster(null);
      return;
    }
    if (boosterId === 'hint' && (currentCompleted || !getCachedHintMove())) {
      setPurchasePromptBooster(null);
      setStatusNote('No valid moves remain — no coins spent.');
      return;
    }
    if (
      boosterId === 'extra_bottle' &&
      (!isWater || !canAddExtraBottle(waterState).allowed)
    ) {
      setPurchasePromptBooster(null);
      return;
    }
    if (
      boosterId === 'extra_tube' &&
      (isWater || !canAddExtraTube(ballState).allowed)
    ) {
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
    else applyExtraContainerAction(false);
  };

  const handleActionSelect = (action: GameActionType) => {
    if (action === 'undo') {
      if (currentCompleted || currentHistoryLength === 0) return;
      if (profile.boosters.undo > 0) applyUndoAction(true);
      else setPurchasePromptBooster('undo');
      return;
    }
    if (action === 'restart') {
      handleRequestRestart();
      return;
    }
    if (action === 'hint') {
      if (currentCompleted) return;
      const suggestion = getCachedHintMove();
      if (!suggestion) {
        setHintMove(null);
        setStatusNote(
          isWater
            ? 'No valid pours remain — try Undo, Extra Bottle, or Restart.'
            : 'No valid moves remain — try Undo, Extra Tube, or Restart.',
        );
        return;
      }
      if (profile.boosters.hint > 0) applyHintAction(true);
      else setPurchasePromptBooster('hint');
      return;
    }
    if (action === 'extra_container') {
      const allowed = isWater
        ? canAddExtraBottle(waterState).allowed
        : canAddExtraTube(ballState).allowed;
      if (!allowed) return;
      const boosterId: BoosterId = isWater ? 'extra_bottle' : 'extra_tube';
      if (profile.boosters[boosterId] > 0) applyExtraContainerAction(true);
      else setPurchasePromptBooster(boosterId);
    }
  };

  const handleActionSelectRef = useRef<(action: GameActionType) => void>(() => {});
  handleActionSelectRef.current = handleActionSelect;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const hasBlockingModal =
        victoryOpen || restartConfirmOpen || purchasePromptBooster !== null;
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

      const containerCount = isWater
        ? waterStateRef.current.bottles.length
        : ballStateRef.current.tubes.length;

      if (
        (event.key === 'ArrowLeft' || event.key === 'ArrowRight') &&
        !shouldIgnoreKeyboardShortcut(event, activeEl) &&
        (activeEl === null ||
          activeEl === document.body ||
          activeEl === document.documentElement)
      ) {
        const nextIdx = resolveArrowNavigationIndex(event.key, null, containerCount);
        if (nextIdx !== null) {
          const selector = isWater
            ? `[data-testid="water-sort-board"] [data-container-index="${nextIdx}"]`
            : `[data-testid="ball-sort-board"] [data-container-index="${nextIdx}"]`;
          const btn = document.querySelector<HTMLButtonElement>(selector);
          if (btn) {
            event.preventDefault();
            btn.focus();
            return;
          }
        }
      }

      const action = parseGameplayShortcut(event, containerCount, activeEl);
      if (!action) return;
      if (action.type === 'container') {
        if (isWater) handleBottleTap(action.index);
        else handleTubeTap(action.index);
      } else if (action.type === 'undo') {
        handleActionSelectRef.current('undo');
      } else if (action.type === 'hint') {
        handleActionSelectRef.current('hint');
      } else if (action.type === 'restart') {
        handleActionSelectRef.current('restart');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleBottleTap,
    handleTubeTap,
    isWater,
    paused,
    purchasePromptBooster,
    restartConfirmOpen,
    victoryOpen,
  ]);

  const starPace = getLiveStarPace(currentMoves, dailyDef.parMoves);
  const canExtraContainer = isWater
    ? canAddExtraBottle(waterState).allowed
    : canAddExtraTube(ballState).allowed;

  return (
    <div className="min-h-screen flex flex-col justify-between">
      <header className="w-full max-w-5xl mx-auto px-3 sm:px-6 pt-3 sm:pt-4 pb-1.5 flex items-center justify-between gap-1.5 sm:gap-3">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
          <button
            type="button"
            onClick={() => {
              soundService.play('tap');
              setPaused(true);
            }}
            aria-label="Open pause menu"
            className="inline-flex items-center justify-center w-10 h-10 sm:w-11 sm:h-11 rounded-2xl glass-panel-subtle hover:bg-white/15 text-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 cursor-pointer shrink-0"
          >
            <Pause className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>

          <div className="min-w-0 overflow-hidden">
            <div className="flex items-center gap-1 text-[10px] sm:text-xs text-slate-300/85 whitespace-nowrap min-w-0">
              <span className={isWater ? 'text-sky-300 font-medium shrink-0' : 'text-purple-300 font-medium shrink-0'}>
                {isWater ? 'Water Sort' : 'Ball Sort'}
              </span>
              <span aria-hidden="true" className="shrink-0">·</span>
              <span className="font-mono-num truncate">{dailyDef.dateKey}</span>
            </div>
            <h1 className="font-display text-base sm:text-2xl font-bold text-white leading-tight whitespace-nowrap truncate">
              Daily Challenge
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-1 sm:gap-2.5 shrink-0">
          {onToggleMasterMute && (
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                if (profile.settings.masterMuted) {
                  soundService.configure({ masterMuted: false });
                  soundService.play('tap');
                }
                onToggleMasterMute();
              }}
              aria-label={
                profile.settings.masterMuted ? 'Unmute all audio (M)' : 'Mute all audio (M)'
              }
              aria-pressed={profile.settings.masterMuted}
              data-testid="daily-mute-toggle"
              className={`inline-flex items-center justify-center w-10 h-10 sm:w-11 sm:h-11 rounded-2xl glass-panel-subtle hover:bg-white/15 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 cursor-pointer shrink-0 ${
                profile.settings.masterMuted
                  ? 'text-rose-300 border-rose-400/30'
                  : 'text-slate-200'
              }`}
            >
              {profile.settings.masterMuted ? (
                <VolumeX className="w-4 h-4 sm:w-5 sm:h-5" />
              ) : (
                <Volume2 className="w-4 h-4 sm:w-5 sm:h-5" />
              )}
            </button>
          )}

          <div
            className="min-h-[40px] px-2 sm:px-3.5 py-1.5 rounded-2xl glass-panel-subtle flex items-center gap-1 sm:gap-2"
            aria-label={`Moves: ${currentMoves}`}
          >
            <span className="text-[10px] sm:text-xs text-slate-300/80">Moves</span>
            <span className="font-mono-num text-xs sm:text-base font-semibold text-white">
              {currentMoves}
            </span>
          </div>

          <CoinDisplay coins={profile.coinBalance} className="!px-2 sm:!px-3.5 !gap-1 sm:!gap-2" />
        </div>
      </header>

      <main className="flex-1 w-full max-w-5xl mx-auto px-3 sm:px-6 flex flex-col items-center justify-center gap-2.5 sm:gap-3.5 py-1.5 sm:py-2 animate-screen-enter">
        {/* Streak + 7-Day Calendar Ribbon */}
        <GlassPanel subtle className="w-full max-w-3xl px-3 sm:px-5 py-2 sm:py-2.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] sm:text-xs">
            <div className="flex items-center gap-1.5 text-slate-200">
              <Calendar className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-300 shrink-0" />
              <span className="font-semibold">
                {challengeStatus.completedToday
                  ? "Today's Challenge Completed"
                  : `Today's Reward: +${DAILY_CHALLENGE_COIN_REWARD} Coins`}
              </span>
            </div>
            <div className="flex items-center gap-2.5 font-mono-num text-amber-200">
              <span className="inline-flex items-center gap-1" data-testid="daily-streak-count">
                <Flame className="w-3.5 h-3.5 text-amber-400" />
                {challengeStatus.streakCount}d Streak
              </span>
              <span className="text-slate-300/80">
                Best {challengeStatus.bestStreak}d
              </span>
              <span className="text-slate-300/80">
                Total {challengeStatus.totalCompleted}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1 sm:gap-2" data-testid="daily-calendar-strip">
            {challengeStatus.recentDays.map((day) => (
              <div
                key={day.dateKey}
                className={`rounded-xl py-1 px-1 flex flex-col items-center justify-center border text-center ${
                  day.completed
                    ? 'bg-emerald-500/18 border-emerald-400/40 text-emerald-100'
                    : day.isToday
                      ? 'bg-amber-500/15 border-amber-300/45 text-amber-100'
                      : 'bg-white/[0.03] border-white/[0.08] text-slate-300/80'
                }`}
              >
                <span className="text-[9.5px] leading-none">{day.weekdayShort}</span>
                <span className="font-mono-num text-[11px] sm:text-xs font-bold mt-0.5">
                  {day.dayOfMonth}
                </span>
                <span className="text-[8.5px] leading-none mt-0.5 text-slate-300/85">
                  {day.completed ? 'Done' : day.mode === 'water' ? 'W' : 'B'}
                </span>
              </div>
            ))}
          </div>
        </GlassPanel>

        <GlassPanel
          subtle
          className="px-3.5 py-2 rounded-2xl flex items-center gap-2 max-w-xl w-full"
        >
          <Info
            className={`w-4 h-4 shrink-0 ${isWater ? 'text-sky-300' : 'text-purple-300'}`}
          />
          <p
            role="status"
            aria-live="polite"
            className="text-xs sm:text-sm text-slate-200/90 leading-snug"
            data-testid="daily-status-note"
          >
            {statusNote}
          </p>
        </GlassPanel>

        {!currentCompleted && !hasValidMoves && (
          <GlassPanel
            subtle
            className="px-4 py-3 rounded-2xl max-w-xl w-full border-amber-400/35 bg-amber-500/10 flex flex-wrap items-center justify-between gap-2.5"
            data-testid="daily-dead-end-banner"
          >
            <p className="text-xs sm:text-sm text-amber-100 leading-snug">
              {isWater
                ? 'No valid pours remain on this board.'
                : 'No valid moves remain on this board.'}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {currentHistoryLength > 0 && (
                <GameButton
                  variant="secondary"
                  className="px-3 py-1.5 text-xs"
                  onClick={() => handleActionSelect('undo')}
                >
                  Undo Move
                </GameButton>
              )}
              {canExtraContainer && (
                <GameButton
                  variant={isWater ? 'cyan' : 'violet'}
                  className="px-3 py-1.5 text-xs"
                  onClick={() => handleActionSelect('extra_container')}
                >
                  {isWater ? '+ Extra Bottle' : '+ Extra Tube'}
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

        <GlassPanel className="w-full px-3 sm:px-8 py-3.5 sm:py-7">
          {isWater ? (
            <WaterSortBoardPreview
              containers={waterState.bottles}
              capacity={waterState.capacity}
              showColorSymbols={profile.settings.colorblindLabels}
              selectedIndex={waterState.selectedBottleIndex}
              completedIndices={waterCompletedIndices}
              justCompletedIndex={justCompletedIndex}
              pouringMove={pouringMove}
              invalidBottleIndex={invalidContainerIndex}
              hintMove={hintMove}
              reducedMotion={reducedMotion}
              disabled={waterState.isCompleted || paused}
              onBottleTap={handleBottleTap}
            />
          ) : (
            <BallSortBoardPreview
              containers={ballState.tubes}
              capacity={ballState.capacity}
              showColorSymbols={profile.settings.colorblindLabels}
              selectedIndex={ballState.selectedTubeIndex}
              completedIndices={ballCompletedIndices}
              justCompletedIndex={justCompletedIndex}
              movedToIndex={movedToIndex}
              invalidTubeIndex={invalidContainerIndex}
              hintMove={hintMove}
              reducedMotion={reducedMotion}
              disabled={ballState.isCompleted || paused}
              onTubeTap={handleTubeTap}
            />
          )}

          <div className="text-center text-xs text-slate-300/75 pt-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
            <span>Seed {dailyDef.seed}</span>
            <span aria-hidden="true">·</span>
            <span>
              {currentContainerCount} {isWater ? 'Bottles' : 'Tubes'}
            </span>
            <span aria-hidden="true">·</span>
            <span>Target Par {dailyDef.parMoves} Moves</span>
            <span aria-hidden="true">·</span>
            <span className={isWater ? 'text-sky-200/90' : 'text-purple-200/90'}>
              {starPace.label}
            </span>
          </div>
          <p className="hidden sm:block text-center text-[11px] text-slate-400/75 pt-1.5">
            Keys: 1–0 Select · ←/→ Navigate · Enter/Space Move · Z Undo · H Hint · R Restart · M Mute · P Pause
          </p>

          {currentCompleted && !victoryOpen && (
            <div className="pt-3 flex justify-center">
              <GameButton
                variant={isWater ? 'cyan' : 'violet'}
                onClick={() => setVictoryOpen(true)}
              >
                View Challenge Results
              </GameButton>
            </div>
          )}
        </GlassPanel>
      </main>

      <GameActionDock
        mode={dailyDef.mode}
        onActionSelect={handleActionSelect}
        boosterCounts={profile.boosters}
        disabledActions={{
          undo: currentHistoryLength === 0 || currentCompleted,
          restart: currentMoves === 0 && extraContainersUsed === 0 && !currentCompleted,
          hint: currentCompleted,
          extra_container: !canExtraContainer,
        }}
      />

      <ModalDialog
        open={paused}
        title="Daily Challenge Paused"
        subtitle={`${dailyDef.dateKey} · ${isWater ? 'Water Sort' : 'Ball Sort'}`}
        onClose={() => setPaused(false)}
      >
        <div className="space-y-2.5">
          <GameButton
            variant={isWater ? 'cyan' : 'violet'}
            fullWidth
            onClick={() => setPaused(false)}
          >
            Resume Challenge
          </GameButton>
          <GameButton
            variant="secondary"
            fullWidth
            onClick={() => {
              setPaused(false);
              handleRequestRestart();
            }}
          >
            Restart Challenge
          </GameButton>
          <GameButton
            variant="secondary"
            fullWidth
            onClick={() => {
              setPaused(false);
              onOpenSettings();
            }}
          >
            Settings &amp; Audio
          </GameButton>
          <GameButton
            variant="ghost"
            fullWidth
            onClick={() => {
              setPaused(false);
              onBack();
            }}
          >
            Back to Main Menu
          </GameButton>
        </div>
      </ModalDialog>

      <ModalDialog
        open={restartConfirmOpen}
        title="Restart Daily Challenge?"
        subtitle={`${dailyDef.dateKey} · ${currentMoves} move${currentMoves === 1 ? '' : 's'} made`}
        onClose={() => setRestartConfirmOpen(false)}
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-300 leading-relaxed">
            This resets today&apos;s daily puzzle back to its starting layout. Restarting is free.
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
              variant={isWater ? 'cyan' : 'violet'}
              fullWidth
              className="px-3 text-sm"
              onClick={executeRestart}
              data-testid="daily-confirm-restart-btn"
            >
              <RotateCcw className="w-4 h-4 shrink-0" />
              <span>Restart</span>
            </GameButton>
          </div>
        </div>
      </ModalDialog>

      <BoosterPurchaseModal
        open={purchasePromptBooster !== null}
        boosterId={purchasePromptBooster}
        coinBalance={profile.coinBalance}
        modeVariant={isWater ? 'cyan' : 'violet'}
        actionVerb="buy_and_use"
        onConfirm={handleConfirmBoosterPurchase}
        onClose={() => setPurchasePromptBooster(null)}
      />

      <ModalDialog
        open={victoryOpen}
        title="Daily Challenge Solved!"
        subtitle={`${dailyDef.dateKey} · ${isWater ? 'Water Sort' : 'Ball Sort'}`}
        onClose={() => setVictoryOpen(false)}
      >
        <div className="space-y-4 text-center" data-testid="daily-victory-modal">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-emerald-500/20 border border-emerald-400/35 flex items-center justify-center">
            {victoryOutcome && victoryOutcome.coinsAwarded > 0 ? (
              <Sparkles className="w-7 h-7 text-amber-300" />
            ) : (
              <CheckCircle2 className="w-7 h-7 text-emerald-300" />
            )}
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="glass-panel-subtle rounded-2xl p-3">
              <div className="text-[11px] text-slate-300/80">Moves</div>
              <div className="font-mono-num text-lg font-bold text-white mt-0.5">
                {currentMoves}
              </div>
            </div>
            <div className="glass-panel-subtle rounded-2xl p-3">
              <div className="text-[11px] text-slate-300/80">Reward</div>
              <div
                className="font-mono-num text-lg font-bold text-amber-300 mt-0.5 inline-flex items-center gap-1 justify-center"
                data-testid="daily-victory-coins"
              >
                <Coins className="w-4 h-4" />
                +{victoryOutcome?.coinsAwarded ?? 0}
              </div>
            </div>
            <div className="glass-panel-subtle rounded-2xl p-3">
              <div className="text-[11px] text-slate-300/80">Streak</div>
              <div className="font-mono-num text-lg font-bold text-emerald-300 mt-0.5">
                {victoryOutcome?.streakCount ?? challengeStatus.streakCount}d
              </div>
            </div>
          </div>

          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            {victoryOutcome?.alreadyClaimedToday
              ? "Today's +50 coin reward was already claimed earlier. Come back tomorrow for the next puzzle!"
              : 'Your daily streak and coin balance have been saved locally.'}
          </p>

          {victoryOutcome && victoryOutcome.newlyUnlockedAchievements.length > 0 && (
            <div className="glass-panel-subtle rounded-2xl p-3 border-amber-400/30 bg-amber-500/10 text-left space-y-1">
              {victoryOutcome.newlyUnlockedAchievements.map((ach) => (
                <div key={ach.id} className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-amber-200">
                    <Trophy className="w-3.5 h-3.5 text-amber-300" />
                    {ach.title} Unlocked!
                  </span>
                  <span className="font-mono-num text-amber-300 font-bold">
                    +{ach.rewardCoins} coins
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
            <GameButton
              variant="secondary"
              fullWidth
              className="px-3 text-sm"
              onClick={executeRestart}
            >
              <RotateCcw className="w-4 h-4 shrink-0" />
              <span>Replay Today</span>
            </GameButton>
            <GameButton
              variant={isWater ? 'cyan' : 'violet'}
              fullWidth
              className="px-3 text-sm"
              onClick={() => {
                setVictoryOpen(false);
                onBack();
              }}
            >
              <span>Main Menu</span>
            </GameButton>
          </div>
        </div>
      </ModalDialog>
    </div>
  );
};
