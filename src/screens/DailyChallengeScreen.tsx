import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Coins,
  Info,
  LayoutDashboard,
  Maximize2,
  Minimize2,
  Pause,
  RotateCcw,
  Sparkles,
  Star,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { soundService } from '../audio/soundService';
import { BallSortBoardPreview } from '../components/ball-sort/BallSortBoardPreview';
import { DailyChallengeDashboard } from '../components/daily/DailyChallengeDashboard';
import { BoosterPurchaseModal } from '../components/game/BoosterPurchaseModal';
import { GameActionDock, type GameActionType } from '../components/game/GameActionDock';
import { VictoryCelebrationOverlay } from '../components/game/VictoryCelebrationOverlay';
import { CoinDisplay } from '../components/shared/CoinDisplay';
import { GameButton } from '../components/shared/GameButton';
import { GlassPanel } from '../components/shared/GlassPanel';
import { ModalDialog } from '../components/shared/ModalDialog';
import { hasOpenModal } from '../components/shared/modalFocus';
import { ProgressBar } from '../components/shared/ProgressBar';
import { ReducedMotionNotice } from '../components/shared/ReducedMotionNotice';
import {
  WaterSortBoardPreview,
  type ActivePourAnimation,
} from '../components/water-sort/WaterSortBoardPreview';
import type { BoosterConsumeResult } from '../economy/boosterService';
import { useAnimatedCountUp } from '../hooks/useAnimatedCountUp';
import { useEffectiveReducedMotion } from '../hooks/useEffectiveReducedMotion';
import { getBoardPanelCosmeticClasses } from '../profile/gameplayCosmetics';
import { resolveCustomizationWithUnlocks } from '../profile/profileCustomization';
import { DAILY_CHALLENGE_COIN_REWARD } from '../economy/economyConfig';
import {
  formatExtraContainerAllowance,
  getActionAvailabilityInfo,
  getValidBallDestinationIndices,
  getValidWaterDestinationIndices,
  shouldClearAnimationToken,
} from '../game/shared/gameplayFeedback';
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
  computeWaterPourDurationMs,
  computeWaterVictoryDelayMs,
  resolveNextBallTransfers,
  resolveNextWaterPours,
  toBoardLocalRect,
  type ActiveBallTransfer,
  type ActiveWaterPourTransfer,
} from '../game/shared/transferAnimation';
import {
  buildVictoryRevealSchedule,
  resolveDailyVictoryCelebration,
} from '../game/shared/victoryCelebrations';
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
  getDailyChallengeBoardProgress,
  getDailyChallengeDefinition,
  getDailyChallengeStatus,
  getMsUntilNextLocalMidnight,
  parseLocalDateKeyAtNoon,
  type DailyChallengeCompletionOutcome,
} from '../rewards/dailyChallengeService';
import { getLocalDateKey } from '../rewards/dailyRewardsService';
import {
  clearActiveRun,
  loadActiveBallRun,
  loadActiveWaterRun,
  saveActiveBallRun,
  saveActiveWaterRun,
} from '../storage/activeRunStorage';
import { calculateStarsForMoves } from '../systems/profileManager';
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
  onOpenWeeklyChallenges?: () => void;
  onBack: () => void;
  onToggleMasterMute?: () => void;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  onPauseStateChange?: (paused: boolean) => void;
  saveConflictDetected?: boolean;
}

const DAILY_RUN_SYNTHETIC_LEVEL = 1;

