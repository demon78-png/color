import React from 'react';
import { ArrowRight, Coins, Grid3X3, Home, RotateCcw, Star, Trophy } from 'lucide-react';
import type { LevelStarRating } from '../../types/level';
import { GameButton } from '../shared/GameButton';
import { ModalDialog } from '../shared/ModalDialog';

interface BallSortVictoryModalProps {
  open: boolean;
  levelNumber: number;
  nextLevelNumber: number | null;
  nextLevelPlayable: boolean;
  movesUsed: number;
  parMoves: number;
  bestMoves: number | null;
  starsEarned: LevelStarRating;
  coinsAwarded: number;
  onNextLevel: () => void;
  onReplay: () => void;
  onOpenLevelSelect: () => void;
  onReturnMainMenu: () => void;
}

export const BallSortVictoryModal: React.FC<BallSortVictoryModalProps> = ({
  open,
  levelNumber,
  nextLevelNumber,
  nextLevelPlayable,
  movesUsed,
  parMoves,
  bestMoves,
  starsEarned,
  coinsAwarded,
  onNextLevel,
  onReplay,
  onOpenLevelSelect,
  onReturnMainMenu,
}) => {
  return (
    <ModalDialog
      open={open}
      title={`Level ${levelNumber} Complete`}
      subtitle="Every tube sorted cleanly"
      onClose={onReplay}
    >
      <div className="space-y-5" data-testid="ball-victory-modal">
        {/* Trophy & Stars */}
        <div className="flex flex-col items-center gap-3 py-2">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-400/25 to-purple-400/25 border border-amber-300/35 flex items-center justify-center shadow-lg">
            <Trophy className="w-7 h-7 text-amber-300" />
          </div>

          <div
            className="flex items-center gap-2"
            aria-label={`${starsEarned} out of 3 stars earned`}
          >
            {[1, 2, 3].map((s) => (
              <Star
                key={s}
                className={`w-8 h-8 ${
                  s <= starsEarned
                    ? 'text-amber-300 fill-amber-300 drop-shadow-[0_0_10px_rgba(252,211,77,0.45)]'
                    : 'text-slate-500/50'
                }`}
              />
            ))}
          </div>

          {coinsAwarded > 0 && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/15 border border-amber-300/30 text-amber-200 text-xs font-semibold">
              <Coins className="w-3.5 h-3.5 text-amber-300" />
              <span>+{coinsAwarded} First-Clear Coins</span>
            </div>
          )}
        </div>

        {/* Move Stats */}
        <div className="grid grid-cols-3 gap-2.5 text-center">
          <div className="glass-panel-subtle rounded-2xl p-3">
            <div className="text-[11px] text-slate-300/75">Moves</div>
            <div className="font-mono-num text-lg font-bold text-white mt-0.5">
              {movesUsed}
            </div>
          </div>
          <div className="glass-panel-subtle rounded-2xl p-3">
            <div className="text-[11px] text-slate-300/75">Best</div>
            <div className="font-mono-num text-lg font-bold text-emerald-300 mt-0.5">
              {bestMoves ?? movesUsed}
            </div>
          </div>
          <div className="glass-panel-subtle rounded-2xl p-3">
            <div className="text-[11px] text-slate-300/75">Target Par</div>
            <div className="font-mono-num text-lg font-bold text-purple-300 mt-0.5">
              {parMoves}
            </div>
          </div>
        </div>

        {!nextLevelPlayable && nextLevelNumber !== null && (
          <div className="rounded-2xl bg-purple-500/10 border border-purple-400/25 px-3.5 py-2.5 text-xs text-purple-100/90 leading-relaxed">
            Level {nextLevelNumber} is now unlocked in your catalog. Playable procedural Ball Sort layouts for Levels 2–500 arrive in Milestone 4.
          </div>
        )}

        {/* Actions */}
        <div className="space-y-2.5">
          {nextLevelPlayable && nextLevelNumber !== null ? (
            <GameButton
              variant="violet"
              fullWidth
              onClick={onNextLevel}
              data-testid="ball-victory-next-level"
            >
              <span>Next Level (Level {nextLevelNumber})</span>
              <ArrowRight className="w-4 h-4" />
            </GameButton>
          ) : (
            <GameButton
              variant="violet"
              fullWidth
              onClick={onOpenLevelSelect}
              data-testid="ball-victory-level-select"
            >
              <Grid3X3 className="w-4 h-4" />
              <span>Level Selection</span>
            </GameButton>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <GameButton variant="secondary" fullWidth onClick={onReplay}>
              <RotateCcw className="w-4 h-4" />
              <span>Replay</span>
            </GameButton>

            {nextLevelPlayable ? (
              <GameButton variant="secondary" fullWidth onClick={onOpenLevelSelect}>
                <Grid3X3 className="w-4 h-4" />
                <span>Levels</span>
              </GameButton>
            ) : (
              <GameButton variant="ghost" fullWidth onClick={onReturnMainMenu}>
                <Home className="w-4 h-4" />
                <span>Main Menu</span>
              </GameButton>
            )}
          </div>

          {nextLevelPlayable && (
            <GameButton variant="ghost" fullWidth onClick={onReturnMainMenu}>
              <Home className="w-4 h-4" />
              <span>Main Menu</span>
            </GameButton>
          )}
        </div>
      </div>
    </ModalDialog>
  );
};
