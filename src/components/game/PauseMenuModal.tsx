import React from 'react';
import { Award, BookOpen, Check, Grid3X3, Heart, Home, Play, RotateCcw, Settings, ShieldCheck, X } from 'lucide-react';
import type { GameMode } from '../../types/game';
import type { LiveMasteryObjectiveStatus } from '../../types/levelMastery';
import { MASTERY_TIER_META } from '../mastery/LevelMasteryBadgeStrip';
import { GameButton } from '../shared/GameButton';
import { ModalDialog } from '../shared/ModalDialog';

interface PauseMenuModalProps {
  open: boolean;
  mode: GameMode;
  levelNumber: number;
  movesCount?: number;
  parMoves?: number;
  extraUsed?: number;
  perfectEligible?: boolean;
  perfectStatusLabel?: string;
  masteryStatuses?: LiveMasteryObjectiveStatus[];
  isFavorited?: boolean;
  onToggleFavorite?: () => void;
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
  perfectEligible,
  perfectStatusLabel,
  masteryStatuses,
  isFavorited = false,
  onToggleFavorite,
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

        {typeof perfectEligible === 'boolean' && perfectStatusLabel && (
          <div
            data-testid="pause-perfect-status"
            className={`rounded-xl border px-3 py-2 flex items-center gap-2 text-xs ${
              perfectEligible
                ? 'bg-amber-400/10 border-amber-300/30 text-amber-100'
                : 'bg-white/[0.04] border-white/10 text-slate-300/85'
            }`}
          >
            <ShieldCheck
              className={`w-3.5 h-3.5 shrink-0 ${
                perfectEligible ? 'text-amber-300' : 'text-slate-400'
              }`}
              aria-hidden="true"
            />
            <span className="leading-snug">{perfectStatusLabel}</span>
          </div>
        )}

        {masteryStatuses && masteryStatuses.length > 0 && (
          <div
            data-testid="pause-mastery-status"
            className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 space-y-1.5"
          >
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-200">
              <Award className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
              <span>Level Mastery</span>
            </div>
            <div className="space-y-1">
              {masteryStatuses.map((st) => {
                const meta = MASTERY_TIER_META[st.tier];
                return (
                  <div
                    key={st.tier}
                    className="flex items-center justify-between gap-2 text-[11px]"
                  >
                    <span className={`inline-flex items-center gap-1.5 min-w-0 ${st.alreadyAchieved ? meta.textClass : st.stillEligible ? 'text-slate-200' : 'text-slate-400'}`}>
                      {st.alreadyAchieved ? (
                        <Check className={`w-3 h-3 shrink-0 ${meta.iconClass}`} aria-hidden="true" />
                      ) : st.stillEligible ? (
                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${meta.dotClass}`} aria-hidden="true" />
                      ) : (
                        <X className="w-3 h-3 shrink-0 text-rose-300/80" aria-hidden="true" />
                      )}
                      <span className="truncate">
                        {meta.label}: {st.shortLabel}
                      </span>
                    </span>
                    <span className="font-mono-num text-[10.5px] text-slate-400 shrink-0">
                      {st.statusText}
                    </span>
                  </div>
                );
              })}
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

        {onToggleFavorite && (
          <GameButton
            variant="secondary"
            fullWidth
            onClick={onToggleFavorite}
            aria-pressed={isFavorited}
            data-testid="pause-favorite-btn"
          >
            <Heart
              className={`w-4 h-4 ${isFavorited ? 'fill-rose-400 text-rose-300' : ''}`}
            />
            <span>{isFavorited ? 'Saved in Favorites' : 'Add to Favorites'}</span>
          </GameButton>
        )}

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
