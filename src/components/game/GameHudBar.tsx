import React from 'react';
import { Pause } from 'lucide-react';
import type { GameMode } from '../../types/game';
import type { DifficultyCategory } from '../../types/level';
import { formatDifficultyLabel } from '../../utils/format';
import { CoinDisplay } from '../shared/CoinDisplay';

interface GameHudBarProps {
  mode: GameMode;
  levelNumber: number;
  difficulty: DifficultyCategory;
  moves: number;
  coins: number;
  onOpenPause: () => void;
}

export const GameHudBar: React.FC<GameHudBarProps> = ({
  mode,
  levelNumber,
  difficulty,
  moves,
  coins,
  onOpenPause,
}) => {
  const modeTitle = mode === 'water' ? 'Water Sort' : 'Ball Sort';

  return (
    <header className="w-full max-w-5xl mx-auto px-3.5 sm:px-6 pt-4 pb-2 flex items-center justify-between gap-2 sm:gap-3">
      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenPause}
          aria-label="Open pause menu"
          className="inline-flex items-center justify-center w-11 h-11 rounded-2xl glass-panel-subtle hover:bg-white/15 text-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 cursor-pointer shrink-0"
        >
          <Pause className="w-5 h-5" />
        </button>

        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-slate-300/80 whitespace-nowrap">
            <span>{modeTitle}</span>
            <span aria-hidden="true">·</span>
            <span>{formatDifficultyLabel(difficulty)}</span>
          </div>
          <h1 className="font-display text-lg sm:text-2xl font-bold text-white leading-tight whitespace-nowrap">
            Level <span className="font-mono-num">{levelNumber}</span>
          </h1>
        </div>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
        <div
          className="px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-2xl glass-panel-subtle flex items-center gap-1.5 sm:gap-2"
          aria-label={`Moves: ${moves}`}
        >
          <span className="text-[11px] sm:text-xs text-slate-300/80">Moves</span>
          <span className="font-mono-num text-sm sm:text-base font-semibold text-white">
            {moves}
          </span>
        </div>

        <CoinDisplay coins={coins} />
      </div>
    </header>
  );
};
