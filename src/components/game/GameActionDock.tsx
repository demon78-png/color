import React from 'react';
import { Lightbulb, PlusCircle, RotateCcw, Undo2 } from 'lucide-react';
import type { GameMode } from '../../types/game';

export type GameActionType = 'undo' | 'restart' | 'hint' | 'extra_container';

interface GameActionDockProps {
  mode: GameMode;
  onActionSelect: (action: GameActionType) => void;
}

export const GameActionDock: React.FC<GameActionDockProps> = ({
  mode,
  onActionSelect,
}) => {
  const extraLabel = mode === 'water' ? 'Extra Bottle' : 'Extra Tube';

  const actions: Array<{
    id: GameActionType;
    label: string;
    icon: React.ReactNode;
  }> = [
    { id: 'undo', label: 'Undo', icon: <Undo2 className="w-5 h-5" /> },
    { id: 'restart', label: 'Restart', icon: <RotateCcw className="w-5 h-5" /> },
    { id: 'hint', label: 'Hint', icon: <Lightbulb className="w-5 h-5" /> },
    { id: 'extra_container', label: extraLabel, icon: <PlusCircle className="w-5 h-5" /> },
  ];

  return (
    <div className="w-full max-w-xl mx-auto px-3 sm:px-4 pb-5 pt-2">
      <div className="glass-panel rounded-3xl p-1.5 sm:p-2 grid grid-cols-4 gap-1.5 sm:gap-2">
        {actions.map((action) => (
          <button
            key={action.id}
            type="button"
            onClick={() => onActionSelect(action.id)}
            aria-label={action.label}
            className="flex flex-col items-center justify-center gap-1 sm:gap-1.5 min-h-[56px] px-1 sm:px-2 py-2 rounded-2xl bg-white/5 hover:bg-white/12 text-slate-100 border border-white/10 transition-all duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 cursor-pointer"
          >
            <span className="text-indigo-300">{action.icon}</span>
            <span className="text-[11px] sm:text-xs font-medium tracking-tight whitespace-nowrap">
              {action.label}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
};
