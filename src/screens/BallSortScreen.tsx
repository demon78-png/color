import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Grid3X3, Info, RotateCcw } from 'lucide-react';
import { BallSortBoardPreview } from '../components/ball-sort/BallSortBoardPreview';
import { BallSortVictoryModal } from '../components/ball-sort/BallSortVictoryModal';
import { GameActionDock, type GameActionType } from '../components/game/GameActionDock';
import { GameHudBar } from '../components/game/GameHudBar';
import { PauseMenuModal } from '../components/game/PauseMenuModal';
import { GameButton } from '../components/shared/GameButton';
import { GlassPanel } from '../components/shared/GlassPanel';
import { ModalDialog } from '../components/shared/ModalDialog';
import {
  createInitialBallSortState,
  findSuggestedBallMove,
  formatInvalidBallMoveMessage,
  isTubeCompleted,
  restartBallLevel,
  tapTube,
  undoBallMove,
  type BallSortState,
} from '../game/ball-sort/ballSortEngine';
import {
  getLevelProgress,
  getSeededLevelDefinition,
  loadValidatedLevelDefinitionAsync,
  resolvePlayableBallLevel,
  TOTAL_BALL_LEVELS,
} from '../progression/levelCatalog';
import { validateGeneratedLevelConfiguration } from '../game/level-generation/levelValidator';
import type { SeededLevelDefinition } from '../types/level';
import type { LevelCompletionOutcome } from '../systems/profileManager';
import { PUZZLE_PALETTE } from '../types/game';
import type { PlayerProfile } from '../types/profile';

interface BallSortScreenProps {
  profile: PlayerProfile;
  onCompleteLevel: (
    levelNumber: number,
    movesUsed: number,
    parMoves: number,
  ) => LevelCompletionOutcome;
  onAdvanceToLevel: (levelNumber: number) => void;
  onOpenLevelSelect: () => void;
  onOpenSettings: () => void;
  onReturnMainMenu: () => void;
  onPauseStateChange?: (paused: boolean) => void;
}

