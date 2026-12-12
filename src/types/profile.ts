import type { GameMode } from './game';
import type { ModeProgressionState } from './level';

export interface PlayerSettings {
  soundEnabled: boolean;
  musicEnabled: boolean;
  hapticsEnabled: boolean;
  colorblindLabels: boolean;
  reducedMotion: boolean;
}

export interface PlayerStatistics {
  totalMovesMade: number;
  totalLevelsCompleted: number;
  waterLevelsCompleted: number;
  ballLevelsCompleted: number;
  totalStarsEarned: number;
  currentStreakDays: number;
  totalPlayTimeSeconds: number;
}

export interface AchievementProgress {
  achievementId: string;
  progress: number;
  target: number;
  unlocked: boolean;
  unlockedAtIso: string | null;
}

export interface PlayerProfile {
  playerId: string;
  displayName: string;
  createdAtIso: string;
  lastActiveIso: string;
  coinBalance: number;
  activeMode: GameMode;
  statistics: PlayerStatistics;
  settings: PlayerSettings;
  progression: {
    water: ModeProgressionState;
    ball: ModeProgressionState;
  };
  achievements: Record<string, AchievementProgress>;
}
