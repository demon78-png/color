import { useEffect, useState } from 'react';
import { resolveEffectiveReducedMotion } from '../utils/a11yPreferences';

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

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

/**
 * Returns true when either the player's in-app Reduced Motion setting OR the
 * OS prefers-reduced-motion media query requests reduced motion. Subscribes
 * safely to live OS preference changes and cleans up its listener on unmount.
 */
export function useEffectiveReducedMotion(settingReducedMotion: boolean): boolean {
  const [systemReduced, setSystemReduced] = useState<boolean>(() =>
    readSystemPrefersReducedMotion(),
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

  return resolveEffectiveReducedMotion(settingReducedMotion, systemReduced);
}