export const BallSortScreen: React.FC<BallSortScreenProps> = ({
  profile,
  onCompleteLevel,
  onAdvanceToLevel,
  onOpenLevelSelect,
  onOpenSettings,
  onReturnMainMenu,
  onPauseStateChange,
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

  const [gameState, setGameState] = useState<BallSortState>(() =>
    createInitialBallSortState({
      levelNumber: levelDef.levelNumber,
      capacity: levelDef.capacity,
      tubes: levelDef.previewContainers ?? [],
    }),
  );

  const [paused, setPaused] = useState(false);
  const [restartConfirmOpen, setRestartConfirmOpen] = useState(false);
  const [victoryOpen, setVictoryOpen] = useState(false);
  const [victoryOutcome, setVictoryOutcome] =
    useState<LevelCompletionOutcome | null>(null);

  const [statusNote, setStatusNote] = useState<string>(() =>
    requestedLevel !== initialPlayableLevel
      ? `Level ${requestedLevel} arrives in a later milestone · Loaded playable Level ${initialPlayableLevel}.`
      : 'Tap a tube to lift its top ball, then tap an empty or matching tube to move.',
  );
  const [movedToIndex, setMovedToIndex] = useState<number | null>(null);
  const [invalidTubeIndex, setInvalidTubeIndex] = useState<number | null>(null);
  const [hintMove, setHintMove] = useState<{ fromIndex: number; toIndex: number } | null>(
    null,
  );

  const moveTimerRef = useRef<number | null>(null);
  const invalidTimerRef = useRef<number | null>(null);
  const victoryTimerRef = useRef<number | null>(null);
  const recordedWinForRunRef = useRef<boolean>(false);

  const reducedMotion = profile.settings.reducedMotion;

  const clearTransientTimers = useCallback(() => {
    if (moveTimerRef.current !== null) {
      window.clearTimeout(moveTimerRef.current);
      moveTimerRef.current = null;
    }
    if (invalidTimerRef.current !== null) {
      window.clearTimeout(invalidTimerRef.current);
      invalidTimerRef.current = null;
    }
    if (victoryTimerRef.current !== null) {
      window.clearTimeout(victoryTimerRef.current);
      victoryTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearTransientTimers, [clearTransientTimers]);

  const loadBoardForLevel = useCallback(
    (targetLevel: number) => {
      clearTransientTimers();
      const safeLevel = resolvePlayableBallLevel(targetLevel);
      const def = getSeededLevelDefinition('ball', safeLevel);
      const validation = validateGeneratedLevelConfiguration(
        def.previewContainers ?? [],
        { mode: 'ball', capacity: def.capacity },
      );
      const playable = Boolean(def.hasPlayableConfiguration && validation.valid);

      recordedWinForRunRef.current = false;
      setOverrideLevelDef(null);
      setActiveLevelNumber(safeLevel);
      setMovedToIndex(null);
      setInvalidTubeIndex(null);
      setHintMove(null);
      setVictoryOpen(false);
      setVictoryOutcome(null);
      setRestartConfirmOpen(false);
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
    [clearTransientTimers],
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

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (victoryOpen || restartConfirmOpen) return;
      if (event.key === 'Escape' || event.key.toLowerCase() === 'p') {
        setPaused((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [victoryOpen, restartConfirmOpen]);

  const completedIndices = useMemo(
    () =>
      gameState.tubes.map((tube) => isTubeCompleted(tube, gameState.capacity)),
    [gameState.tubes, gameState.capacity],
  );

  const handleTubeTap = (tubeIndex: number) => {
    if (!isPlayableBoard || gameState.isCompleted || paused) {
      return;
    }

    setHintMove(null);
    const result = tapTube(gameState, tubeIndex);

    if (result.outcome === 'selected') {
      setGameState(result.state);
      setStatusNote(
        `Tube ${tubeIndex + 1} selected · Tap a matching or empty tube to move, or tap again to deselect.`,
      );
      return;
    }

    if (result.outcome === 'switched_selection') {
      setGameState(result.state);
      setStatusNote(
        `Switched selection to Tube ${tubeIndex + 1} · Tap a matching or empty tube to move.`,
      );
      return;
    }

    if (result.outcome === 'deselected') {
      setGameState(result.state);
      setStatusNote('Selection cleared · Choose any tube to move a ball.');
      return;
    }

    if (result.outcome === 'invalid_move') {
      setGameState(result.state);
      setInvalidTubeIndex(tubeIndex);
      if (invalidTimerRef.current !== null) {
        window.clearTimeout(invalidTimerRef.current);
      }
      invalidTimerRef.current = window.setTimeout(
        () => {
          setInvalidTubeIndex(null);
        },
        reducedMotion ? 80 : 280,
      );
      setStatusNote(formatInvalidBallMoveMessage(result.reason));
      return;
    }

    if (result.outcome === 'moved' && result.move) {
      const move = result.move;
      setGameState(result.state);

      if (!reducedMotion) {
        setMovedToIndex(move.toIndex);
        if (moveTimerRef.current !== null) {
          window.clearTimeout(moveTimerRef.current);
        }
        moveTimerRef.current = window.setTimeout(() => {
          setMovedToIndex(null);
        }, 230);
      }

      if (result.state.isCompleted && !recordedWinForRunRef.current) {
        recordedWinForRunRef.current = true;
        const outcome = onCompleteLevel(
          levelDef.levelNumber,
          result.state.moves,
          levelDef.parMoves,
        );
        setVictoryOutcome(outcome);
        setStatusNote(
          `Level ${levelDef.levelNumber} solved in ${result.state.moves} moves!`,
        );

        if (victoryTimerRef.current !== null) {
          window.clearTimeout(victoryTimerRef.current);
        }
        victoryTimerRef.current = window.setTimeout(
          () => {
            setVictoryOpen(true);
          },
          reducedMotion ? 20 : 260,
        );
      } else {
        const colorName = PUZZLE_PALETTE[move.color].label;
        setStatusNote(
          `Moved ${colorName} ball from Tube ${move.fromIndex + 1} to Tube ${move.toIndex + 1}.`,
        );
      }
    }
  };

  const executeRestart = useCallback(() => {
    clearTransientTimers();
    recordedWinForRunRef.current = false;
    setMovedToIndex(null);
    setInvalidTubeIndex(null);
    setHintMove(null);
    setVictoryOpen(false);
    setVictoryOutcome(null);
    setRestartConfirmOpen(false);
    setPaused(false);
    setGameState((prev) => restartBallLevel(prev));
    setStatusNote(`Level ${levelDef.levelNumber} restarted from the beginning.`);
  }, [clearTransientTimers, levelDef.levelNumber]);

  const handleRequestRestart = () => {
    if (!isPlayableBoard) return;
    if (gameState.moves > 0 && !gameState.isCompleted) {
      setPaused(false);
      setRestartConfirmOpen(true);
      return;
    }
    executeRestart();
  };

  const handleActionSelect = (action: GameActionType) => {
    if (!isPlayableBoard) return;

    if (action === 'undo') {
      if (gameState.isCompleted) {
        setStatusNote('Level already completed — replay or open Level Selection.');
        return;
      }
      const res = undoBallMove(gameState);
      if (!res.undone) {
        setStatusNote('Nothing to undo yet.');
        return;
      }
      setHintMove(null);
      setMovedToIndex(null);
      setGameState(res.state);
      setStatusNote(`Move undone · Back to ${res.state.moves} moves.`);
      return;
    }

    if (action === 'restart') {
      handleRequestRestart();
      return;
    }

    if (action === 'hint') {
      if (gameState.isCompleted) return;
      const suggestion = findSuggestedBallMove(gameState);
      if (!suggestion) {
        setHintMove(null);
        setStatusNote('No valid moves remain — try Undo or Restart Level.');
        return;
      }
      setHintMove({
        fromIndex: suggestion.fromIndex,
        toIndex: suggestion.toIndex,
      });
      setStatusNote(
        `Hint: Move Tube ${suggestion.fromIndex + 1} → Tube ${suggestion.toIndex + 1}.`,
      );
    }
  };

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

  const bestMovesDisplay =
    victoryOutcome?.profile.progression.ball.records[activeLevelNumber]?.bestMoves ??
    savedLevelRecord.bestMoves;

  return (
    <div className="min-h-screen flex flex-col justify-between">
      <GameHudBar
        mode="ball"
        levelNumber={levelDef.levelNumber}
        difficulty={levelDef.difficulty}
        moves={gameState.moves}
        coins={profile.coinBalance}
        onOpenPause={() => setPaused(true)}
      />

      <main className="flex-1 w-full max-w-5xl mx-auto px-3 sm:px-6 flex flex-col items-center justify-center gap-3.5 sm:gap-4 py-2">
        <GlassPanel
          subtle
          className="px-4 py-2.5 rounded-2xl flex items-center gap-2.5 max-w-xl w-full"
        >
          <Info className="w-4 h-4 text-purple-300 shrink-0" />
          <p
            className="text-xs sm:text-sm text-slate-200/90 leading-snug"
            data-testid="ball-status-note"
          >
            {statusNote}
          </p>
        </GlassPanel>

        <GlassPanel className="w-full px-3 sm:px-8 py-5 sm:py-8">
          {isPlayableBoard ? (
            <>
              <BallSortBoardPreview
                containers={gameState.tubes}
                capacity={gameState.capacity}
                showColorSymbols={profile.settings.colorblindLabels}
                selectedIndex={gameState.selectedTubeIndex}
                completedIndices={completedIndices}
                movedToIndex={movedToIndex}
                invalidTubeIndex={invalidTubeIndex}
                hintMove={hintMove}
                reducedMotion={reducedMotion}
                disabled={gameState.isCompleted || paused}
                onTubeTap={handleTubeTap}
              />
              <div className="text-center text-xs text-slate-300/75 pt-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
                <span>Seed {levelDef.seed}</span>
                <span aria-hidden="true">·</span>
                <span>{gameState.tubes.length} Tubes</span>
                <span aria-hidden="true">·</span>
                <span>Target Par {levelDef.parMoves} Moves</span>
                {savedLevelRecord.bestMoves !== null && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-emerald-300">
                      Best {savedLevelRecord.bestMoves} Moves
                    </span>
                  </>
                )}
              </div>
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
        hiddenActions={['extra_container']}
        undoCount={gameState.history.length}
        disabledActions={{
          undo:
            !isPlayableBoard ||
            gameState.history.length === 0 ||
            gameState.isCompleted,
          restart: !isPlayableBoard || (gameState.moves === 0 && !gameState.isCompleted),
          hint: !isPlayableBoard || gameState.isCompleted,
        }}
      />

      <PauseMenuModal
        open={paused}
        mode="ball"
        levelNumber={levelDef.levelNumber}
        onResume={() => setPaused(false)}
        onRestartPreview={handleRequestRestart}
        onOpenLevelSelect={() => {
          setPaused(false);
          onOpenLevelSelect();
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
            This will reset all tubes back to the starting layout and clear your current undo history.
          </p>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <GameButton
              variant="secondary"
              fullWidth
              onClick={() => setRestartConfirmOpen(false)}
            >
              Keep Playing
            </GameButton>
            <GameButton
              variant="violet"
              fullWidth
              onClick={executeRestart}
              data-testid="confirm-restart-btn"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Restart Level</span>
            </GameButton>
          </div>
        </div>
      </ModalDialog>

      <BallSortVictoryModal
        open={victoryOpen}
        levelNumber={levelDef.levelNumber}
        nextLevelNumber={nextLevelNumber}
        nextLevelPlayable={nextLevelPlayable}
        movesUsed={gameState.moves}
        parMoves={levelDef.parMoves}
        bestMoves={bestMovesDisplay}
        starsEarned={victoryOutcome?.starsEarned ?? 1}
        coinsAwarded={victoryOutcome?.coinsAwarded ?? 0}
        onNextLevel={handleNextLevel}
        onReplay={executeRestart}
        onOpenLevelSelect={() => {
          setVictoryOpen(false);
          onOpenLevelSelect();
        }}
        onReturnMainMenu={() => {
          setVictoryOpen(false);
          onReturnMainMenu();
        }}
      />
    </div>
  );
};
