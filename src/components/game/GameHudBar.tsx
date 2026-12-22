import React from 'react';
import { Heart, Maximize2, Minimize2, Pause, Volume2, VolumeX } from 'lucide-react';
import { soundService } from '../../audio/soundService';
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
  masterMuted?: boolean;
  isFullscreen?: boolean;
  isFavorited?: boolean;
  onToggleMute?: () => void;
  onToggleFullscreen?: () => void;
  onToggleFavorite?: () => void;
  onOpenPause: () => void;
}

export const GameHudBar: React.FC<GameHudBarProps> = React.memo(({
  mode,
  levelNumber,
  difficulty,
  moves,
  coins,
  masterMuted = false,
  isFullscreen = false,
  isFavorited = false,
  onToggleMute,
  onToggleFullscreen,
  onToggleFavorite,
  onOpenPause,
}) => {
  const modeTitle = mode === 'water' ? 'Water Sort' : 'Ball Sort';
  const accentTextClass = mode === 'water' ? 'text-sky-300' : 'text-purple-300';

  return (
    <header className="w-full max-w-5xl mx-auto px-3 sm:px-6 pt-3.5 sm:pt-4 pb-2 flex items-center justify-between gap-1.5 sm:gap-3">
      <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
        <button
          type="button"
          onClick={() => {
            soundService.play('tap');
            onOpenPause();
          }}
          aria-label="Open pause menu"
          className="inline-flex items-center justify-center w-10 h-10 sm:w-11 sm:h-11 rounded-2xl glass-panel-subtle hover:bg-white/15 text-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 cursor-pointer shrink-0 touch-manipulation"
        >
          <Pause className="w-4 h-4 sm:w-5 sm:h-5" />
        </button>

        <div className="min-w-0 overflow-hidden">
          <div className="flex items-center gap-1 text-[10px] sm:text-xs text-slate-300/80 whitespace-nowrap min-w-0">
            <span className={`font-medium shrink-0 ${accentTextClass}`}>{modeTitle}</span>
            <span aria-hidden="true" className="shrink-0">
              ·
            </span>
            <span className="truncate">{formatDifficultyLabel(difficulty)}</span>
          </div>
          <h1 className="font-display text-lg sm:text-2xl font-bold text-white leading-tight whitespace-nowrap truncate">
            Level <span className="font-mono-num">{levelNumber}</span>
          </h1>
        </div>
      </div>

      <div className="flex items-center gap-1 sm:gap-2.5 shrink-0">
        {onToggleFavorite && (
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              soundService.play('tap');
              onToggleFavorite();
            }}
            aria-label={
              isFavorited
                ? `Remove Level ${levelNumber} from favorites`
                : `Add Level ${levelNumber} to favorites`
            }
            aria-pressed={isFavorited}
            data-testid="hud-favorite-toggle"
            className={`hidden sm:inline-flex items-center justify-center w-10 h-10 sm:w-11 sm:h-11 rounded-2xl glass-panel-subtle hover:bg-white/15 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300 cursor-pointer shrink-0 touch-manipulation ${
              isFavorited
                ? 'text-rose-300 border-rose-400/40 bg-rose-500/15'
                : 'text-slate-200'
            }`}
          >
            <Heart
              className={`w-4 h-4 sm:w-5 sm:h-5 ${isFavorited ? 'fill-rose-400 text-rose-300' : ''}`}
            />
          </button>
        )}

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
            data-testid="hud-fullscreen-toggle"
            className="hidden sm:inline-flex items-center justify-center w-10 h-10 sm:w-11 sm:h-11 rounded-2xl glass-panel-subtle hover:bg-white/15 text-slate-200 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 cursor-pointer shrink-0 touch-manipulation"
          >
            {isFullscreen ? (
              <Minimize2 className="w-4 h-4 sm:w-5 sm:h-5" />
            ) : (
              <Maximize2 className="w-4 h-4 sm:w-5 sm:h-5" />
            )}
          </button>
        )}

        {onToggleMute && (
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              if (masterMuted) {
                soundService.configure({ masterMuted: false });
                soundService.play('tap');
              }
              onToggleMute();
            }}
            aria-label={masterMuted ? 'Unmute all audio (M)' : 'Mute all audio (M)'}
            aria-pressed={masterMuted}
            data-testid="hud-mute-toggle"
            className={`inline-flex items-center justify-center w-10 h-10 sm:w-11 sm:h-11 rounded-2xl glass-panel-subtle hover:bg-white/15 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 cursor-pointer shrink-0 touch-manipulation ${
              masterMuted ? 'text-rose-300 border-rose-400/30' : 'text-slate-200'
            }`}
          >
            {masterMuted ? (
              <VolumeX className="w-4 h-4 sm:w-5 sm:h-5" />
            ) : (
              <Volume2 className="w-4 h-4 sm:w-5 sm:h-5" />
            )}
          </button>
        )}

        <div
          className="min-h-[40px] px-2 sm:px-3.5 py-1.5 rounded-2xl glass-panel-subtle flex items-center gap-1 sm:gap-2"
          aria-label={`Moves: ${moves}`}
        >
          <span className="text-[10px] sm:text-xs text-slate-300/80">Moves</span>
          <span className="font-mono-num text-xs sm:text-base font-semibold text-white">
            {moves}
          </span>
        </div>

        <CoinDisplay coins={coins} className="!px-2 sm:!px-3.5 !gap-1 sm:!gap-2" />
      </div>
    </header>
  );
});
GameHudBar.displayName = 'GameHudBar';
