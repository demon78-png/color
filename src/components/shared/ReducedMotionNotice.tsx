import React from 'react';
import { Sparkles } from 'lucide-react';
import { useMotionPreference } from '../../hooks/useEffectiveReducedMotion';

interface ReducedMotionNoticeProps {
  settingReducedMotion: boolean;
}

/**
 * Appears only when the device/browser (for example, Windows "Animation effects" off)
 * is suppressing gameplay animations while the player's in-app setting is OFF, letting
 * them see why animations are missing and re-enable them in one click.
 */
export const ReducedMotionNotice: React.FC<ReducedMotionNoticeProps> = ({
  settingReducedMotion,
}) => {
  const { reducedMotion, systemReducedMotion, setAllowMotionOverride } =
    useMotionPreference(settingReducedMotion);

  if (!reducedMotion || !systemReducedMotion || settingReducedMotion) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="system-reduced-motion-notice"
      className="mt-2.5 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-xs text-amber-200/90"
    >
      <span className="inline-flex items-center gap-1.5">
        <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
        Animations are paused by your device&apos;s Reduced Motion setting.
      </span>
      <button
        type="button"
        data-testid="allow-motion-override-btn"
        onClick={() => setAllowMotionOverride(true)}
        className="underline underline-offset-4 font-semibold text-amber-200 hover:text-white cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 rounded px-1"
      >
        Play animations anyway
      </button>
    </div>
  );
};
