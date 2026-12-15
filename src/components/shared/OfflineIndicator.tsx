import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="offline-indicator"
      className="w-full bg-amber-950/85 border-b border-amber-400/25 px-3 py-1 flex items-center justify-center gap-1.5 text-[11px] sm:text-xs text-amber-100"
    >
      <WifiOff className="w-3.5 h-3.5 text-amber-300 shrink-0" />
      <span className="truncate">
        <span className="sm:hidden">Offline Mode · Playing &amp; saving locally</span>
        <span className="hidden sm:inline">
          Offline Mode · All 1,000 levels and local saves remain available.
        </span>
      </span>
    </div>
  );
};
