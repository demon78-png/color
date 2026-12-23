import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import type { LoadingAccent } from '../../loading/loadingCoordinator';
import { AppLogo } from '../shared/AppLogo';
import { GameButton } from '../shared/GameButton';
import { LoadingArtwork } from './LoadingArtwork';

interface StartupLoadingScreenProps {
  message?: string;
  tagline?: string;
  accent?: LoadingAccent;
  reducedMotion?: boolean;
  errorMessage?: string | null;
  onRetry?: () => void;
}

/**
 * Full-screen branded startup loading experience matching the dark navy,
 * indigo, and purple visual identity. Uses an honest indeterminate progress
 * bar when exact percentage progress is unavailable.
 */
export const StartupLoadingScreen: React.FC<StartupLoadingScreenProps> = ({
  message = 'Preparing your puzzle experience…',
  tagline = 'Water Sort & Ball Sort · 1,000 Seeded Levels',
  accent = 'indigo',
  reducedMotion = false,
  errorMessage = null,
  onRetry,
}) => {
  const isError = Boolean(errorMessage && errorMessage.trim().length > 0);
  const shouldAnimate = !reducedMotion && !isError;

  const barGradient =
    accent === 'cyan'
      ? 'from-sky-400 via-cyan-300 to-indigo-400'
      : accent === 'violet'
        ? 'from-purple-400 via-fuchsia-400 to-indigo-400'
        : accent === 'amber'
          ? 'from-amber-400 via-yellow-300 to-purple-400'
          : 'from-sky-400 via-indigo-400 to-purple-400';

  return (
    <div
      className="app-backdrop min-h-[100dvh] w-full flex flex-col items-center justify-center px-5 py-8 safe-area-shell text-slate-100"
      data-testid="startup-loading-screen"
    >
      <div
        className={`glass-panel rounded-3xl w-full max-w-md px-6 py-7 sm:px-8 sm:py-9 flex flex-col items-center text-center gap-5 sm:gap-6 ${
          shouldAnimate ? 'animate-screen-enter' : ''
        }`}
      >
        <div className="flex flex-col items-center gap-2">
          <AppLogo size="md" />
          <p className="text-xs sm:text-sm text-slate-300/85 max-w-xs leading-relaxed">
            {tagline}
          </p>
        </div>

        <LoadingArtwork accent={accent} size="hero" animate={shouldAnimate} />

        {isError ? (
          <div className="w-full space-y-4" role="alert">
            <div className="inline-flex items-center justify-center gap-2 text-sm font-semibold text-rose-200">
              <AlertTriangle className="w-4 h-4 text-rose-300 shrink-0" aria-hidden="true" />
              <span>Could not finish loading</span>
            </div>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed break-words">
              {errorMessage}
            </p>
            <p className="text-xs text-slate-400">
              Your local save and active run remain safely stored on this device.
            </p>
            {onRetry && (
              <GameButton
                variant="primary"
                fullWidth
                onClick={onRetry}
                data-testid="startup-retry-btn"
              >
                <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Try Again</span>
              </GameButton>
            )}
          </div>
        ) : (
          <div className="w-full space-y-3" role="status" aria-live="polite">
            <p className="text-sm font-medium text-slate-100" data-testid="startup-loading-message">
              {message}
            </p>
            <div
              className="relative h-2 w-full overflow-hidden rounded-full bg-white/10"
              aria-hidden="true"
            >
              <div
                className={`h-full rounded-full bg-gradient-to-r ${barGradient} ${
                  shouldAnimate
                    ? 'w-2/5 animate-loading-bar'
                    : 'w-full opacity-75'
                }`}
              />
            </div>
            <p className="sr-only">{message}</p>
          </div>
        )}
      </div>
    </div>
  );
};
