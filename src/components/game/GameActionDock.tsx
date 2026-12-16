import React from 'react';
import { Coins, Lightbulb, PlusCircle, RotateCcw, Undo2 } from 'lucide-react';
import { soundService } from '../../audio/soundService';
import { BOOSTER_PRICES } from '../../economy/economyConfig';
import type { BoosterId, BoosterInventory } from '../../types/economy';
import type { GameMode } from '../../types/game';

export type GameActionType = 'undo' | 'restart' | 'hint' | 'extra_container';

interface GameActionDockProps {
  mode: GameMode;
  onActionSelect: (action: GameActionType) => void;
  disabledActions?: Partial<Record<GameActionType, boolean>>;
  hiddenActions?: GameActionType[];
  boosterCounts?: BoosterInventory;
}

export const GameActionDock: React.FC<GameActionDockProps> = React.memo(({
  mode,
  onActionSelect,
  disabledActions,
  hiddenActions,
  boosterCounts,
}) => {
  const extraBoosterId: BoosterId = mode === 'water' ? 'extra_bottle' : 'extra_tube';
  const extraLabel = mode === 'water' ? 'Extra Bottle' : 'Extra Tube';
  const accentIconClass = mode === 'water' ? 'text-sky-300' : 'text-purple-300';
  const badgeBgClass = mode === 'water' ? 'bg-sky-500/90' : 'bg-purple-500/90';

  const allActions: Array<{
    id: GameActionType;
    boosterId?: BoosterId;
    label: string;
    icon: React.ReactNode;
  }> = [
    { id: 'undo', boosterId: 'undo', label: 'Undo', icon: <Undo2 className="w-5 h-5" /> },
    { id: 'restart', label: 'Restart', icon: <RotateCcw className="w-5 h-5" /> },
    { id: 'hint', boosterId: 'hint', label: 'Hint', icon: <Lightbulb className="w-5 h-5" /> },
    {
      id: 'extra_container',
      boosterId: extraBoosterId,
      label: extraLabel,
      icon: <PlusCircle className="w-5 h-5" />,
    },
  ];

  const actions = hiddenActions?.length
    ? allActions.filter((action) => !hiddenActions.includes(action.id))
    : allActions;

  const gridColsClass =
    actions.length === 3 ? 'grid-cols-3' : actions.length === 2 ? 'grid-cols-2' : 'grid-cols-4';

  return (
    <div className="w-full max-w-xl mx-auto px-3 sm:px-4 pb-3 sm:pb-4 pt-1">
      <div className={`glass-panel rounded-3xl p-1.5 sm:p-2 grid ${gridColsClass} gap-1.5 sm:gap-2`}>
        {actions.map((action) => {
          const isDisabled = Boolean(disabledActions?.[action.id]);
          const ownedCount =
            action.boosterId && boosterCounts ? boosterCounts[action.boosterId] : null;
          const coinPrice = action.boosterId ? BOOSTER_PRICES[action.boosterId] : null;

          const ariaLabel =
            ownedCount !== null && coinPrice !== null
              ? ownedCount > 0
                ? `${action.label} (${ownedCount} owned)`
                : `${action.label} (Buy for ${coinPrice} coins)`
              : `${action.label} (Free)`;

          return (
            <button
              key={action.id}
              type="button"
              disabled={isDisabled}
              onClick={() => {
                soundService.play('tap');
                onActionSelect(action.id);
              }}
              aria-label={ariaLabel}
              data-testid={`action-${action.id}`}
              className={`relative flex flex-col items-center justify-end gap-1 sm:gap-1.5 min-h-[68px] sm:min-h-[66px] px-1 sm:px-2 pt-6 pb-2 rounded-2xl border transition-[transform,background-color,border-color,opacity] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 touch-manipulation ${
                isDisabled
                  ? 'bg-white/[0.03] border-white/[0.06] text-slate-500 cursor-not-allowed opacity-55'
                  : 'bg-white/6 hover:bg-white/13 text-slate-100 border-white/12 active:scale-[0.97] cursor-pointer shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
              }`}
            >
              {ownedCount !== null && ownedCount > 0 && (
                <span
                  className={`absolute top-1.5 right-1.5 min-w-[18px] h-[17px] px-1 rounded-full ${badgeBgClass} text-[10px] font-mono-num font-bold text-white flex items-center justify-center shadow-sm`}
                  data-testid={`badge-${action.id}`}
                  aria-hidden="true"
                >
                  {ownedCount}
                </span>
              )}
              {ownedCount === 0 && coinPrice !== null && (
                <span
                  className="absolute top-1.5 right-1.5 px-1.5 h-[17px] rounded-full bg-amber-400/20 border border-amber-300/35 text-[9.5px] font-mono-num font-bold text-amber-200 inline-flex items-center gap-0.5"
                  data-testid={`badge-${action.id}`}
                  aria-hidden="true"
                >
                  <Coins className="w-2.5 h-2.5 text-amber-300" />
                  {coinPrice}
                </span>
              )}
              <span className={isDisabled ? 'text-slate-500' : accentIconClass}>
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
});
GameActionDock.displayName = 'GameActionDock';
