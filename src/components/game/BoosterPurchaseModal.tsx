import React from 'react';
import { AlertCircle, Coins, Lightbulb, PlusCircle, ShoppingBag, Undo2 } from 'lucide-react';
import { BOOSTER_DEFINITIONS } from '../../economy/economyConfig';
import type { BoosterId } from '../../types/economy';
import { GameButton } from '../shared/GameButton';
import { ModalDialog } from '../shared/ModalDialog';

interface BoosterPurchaseModalProps {
  open: boolean;
  boosterId: BoosterId | null;
  coinBalance: number;
  modeVariant?: 'cyan' | 'violet' | 'primary';
  actionVerb?: 'buy_and_use' | 'buy_only';
  isSubmitting?: boolean;
  onConfirm: (boosterId: BoosterId) => void;
  onClose: () => void;
}

function getBoosterIcon(id: BoosterId) {
  switch (id) {
    case 'undo':
      return <Undo2 className="w-6 h-6 text-sky-300" />;
    case 'hint':
      return <Lightbulb className="w-6 h-6 text-amber-300" />;
    case 'extra_bottle':
      return <PlusCircle className="w-6 h-6 text-cyan-300" />;
    case 'extra_tube':
      return <PlusCircle className="w-6 h-6 text-purple-300" />;
  }
}

export const BoosterPurchaseModal: React.FC<BoosterPurchaseModalProps> = ({
  open,
  boosterId,
  coinBalance,
  modeVariant = 'primary',
  actionVerb = 'buy_and_use',
  isSubmitting = false,
  onConfirm,
  onClose,
}) => {
  if (!boosterId) return null;

  const def = BOOSTER_DEFINITIONS[boosterId];
  const price = def.priceCoins;
  const canAfford = coinBalance >= price;
  const shortfall = Math.max(0, price - coinBalance);
  const balanceAfter = Math.max(0, coinBalance - price);

  return (
    <ModalDialog
      open={open}
      title={actionVerb === 'buy_and_use' ? `Get ${def.name}` : `Buy ${def.name}`}
      subtitle={`${price} Coins`}
      onClose={onClose}
    >
      <div className="space-y-4" data-testid="booster-purchase-modal">
        <div className="flex items-start gap-3.5 glass-panel-subtle rounded-2xl p-3.5">
          <div className="w-11 h-11 rounded-2xl bg-white/8 border border-white/10 flex items-center justify-center shrink-0">
            {getBoosterIcon(boosterId)}
          </div>
          <div className="space-y-1">
            <h3 className="font-display font-bold text-base text-white">{def.name}</h3>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              {def.description}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 text-center">
          <div className="glass-panel-subtle rounded-2xl p-3">
            <div className="text-[11px] text-slate-300/75">Current Balance</div>
            <div className="font-mono-num text-base font-bold text-amber-200 mt-0.5">
              {coinBalance} Coins
            </div>
          </div>
          <div className="glass-panel-subtle rounded-2xl p-3">
            <div className="text-[11px] text-slate-300/75">
              {canAfford ? 'Balance After' : 'Booster Price'}
            </div>
            <div className="font-mono-num text-base font-bold text-white mt-0.5">
              {canAfford ? `${balanceAfter} Coins` : `${price} Coins`}
            </div>
          </div>
        </div>

        {!canAfford && (
          <div
            className="rounded-2xl bg-rose-500/12 border border-rose-400/30 px-3.5 py-3 flex items-start gap-2.5 text-xs text-rose-100 leading-relaxed"
            data-testid="booster-insufficient-notice"
          >
            <AlertCircle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
            <span>
              You need <strong className="font-semibold">{shortfall} more coin{shortfall === 1 ? '' : 's'}</strong>.
              Earn free coins by completing levels, claiming Daily Rewards, or opening Star Chests.
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
          <GameButton variant="secondary" fullWidth onClick={onClose} className="px-3 text-sm">
            Cancel
          </GameButton>
          <GameButton
            variant={modeVariant}
            fullWidth
            disabled={!canAfford || isSubmitting}
            onClick={() => onConfirm(boosterId)}
            data-testid="confirm-booster-purchase"
            className="px-3 text-sm"
          >
            {actionVerb === 'buy_and_use' ? (
              <Coins className="w-4 h-4 shrink-0" />
            ) : (
              <ShoppingBag className="w-4 h-4 shrink-0" />
            )}
            <span>
              {isSubmitting
                ? 'Processing…'
                : canAfford
                  ? actionVerb === 'buy_and_use'
                    ? `Buy & Use · ${price}`
                    : `Confirm · ${price}`
                  : 'Insufficient Coins'}
            </span>
          </GameButton>
        </div>
      </div>
    </ModalDialog>
  );
};
