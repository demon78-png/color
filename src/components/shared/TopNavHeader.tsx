import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { CoinDisplay } from './CoinDisplay';
import { IconButton } from './IconButton';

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
        <IconButton
          variant="surface"
          size="md"
          onClick={onBack}
          aria-label="Go back"
        >
          <ArrowLeft className="w-5 h-5" />
        </IconButton>
        <div className="min-w-0">
          <h1 className="font-display text-xl sm:text-2xl font-bold text-white truncate">
            {title}
          </h1>
          {subtitle && (
            <p className="text-xs sm:text-sm text-slate-300/80 truncate">{subtitle}</p>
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
