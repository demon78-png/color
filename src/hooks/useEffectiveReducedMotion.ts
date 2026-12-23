import { useCallback, useEffect, useState } from 'react';
import { resolveEffectiveReducedMotionWithOverride } from '../utils/a11yPreferences';

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const ALLOW_MOTION_OVERRIDE_KEY = 'csg:allow-motion-override';
const ALLOW_MOTION_OVERRIDE_EVENT = 'csg:motion-override-change';

function readSystemPrefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  try {
    return window.matchMedia(REDUCED_MOTION_QUERY).matches;
  } catch {
    return false;
  }
}

export function readAllowMotionOverride(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(ALLOW_MOTION_OVERRIDE_KEY) === '1';
  } catch {
    return false;
  }
}

function syncAllowMotionClass(settingReducedMotion: boolean, allowOverride: boolean): void {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle(
    'allow-motion',
    allowOverride && !settingReducedMotion,
  );
}

/**
 * Persists an explicit user override so gameplay animations can run even when the OS
 * (for example, Windows "Animation effects" disabled) reports prefers-reduced-motion.
 * Stored separately from the player save to preserve 100% save schema compatibility.
 */
export function setAllowMotionOverride(allow: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (allow) {
      window.localStorage.setItem(ALLOW_MOTION_OVERRIDE_KEY, '1');
    } else {
      window.localStorage.removeItem(ALLOW_MOTION_OVERRIDE_KEY);
    }
  } catch {
    // Ignore storage quota or private-mode errors and still update live listeners
  }
  window.dispatchEvent(
    new CustomEvent<boolean>(ALLOW_MOTION_OVERRIDE_EVENT, { detail: allow }),
  );
}

export interface MotionPreferenceState {
  reducedMotion: boolean;
  systemReducedMotion: boolean;
  allowMotionOverride: boolean;
  setAllowMotionOverride: (allow: boolean) => void;
}

/**
 * Tracks both the OS prefers-reduced-motion preference and the optional explicit
 * "Play animations anyway" override without altering existing save schemas.
 */
export function useMotionPreference(
  settingReducedMotion: boolean,
): MotionPreferenceState {
  const [systemReduced, setSystemReduced] = useState<boolean>(() =>
    readSystemPrefersReducedMotion(),
  );
  const [allowOverride, setAllowOverrideState] = useState<boolean>(() =>
    readAllowMotionOverride(),
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }

    let mql: MediaQueryList;
    try {
      mql = window.matchMedia(REDUCED_MOTION_QUERY);
    } catch {
      return;
    }

    setSystemReduced(mql.matches);
    const onChange = (event: MediaQueryListEvent) => {
      setSystemReduced(event.matches);
    };

    if (typeof mql.addEventListener === 'function') {
      mql.addEventListener('change', onChange);
      return () => mql.removeEventListener('change', onChange);
    }
    if (typeof mql.addListener === 'function') {
      mql.addListener(onChange);
      return () => mql.removeListener(onChange);
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onOverrideEvent = (event: Event) => {
      const custom = event as CustomEvent<boolean>;
      if (typeof custom.detail === 'boolean') {
        setAllowOverrideState(custom.detail);
      } else {
        setAllowOverrideState(readAllowMotionOverride());
      }
    };
    const onStorageEvent = (event: StorageEvent) => {
      if (event.key === ALLOW_MOTION_OVERRIDE_KEY) {
        setAllowOverrideState(event.newValue === '1');
      }
    };
    window.addEventListener(ALLOW_MOTION_OVERRIDE_EVENT, onOverrideEvent);
    window.addEventListener('storage', onStorageEvent);
    return () => {
      window.removeEventListener(ALLOW_MOTION_OVERRIDE_EVENT, onOverrideEvent);
      window.removeEventListener('storage', onStorageEvent);
    };
  }, []);

  useEffect(() => {
    syncAllowMotionClass(settingReducedMotion, allowOverride);
  }, [settingReducedMotion, allowOverride]);

  const updateOverride = useCallback((allow: boolean) => {
    setAllowOverrideState(allow);
    setAllowMotionOverride(allow);
  }, []);

  return {
    reducedMotion: resolveEffectiveReducedMotionWithOverride(
      settingReducedMotion,
      systemReduced,
      allowOverride,
    ),
    systemReducedMotion: systemReduced,
    allowMotionOverride: allowOverride,
    setAllowMotionOverride: updateOverride,
  };
}

/**
 * Returns true when animations should be reduced based on the player's in-app setting,
 * the OS prefers-reduced-motion media query, and any explicit user override.
 */
export function useEffectiveReducedMotion(settingReducedMotion: boolean): boolean {
  return useMotionPreference(settingReducedMotion).reducedMotion;
}
