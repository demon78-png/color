import React from 'react';
import { Check, Clock, Heart, Lock, Play, ShieldCheck, Star } from 'lucide-react';
import type { LevelCardDescriptor } from '../../progression/levelSelectionSummary';
import type { GameMode } from '../../types/game';
import type { LevelMasteryRecord } from '../../types/levelMastery';
import { formatDifficultyLabel } from '../../utils/format';
import { LevelMasteryDots } from '../mastery/LevelMasteryBadgeStrip';

interface LevelGridCardProps {
  mode: GameMode;
  descriptor: LevelCardDescriptor;
  isHighlighted?: boolean;
  isFavorited?: boolean;
  isPerfect?: boolean;
  masteryRecord?: LevelMasteryRecord | null;
  onSelect: (levelNumber: number) => void;
}

export const LevelGridCard: React.FC<LevelGridCardProps> = ({
  mode,
  descriptor,
  isHighlighted = false,
  isFavorited = false,
  isPerfect,
  masteryRecord,
  onSelect,
}) => {
  const {
    levelNumber,
    difficulty,
    state,
    playable,
    canEnter,
    stars,
    bestMoves,
  } = descriptor;
  const modeLabel = mode === 'water' ? 'Water Sort' : 'Ball Sort';
  const difficultyLabel = formatDifficultyLabel(difficulty);

  const baseAria = !playable
    ? `${modeLabel} Level ${levelNumber}, unavailable`
    : state === 'current'
      ? `${modeLabel} Level ${levelNumber}, ${difficultyLabel}, current level, ${stars} of 3 stars`
      : state === 'completed'
        ? `${modeLabel} Level ${levelNumber}, ${difficultyLabel}, completed with ${stars} of 3 stars`
        : state === 'unlocked'
          ? `${modeLabel} Level ${levelNumber}, ${difficultyLabel}, unlocked`
          : `${modeLabel} Level ${levelNumber}, ${difficultyLabel}, locked`;
  const perfectBadge = isPerfect ?? Boolean(descriptor.perfect);
  const masteryCount = masteryRecord
    ? (masteryRecord.bronze ? 1 : 0) +
      (masteryRecord.silver ? 1 : 0) +
      (masteryRecord.gold ? 1 : 0)
    : 0;
  const ariaParts = [baseAria];
  if (perfectBadge) ariaParts.push('Perfect badge');
  if (masteryCount > 0) ariaParts.push(`${masteryCount} of 3 mastery tiers`);
  if (isFavorited) ariaParts.push('favorited');
  const ariaDescription = ariaParts.join(', ');

  const surfaceClass =
    state === 'current'
      ? mode === 'water'
        ? 'bg-sky-500/24 hover:bg-sky-500/34 border-sky-300/80 text-white shadow-[0_8px_20px_rgba(14,165,233,0.22)] hover:-translate-y-0.5 active:scale-[0.97] cursor-pointer'
        : 'bg-purple-500/24 hover:bg-purple-500/34 border-purple-300/80 text-white shadow-[0_8px_20px_rgba(168,85,247,0.22)] hover:-translate-y-0.5 active:scale-[0.97] cursor-pointer'
      : state === 'completed'
        ? 'bg-emerald-500/12 hover:bg-emerald-500/22 border-emerald-400/38 hover:border-emerald-300/65 text-white hover:-translate-y-0.5 active:scale-[0.97] cursor-pointer'
        : state === 'unlocked'
          ? 'bg-indigo-500/18 hover:bg-indigo-500/30 border-indigo-400/35 hover:border-indigo-300/60 text-white hover:-translate-y-0.5 active:scale-[0.97] cursor-pointer'
          : !playable
            ? 'bg-slate-900/35 border-slate-400/15 text-slate-400 cursor-not-allowed'
            : 'bg-white/[0.03] border-white/[0.09] text-slate-400 cursor-not-allowed';

  return (
    <button
      type="button"
      disabled={!canEnter}
      data-testid={`level-card-${levelNumber}`}
      data-level-state={state}
      data-level-favorited={isFavorited ? 'true' : undefined}
      data-level-perfect={perfectBadge ? 'true' : undefined}
      data-level-mastery={masteryCount > 0 ? String(masteryCount) : undefined}
      onClick={() => {
        if (canEnter) {
          onSelect(levelNumber);
        }
      }}
      aria-label={ariaDescription}
      title={
        canEnter && bestMoves !== null
          ? `Level ${levelNumber} (${difficultyLabel}) · Best: ${bestMoves} moves${perfectBadge ? ' · Perfect badge' : ''}${isFavorited ? ' · Favorited' : ''}`
          : `Level ${levelNumber} (${difficultyLabel})${perfectBadge ? ' · Perfect badge' : ''}${isFavorited ? ' · Favorited' : ''}`
      }
      className={`relative min-h-[76px] sm:min-h-[82px] rounded-2xl px-1.5 py-2 flex flex-col items-center justify-between border transition-[background-color,border-color,transform] duration-150 touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-1 focus-visible:ring-offset-[#070b1a] ${surfaceClass} ${
        isHighlighted ? 'ring-2 ring-amber-300 border-amber-300/90' : ''
      }`}
    >
      {/* Top corner state cue */}
      <div className="w-full flex items-center justify-between px-1 min-h-[14px]" aria-hidden="true">
        <span className="inline-flex items-center gap-0.5 text-[9px] font-medium uppercase tracking-wider text-slate-400/80">
          {isFavorited && (
            <Heart className="w-2.5 h-2.5 fill-rose-400 text-rose-300 shrink-0" />
          )}
          {state === 'current' && !isFavorited && !perfectBadge ? (
            <span className={mode === 'water' ? 'text-sky-200 font-semibold' : 'text-purple-200 font-semibold'}>
              Play
            </span>
          ) : null}
          {state === 'current' && perfectBadge ? (
            <ShieldCheck className="w-3 h-3 text-amber-300 shrink-0" />
          ) : null}
        </span>
        <span className="inline-flex items-center gap-0.5">
          {state === 'current' ? (
            <Play
              className={`w-2.5 h-2.5 fill-current ${
                mode === 'water' ? 'text-sky-300' : 'text-purple-300'
              }`}
            />
          ) : state === 'completed' ? (
            perfectBadge ? (
              <ShieldCheck className="w-3 h-3 text-amber-300" />
            ) : (
              <Check className="w-3 h-3 text-emerald-300" />
            )
          ) : state === 'locked' && playable ? (
            <Lock className="w-2.5 h-2.5 text-slate-400" />
          ) : null}
        </span>
      </div>

      {/* Level Numeral */}
      <span className="font-mono-num text-base sm:text-lg font-bold leading-none">
        {levelNumber}
      </span>

      {/* Bottom Star Rating or Lock Status */}
      {canEnter ? (
        <div className="flex flex-col items-center gap-0.5" aria-hidden="true">
          <div className="flex items-center gap-0.5">
            {[1, 2, 3].map((s) => (
              <Star
                key={s}
                className={`w-3 h-3 ${
                  s <= stars
                    ? 'text-amber-300 fill-amber-300'
                    : 'text-slate-400/35'
                }`}
              />
            ))}
          </div>
          {masteryCount > 0 && masteryRecord && (
            <LevelMasteryDots
              bronze={masteryRecord.bronze}
              silver={masteryRecord.silver}
              gold={masteryRecord.gold}
              size="xs"
            />
          )}
        </div>
      ) : !playable ? (
        <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-sky-300/75">
          <Clock className="w-2.5 h-2.5" aria-hidden="true" />
          <span>Soon</span>
        </span>
      ) : (
        <span className="text-[10px] font-medium text-slate-400">Locked</span>
      )}
    </button>
  );
};
