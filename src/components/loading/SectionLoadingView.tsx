import React from 'react';
import { SCREEN_LOADING_META } from '../../loading/loadingCoordinator';
import type { AppScreen } from '../../types/game';
import { LoadingArtwork } from './LoadingArtwork';

interface SectionLoadingViewProps {
  screen: AppScreen;
  reducedMotion?: boolean;
}

/**
 * Compact branded transition loader shown only while a lazy-loaded section
 * chunk is genuinely downloading. Never adds artificial delays or fake progress.
 */
export const SectionLoadingView: React.FC<SectionLoadingViewProps> = ({
  screen,
  reducedMotion = false,
}) => {
  const meta = SCREEN_LOADING_META[screen];
  const shouldAnimate = !reducedMotion;

  const barGradient =
    meta.accent === 'cyan'
      ? 'from-sky-400 via-cyan-300 to-indigo-400'
      : meta.accent === 'violet'
        ? 'from-purple-400 via-fuchsia-400 to-indigo-400'
        : meta.accent === 'amber'
          ? 'from-amber-400 via-yellow-300 to-indigo-400'
          : meta.accent === 'emerald'
            ? 'from-emerald-400 via-teal-300 to-sky-400'
            : 'from-sky-400 via-indigo-400 to-purple-400';

  return (
    <div
      className="flex-1 min-h-[60vh] w-full flex items-center justify-center px-5 py-8"
      role="status"
      aria-live="polite"
      data-testid="section-loading-view"
      data-loading-screen={screen}
    >
      <div
        className={`glass-panel rounded-3xl w-full max-w-sm px-6 py-6 flex flex-col items-center text-center gap-4 ${
          shouldAnimate ? 'animate-screen-enter' : ''
        }`}
      >
        <LoadingArtwork
          accent={meta.accent}
          size="compact"
          animate={shouldAnimate}
        />
        <div className="space-y-1">
          <div className="font-display text-lg font-bold text-white leading-tight">
            {meta.title}
          </div>
          <p className="text-xs sm:text-sm text-slate-300">{meta.message}</p>
        </div>
        <div
          className="relative h-1.5 w-full overflow-hidden rounded-full bg-white/10"
          aria-hidden="true"
        >
          <div
            className={`h-full rounded-full bg-gradient-to-r ${barGradient} ${
              shouldAnimate ? 'w-2/5 animate-loading-bar' : 'w-full opacity-75'
            }`}
          />
        </div>
        <span className="sr-only">{meta.announcement}</span>
      </div>
    </div>
  );
};
