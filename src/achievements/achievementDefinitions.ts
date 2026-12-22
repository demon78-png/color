import type { AchievementProgress } from '../types/profile';

export interface AchievementDefinition {
  id: string;
  title: string;
  description: string;
  category: 'water' | 'ball' | 'general';
  target: number;
  rewardCoins: number;
}

export const ACHIEVEMENT_DEFINITIONS: AchievementDefinition[] = [
  {
    id: 'first_pour',
    title: 'First Ripple',
    description: 'Complete your first Water Sort puzzle.',
    category: 'water',
    target: 1,
    rewardCoins: 50,
  },
  {
    id: 'water_adept',
    title: 'Crystal Alchemist',
    description: 'Complete 25 Water Sort levels with 3 stars.',
    category: 'water',
    target: 25,
    rewardCoins: 250,
  },
  {
    id: 'first_drop',
    title: 'Perfect Alignment',
    description: 'Complete your first Ball Sort puzzle.',
    category: 'ball',
    target: 1,
    rewardCoins: 50,
  },
  {
    id: 'ball_adept',
    title: 'Sphere Tactician',
    description: 'Complete 25 Ball Sort levels with 3 stars.',
    category: 'ball',
    target: 25,
    rewardCoins: 250,
  },
  {
    id: 'dual_master',
    title: 'Dual Specialist',
    description: 'Reach Level 10 in both Water Sort and Ball Sort.',
    category: 'general',
    target: 2,
    rewardCoins: 300,
  },
  {
    id: 'daily_streak_7',
    title: 'Weekly Ritual',
    description: 'Complete 7 Daily Challenges in a row.',
    category: 'general',
    target: 7,
    rewardCoins: 400,
  },
  {
    id: 'perfect_first',
    title: 'Flawless Start',
    description: 'Earn your first Perfect Level badge (3★ with no Undo, Hint, or Extra).',
    category: 'general',
    target: 1,
    rewardCoins: 100,
  },
  {
    id: 'perfect_water_10',
    title: 'Pure Current',
    description: 'Earn 10 Perfect Level badges in Water Sort.',
    category: 'water',
    target: 10,
    rewardCoins: 250,
  },
  {
    id: 'perfect_ball_10',
    title: 'Precision Sphere',
    description: 'Earn 10 Perfect Level badges in Ball Sort.',
    category: 'ball',
    target: 10,
    rewardCoins: 250,
  },
];

export function createInitialAchievementsMap(): Record<string, AchievementProgress> {
  const map: Record<string, AchievementProgress> = {};
  for (const def of ACHIEVEMENT_DEFINITIONS) {
    map[def.id] = {
      achievementId: def.id,
      progress: 0,
      target: def.target,
      unlocked: false,
      unlockedAtIso: null,
    };
  }
  return map;
}
