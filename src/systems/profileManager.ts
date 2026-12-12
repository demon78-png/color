import { createInitialAchievementsMap } from '../achievements/achievementDefinitions';
import { createInitialModeProgression } from '../progression/levelCatalog';
import type { GameMode } from '../types/game';
import type { PlayerProfile, PlayerSettings } from '../types/profile';
import { generateLocalPlayerId } from '../utils/id';

export const DEFAULT_PLAYER_SETTINGS: PlayerSettings = {
  soundEnabled: true,
  musicEnabled: true,
  hapticsEnabled: true,
  colorblindLabels: false,
  reducedMotion: false,
};

export function createDefaultPlayerProfile(nowIso: string = new Date().toISOString()): PlayerProfile {
  return {
    playerId: generateLocalPlayerId(),
    displayName: 'Puzzle Explorer',
    createdAtIso: nowIso,
    lastActiveIso: nowIso,
    coinBalance: 250,
    activeMode: 'water',
    statistics: {
      totalMovesMade: 0,
      totalLevelsCompleted: 0,
      waterLevelsCompleted: 0,
      ballLevelsCompleted: 0,
      totalStarsEarned: 0,
      currentStreakDays: 0,
      totalPlayTimeSeconds: 0,
    },
    settings: { ...DEFAULT_PLAYER_SETTINGS },
    progression: {
      water: createInitialModeProgression('water'),
      ball: createInitialModeProgression('ball'),
    },
    achievements: createInitialAchievementsMap(),
  };
}

export function updatePlayerSettings(
  profile: PlayerProfile,
  patch: Partial<PlayerSettings>,
  nowIso: string = new Date().toISOString(),
): PlayerProfile {
  return {
    ...profile,
    lastActiveIso: nowIso,
    settings: {
      ...profile.settings,
      ...patch,
    },
  };
}

export function updatePlayerDisplayName(
  profile: PlayerProfile,
  rawName: string,
  nowIso: string = new Date().toISOString(),
): PlayerProfile {
  const cleaned = rawName.trim().slice(0, 24);
  return {
    ...profile,
    lastActiveIso: nowIso,
    displayName: cleaned.length > 0 ? cleaned : profile.displayName,
  };
}

export function setActiveGameMode(
  profile: PlayerProfile,
  mode: GameMode,
  nowIso: string = new Date().toISOString(),
): PlayerProfile {
  return {
    ...profile,
    lastActiveIso: nowIso,
    activeMode: mode,
  };
}

export function selectModeLevel(
  profile: PlayerProfile,
  mode: GameMode,
  levelNumber: number,
  nowIso: string = new Date().toISOString(),
): PlayerProfile {
  const modeState = profile.progression[mode];
  const clamped = Math.max(1, Math.min(modeState.highestUnlockedLevel, Math.floor(levelNumber)));
  return {
    ...profile,
    lastActiveIso: nowIso,
    activeMode: mode,
    progression: {
      ...profile.progression,
      [mode]: {
        ...modeState,
        currentLevel: clamped,
      },
    },
  };
}
