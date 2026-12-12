export interface RewardMilestoneItem {
  id: string;
  title: string;
  description: string;
  coinAmount: number;
  source: 'daily_login' | 'star_chest' | 'streak_bonus';
}

export const PLANNED_REWARD_ITEMS: RewardMilestoneItem[] = [
  {
    id: 'daily_day_1',
    title: 'Daily Welcome Gift',
    description: 'Scheduled for the Daily Rewards milestone.',
    coinAmount: 50,
    source: 'daily_login',
  },
  {
    id: 'star_chest_30',
    title: '30-Star Sapphire Chest',
    description: 'Unlocks after earning 30 stars across either mode.',
    coinAmount: 200,
    source: 'star_chest',
  },
  {
    id: 'streak_7_bonus',
    title: '7-Day Streak Crate',
    description: 'Awarded for a full week of Daily Challenges.',
    coinAmount: 350,
    source: 'streak_bonus',
  },
];
