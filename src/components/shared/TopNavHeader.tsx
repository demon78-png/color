import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { soundService } from '../../audio/soundService';
import { CoinDisplay } from './CoinDisplay';

interface TopNavHeaderProps {
  title: string;
  subtitle?: string;
  coins: number;
  onBack: () => void;
  rightSlot?: React.ReactNode;
}

export const TopNavHeader: React.FC<TopNavHeaderProps> = ({
  title,
  subtitle,
  coins,
  onBack,
  rightSlot,
}) => {
  return (
    <header className="w-full max-w-6xl mx-auto px-4 sm:px-6 pt-4 pb-3 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={() => {
            soundService.play('tap');
            onBack();
          }}
          aria-label="Go back"
          className="inline-flex items-center justify-center w-11 h-11 rounded-2xl glass-panel-subtle hover:bg-white/15 text-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 cursor-pointer shrink-0 touch-manipulation"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="min-w-0">
          <h1 className="font-display text-xl sm:text-2xl font-bold text-white truncate">
            {title}
          </h1>
          {subtitle && (
            <p className="text-xs sm:text-sm text-slate-300/75 truncate">{subtitle}</p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        {rightSlot}
        <CoinDisplay coins={coins} />
      </div>
    </header>
  );
};
