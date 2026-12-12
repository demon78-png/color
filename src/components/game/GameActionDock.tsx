import React from 'react';
import { Lightbulb, PlusCircle, RotateCcw, Undo2 } from 'lucide-react';
import type { GameMode } from '../../types/game';

export type GameActionType = 'undo' | 'restart' | 'hint' | 'extra_container';

interface GameActionDockProps {
  mode: GameMode;
  onActionSelect: (action: GameActionType) => void;
  disabledActions?: Partial<Record<GameActionType, boolean>>;
  hiddenActions?: GameActionType[];
  undoCount?: number;
}

export const GameActionDock: React.FC<GameActionDockProps> = ({
  mode,
  onActionSelect,
  disabledActions,
  hiddenActions,
  undoCount,
}) => {
  const extraLabel = mode === 'water' ? 'Extra Bottle' : 'Extra Tube';

  const allActions: Array<{
    id: GameActionType;
    label: string;
    icon: React.ReactNode;
  }> = [
    { id: 'undo', label: 'Undo', icon: <Undo2 className="w-5 h-5" /> },
    { id: 'restart', label: 'Restart', icon: <RotateCcw className="w-5 h-5" /> },
    { id: 'hint', label: 'Hint', icon: <Lightbulb className="w-5 h-5" /> },
    { id: 'extra_container', label: extraLabel, icon: <PlusCircle className="w-5 h-5" /> },
  ];

  const actions = hiddenActions?.length
    ? allActions.filter((action) => !hiddenActions.includes(action.id))
    : allActions;

  const gridColsClass =
    actions.length === 3 ? 'grid-cols-3' : actions.length === 2 ? 'grid-cols-2' : 'grid-cols-4';

  return (
    <div className="w-full max-w-xl mx-auto px-3 sm:px-4 pb-5 pt-2">
      <div className={`glass-panel rounded-3xl p-1.5 sm:p-2 grid ${gridColsClass} gap-1.5 sm:gap-2`}>
        {actions.map((action) => {
          const isDisabled = Boolean(disabledActions?.[action.id]);
          const badge =
            action.id === 'undo' && typeof undoCount === 'number' && undoCount > 0
              ? undoCount
              : null;

          return (
            <button
              key={action.id}
              type="button"
              disabled={isDisabled}
              onClick={() => onActionSelect(action.id)}
              aria-label={action.label}
              className={`relative flex flex-col items-center justify-center gap-1 sm:gap-1.5 min-h-[56px] px-1 sm:px-2 py-2 rounded-2xl border transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 touch-manipulation ${
                isDisabled
                  ? 'bg-white/[0.03] border-white/[0.06] text-slate-500 cursor-not-allowed opacity-55'
                  : 'bg-white/5 hover:bg-white/12 text-slate-100 border-white/10 active:scale-[0.97] cursor-pointer'
              }`}
            >
              {badge !== null && (
                <span
                  className="absolute top-1.5 right-2 min-w-[18px] h-[18px] px-1 rounded-full bg-indigo-500/80 text-[10px] font-mono-num font-bold text-white flex items-center justify-center"
                  aria-hidden="true"
                >
                  {badge}
                </span>
              )}
              <span className={isDisabled ? 'text-slate-500' : 'text-indigo-300'}>
                {action.icon}
              </span>
              <span className="text-[11px] sm:text-xs font-medium tracking-tight whitespace-nowrap">
                {action.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
