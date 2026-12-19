import React from 'react';
import { BookOpen, Grid3X3, Home, Play, RotateCcw, Settings } from 'lucide-react';
import type { GameMode } from '../../types/game';
import { GameButton } from '../shared/GameButton';
import { ModalDialog } from '../shared/ModalDialog';

interface PauseMenuModalProps {
  open: boolean;
  mode: GameMode;
  levelNumber: number;
  movesCount?: number;
  parMoves?: number;
  extraUsed?: number;
  onResume: () => void;
  onRestartPreview: () => void;
  onOpenLevelSelect: () => void;
  onOpenTutorial?: () => void;
  onOpenSettings: () => void;
  onReturnMainMenu: () => void;
}

export const PauseMenuModal: React.FC<PauseMenuModalProps> = ({
  open,
  mode,
  levelNumber,
  movesCount,
  parMoves,
  extraUsed = 0,
  onResume,
  onRestartPreview,
  onOpenLevelSelect,
  onOpenTutorial,
  onOpenSettings,
  onReturnMainMenu,
}) => {
  const modeLabel = mode === 'water' ? 'Water Sort' : 'Ball Sort';
  const extraWord = mode === 'water' ? 'bottle' : 'tube';
  const showSnapshot = typeof movesCount === 'number' || typeof parMoves === 'number';

  return (
    <ModalDialog
      open={open}
      title="Game Paused"
      subtitle={`${modeLabel} · Level ${levelNumber}`}
      onClose={onResume}
    >
      <div className="space-y-2.5">
        {showSnapshot && (
          <div
            className="grid grid-cols-3 gap-2 text-center pb-1.5"
            data-testid="pause-run-snapshot"
          >
            <div className="glass-panel-subtle rounded-2xl py-2 px-2">
              <div className="text-[10.5px] text-slate-300/75">Moves</div>
              <div className="font-mono-num text-sm font-bold text-white mt-0.5">
                {movesCount ?? 0}
              </div>
            </div>
            <div className="glass-panel-subtle rounded-2xl py-2 px-2">
              <div className="text-[10.5px] text-slate-300/75">Par</div>
              <div
                className={`font-mono-num text-sm font-bold mt-0.5 ${
                  mode === 'water' ? 'text-sky-300' : 'text-purple-300'
                }`}
              >
                {parMoves ?? '—'}
              </div>
            </div>
            <div className="glass-panel-subtle rounded-2xl py-2 px-2">
              <div className="text-[10.5px] text-slate-300/75">Extra {extraWord}s</div>
              <div className="font-mono-num text-sm font-bold text-emerald-300 mt-0.5">
                {extraUsed}
              </div>
            </div>
          </div>
        )}

        <GameButton variant="primary" fullWidth onClick={onResume}>
          <Play className="w-4 h-4" />
          Resume
        </GameButton>

        <GameButton variant="secondary" fullWidth onClick={onRestartPreview}>
          <RotateCcw className="w-4 h-4" />
          Restart Level
        </GameButton>

        <GameButton variant="secondary" fullWidth onClick={onOpenLevelSelect}>
          <Grid3X3 className="w-4 h-4" />
          Level Selection
        </GameButton>

        {onOpenTutorial && (
          <GameButton
            variant="secondary"
            fullWidth
            onClick={onOpenTutorial}
            data-testid="pause-tutorial-btn"
          >
            <BookOpen className="w-4 h-4" />
            <span>How to Play ({modeLabel})</span>
          </GameButton>
        )}

        <GameButton variant="secondary" fullWidth onClick={onOpenSettings}>
          <Settings className="w-4 h-4" />
          Settings
        </GameButton>

        <GameButton variant="ghost" fullWidth onClick={onReturnMainMenu}>
          <Home className="w-4 h-4" />
          Main Menu
        </GameButton>
      </div>
    </ModalDialog>
  );
};
