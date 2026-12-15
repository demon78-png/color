import type {
  DailyRewardDayDefinition,
  StarChestDefinition,
} from '../types/economy';

export const DAILY_REWARD_CYCLE: DailyRewardDayDefinition[] = [
  {
    dayNumber: 1,
    title: 'Starter Splash',
    coins: 40,
    boosters: { undo: 1 },
  },
  {
    dayNumber: 2,
    title: 'Smart Spark',
    coins: 50,
    boosters: { hint: 1 },
  },
  {
    dayNumber: 3,
    title: 'Dual Rewind',
    coins: 65,
    boosters: { undo: 1, hint: 1 },
  },
  {
    dayNumber: 4,
    title: 'Reserve Bottle',
    coins: 80,
    boosters: { extra_bottle: 1 },
  },
  {
    dayNumber: 5,
    title: 'Spare Tube',
    coins: 100,
    boosters: { extra_tube: 1 },
  },
  {
    dayNumber: 6,
    title: 'Tactician Kit',
    coins: 120,
    boosters: { undo: 2, hint: 1 },
  },
  {
    dayNumber: 7,
    title: 'Grand Weekly Crate',
    coins: 200,
    boosters: { extra_bottle: 1, extra_tube: 1, hint: 1 },
  },
];

export const STAR_CHEST_DEFINITIONS: StarChestDefinition[] = [
  {
    id: 'star_chest_10',
    title: '10-Star Azure Pouch',
    description: 'Earn 10 stars across Water Sort or Ball Sort.',
    requiredStars: 10,
    coins: 60,
    boosters: { undo: 1, hint: 1 },
  },
  {
    id: 'star_chest_30',
    title: '30-Star Sapphire Chest',
    description: 'Earn 30 stars across either puzzle mode.',
    requiredStars: 30,
    coins: 150,
    boosters: { extra_bottle: 1, hint: 1 },
  },
  {
    id: 'star_chest_75',
    title: '75-Star Prism Crate',
    description: 'Reach 75 total stars to unlock extra tubes and rewinds.',
    requiredStars: 75,
    coins: 250,
    boosters: { extra_tube: 1, undo: 2 },
  },
  {
    id: 'star_chest_150',
    title: '150-Star Crystal Vault',
    description: 'Master 150 stars for high-tier booster reserves.',
    requiredStars: 150,
    coins: 400,
    boosters: { extra_bottle: 1, extra_tube: 1, hint: 2 },
  },
  {
    id: 'star_chest_300',
    title: '300-Star Crown Coffer',
    description: 'Achieve 300 total stars across your puzzle career.',
    requiredStars: 300,
    coins: 650,
    boosters: { extra_bottle: 2, extra_tube: 2, hint: 3 },
  },
];
