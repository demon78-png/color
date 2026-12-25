import type {
  BoosterInventory,
  DailyChallengeState,
  DailyRewardsState,
  EconomyState,
  StarChestsState,
} from './economy';
import type { EndlessModeState } from './endless';
import type { GameMode } from './game';
import type { ModeProgressionState } from './level';
import type { LevelMasteryState } from './levelMastery';
import type { WeeklyChallengesState } from './weeklyChallenge';

export interface PlayerSettings {
  masterMuted: boolean;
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

export interface PlayerXpProgressionState {
  totalXp: number;
  awardedEventIds: string[];
}

export interface ProfileCustomizationState {
  avatarId: string;
  frameId: string;
  backgroundId: string;
  themeId: string;
  titleId: string | null;
  equippedBadgeIds: string[];
  /** Optional additive M17 Phase 5 gameplay cosmetic selections */
  waterBottleStyleId?: string;
  ballTubeStyleId?: string;
  ballSkinId?: string;
  gameplayBackgroundId?: string;
}

export interface OnboardingState {
  welcomeCompleted: boolean;
  welcomeSkipped: boolean;
  waterTutorialCompleted: boolean;
  ballTutorialCompleted: boolean;
}

export type PersonalRecordMetric = 'fastest_time' | 'fewest_moves' | 'both';

export interface PersonalRecordEntry {
  id: string;
  mode: GameMode;
  levelNumber: number;
  metric: PersonalRecordMetric;
  moves: number;
  timeSeconds: number | null;
  stars: 1 | 2 | 3;
  achievedAtIso: string;
  isFirstRecord?: boolean;
}

export interface FavoriteLevelsState {
  water: number[];
  ball: number[];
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
  boosters: BoosterInventory;
  economy: EconomyState;
  dailyRewards: DailyRewardsState;
  starChests: StarChestsState;
  dailyChallenge?: DailyChallengeState;
  xpProgression?: PlayerXpProgressionState;
  customization?: ProfileCustomizationState;
  onboarding?: OnboardingState;
  /** Optional additive M16 Phase 2 rolling history of recent personal records */
  recentRecords?: PersonalRecordEntry[];
  /** Optional additive M16 Phase 3 favorite levels separated by mode */
  favorites?: FavoriteLevelsState;
  /** Optional additive M17 Phase 2 weekly challenge progress, claims, and summaries */
  weeklyChallenges?: WeeklyChallengesState;
  /** Optional additive M17 Phase 3 Endless Mode independent Water & Ball state */
  endless?: EndlessModeState;
  /** Optional additive M17 Phase 4 Bronze/Silver/Gold Level Mastery progress and exact-once claim ledger */
  levelMastery?: LevelMasteryState;
}