export const DailyChallengeScreen: React.FC<DailyChallengeScreenProps> = ({
  profile,
  onCompleteDailyChallenge,
  onUseBooster,
  onBuyAndUseBooster,
  onRecordPlayTime,
  onOpenSettings,
  onOpenWeeklyChallenges,
  onBack,
  onToggleMasterMute,
  isFullscreen = false,
  onToggleFullscreen,
  onPauseStateChange,
  saveConflictDetected = false,
}) => {
  const [activeDateKey, setActiveDateKey] = useState<string>(() => getLocalDateKey());
  const dailyDef = useMemo(
    () => getDailyChallengeDefinition(activeDateKey),
    [activeDateKey],
  );
  const challengeStatus = useMemo(
    () =>
      getDailyChallengeStatus(
        profile,
        parseLocalDateKeyAtNoon(activeDateKey) ?? new Date(),
      ),
    [activeDateKey, profile],
  );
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
  const resolvedCustomization = useMemo(
    () => resolveCustomizationWithUnlocks(profile, profile.customization),
    [profile],
  );
  const boardBackdropClass = getBoardPanelCosmeticClasses(
    resolvedCustomization.gameplayBackgroundId,
  );

  const [viewMode, setViewMode] = useState<'dashboard' | 'playing'>('dashboard');
  const [msUntilMidnight, setMsUntilMidnight] = useState<number>(() =>
    getMsUntilNextLocalMidnight(),
  );
  const [paused, setPaused] = useState(false);
  const [restartConfirmOpen, setRestartConfirmOpen] = useState(false);
  const [purchasePromptBooster, setPurchasePromptBooster] = useState<BoosterId | null>(null);
  const [victoryOpen, setVictoryOpen] = useState(false);
  const [victoryOutcome, setVictoryOutcome] =
    useState<DailyChallengeCompletionOutcome | null>(null);

  const [statusNote, setStatusNote] = useState<string>(() => {
    if (challengeStatus.completedToday) {
      return `Today's +${DAILY_CHALLENGE_COIN_REWARD} coin reward is claimed — replay anytime for practice.`;
    }
    const activeMoves = isWater ? initialWaterState.moves : initialBallState.moves;
    if (restoredFromRun) {
      return `Resumed Daily Challenge (${dailyDef.dateKey}) at ${activeMoves} move${activeMoves === 1 ? '' : 's'}.`;
    }
    return isWater
      ? `Solve today's Water Sort challenge to earn +${DAILY_CHALLENGE_COIN_REWARD} coins.`
      : `Solve today's Ball Sort challenge to earn +${DAILY_CHALLENGE_COIN_REWARD} coins.`;
  });

  const [pouringMove, setPouringMove] = useState<ActivePourAnimation | null>(null);
  const [activePours, setActivePours] = useState<ActiveWaterPourTransfer[]>([]);
  const [movedToIndex, setMovedToIndex] = useState<number | null>(null);
  const [activeBallTransfers, setActiveBallTransfers] = useState<ActiveBallTransfer[]>([]);
  const [invalidContainerIndex, setInvalidContainerIndex] = useState<number | null>(null);
  const [justCompletedIndex, setJustCompletedIndex] = useState<number | null>(null);
  const [hintMove, setHintMove] = useState<{ fromIndex: number; toIndex: number } | null>(null);

  const pourTimersRef = useRef<Map<number, number>>(new Map());
  const ballTransferTimersRef = useRef<Map<number, number>>(new Map());
  const invalidTimerRef = useRef<number | null>(null);
  const completeTimerRef = useRef<number | null>(null);
  const victoryTimerRef = useRef<number | null>(null);
  const animKeyRef = useRef<number>(0);
  const animTokenRef = useRef<number>(0);
  const ballMoveTokenRef = useRef<number>(0);
  const invalidTokenRef = useRef<number>(0);
  const completeTokenRef = useRef<number>(0);
  const victoryTokenRef = useRef<number>(0);
  const purchaseInFlightRef = useRef<boolean>(false);
  const recordedWinRef = useRef<boolean>(false);
  const waterHintCacheRef = useRef<HintMoveCache<WaterSortMove>>(new HintMoveCache(32));
  const ballHintCacheRef = useRef<HintMoveCache<BallSortMove>>(new HintMoveCache(32));

  const waterStateRef = useRef<WaterSortState>(waterState);
  waterStateRef.current = waterState;
  const ballStateRef = useRef<BallSortState>(ballState);
  ballStateRef.current = ballState;
  const activeDateKeyRef = useRef<string>(activeDateKey);
  activeDateKeyRef.current = activeDateKey;

  const reducedMotion = useEffectiveReducedMotion(profile.settings.reducedMotion);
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

  const dailyDisplayStars = useMemo(
    () => calculateStarsForMoves(currentMoves, dailyDef.parMoves),
    [currentMoves, dailyDef.parMoves],
  );

  const dailyCelebration = useMemo(
    () =>
      resolveDailyVictoryCelebration({
        mode: isWater ? 'water' : 'ball',
        ok: victoryOutcome?.ok ?? true,
        alreadyClaimedToday: Boolean(victoryOutcome?.alreadyClaimedToday),
        starsEarned: dailyDisplayStars,
        streakCount: victoryOutcome?.streakCount ?? challengeStatus.streakCount,
        coinsAwarded: victoryOutcome?.coinsAwarded ?? 0,
        xpAwarded: victoryOutcome?.xpAwarded ?? 0,
        leveledUp: victoryOutcome?.leveledUp,
        currentLevel: victoryOutcome?.currentLevel,
        newlyUnlockedAchievements: victoryOutcome?.newlyUnlockedAchievements,
        reducedMotion,
      }),
    [
      challengeStatus.streakCount,
      dailyDisplayStars,
      isWater,
      reducedMotion,
      victoryOutcome,
    ],
  );

  const dailyReveal = useMemo(
    () => buildVictoryRevealSchedule(dailyCelebration),
    [dailyCelebration],
  );

  const dailyCoinsAwarded = victoryOutcome?.coinsAwarded ?? 0;
  const dailyXpAwarded = victoryOutcome?.xpAwarded ?? 0;
  const dailyRewardFresh =
    Boolean(victoryOutcome?.ok) && !victoryOutcome?.alreadyClaimedToday;

  const dailyCoinsRef = useAnimatedCountUp<HTMLSpanElement>({
    target: dailyCoinsAwarded,
    active: victoryOpen && dailyRewardFresh,
    startDelayMs: dailyReveal.coinCountUpStartMs,
    durationMs: dailyReveal.coinCountUpDurationMs,
    reducedMotion: !dailyCelebration.enableAnimations,
    format: (v) => `+${v}`,
  });

  const dailyXpRef = useAnimatedCountUp<HTMLSpanElement>({
    target: dailyXpAwarded,
    active: victoryOpen && dailyRewardFresh,
    startDelayMs: dailyReveal.xpCountUpStartMs,
    durationMs: dailyReveal.xpCountUpDurationMs,
    reducedMotion: !dailyCelebration.enableAnimations,
    format: (v) => `+${v} XP`,
  });

  const clearBallTransferTimers = useCallback(() => {
    ballMoveTokenRef.current += 1;
    for (const timerId of ballTransferTimersRef.current.values()) {
      window.clearTimeout(timerId);
    }
    ballTransferTimersRef.current.clear();
  }, []);

  const clearPourTimers = useCallback(() => {
    animTokenRef.current += 1;
    for (const timerId of pourTimersRef.current.values()) {
      window.clearTimeout(timerId);
    }
    pourTimersRef.current.clear();
  }, []);

  const clearTransientTimers = useCallback(() => {
    clearPourTimers();
    clearBallTransferTimers();
    invalidTokenRef.current += 1;
    completeTokenRef.current += 1;
    victoryTokenRef.current += 1;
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
  }, [clearBallTransferTimers, clearPourTimers]);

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
    if (paused || viewMode === 'dashboard') {
      clearTransientTimers();
      setPouringMove(null);
      setActivePours([]);
      setMovedToIndex(null);
      setActiveBallTransfers([]);
      setInvalidContainerIndex(null);
      setJustCompletedIndex(null);
    }
  }, [clearTransientTimers, paused, viewMode]);

  const rolloverToDateKey = useCallback(
    (nextDateKey: string, overrideNote?: string) => {
      clearTransientTimers();
      clearActiveRun('daily_challenge');
      recordedWinRef.current = false;
      waterHintCacheRef.current.clear();
      ballHintCacheRef.current.clear();
      setPouringMove(null);
      setActivePours([]);
      setMovedToIndex(null);
      setActiveBallTransfers([]);
      setInvalidContainerIndex(null);
      setJustCompletedIndex(null);
      setHintMove(null);
      setVictoryOpen(false);
      setVictoryOutcome(null);
      setRestartConfirmOpen(false);
      setPurchasePromptBooster(null);
      setPaused(false);

      const nextDef = getDailyChallengeDefinition(nextDateKey);
      setActiveDateKey(nextDateKey);
      if (nextDef.mode === 'water') {
        setWaterState(
          createInitialWaterSortState({
            levelNumber: DAILY_RUN_SYNTHETIC_LEVEL,
            capacity: nextDef.capacity,
            bottles: nextDef.containers,
          }),
        );
        setBallState(
          createInitialBallSortState({
            levelNumber: DAILY_RUN_SYNTHETIC_LEVEL,
            capacity: nextDef.capacity,
            tubes: [],
          }),
        );
      } else {
        setWaterState(
          createInitialWaterSortState({
            levelNumber: DAILY_RUN_SYNTHETIC_LEVEL,
            capacity: nextDef.capacity,
            bottles: [],
          }),
        );
        setBallState(
          createInitialBallSortState({
            levelNumber: DAILY_RUN_SYNTHETIC_LEVEL,
            capacity: nextDef.capacity,
            tubes: nextDef.containers,
          }),
        );
      }

      setStatusNote(
        overrideNote ??
          `New Daily Challenge (${nextDateKey}) is now live! Solve ${nextDef.mode === 'water' ? 'Water Sort' : 'Ball Sort'} for +${DAILY_CHALLENGE_COIN_REWARD} coins.`,
      );
    },
    [clearTransientTimers],
  );

  useEffect(() => {
    let countdownTimer: number | null = null;
    const scheduleTick = () => {
      const remaining = getMsUntilNextLocalMidnight();
      setMsUntilMidnight(remaining);
      const nextInterval = remaining <= 60_000 ? 1_000 : 30_000;
      countdownTimer = window.setTimeout(scheduleTick, nextInterval);
    };

    const checkDateRollover = () => {
      const liveDateKey = getLocalDateKey();
      setMsUntilMidnight(getMsUntilNextLocalMidnight());
      if (liveDateKey !== activeDateKeyRef.current) {
        rolloverToDateKey(liveDateKey);
      }
    };

    const delayMs = Math.min(getMsUntilNextLocalMidnight() + 50, 2_147_483_647);
    const midnightTimer = window.setTimeout(checkDateRollover, delayMs);
    scheduleTick();

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        checkDateRollover();
      }
    };

    window.addEventListener('focus', checkDateRollover);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.clearTimeout(midnightTimer);
      if (countdownTimer !== null) window.clearTimeout(countdownTimer);
      window.removeEventListener('focus', checkDateRollover);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [activeDateKey, rolloverToDateKey]);

  useEffect(() => {
    onPauseStateChange?.(paused && viewMode === 'playing');
  }, [paused, onPauseStateChange, viewMode]);

  useEffect(() => {
    if (isWater) {
      const current = waterStateRef.current;
      if (current.isCompleted) {
        clearActiveRun('daily_challenge');
        return;
      }
      if (current.moves > 0 || current.extraBottlesAdded > 0) {
        saveActiveWaterRun({
          playerId: profile.playerId,
          slot: 'daily_challenge',
          seed: dailyDef.seed,
          dateKey: dailyDef.dateKey,
          state: current,
        });
      } else {
        clearActiveRun('daily_challenge');
      }
    } else {
      const current = ballStateRef.current;
      if (current.isCompleted) {
        clearActiveRun('daily_challenge');
        return;
      }
      if (current.moves > 0 || current.extraTubesAdded > 0) {
        saveActiveBallRun({
          playerId: profile.playerId,
          slot: 'daily_challenge',
          seed: dailyDef.seed,
          dateKey: dailyDef.dateKey,
          state: current,
        });
      } else {
        clearActiveRun('daily_challenge');
      }
    }
  }, [
    ballState.extraTubesAdded,
    ballState.isCompleted,
    ballState.moves,
    ballState.tubes,
    dailyDef.dateKey,
    dailyDef.seed,
    isWater,
    profile.playerId,
    waterState.bottles,
    waterState.extraBottlesAdded,
    waterState.isCompleted,
    waterState.moves,
  ]);

  const { flushNow: flushPlayTime } = useActivePlayTimeTracker({
    active:
      viewMode === 'playing' &&
      !paused &&
      !restartConfirmOpen &&
      purchasePromptBooster === null &&
      !victoryOpen &&
      !currentCompleted,
    onFlushPlayTime: onRecordPlayTime,
  });

  const boardProgress = useMemo(
    () =>
      getDailyChallengeBoardProgress(
        dailyDef.mode,
        isWater ? waterState.bottles : ballState.tubes,
        isWater ? waterState.capacity : ballState.capacity,
      ),
    [
      ballState.capacity,
      ballState.tubes,
      dailyDef.mode,
      isWater,
      waterState.bottles,
      waterState.capacity,
    ],
  );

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
    return isWater
      ? hasAnyValidWaterMove(waterStateRef.current)
      : hasAnyValidBallMove(ballStateRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    ballState.capacity,
    ballState.tubes,
    currentCompleted,
    isWater,
    waterState.bottles,
    waterState.capacity,
  ]);

  const getCachedHintMove = useCallback((): { fromIndex: number; toIndex: number } | null => {
    if (isWater) {
      const state = waterStateRef.current;
      const key = encodeWaterBoardLayoutKey(state);
      const cached = waterHintCacheRef.current.get(key);
      if (cached.hit) {
        return cached.move;
      }
      const move = findSuggestedMove(state);
      waterHintCacheRef.current.set(key, move);
      return move;
    }
    const state = ballStateRef.current;
    const key = encodeBallBoardLayoutKey(state);
    const cached = ballHintCacheRef.current.get(key);
    if (cached.hit) {
      return cached.move;
    }
    const move = findSuggestedBallMove(state);
    ballHintCacheRef.current.set(key, move);
    return move;
  }, [isWater]);

  const handleVictory = useCallback(
    (movesUsed: number, delayMs?: number) => {
      if (recordedWinRef.current) return;
      const liveTodayKey = getLocalDateKey();
      const outcome = onCompleteDailyChallenge(dailyDef.dateKey, movesUsed);
      if (!outcome.ok) {
        if (liveTodayKey !== dailyDef.dateKey || outcome.errorCode === 'expired') {
          rolloverToDateKey(
            liveTodayKey,
            outcome.error ??
              `Daily Challenge rolled over to ${liveTodayKey} at local midnight — loaded today's puzzle.`,
          );
          return;
        }
        // Clock rollback or multi-tab conflict: preserve board and surface clear notice
        flushPlayTime();
        setVictoryOutcome(outcome);
        setStatusNote(
          outcome.error ?? 'Reward could not be saved right now. Please check Settings.',
        );
        soundService.pulseHaptic('error');
        if (victoryTimerRef.current !== null) {
          window.clearTimeout(victoryTimerRef.current);
        }
        const errVictoryToken = (victoryTokenRef.current += 1);
        victoryTimerRef.current = window.setTimeout(
          () => {
            if (!shouldClearAnimationToken(victoryTokenRef.current, errVictoryToken)) return;
            victoryTimerRef.current = null;
            setVictoryOpen(true);
          },
          reducedMotion ? 20 : (delayMs ?? 240),
        );
        return;
      }

      recordedWinRef.current = true;
      clearActiveRun('daily_challenge');
      flushPlayTime();
      setVictoryOutcome(outcome);
      setStatusNote(
        outcome.coinsAwarded > 0
          ? `Daily Challenge complete in ${movesUsed} moves! +${outcome.coinsAwarded} coins & +${outcome.xpAwarded ?? challengeStatus.xpReward} XP earned.`
          : `Daily Challenge solved in ${movesUsed} moves (daily reward already claimed).`,
      );
      soundService.pulseHaptic('success');
      if (victoryTimerRef.current !== null) {
        window.clearTimeout(victoryTimerRef.current);
      }
      const victoryToken = (victoryTokenRef.current += 1);
      victoryTimerRef.current = window.setTimeout(
        () => {
          if (!shouldClearAnimationToken(victoryTokenRef.current, victoryToken)) return;
          victoryTimerRef.current = null;
          soundService.play('victory');
          setVictoryOpen(true);
        },
        reducedMotion ? 20 : (delayMs ?? 260),
      );
    },
    [
      challengeStatus.xpReward,
      dailyDef.dateKey,
      flushPlayTime,
      onCompleteDailyChallenge,
      reducedMotion,
      rolloverToDateKey,
    ],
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
          setPouringMove(null);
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
    [clearPourTimers, handleVictory, paused, reducedMotion],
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
            const layoutW = boardEl.clientWidth || boardEl.offsetWidth;
            const layoutH = boardEl.clientHeight || boardEl.offsetHeight;
            const localSrc = toBoardLocalRect(boardRect, srcSvg.getBoundingClientRect(), layoutW, layoutH);
            const localDst = toBoardLocalRect(boardRect, dstSvg.getBoundingClientRect(), layoutW, layoutH);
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
          setMovedToIndex(null);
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
    [clearBallTransferTimers, handleVictory, paused, reducedMotion],
  );

  const executeRestart = useCallback(() => {
    clearTransientTimers();
    clearActiveRun('daily_challenge');
    recordedWinRef.current = false;
    setPouringMove(null);
    setActivePours([]);
    setMovedToIndex(null);
    setActiveBallTransfers([]);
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
        const res = undoMove(waterStateRef.current);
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
        clearPourTimers();
        setHintMove(null);
        setPouringMove(null);
        setActivePours([]);
        setWaterState(res.state);
        setStatusNote(`Move undone · Back to ${res.state.moves} moves.`);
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
        soundService.play('undo');
        soundService.pulseHaptic('light');
        clearBallTransferTimers();
        setHintMove(null);
        setMovedToIndex(null);
        setActiveBallTransfers([]);
        setBallState(res.state);
        setStatusNote(`Move undone · Back to ${res.state.moves} moves.`);
      }
    },
    [clearBallTransferTimers, clearPourTimers, isWater, onUseBooster],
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
        const current = waterStateRef.current;
        const check = canAddExtraBottle(current);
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
        const addedRes = addExtraBottle(current);
        if (!addedRes.added || addedRes.newBottleIndex === null) return;
        soundService.play('extra_container');
        soundService.pulseHaptic('medium');
        clearPourTimers();
        setPouringMove(null);
        setActivePours([]);
        setHintMove(null);
        setWaterState(addedRes.state);
        setStatusNote(`Extra Bottle added (Bottle ${addedRes.newBottleIndex + 1}).`);
      } else {
        const current = ballStateRef.current;
        const check = canAddExtraTube(current);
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
        const addedRes = addExtraTube(current);
        if (!addedRes.added || addedRes.newTubeIndex === null) return;
        soundService.play('extra_container');
        soundService.pulseHaptic('medium');
        clearBallTransferTimers();
        setMovedToIndex(null);
        setActiveBallTransfers([]);
        setHintMove(null);
        setBallState(addedRes.state);
        setStatusNote(`Extra Tube added (Tube ${addedRes.newTubeIndex + 1}).`);
      }
    },
    [clearBallTransferTimers, isWater, onUseBooster],
  );

  const handleConfirmBoosterPurchase = (boosterId: BoosterId) => {
    if (purchaseInFlightRef.current) return;
    purchaseInFlightRef.current = true;
    try {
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
        (!isWater || !canAddExtraBottle(waterStateRef.current).allowed)
      ) {
        setPurchasePromptBooster(null);
        return;
      }
      if (
        boosterId === 'extra_tube' &&
        (isWater || !canAddExtraTube(ballStateRef.current).allowed)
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
    } finally {
      purchaseInFlightRef.current = false;
    }
  };

  const handleRequestRestartRef = useRef<() => void>(() => {});
  handleRequestRestartRef.current = handleRequestRestart;

  const handleActionSelect = useCallback(
    (action: GameActionType) => {
      if (action === 'undo') {
        const completed = isWater
          ? waterStateRef.current.isCompleted
          : ballStateRef.current.isCompleted;
        const historyLen = isWater
          ? waterStateRef.current.history.length
          : ballStateRef.current.history.length;
        if (completed || historyLen === 0) return;
        if (profile.boosters.undo > 0) applyUndoAction(true);
        else setPurchasePromptBooster('undo');
        return;
      }
      if (action === 'restart') {
        handleRequestRestartRef.current();
        return;
      }
      if (action === 'hint') {
        const completed = isWater
          ? waterStateRef.current.isCompleted
          : ballStateRef.current.isCompleted;
        if (completed) return;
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
          ? canAddExtraBottle(waterStateRef.current).allowed
          : canAddExtraTube(ballStateRef.current).allowed;
        if (!allowed) return;
        const boosterId: BoosterId = isWater ? 'extra_bottle' : 'extra_tube';
        if (profile.boosters[boosterId] > 0) applyExtraContainerAction(true);
        else setPurchasePromptBooster(boosterId);
      }
    },
    [
      applyExtraContainerAction,
      applyHintAction,
      applyUndoAction,
      getCachedHintMove,
      isWater,
      profile.boosters,
    ],
  );

  const handleActionSelectRef = useRef<(action: GameActionType) => void>(() => {});
  handleActionSelectRef.current = handleActionSelect;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (viewMode !== 'playing') return;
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

    const onRequestPause = () => {
      if (viewMode !== 'playing') return;
      const hasBlockingModal =
        victoryOpen || restartConfirmOpen || purchasePromptBooster !== null || hasOpenModal();
      if (!paused && !hasBlockingModal) {
        setPaused(true);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('csg:request-pause', onRequestPause);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('csg:request-pause', onRequestPause);
    };
  }, [
    handleBottleTap,
    handleTubeTap,
    isWater,
    paused,
    purchasePromptBooster,
    restartConfirmOpen,
    victoryOpen,
    viewMode,
  ]);

  const starPace = getLiveStarPace(currentMoves, dailyDef.parMoves);
  const canExtraContainer = isWater
    ? canAddExtraBottle(waterState).allowed
    : canAddExtraTube(ballState).allowed;
  const dailyActionAvailability = useMemo(
    () =>
      getActionAvailabilityInfo({
        mode: dailyDef.mode,
        isPlayableBoard: true,
        isCompleted: currentCompleted,
        historyLength: currentHistoryLength,
        moves: currentMoves,
        extraContainersAdded: extraContainersUsed,
        maxExtraContainers: isWater
          ? MAX_EXTRA_BOTTLES_PER_RUN
          : MAX_EXTRA_TUBES_PER_RUN,
        canAddExtra: canExtraContainer,
        hasValidMoves,
      }),
    [
      canExtraContainer,
      currentCompleted,
      currentHistoryLength,
      currentMoves,
      dailyDef.mode,
      extraContainersUsed,
      hasValidMoves,
      isWater,
    ],
  );

  const hasActiveRun = !currentCompleted && (currentMoves > 0 || extraContainersUsed > 0);
  const handleStartOrContinue = useCallback(() => {
    soundService.play('tap');
    if (challengeStatus.completedToday && currentCompleted) {
      executeRestart();
    }
    setViewMode('playing');
  }, [challengeStatus.completedToday, currentCompleted, executeRestart]);

  return (
    <div className="flex-1 flex flex-col justify-between">
      <header className="w-full max-w-5xl mx-auto px-3 sm:px-6 pt-3 sm:pt-4 pb-1.5 flex items-center justify-between gap-1.5 sm:gap-3">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
          {viewMode === 'dashboard' ? (
            <button
              type="button"
              onClick={() => {
                soundService.play('tap');
                onBack();
              }}
              aria-label="Back to main menu"
              className="inline-flex items-center justify-center w-10 h-10 sm:w-11 sm:h-11 rounded-2xl glass-panel-subtle hover:bg-white/15 text-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 cursor-pointer shrink-0 touch-manipulation"
            >
              <ArrowLeft className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  soundService.play('tap');
                  setPaused(true);
                }}
                aria-label="Open pause menu"
                className="inline-flex items-center justify-center w-10 h-10 sm:w-11 sm:h-11 rounded-2xl glass-panel-subtle hover:bg-white/15 text-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 cursor-pointer shrink-0 touch-manipulation"
              >
                <Pause className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  soundService.play('tap');
                  flushPlayTime();
                  setViewMode('dashboard');
                }}
                aria-label="Open Daily Challenge overview"
                data-testid="daily-overview-btn"
                className="inline-flex items-center justify-center w-10 h-10 sm:w-auto sm:px-3 sm:gap-1.5 rounded-2xl glass-panel-subtle hover:bg-white/15 text-slate-200 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 cursor-pointer shrink-0 touch-manipulation"
              >
                <LayoutDashboard className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Overview</span>
              </button>
            </>
          )}

          <div className="min-w-0 overflow-hidden">
            <div className="flex items-center gap-1 text-[9.5px] sm:text-xs text-slate-300/85 whitespace-nowrap min-w-0">
              <span className={isWater ? 'text-sky-300 font-medium shrink-0' : 'text-purple-300 font-medium shrink-0'}>
                {isWater ? 'Water Sort' : 'Ball Sort'}
              </span>
              <span aria-hidden="true" className="shrink-0">·</span>
              <span className="font-mono-num truncate">{dailyDef.dateKey}</span>
            </div>
            <h1 className="font-display text-[13.5px] sm:text-2xl font-bold text-white leading-tight whitespace-nowrap truncate">
              Daily Challenge
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-1 sm:gap-2.5 shrink-0">
          {onToggleFullscreen && (
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                soundService.play('tap');
                onToggleFullscreen();
              }}
              aria-label={isFullscreen ? 'Exit fullscreen (F)' : 'Enter fullscreen (F)'}
              aria-pressed={isFullscreen}
              data-testid="daily-fullscreen-toggle"
              className="hidden sm:inline-flex items-center justify-center w-10 h-10 sm:w-11 sm:h-11 rounded-2xl glass-panel-subtle hover:bg-white/15 text-slate-200 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 cursor-pointer shrink-0 touch-manipulation"
            >
              {isFullscreen ? (
                <Minimize2 className="w-4 h-4 sm:w-5 sm:h-5" />
              ) : (
                <Maximize2 className="w-4 h-4 sm:w-5 sm:h-5" />
              )}
            </button>
          )}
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

          {viewMode === 'playing' && (
            <div
              className="min-h-[40px] px-2 sm:px-3.5 py-1.5 rounded-2xl glass-panel-subtle flex items-center gap-1 sm:gap-2"
              aria-label={`Moves: ${currentMoves}`}
            >
              <span className="text-[10px] sm:text-xs text-slate-300/80">Moves</span>
              <span className="font-mono-num text-xs sm:text-base font-semibold text-white">
                {currentMoves}
              </span>
            </div>
          )}

          <CoinDisplay coins={profile.coinBalance} className="!px-2 sm:!px-3.5 !gap-1 sm:!gap-2" />
        </div>
      </header>

      {viewMode === 'dashboard' ? (
        <DailyChallengeDashboard
          dailyDef={dailyDef}
          status={challengeStatus}
          boardProgress={boardProgress}
          activeMoves={currentMoves}
          hasActiveRun={hasActiveRun}
          msUntilMidnight={msUntilMidnight}
          saveConflictDetected={saveConflictDetected}
          statusNote={statusNote}
          onStartOrContinue={handleStartOrContinue}
          onRequestRestart={hasActiveRun ? handleRequestRestart : undefined}
          onOpenSettings={onOpenSettings}
          onOpenWeeklyChallenges={onOpenWeeklyChallenges}
          onBack={onBack}
        />
      ) : (
      <>
      <main className="flex-1 w-full max-w-5xl mx-auto px-3 sm:px-6 flex flex-col items-center justify-center gap-2 sm:gap-3 py-1 sm:py-2 animate-screen-enter">
        {/* Live Challenge Objectives & Progress Bar */}
        <GlassPanel
          subtle
          className="w-full max-w-3xl px-3.5 sm:px-5 py-2 sm:py-2.5 space-y-1.5"
          data-testid="daily-play-progress"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] sm:text-xs">
            <span className="font-semibold text-white font-mono-num">
              Sorted {boardProgress.completedContainers} / {boardProgress.totalColorContainers}
              <span className="text-slate-400 font-normal ml-1.5">
                ({boardProgress.percentComplete}%)
              </span>
            </span>
            <div className="flex flex-wrap items-center gap-2.5 font-mono-num">
              <span className={isWater ? 'text-sky-200' : 'text-purple-200'}>
                {starPace.label}
              </span>
              <span aria-hidden="true" className="text-slate-400">·</span>
              <span
                className={
                  challengeStatus.completedToday ? 'text-emerald-300' : 'text-amber-200'
                }
              >
                {challengeStatus.completedToday
                  ? 'Practice Replay (Claimed)'
                  : `+${DAILY_CHALLENGE_COIN_REWARD} · +${challengeStatus.xpReward} XP`}
              </span>
            </div>
          </div>
          <ProgressBar
            value={boardProgress.completedContainers}
            max={boardProgress.totalColorContainers}
            label="Daily challenge sorting progress"
            size="xs"
            barClassName={
              isWater
                ? 'bg-gradient-to-r from-sky-400 to-cyan-300'
                : 'bg-gradient-to-r from-purple-400 to-indigo-300'
            }
          />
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

        <GlassPanel
          className={`w-full px-3 sm:px-8 py-2.5 sm:py-7 ${boardBackdropClass}`.trim()}
          data-gameplay-bg={resolvedCustomization.gameplayBackgroundId}
        >
          {isWater ? (
            <WaterSortBoardPreview
              containers={waterState.bottles}
              capacity={waterState.capacity}
              showColorSymbols={profile.settings.colorblindLabels}
              selectedIndex={waterState.selectedBottleIndex}
              validTargetIndices={
                !waterState.isCompleted
                  ? getValidWaterDestinationIndices(
                      waterState.bottles,
                      waterState.selectedBottleIndex,
                      waterState.capacity,
                    )
                  : []
              }
              completedIndices={waterCompletedIndices}
              justCompletedIndex={justCompletedIndex}
              pouringMove={pouringMove}
              activePours={activePours}
              onPourComplete={handlePourComplete}
              invalidBottleIndex={invalidContainerIndex}
              hintMove={hintMove}
              reducedMotion={reducedMotion}
              disabled={
                waterState.isCompleted ||
                paused ||
                restartConfirmOpen ||
                purchasePromptBooster !== null
              }
              bottleStyleId={resolvedCustomization.waterBottleStyleId}
              onBottleTap={handleBottleTap}
            />
          ) : (
            <BallSortBoardPreview
              containers={ballState.tubes}
              capacity={ballState.capacity}
              showColorSymbols={profile.settings.colorblindLabels}
              selectedIndex={ballState.selectedTubeIndex}
              validTargetIndices={
                !ballState.isCompleted
                  ? getValidBallDestinationIndices(
                      ballState.tubes,
                      ballState.selectedTubeIndex,
                      ballState.capacity,
                    )
                  : []
              }
              completedIndices={ballCompletedIndices}
              justCompletedIndex={justCompletedIndex}
              movedToIndex={movedToIndex}
              activeBallTransfers={activeBallTransfers}
              onBallTransferComplete={handleBallTransferComplete}
              invalidTubeIndex={invalidContainerIndex}
              hintMove={hintMove}
              reducedMotion={reducedMotion}
              disabled={
                ballState.isCompleted ||
                paused ||
                restartConfirmOpen ||
                purchasePromptBooster !== null
              }
              tubeStyleId={resolvedCustomization.ballTubeStyleId}
              ballSkinId={resolvedCustomization.ballSkinId}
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
          <p className="hidden sm:block text-center text-[11px] text-slate-300/85 pt-1.5">
            Keys: 1–0 Select · ←/→ Navigate · Enter/Space Move · Z Undo · H Hint · R Restart · M Mute · P Pause · F Fullscreen
          </p>
          <ReducedMotionNotice settingReducedMotion={profile.settings.reducedMotion} />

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
        disabledActions={dailyActionAvailability.disabledActions}
        disabledReasons={dailyActionAvailability.disabledReasons}
        hintActive={hintMove !== null}
        extraAllowanceLabel={formatExtraContainerAllowance(
          dailyDef.mode,
          extraContainersUsed,
          isWater ? MAX_EXTRA_BOTTLES_PER_RUN : MAX_EXTRA_TUBES_PER_RUN,
        )}
      />
      </>
      )}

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
            variant="secondary"
            fullWidth
            onClick={() => {
              setPaused(false);
              flushPlayTime();
              setViewMode('dashboard');
            }}
          >
            Daily Challenge Overview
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
        title={victoryOutcome && !victoryOutcome.ok ? 'Puzzle Solved (Sync Needed)' : 'Daily Challenge Solved!'}
        subtitle={`${dailyDef.dateKey} · ${isWater ? 'Water Sort' : 'Ball Sort'}`}
        animateExit
        reducedMotion={!dailyCelebration.enableAnimations}
        backdropOverlay={victoryOpen ? <VictoryCelebrationOverlay plan={dailyCelebration} /> : undefined}
        onClose={() => setVictoryOpen(false)}
      >
        <div className="space-y-4 text-center" data-testid="daily-victory-modal">
          <span className="sr-only" role="status" aria-live="polite">
            {dailyCelebration.ariaSummary}
          </span>

          <div className="flex flex-col items-center gap-2 py-0.5">
            {dailyCelebration.headlineBadge && (
              <div
                data-testid="daily-victory-celebration-headline"
                style={
                  dailyCelebration.enableAnimations
                    ? { animationDelay: `${dailyReveal.headlineMs}ms` }
                    : undefined
                }
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11px] font-bold uppercase tracking-wider shadow-sm ${
                  dailyCelebration.tier === 'achievement'
                    ? 'bg-fuchsia-950/80 border-fuchsia-300/55 text-fuchsia-100 backdrop-blur-sm'
                    : dailyCelebration.tier === 'record'
                      ? 'bg-emerald-950/80 border-emerald-300/55 text-emerald-100 backdrop-blur-sm'
                      : isWater
                        ? 'bg-sky-950/80 border-sky-300/45 text-sky-100 backdrop-blur-sm'
                        : 'bg-violet-950/80 border-violet-300/45 text-violet-100 backdrop-blur-sm'
                } ${dailyCelebration.enableAnimations ? 'animate-victory-badge-enter' : ''}`}
              >
                <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>{dailyCelebration.headlineBadge}</span>
              </div>
            )}

            <div className="relative flex items-center justify-center my-0.5">
              {(!victoryOutcome || victoryOutcome.ok) && !victoryOutcome?.alreadyClaimedToday && (
                <span
                  aria-hidden="true"
                  style={
                    dailyCelebration.enableAnimations
                      ? { animationDelay: `${dailyReveal.trophyMs}ms` }
                      : undefined
                  }
                  className={`absolute inset-0 rounded-2xl border ${dailyCelebration.accentRingClass} ${
                    dailyCelebration.enableAnimations
                      ? 'animate-victory-ring'
                      : 'scale-115 opacity-55'
                  }`}
                />
              )}
              <div
                className={`relative w-14 h-14 rounded-2xl border flex items-center justify-center ${
                  victoryOutcome && !victoryOutcome.ok
                    ? 'bg-amber-500/20 border-amber-400/35'
                    : victoryOutcome?.alreadyClaimedToday
                      ? 'bg-emerald-500/20 border-emerald-400/35'
                      : dailyCelebration.trophySurfaceClass
                }`}
              >
                {victoryOutcome && !victoryOutcome.ok ? (
                  <AlertTriangle className="w-7 h-7 text-amber-300" />
                ) : victoryOutcome && victoryOutcome.coinsAwarded > 0 ? (
                  <Sparkles className={`w-7 h-7 ${dailyCelebration.trophyIconClass}`} />
                ) : (
                  <CheckCircle2 className="w-7 h-7 text-emerald-300" />
                )}
              </div>
            </div>

            {(!victoryOutcome || victoryOutcome.ok) && (
              <div
                className="flex items-center gap-2"
                aria-label={`${dailyDisplayStars} out of 3 stars earned`}
                data-testid="daily-victory-stars"
              >
                {[1, 2, 3].map((s) => {
                  const earned = s <= dailyDisplayStars;
                  return (
                    <Star
                      key={s}
                      style={
                        earned && dailyCelebration.enableAnimations
                          ? {
                              animationDelay: `${
                                dailyReveal.starBaseMs + (s - 1) * dailyReveal.starStepMs
                              }ms`,
                            }
                          : undefined
                      }
                      className={`w-7 h-7 ${
                        earned
                          ? `${dailyCelebration.enableAnimations ? 'animate-star-pop' : ''} text-amber-300 fill-amber-300`
                          : 'text-slate-500/45'
                      }`}
                    />
                  );
                })}
              </div>
            )}
          </div>

          <div
            style={
              dailyCelebration.enableAnimations
                ? { animationDelay: `${dailyReveal.coinsMs}ms` }
                : undefined
            }
            className={`grid grid-cols-3 gap-2 text-center ${
              dailyCelebration.enableAnimations ? 'animate-victory-badge-enter' : ''
            }`}
          >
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
                aria-label={`+${dailyCoinsAwarded} coins`}
              >
                <Coins className="w-4 h-4" />
                <span ref={dailyCoinsRef}>+{dailyCoinsAwarded}</span>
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
            {victoryOutcome && !victoryOutcome.ok
              ? victoryOutcome.error
              : victoryOutcome?.alreadyClaimedToday
                ? "Today's reward was already claimed earlier. Come back tomorrow for the next puzzle!"
                : 'Your daily streak, coins, and profile XP have been saved locally.'}
          </p>

          <div
            style={
              dailyCelebration.enableAnimations
                ? { animationDelay: `${dailyReveal.xpMs}ms` }
                : undefined
            }
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl border text-xs font-semibold font-mono-num ${
              dailyXpAwarded > 0
                ? 'bg-indigo-400/15 border-indigo-300/30 text-indigo-100'
                : 'bg-white/[0.06] border-white/12 text-slate-300'
            } ${dailyCelebration.enableAnimations ? 'animate-victory-badge-enter' : ''}`}
            data-testid="daily-victory-xp"
            aria-label={
              dailyXpAwarded > 0
                ? `+${dailyXpAwarded} XP${
                    victoryOutcome?.leveledUp && victoryOutcome?.currentLevel
                      ? `, Level Up to Level ${victoryOutcome.currentLevel}`
                      : ''
                  }`
                : '0 XP, no duplicate reward'
            }
          >
            <Zap className="w-3.5 h-3.5 text-indigo-300 shrink-0" />
            {dailyXpAwarded > 0 ? (
              <>
                <span ref={dailyXpRef}>+{dailyXpAwarded} XP</span>
                {victoryOutcome?.leveledUp && victoryOutcome?.currentLevel
                  ? ` · Level Up → Lv. ${victoryOutcome.currentLevel}!`
                  : ''}
              </>
            ) : (
              '0 XP · No duplicate reward'
            )}
          </div>

          {victoryOutcome && victoryOutcome.newlyUnlockedAchievements.length > 0 && (
            <div
              data-testid="daily-victory-achievement-banner"
              style={
                dailyCelebration.enableAnimations
                  ? { animationDelay: `${dailyReveal.achievementMs}ms` }
                  : undefined
              }
              className={`relative overflow-hidden glass-panel-subtle rounded-2xl p-3 border-amber-400/30 bg-amber-500/10 text-left space-y-1 ${
                dailyCelebration.enableAnimations
                  ? 'animate-victory-badge-enter victory-card-shimmer'
                  : ''
              }`}
            >
              {victoryOutcome.newlyUnlockedAchievements.map((ach) => (
                <div key={ach.id} className="relative z-10 flex items-center justify-between gap-2 text-xs">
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

          {victoryOutcome?.errorCode === 'save_conflict' && (
            <GameButton
              variant="secondary"
              fullWidth
              className="text-sm"
              onClick={() => {
                setVictoryOpen(false);
                onOpenSettings();
              }}
            >
              Open Settings to Sync
            </GameButton>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
            <GameButton
              variant="secondary"
              fullWidth
              className="px-3 text-sm"
              onClick={() => {
                setVictoryOpen(false);
                setViewMode('dashboard');
              }}
            >
              <LayoutDashboard className="w-4 h-4 shrink-0" />
              <span>Overview</span>
            </GameButton>
            <GameButton
              variant="secondary"
              fullWidth
              className="px-3 text-sm"
              onClick={executeRestart}
            >
              <RotateCcw className="w-4 h-4 shrink-0" />
              <span>Replay</span>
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
              <span>Menu</span>
            </GameButton>
          </div>
        </div>
      </ModalDialog>
    </div>
  );
};
