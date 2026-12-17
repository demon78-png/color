import React from 'react';
import { ArrowRight, Award, Coins, Grid3X3, Home, RotateCcw, Star, Trophy } from 'lucide-react';
import type { AchievementDefinition } from '../../achievements/achievementDefinitions';
import { formatAchievementUnlockSummary } from '../../game/shared/gameplayPolish';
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
  firstClearCoinsAwarded?: number;
  starBonusCoinsAwarded?: number;
  xpAwarded?: number;
  leveledUp?: boolean;
  currentLevel?: number;
  newlyUnlockedAchievements?: AchievementDefinition[];
  onNextLevel: () => void;
  onReplay: () => void;
  onOpenLevelSelect: () => void;
  onReturnMainMenu: () => void;
  onDismiss?: () => void;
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
  firstClearCoinsAwarded = 0,
  starBonusCoinsAwarded = 0,
  xpAwarded = 0,
  leveledUp = false,
  currentLevel,
  newlyUnlockedAchievements = [],
  onNextLevel,
  onReplay,
  onOpenLevelSelect,
  onReturnMainMenu,
  onDismiss,
}) => {
  return (
    <ModalDialog
      open={open}
      title={`Level ${levelNumber} Complete`}
      subtitle="Every tube sorted cleanly"
      onClose={onDismiss ?? onReplay}
    >
      <div className="space-y-5" data-testid="ball-victory-modal">
        {/* Trophy & Animated Star Reveal */}
        <div className="flex flex-col items-center gap-3 py-2">
          <div className="w-15 h-15 rounded-2xl bg-gradient-to-br from-amber-400/25 via-purple-400/25 to-indigo-500/25 border border-amber-300/35 flex items-center justify-center shadow-[0_10px_28px_rgba(251,191,36,0.22)]">
            <Trophy className="w-7 h-7 text-amber-300" />
          </div>

        {starsEarned < 3 && (
          <div
            data-testid="ball-victory-three-star-tip"
            className="rounded-2xl bg-amber-400/10 border border-amber-300/25 px-3.5 py-2.5 text-xs text-amber-100/95 leading-relaxed"
          >
            Finish in <strong className="font-semibold text-white">≤ {parMoves}</strong> moves (
            {Math.max(1, movesUsed - parMoves)} fewer move
            {Math.max(1, movesUsed - parMoves) === 1 ? '' : 's'}) to earn{' '}
            <strong className="font-semibold text-amber-200">3★</strong> and maximize star coins.
          </div>
        )}

          <div
            className="flex items-center gap-2.5"
            aria-label={`${starsEarned} out of 3 stars earned`}
          >
            {[1, 2, 3].map((s) => {
              const earned = s <= starsEarned;
              return (
                <Star
                  key={s}
                  style={earned ? { animationDelay: `${(s - 1) * 90}ms` } : undefined}
                  className={`w-9 h-9 ${
                    earned
                      ? 'animate-star-pop text-amber-300 fill-amber-300 drop-shadow-[0_0_12px_rgba(252,211,77,0.5)]'
                      : 'text-slate-500/45'
                  }`}
                />
              );
            })}
          </div>

          {(coinsAwarded > 0 || xpAwarded > 0) && (
            <div className="flex flex-wrap items-center justify-center gap-2">
              {coinsAwarded > 0 && (
                <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-400/15 border border-amber-300/30 text-amber-200 text-xs font-semibold">
                  <Coins className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span>
                    +{coinsAwarded} Coins
                    {firstClearCoinsAwarded > 0 && starBonusCoinsAwarded > 0
                      ? ` (${firstClearCoinsAwarded} Clear + ${starBonusCoinsAwarded} Star Bonus)`
                      : firstClearCoinsAwarded > 0
                        ? ' (First Clear)'
                        : ' (Star Bonus)'}
                  </span>
                </div>
              )}
              {xpAwarded > 0 && (
                <div
                  data-testid="ball-victory-xp"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-purple-400/15 border border-purple-300/30 text-purple-100 text-xs font-semibold font-mono-num"
                >
                  <span>
                    +{xpAwarded} XP
                    {leveledUp && currentLevel ? ` · Level Up → Lv. ${currentLevel}!` : ''}
                  </span>
                </div>
              )}
            </div>
          )}

          {newlyUnlockedAchievements.length > 0 && (
            <div
              data-testid="ball-victory-achievements-unlocked"
              className="w-full rounded-2xl bg-purple-500/15 border border-purple-300/35 px-3.5 py-2.5 flex items-center justify-center gap-2 text-xs text-purple-100"
            >
              <Award className="w-4 h-4 text-amber-300 shrink-0" />
              <span>
                Achievement Unlocked:{' '}
                <strong className="font-semibold text-white">
                  {formatAchievementUnlockSummary(newlyUnlockedAchievements)}
                </strong>
              </span>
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

        {starsEarned < 3 && (
          <div
            data-testid="ball-victory-three-star-tip"
            className="rounded-2xl bg-amber-400/10 border border-amber-300/25 px-3.5 py-2.5 text-xs text-amber-100/95 leading-relaxed"
          >
            Finish in <strong className="font-semibold text-white">≤ {parMoves}</strong> moves (
            {Math.max(1, movesUsed - parMoves)} fewer move
            {Math.max(1, movesUsed - parMoves) === 1 ? '' : 's'}) to earn{' '}
            <strong className="font-semibold text-amber-200">3★</strong> and maximize star coins.
          </div>
        )}

        {!nextLevelPlayable && nextLevelNumber !== null && (
          <div className="rounded-2xl bg-purple-500/10 border border-purple-400/25 px-3.5 py-2.5 text-xs text-purple-100/90 leading-relaxed">
            Level {nextLevelNumber} is unlocked in Level Selection.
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
              <span>{starsEarned < 3 ? 'Replay for 3★' : 'Replay'}</span>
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
