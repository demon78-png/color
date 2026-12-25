import React, { useMemo } from 'react';
import { ArrowRight, Award, Clock, Coins, Grid3X3, Heart, Home, RotateCcw, ShieldCheck, Sparkles, Star, Trophy } from 'lucide-react';
import type { AchievementDefinition } from '../../achievements/achievementDefinitions';
import {
  buildVictoryRevealSchedule,
  resolveVictoryCelebration,
} from '../../game/shared/victoryCelebrations';
import { useAnimatedCountUp } from '../../hooks/useAnimatedCountUp';
import type { LevelStarRating } from '../../types/level';
import type { LevelMasteryCompletionOutcome } from '../../types/levelMastery';
import { formatDurationSeconds } from '../../utils/format';
import { VictoryCelebrationOverlay } from '../game/VictoryCelebrationOverlay';
import { VictoryMasterySection } from '../mastery/VictoryMasterySection';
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
  completionTimeSeconds?: number | null;
  bestTimeSeconds?: number | null;
  isNewBestMoves?: boolean;
  isNewBestTime?: boolean;
  isFirstRecord?: boolean;
  starsEarned: LevelStarRating;
  coinsAwarded: number;
  firstClearCoinsAwarded?: number;
  starBonusCoinsAwarded?: number;
  xpAwarded?: number;
  leveledUp?: boolean;
  currentLevel?: number;
  newlyUnlockedAchievements?: AchievementDefinition[];
  perfectEarnedThisRun?: boolean;
  isNewlyPerfect?: boolean;
  alreadyPerfect?: boolean;
  perfectMissedReasons?: string[];
  masteryOutcome?: LevelMasteryCompletionOutcome;
  isFavorited?: boolean;
  reducedMotion?: boolean;
  onToggleFavorite?: () => void;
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
  completionTimeSeconds = null,
  bestTimeSeconds = null,
  isNewBestMoves = false,
  isNewBestTime = false,
  isFirstRecord = false,
  starsEarned,
  coinsAwarded,
  firstClearCoinsAwarded = 0,
  starBonusCoinsAwarded = 0,
  xpAwarded = 0,
  leveledUp = false,
  currentLevel,
  newlyUnlockedAchievements = [],
  perfectEarnedThisRun = false,
  isNewlyPerfect = false,
  alreadyPerfect = false,
  perfectMissedReasons = [],
  masteryOutcome,
  isFavorited = false,
  reducedMotion = false,
  onToggleFavorite,
  onNextLevel,
  onReplay,
  onOpenLevelSelect,
  onReturnMainMenu,
  onDismiss,
}) => {
  const celebration = useMemo(
    () =>
      resolveVictoryCelebration({
        mode: 'ball',
        starsEarned,
        isFirstRecord,
        isNewBestMoves,
        isNewBestTime,
        perfectEarnedThisRun,
        isNewlyPerfect,
        newlyUnlockedAchievements,
        leveledUp,
        currentLevel,
        reducedMotion,
      }),
    [
      currentLevel,
      isFirstRecord,
      isNewBestMoves,
      isNewBestTime,
      isNewlyPerfect,
      leveledUp,
      newlyUnlockedAchievements,
      perfectEarnedThisRun,
      reducedMotion,
      starsEarned,
    ],
  );

  const reveal = useMemo(
    () => buildVictoryRevealSchedule(celebration),
    [celebration],
  );

  const coinsLabelRef = useAnimatedCountUp<HTMLSpanElement>({
    target: coinsAwarded,
    active: open,
    startDelayMs: reveal.coinCountUpStartMs,
    durationMs: reveal.coinCountUpDurationMs,
    reducedMotion: !celebration.enableAnimations,
    format: (v) => `+${v} Coins`,
  });

  const xpLabelRef = useAnimatedCountUp<HTMLSpanElement>({
    target: xpAwarded,
    active: open,
    startDelayMs: reveal.xpCountUpStartMs,
    durationMs: reveal.xpCountUpDurationMs,
    reducedMotion: !celebration.enableAnimations,
    format: (v) => `+${v} XP`,
  });

  const coinsBreakdown =
    firstClearCoinsAwarded > 0 && starBonusCoinsAwarded > 0
      ? ` (${firstClearCoinsAwarded} Clear + ${starBonusCoinsAwarded} Star Bonus)`
      : firstClearCoinsAwarded > 0
        ? ' (First Clear)'
        : ' (Star Bonus)';

  const badgeToneClass =
    celebration.tier === 'perfect'
      ? 'bg-amber-950/80 border-amber-300/55 text-amber-100 backdrop-blur-sm'
      : celebration.tier === 'achievement'
        ? 'bg-fuchsia-950/80 border-fuchsia-300/55 text-fuchsia-100 backdrop-blur-sm'
        : celebration.tier === 'record'
          ? 'bg-emerald-950/80 border-emerald-300/55 text-emerald-100 backdrop-blur-sm'
          : 'bg-purple-950/80 border-purple-300/45 text-purple-100 backdrop-blur-sm';

  return (
    <ModalDialog
      open={open}
      title={`Level ${levelNumber} Complete`}
      subtitle="Every tube sorted cleanly"
      maxWidthClass="max-w-[460px]"
      animateExit
      reducedMotion={!celebration.enableAnimations}
      backdropOverlay={open ? <VictoryCelebrationOverlay plan={celebration} /> : undefined}
      onClose={onDismiss ?? onReplay}
    >
      <div className="space-y-3.5" data-testid="ball-victory-modal">
        <span className="sr-only" role="status" aria-live="polite">
          {celebration.ariaSummary}
        </span>

        {/* Trophy & Animated Star Reveal */}
        <div className="flex flex-col items-center gap-2 py-0.5">
          {celebration.headlineBadge && (
            <div
              data-testid="ball-victory-celebration-headline"
              style={
                celebration.enableAnimations
                  ? { animationDelay: `${reveal.headlineMs}ms` }
                  : undefined
              }
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11px] font-bold uppercase tracking-wider shadow-sm ${badgeToneClass} ${
                celebration.enableAnimations ? 'animate-victory-badge-enter' : ''
              }`}
            >
              <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>{celebration.headlineBadge}</span>
            </div>
          )}

          <div className="relative flex items-center justify-center my-0.5">
            <span
              aria-hidden="true"
              style={
                celebration.enableAnimations
                  ? { animationDelay: `${reveal.trophyMs}ms` }
                  : undefined
              }
              className={`absolute inset-0 rounded-2xl border ${celebration.accentRingClass} ${
                celebration.enableAnimations ? 'animate-victory-ring' : 'scale-115 opacity-55'
              }`}
            />
            <div
              className={`relative w-13 h-13 rounded-2xl border flex items-center justify-center ${celebration.trophySurfaceClass}`}
            >
              {celebration.tier === 'perfect' ? (
                <ShieldCheck className={`w-6 h-6 ${celebration.trophyIconClass}`} />
              ) : (
                <Trophy className={`w-6 h-6 ${celebration.trophyIconClass}`} />
              )}
            </div>
          </div>

          <div
            className="flex items-center gap-2"
            aria-label={`${starsEarned} out of 3 stars earned`}
          >
            {[1, 2, 3].map((s) => {
              const earned = s <= starsEarned;
              return (
                <Star
                  key={s}
                  style={
                    earned && celebration.enableAnimations
                      ? { animationDelay: `${reveal.starBaseMs + (s - 1) * reveal.starStepMs}ms` }
                      : undefined
                  }
                  className={`w-8 h-8 ${
                    earned
                      ? `${celebration.enableAnimations ? 'animate-star-pop' : ''} text-amber-300 fill-amber-300`
                      : 'text-slate-500/45'
                  }`}
                />
              );
            })}
          </div>

          {(coinsAwarded > 0 || xpAwarded > 0) && (
            <div className="flex flex-wrap items-center justify-center gap-2">
              {coinsAwarded > 0 && (
                <div
                  data-testid="ball-victory-coins"
                  aria-label={`+${coinsAwarded} Coins${coinsBreakdown}`}
                  style={
                    celebration.enableAnimations
                      ? { animationDelay: `${reveal.coinsMs}ms` }
                      : undefined
                  }
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-950/78 backdrop-blur-sm border border-amber-300/35 text-amber-200 text-xs font-semibold font-mono-num ${
                    celebration.enableAnimations ? 'animate-victory-badge-enter' : ''
                  }`}
                >
                  <Coins className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
                  <span aria-hidden="true">
                    <span ref={coinsLabelRef}>+{coinsAwarded} Coins</span>
                    {coinsBreakdown}
                  </span>
                </div>
              )}
              {xpAwarded > 0 && (
                <div
                  data-testid="ball-victory-xp"
                  aria-label={`+${xpAwarded} XP${leveledUp && currentLevel ? ` · Level Up to Level ${currentLevel}` : ''}`}
                  style={
                    celebration.enableAnimations
                      ? { animationDelay: `${reveal.xpMs}ms` }
                      : undefined
                  }
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-purple-950/78 backdrop-blur-sm border border-purple-300/35 text-purple-100 text-xs font-semibold font-mono-num ${
                    celebration.enableAnimations ? 'animate-victory-badge-enter' : ''
                  }`}
                >
                  <span aria-hidden="true">
                    <span ref={xpLabelRef}>+{xpAwarded} XP</span>
                    {leveledUp && currentLevel ? ` · Level Up → Lv. ${currentLevel}!` : ''}
                  </span>
                </div>
              )}
            </div>
          )}

          {celebration.showAchievementBanner && celebration.achievementSummary && (
            <div
              data-testid="ball-victory-achievements-unlocked"
              style={
                celebration.enableAnimations
                  ? { animationDelay: `${reveal.achievementMs}ms` }
                  : undefined
              }
              className={`w-full rounded-2xl bg-purple-950/65 backdrop-blur-sm border border-purple-300/40 px-3 py-2 flex items-center justify-center gap-2 text-xs text-purple-100 leading-snug ${
                celebration.enableAnimations
                  ? 'victory-card-shimmer animate-victory-badge-enter'
                  : ''
              }`}
            >
              <Award className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
              <span>
                Achievement Unlocked:{' '}
                <strong className="font-semibold text-white">
                  {celebration.achievementSummary}
                </strong>
              </span>
            </div>
          )}
        </div>

        {celebration.showPerfectBanner && celebration.perfectHeadline && (
          <div
            role="status"
            data-testid="ball-victory-perfect-badge"
            style={
              celebration.enableAnimations
                ? { animationDelay: `${reveal.perfectMs}ms` }
                : undefined
            }
            className={`w-full rounded-2xl bg-amber-950/60 backdrop-blur-sm border border-amber-300/50 px-3 py-2 flex items-center justify-center gap-2 text-xs font-semibold text-amber-100 leading-snug ${
              celebration.enableAnimations
                ? 'victory-card-shimmer animate-victory-badge-enter'
                : ''
            }`}
          >
            <ShieldCheck className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
            <span>
              {celebration.perfectHeadline} (3★ · No Undo, Hint, or Extra Tube)
            </span>
          </div>
        )}

        {celebration.showRecordBanner && celebration.recordBannerText && (
          <div
            role="status"
            data-testid="ball-victory-personal-record"
            style={
              celebration.enableAnimations
                ? { animationDelay: `${reveal.recordMs}ms` }
                : undefined
            }
            className={`w-full rounded-2xl bg-emerald-950/60 backdrop-blur-sm border border-emerald-300/45 px-3 py-2 flex items-center justify-center gap-2 text-xs font-semibold text-emerald-100 leading-snug ${
              celebration.enableAnimations
                ? 'victory-card-shimmer animate-victory-badge-enter'
                : ''
            }`}
          >
            <Trophy className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
            <span>{celebration.recordBannerText}</span>
          </div>
        )}

        {/* Move Stats */}
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="glass-panel-subtle rounded-2xl py-2 px-2.5">
            <div className="text-[11px] text-slate-300/90">Moves</div>
            <div className="font-mono-num text-base font-bold text-white mt-0.5">
              {movesUsed}
            </div>
          </div>
          <div className="glass-panel-subtle rounded-2xl py-2 px-2.5">
            <div className="text-[11px] text-slate-300/90">Best Moves</div>
            <div className="font-mono-num text-base font-bold text-emerald-300 mt-0.5">
              {bestMoves ?? movesUsed}
            </div>
          </div>
          <div className="glass-panel-subtle rounded-2xl py-2 px-2.5">
            <div className="text-[11px] text-slate-300/90">Target Par</div>
            <div className="font-mono-num text-base font-bold text-purple-300 mt-0.5">
              {parMoves}
            </div>
          </div>
        </div>

        {(completionTimeSeconds !== null || bestTimeSeconds !== null) && (
          <div
            data-testid="ball-victory-time-stats"
            className="grid grid-cols-2 gap-2 text-center"
          >
            <div className="glass-panel-subtle rounded-2xl px-3 py-2 flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-300/90 inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-purple-300 shrink-0" aria-hidden="true" />
                Clear Time
              </span>
              <span className="font-mono-num text-sm font-bold text-white">
                {formatDurationSeconds(completionTimeSeconds)}
              </span>
            </div>
            <div className="glass-panel-subtle rounded-2xl px-3 py-2 flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-300/90">Best Time</span>
              <span className="font-mono-num text-sm font-bold text-emerald-300">
                {formatDurationSeconds(bestTimeSeconds ?? completionTimeSeconds)}
              </span>
            </div>
          </div>
        )}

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

        {!perfectEarnedThisRun && !alreadyPerfect && starsEarned === 3 && perfectMissedReasons.length > 0 && (
          <div
            data-testid="ball-victory-perfect-tip"
            className="rounded-2xl bg-white/[0.04] border border-white/12 px-3.5 py-2.5 text-xs text-slate-200/90 leading-relaxed flex items-start gap-2"
          >
            <ShieldCheck className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Perfect Badge missed: {perfectMissedReasons.join(', ')}. Replay with 3★ and no Undo, Hint, or Extra Tube to earn it.
            </span>
          </div>
        )}

        {masteryOutcome && (
          <VictoryMasterySection
            outcome={masteryOutcome}
            reducedMotion={reducedMotion}
            testIdPrefix="ball"
          />
        )}

        {!nextLevelPlayable && nextLevelNumber !== null && (
          <div className="rounded-2xl bg-purple-500/10 border border-purple-400/25 px-3.5 py-2.5 text-xs text-purple-100/90 leading-relaxed">
            Level {nextLevelNumber} is unlocked in Level Selection.
          </div>
        )}

        {/* Actions */}
        <div className="space-y-2">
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

          <div className="grid grid-cols-2 gap-2">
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

          <div className={nextLevelPlayable && onToggleFavorite ? 'grid grid-cols-2 gap-2' : 'space-y-2'}>
            {onToggleFavorite && (
              <GameButton
                variant="secondary"
                fullWidth
                onClick={onToggleFavorite}
                aria-pressed={isFavorited}
                data-testid="ball-victory-favorite-btn"
              >
                <Heart
                  className={`w-4 h-4 shrink-0 ${isFavorited ? 'fill-rose-400 text-rose-300' : ''}`}
                />
                <span>{isFavorited ? 'Favorited' : 'Save Favorite'}</span>
              </GameButton>
            )}

            {nextLevelPlayable && (
              <GameButton variant="ghost" fullWidth onClick={onReturnMainMenu}>
                <Home className="w-4 h-4 shrink-0" />
                <span>Main Menu</span>
              </GameButton>
            )}
          </div>
        </div>
      </div>
    </ModalDialog>
  );
};
