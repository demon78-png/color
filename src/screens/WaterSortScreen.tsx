import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Grid3X3, Info, RotateCcw } from 'lucide-react';
import { GameActionDock, type GameActionType } from '../components/game/GameActionDock';
import { GameHudBar } from '../components/game/GameHudBar';
import { PauseMenuModal } from '../components/game/PauseMenuModal';
import { GameButton } from '../components/shared/GameButton';
import { GlassPanel } from '../components/shared/GlassPanel';
import { ModalDialog } from '../components/shared/ModalDialog';
import {
  WaterSortBoardPreview,
  type ActivePourAnimation,
} from '../components/water-sort/WaterSortBoardPreview';
import { WaterSortVictoryModal } from '../components/water-sort/WaterSortVictoryModal';
import {
  createInitialWaterSortState,
  findSuggestedMove,
  formatInvalidPourMessage,
  isBottleCompleted,
  restartLevel,
  tapBottle,
  undoMove,
  type WaterSortState,
} from '../game/water-sort/waterSortEngine';
import {
  getLevelProgress,
  getSeededLevelDefinition,
  resolvePlayableWaterLevel,
  TOTAL_WATER_LEVELS,
} from '../progression/levelCatalog';
import type { WaterSortCompletionOutcome } from '../systems/profileManager';
import type { PlayerProfile } from '../types/profile';

interface WaterSortScreenProps {
  profile: PlayerProfile;
  onCompleteLevel: (
    levelNumber: number,
    movesUsed: number,
    parMoves: number,
  ) => WaterSortCompletionOutcome;
  onAdvanceToLevel: (levelNumber: number) => void;
  onOpenLevelSelect: () => void;
  onOpenSettings: () => void;
  onReturnMainMenu: () => void;
  onPauseStateChange?: (paused: boolean) => void;
}

