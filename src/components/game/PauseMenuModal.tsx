import React from 'react';
import { BookOpen, Grid3X3, Home, Play, RotateCcw, Settings } from 'lucide-react';
import type { GameMode } from '../../types/game';
import { GameButton } from '../shared/GameButton';
import { ModalDialog } from '../shared/ModalDialog';

interface PauseMenuModalProps {
  open: boolean;
  mode: GameMode;
  levelNumber: number;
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
  onResume,
  onRestartPreview,
  onOpenLevelSelect,
  onOpenTutorial,
  onOpenSettings,
  onReturnMainMenu,
}) => {
  const modeLabel = mode === 'water' ? 'Water Sort' : 'Ball Sort';

  return (
    <ModalDialog
      open={open}
      title="Game Paused"
      subtitle={`${modeLabel} · Level ${levelNumber}`}
      onClose={onResume}
    >
      <div className="space-y-2.5">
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
