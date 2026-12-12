import React from 'react';
import { formatNumber } from '../../utils/format';

interface CoinDisplayProps {
  coins: number;
  className?: string;
}

export const CoinDisplay: React.FC<CoinDisplayProps> = ({ coins, className = '' }) => {
  return (
    <div
      className={`inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-full glass-panel-subtle ${className}`}
      aria-label={`Coin balance: ${formatNumber(coins)} coins`}
    >
      <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
        <defs>
          <radialGradient id="coin-grad" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#fef08a" />
            <stop offset="55%" stopColor="#f59e0b" />
            <stop offset="100%" stopColor="#b45309" />
          </radialGradient>
        </defs>
        <circle cx="12" cy="12" r="10" fill="url(#coin-grad)" stroke="#fde68a" strokeWidth="1.2" />
        <circle cx="12" cy="12" r="6.5" fill="none" stroke="rgba(120,53,15,0.35)" strokeWidth="1.2" />
        <path
          d="M12 7.5v9M9.5 10.2c0-1 1.1-1.7 2.5-1.7s2.5.7 2.5 1.7c0 1.9-5 1.3-5 3.4 0 1 1.1 1.7 2.5 1.7s2.5-.7 2.5-1.7"
          fill="none"
          stroke="#78350f"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
      <span className="font-mono-num text-sm font-semibold text-amber-200 whitespace-nowrap">
        {formatNumber(coins)}
      </span>
    </div>
  );
};
