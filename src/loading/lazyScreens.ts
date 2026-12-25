import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import type { AppScreen } from '../types/game';
import { createSectionLoaderRegistry } from './loadingCoordinator';

type ScreenModule = { default: ComponentType<any> };
type LazyScreenLoader = () => Promise<ScreenModule>;

const SCREEN_IMPORTERS: Partial<Record<AppScreen, LazyScreenLoader>> = {
  mode_select: () =>
    import('../screens/ModeSelectScreen').then((m) => ({ default: m.ModeSelectScreen })),
  water_sort: () =>
    import('../screens/WaterSortScreen').then((m) => ({ default: m.WaterSortScreen })),
  ball_sort: () =>
    import('../screens/BallSortScreen').then((m) => ({ default: m.BallSortScreen })),
  level_select: () =>
    import('../screens/LevelSelectScreen').then((m) => ({ default: m.LevelSelectScreen })),
  daily_challenge: () =>
    import('../screens/DailyChallengeScreen').then((m) => ({ default: m.DailyChallengeScreen })),
  weekly_challenge: () =>
    import('../screens/WeeklyChallengeScreen').then((m) => ({ default: m.WeeklyChallengeScreen })),
  endless_mode: () =>
    import('../screens/EndlessModeScreen').then((m) => ({ default: m.EndlessModeScreen })),
  level_mastery: () =>
    import('../screens/LevelMasteryScreen').then((m) => ({ default: m.LevelMasteryScreen })),
  rewards: () =>
    import('../screens/RewardsScreen').then((m) => ({ default: m.RewardsScreen })),
  achievements: () =>
    import('../screens/AchievementsScreen').then((m) => ({ default: m.AchievementsScreen })),
  profile: () =>
    import('../screens/ProfileScreen').then((m) => ({ default: m.ProfileScreen })),
  settings: () =>
    import('../screens/SettingsScreen').then((m) => ({ default: m.SettingsScreen })),
};

const screenRegistry = createSectionLoaderRegistry<ScreenModule>();
const lazyComponentCache = new Map<AppScreen, LazyExoticComponent<ComponentType<any>>>();

function buildLazyScreen(screen: AppScreen): LazyExoticComponent<ComponentType<any>> {
  const importer = SCREEN_IMPORTERS[screen];
  if (!importer) {
    throw new Error(`No lazy loader registered for screen "${screen}".`);
  }
  return lazy(async () => {
    const result = await screenRegistry.load(screen, importer);
    if (result.status === 'ready' && result.value) {
      return result.value;
    }
    if (result.status === 'error') {
      throw new Error(result.error ?? 'Failed to load screen.');
    }
    // Cancelled (stale) load: re-run cleanly for the active mount.
    const retry = await screenRegistry.load(screen, importer);
    if (retry.status === 'ready' && retry.value) {
      return retry.value;
    }
    throw new Error(retry.error ?? 'Failed to load screen.');
  });
}

export function getLazyScreenComponent(
  screen: AppScreen,
): LazyExoticComponent<ComponentType<any>> {
  let comp = lazyComponentCache.get(screen);
  if (!comp) {
    comp = buildLazyScreen(screen);
    lazyComponentCache.set(screen, comp);
  }
  return comp;
}

export function isScreenModuleReady(screen: AppScreen): boolean {
  if (screen === 'main_menu') return true;
  return screenRegistry.isReady(screen);
}

/**
 * Resets a failed screen loader so the next render attempts a fresh chunk fetch
 * without affecting any already-loaded screens or saved player state.
 */
export function resetLazyScreenComponent(screen: AppScreen): void {
  if (screen === 'main_menu') return;
  screenRegistry.reset(screen);
  lazyComponentCache.delete(screen);
}
