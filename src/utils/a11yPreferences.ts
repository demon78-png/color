/**
 * Pure accessibility helper functions shared across UI components and hooks.
 * Kept DOM-free so they can be unit tested directly with node:test.
 */

/**
 * Resolves whether animations should be reduced based on either the player's
 * in-app preference or the operating system's prefers-reduced-motion media query.
 */
export function resolveEffectiveReducedMotion(
  settingReducedMotion: boolean,
  systemPrefersReducedMotion: boolean,
): boolean {
  return Boolean(settingReducedMotion || systemPrefersReducedMotion);
}

/**
 * Resolves effective reduced motion while honoring an explicit player opt-in override
 * when the operating system (e.g., Windows "Animation effects" off) sets prefers-reduced-motion.
 * The in-app Reduced Motion toggle always takes highest priority.
 */
export function resolveEffectiveReducedMotionWithOverride(
  settingReducedMotion: boolean,
  systemPrefersReducedMotion: boolean,
  allowMotionOverride: boolean,
): boolean {
  if (settingReducedMotion) return true;
  if (systemPrefersReducedMotion && allowMotionOverride) return false;
  return Boolean(systemPrefersReducedMotion);
}

/**
 * Safely normalizes progressbar values and returns an optional human-readable
 * aria-valuetext description (e.g. "4 of 7 (57%)").
 */
export function computeProgressBarMetrics(
  value: number,
  max: number,
  customValueText?: string,
): {
  safeValue: number;
  safeMax: number;
  percent: number;
  valueText: string | undefined;
} {
  const safeMax = Number.isFinite(max) && max > 0 ? max : 100;
  const safeValue = Number.isFinite(value)
    ? Math.max(0, Math.min(safeMax, value))
    : 0;
  const percent = Math.round((safeValue / safeMax) * 100);
  const valueText =
    typeof customValueText === 'string' && customValueText.trim().length > 0
      ? customValueText.trim()
      : undefined;

  return { safeValue, safeMax, percent, valueText };
}

/**
 * Formats an accessible button label for a Water Sort or Ball Sort action dock
 * item, ensuring cost/ownership and unavailable reasons are announced cleanly
 * without redundant punctuation.
 */
export function buildActionDockAriaLabel(params: {
  label: string;
  ownedCount: number | null;
  coinPrice: number | null;
  disabledReason?: string;
  extraAllowanceLabel?: string;
  isExtraContainer?: boolean;
}): string {
  const {
    label,
    ownedCount,
    coinPrice,
    disabledReason,
    extraAllowanceLabel,
    isExtraContainer = false,
  } = params;

  const base =
    ownedCount !== null && coinPrice !== null
      ? ownedCount > 0
        ? `${label} (${ownedCount} owned)`
        : `${label} (Buy for ${coinPrice} coins)`
      : `${label} (Free)`;

  if (disabledReason && disabledReason.trim().length > 0) {
    return `${base} — unavailable: ${disabledReason.trim()}`;
  }
  if (isExtraContainer && extraAllowanceLabel && extraAllowanceLabel.trim().length > 0) {
    return `${base}, ${extraAllowanceLabel.trim()}`;
  }
  return base;
}