export const WaterSortScreen: React.FC<WaterSortScreenProps> = ({
  profile,
  onCompleteLevel,
  onAdvanceToLevel,
  onOpenLevelSelect,
  onOpenSettings,
  onReturnMainMenu,
  onPauseStateChange,
}) => {
  const requestedLevel = profile.progression.water.currentLevel;
  const initialPlayableLevel = resolvePlayableWaterLevel(requestedLevel);

  const [activeLevelNumber, setActiveLevelNumber] = useState<number>(
    initialPlayableLevel,
  );
  const levelDef = useMemo(
    () => getSeededLevelDefinition('water', activeLevelNumber),
    [activeLevelNumber],
  );
  const savedLevelRecord = getLevelProgress(
    profile.progression.water,
    activeLevelNumber,
  );

  const [gameState, setGameState] = useState<WaterSortState>(() =>
    createInitialWaterSortState({
      levelNumber: levelDef.levelNumber,
      capacity: levelDef.capacity,
      bottles: levelDef.previewContainers ?? [],
    }),
  );

  const [paused, setPaused] = useState(false);
  const [restartConfirmOpen, setRestartConfirmOpen] = useState(false);
  const [victoryOpen, setVictoryOpen] = useState(false);
  const [victoryOutcome, setVictoryOutcome] =
    useState<WaterSortCompletionOutcome | null>(null);

  const [statusNote, setStatusNote] = useState<string>(() =>
    requestedLevel !== initialPlayableLevel
      ? `Level ${requestedLevel} arrives in a later milestone · Loaded playable Level ${initialPlayableLevel}.`
      : 'Tap a bottle to select its top liquid, then tap another bottle to pour.',
  );
  const [pouringMove, setPouringMove] = useState<ActivePourAnimation | null>(null);
  const [invalidBottleIndex, setInvalidBottleIndex] = useState<number | null>(null);
  const [hintMove, setHintMove] = useState<{ fromIndex: number; toIndex: number } | null>(
    null,
  );

  const pourTimerRef = useRef<number | null>(null);
  const invalidTimerRef = useRef<number | null>(null);
  const victoryTimerRef = useRef<number | null>(null);
  const recordedWinForRunRef = useRef<boolean>(false);

  const reducedMotion = profile.settings.reducedMotion;

  const clearTransientTimers = useCallback(() => {
    if (pourTimerRef.current !== null) {
      window.clearTimeout(pourTimerRef.current);
      pourTimerRef.current = null;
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
      const safeLevel = resolvePlayableWaterLevel(targetLevel);
      const def = getSeededLevelDefinition('water', safeLevel);
      recordedWinForRunRef.current = false;
      setActiveLevelNumber(safeLevel);
      setPouringMove(null);
      setInvalidBottleIndex(null);
      setHintMove(null);
      setVictoryOpen(false);
      setVictoryOutcome(null);
      setRestartConfirmOpen(false);
      setPaused(false);
      setGameState(
        createInitialWaterSortState({
          levelNumber: def.levelNumber,
          capacity: def.capacity,
          bottles: def.previewContainers ?? [],
        }),
      );
      setStatusNote(
        def.hasPlayableConfiguration
          ? `Level ${def.levelNumber} ready · Tap a bottle to select and pour matching colours.`
          : `Level ${def.levelNumber} arrives in a later milestone.`,
      );
    },
    [clearTransientTimers],
  );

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
      gameState.bottles.map((bottle) =>
        isBottleCompleted(bottle, gameState.capacity),
      ),
    [gameState.bottles, gameState.capacity],
  );

  const handleBottleTap = (bottleIndex: number) => {
    if (!levelDef.hasPlayableConfiguration || gameState.isCompleted || paused) {
      return;
    }

    setHintMove(null);
    const result = tapBottle(gameState, bottleIndex);

    if (result.outcome === 'selected') {
      setGameState(result.state);
      setStatusNote(
        `Bottle ${bottleIndex + 1} selected · Tap a matching or empty bottle to pour, or tap again to deselect.`,
      );
      return;
    }

    if (result.outcome === 'switched_selection') {
      setGameState(result.state);
      setStatusNote(
        `Switched selection to Bottle ${bottleIndex + 1} · Tap a matching or empty bottle to pour.`,
      );
      return;
    }

    if (result.outcome === 'deselected') {
      setGameState(result.state);
      setStatusNote('Selection cleared · Choose any bottle to pour.');
      return;
    }

    if (result.outcome === 'invalid_pour') {
      setGameState(result.state);
      setInvalidBottleIndex(bottleIndex);
      if (invalidTimerRef.current !== null) {
        window.clearTimeout(invalidTimerRef.current);
      }
      invalidTimerRef.current = window.setTimeout(() => {
        setInvalidBottleIndex(null);
      }, reducedMotion ? 80 : 280);
      setStatusNote(formatInvalidPourMessage(result.reason));
      return;
    }

    if (result.outcome === 'poured' && result.move) {
      const move = result.move;
      setGameState(result.state);

      if (!reducedMotion) {
        setPouringMove({
          fromIndex: move.fromIndex,
          toIndex: move.toIndex,
          color: move.color,
        });
        if (pourTimerRef.current !== null) {
          window.clearTimeout(pourTimerRef.current);
        }
        pourTimerRef.current = window.setTimeout(() => {
          setPouringMove(null);
        }, 240);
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
        setStatusNote(
          `Poured ${move.amount} unit${move.amount > 1 ? 's' : ''} from Bottle ${move.fromIndex + 1} to Bottle ${move.toIndex + 1}.`,
        );
      }
    }
  };

  const executeRestart = useCallback(() => {
    clearTransientTimers();
    recordedWinForRunRef.current = false;
    setPouringMove(null);
    setInvalidBottleIndex(null);
    setHintMove(null);
    setVictoryOpen(false);
    setVictoryOutcome(null);
    setRestartConfirmOpen(false);
    setPaused(false);
    setGameState((prev) => restartLevel(prev));
    setStatusNote(`Level ${levelDef.levelNumber} restarted from the beginning.`);
  }, [clearTransientTimers, levelDef.levelNumber]);

  const handleRequestRestart = () => {
    if (!levelDef.hasPlayableConfiguration) return;
    if (gameState.moves > 0 && !gameState.isCompleted) {
      setPaused(false);
      setRestartConfirmOpen(true);
      return;
    }
    executeRestart();
  };

  const handleActionSelect = (action: GameActionType) => {
    if (!levelDef.hasPlayableConfiguration) return;

    if (action === 'undo') {
      if (gameState.isCompleted) {
        setStatusNote('Level already completed — replay or continue to the next level.');
        return;
      }
      const res = undoMove(gameState);
      if (!res.undone) {
        setStatusNote('Nothing to undo yet.');
        return;
      }
      setHintMove(null);
      setPouringMove(null);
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
      const suggestion = findSuggestedMove(gameState);
      if (!suggestion) {
        setHintMove(null);
        setStatusNote('No valid pours remain — try Undo or Restart Level.');
        return;
      }
      setHintMove({
        fromIndex: suggestion.fromIndex,
        toIndex: suggestion.toIndex,
      });
      setStatusNote(
        `Hint: Pour Bottle ${suggestion.fromIndex + 1} → Bottle ${suggestion.toIndex + 1}.`,
      );
      return;
    }

    if (action === 'extra_container') {
      setStatusNote(
        'Extra Bottle boost is reserved for a later milestone — every curated level is solvable as dealt.',
      );
    }
  };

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

  const bestMovesDisplay =
    victoryOutcome?.profile.progression.water.records[activeLevelNumber]?.bestMoves ??
    savedLevelRecord.bestMoves;

  return (
    <div className="min-h-screen flex flex-col justify-between">
      <GameHudBar
        mode="water"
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
          <Info className="w-4 h-4 text-sky-300 shrink-0" />
          <p
            className="text-xs sm:text-sm text-slate-200/90 leading-snug"
            data-testid="water-status-note"
          >
            {statusNote}
          </p>
        </GlassPanel>

        <GlassPanel className="w-full px-3 sm:px-8 py-5 sm:py-8">
          {levelDef.hasPlayableConfiguration ? (
            <>
              <WaterSortBoardPreview
                containers={gameState.bottles}
                capacity={gameState.capacity}
                showColorSymbols={profile.settings.colorblindLabels}
                selectedIndex={gameState.selectedBottleIndex}
                completedIndices={completedIndices}
                pouringMove={pouringMove}
                invalidBottleIndex={invalidBottleIndex}
                hintMove={hintMove}
                reducedMotion={reducedMotion}
                disabled={gameState.isCompleted || paused}
                onBottleTap={handleBottleTap}
              />
              <div className="text-center text-xs text-slate-300/75 pt-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
                <span>Seed {levelDef.seed}</span>
                <span aria-hidden="true">·</span>
                <span>{gameState.bottles.length} Bottles</span>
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
                Level {levelDef.levelNumber} Seed Prepared
              </h2>
              <p className="text-sm text-slate-300 leading-relaxed">
                This level currently stores progression and deterministic seed metadata ({levelDef.seed},{' '}
                {levelDef.containerCount} bottles) ahead of Milestone 4 procedural puzzle generation.
                Curated playable puzzles are ready for Levels 1–10.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <GameButton
                  variant="cyan"
                  onClick={() => {
                    const playableFallback = resolvePlayableWaterLevel(levelDef.levelNumber);
                    onAdvanceToLevel(playableFallback);
                    loadBoardForLevel(playableFallback);
                  }}
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Play Available Level</span>
                </GameButton>
                <GameButton variant="secondary" onClick={onOpenLevelSelect}>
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
        undoCount={gameState.history.length}
        disabledActions={{
          undo:
            !levelDef.hasPlayableConfiguration ||
            gameState.history.length === 0 ||
            gameState.isCompleted,
          restart: !levelDef.hasPlayableConfiguration || (gameState.moves === 0 && !gameState.isCompleted),
          hint: !levelDef.hasPlayableConfiguration || gameState.isCompleted,
          extra_container: !levelDef.hasPlayableConfiguration || gameState.isCompleted,
        }}
      />

      <PauseMenuModal
        open={paused}
        mode="water"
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
            This will reset all bottles back to the starting layout and clear your current undo history.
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
              variant="primary"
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

      <WaterSortVictoryModal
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
