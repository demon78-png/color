import type { PlayerProfile, ProfileCustomizationState } from '../types/profile';
import {
  BALL_SKIN_DEFINITIONS,
  BALL_TUBE_STYLE_DEFINITIONS,
  DEFAULT_BALL_SKIN_ID,
  DEFAULT_BALL_TUBE_STYLE_ID,
  DEFAULT_GAMEPLAY_BACKGROUND_ID,
  DEFAULT_WATER_BOTTLE_STYLE_ID,
  GAMEPLAY_BACKGROUND_DEFINITIONS,
  getBallSkin,
  getBallTubeStyle,
  getGameplayBackground,
  getWaterBottleStyle,
  WATER_BOTTLE_STYLE_DEFINITIONS,
  type GameplayCosmeticUnlockRule,
} from './gameplayCosmetics';
import { getPlayerLevelProgress } from './playerProgressionService';

export * from './gameplayCosmetics';

export const MAX_EQUIPPED_BADGES = 3;
export const DISPLAY_NAME_MIN_LENGTH = 2;
export const DISPLAY_NAME_MAX_LENGTH = 24;

export interface DisplayNameValidationResult {
  valid: boolean;
  normalized: string;
  error?: string;
}

export function validateDisplayName(rawName: string): DisplayNameValidationResult {
  if (typeof rawName !== 'string') {
    return {
      valid: false,
      normalized: '',
      error: 'Please enter a valid nickname.',
    };
  }

  const normalized = rawName.trim().replace(/\s+/g, ' ');
  if (normalized.length === 0) {
    return {
      valid: false,
      normalized,
      error: 'Nickname cannot be empty.',
    };
  }

  if (normalized.length < DISPLAY_NAME_MIN_LENGTH) {
    return {
      valid: false,
      normalized,
      error: `Nickname must be at least ${DISPLAY_NAME_MIN_LENGTH} characters.`,
    };
  }

  if (normalized.length > DISPLAY_NAME_MAX_LENGTH) {
    return {
      valid: false,
      normalized: normalized.slice(0, DISPLAY_NAME_MAX_LENGTH),
      error: `Nickname must be ${DISPLAY_NAME_MAX_LENGTH} characters or fewer.`,
    };
  }

  const allowedPattern = /^[\p{L}\p{N} ._'-]+$/u;
  if (!allowedPattern.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'Use only letters, numbers, spaces, or . _ - \' characters.',
    };
  }

  const hasAlphanumeric = /[\p{L}\p{N}]/u.test(normalized);
  if (!hasAlphanumeric) {
    return {
      valid: false,
      normalized,
      error: 'Nickname must include at least one letter or number.',
    };
  }

  return {
    valid: true,
    normalized,
  };
}

export type CosmeticCategory =
  | 'avatar'
  | 'frame'
  | 'background'
  | 'theme'
  | 'title'
  | 'badge'
  | 'water_bottle'
  | 'ball_tube'
  | 'ball_skin'
  | 'gameplay_bg';

export type CosmeticUnlockRule = GameplayCosmeticUnlockRule;

export interface CosmeticBaseItem {
  id: string;
  name: string;
  description: string;
  unlockRule: CosmeticUnlockRule;
  unlockLabel: string;
}

export interface AvatarItem extends CosmeticBaseItem {
  accentHex: string;
  secondaryHex: string;
}

export interface FrameItem extends CosmeticBaseItem {
  ringClass: string;
  glowClass: string;
}

export interface BackgroundItem extends CosmeticBaseItem {
  bannerClass: string;
}

export interface ThemeItem extends CosmeticBaseItem {
  xpBarClass: string;
  accentTextClass: string;
  panelRingClass: string;
  swatchHex: string;
  previewBackdropClass: string;
  themeColorHex: string;
}

export interface TitleItem extends CosmeticBaseItem {
  toneClass: string;
}

export interface DisplayBadgeItem extends CosmeticBaseItem {
  iconKey:
    | 'droplet'
    | 'orbit'
    | 'star'
    | 'flame'
    | 'flask'
    | 'crown'
    | 'sparkles'
    | 'calendar'
    | 'shield_check';
  tintClass: string;
}

export const AVATAR_DEFINITIONS: AvatarItem[] = [
  {
    id: 'prism_drop',
    name: 'Prism Droplet',
    description: 'Clean indigo crystal emblem.',
    unlockRule: { type: 'starter' },
    unlockLabel: 'Starter Avatar',
    accentHex: '#6366f1',
    secondaryHex: '#38bdf8',
  },
  {
    id: 'cobalt_sphere',
    name: 'Cobalt Sphere',
    description: 'Lustrous sphere geometric mark.',
    unlockRule: { type: 'starter' },
    unlockLabel: 'Starter Avatar',
    accentHex: '#38bdf8',
    secondaryHex: '#a855f7',
  },
  {
    id: 'flask_alchemist',
    name: 'Crystal Flask',
    description: 'Layered glass vessel crest.',
    unlockRule: { type: 'starter' },
    unlockLabel: 'Starter Avatar',
    accentHex: '#2dd4bf',
    secondaryHex: '#3b82f6',
  },
  {
    id: 'amber_flame',
    name: 'Amber Ripple',
    description: 'Warm radiant wave emblem.',
    unlockRule: { type: 'level', minLevel: 2 },
    unlockLabel: 'Reach Player Level 2',
    accentHex: '#f59e0b',
    secondaryHex: '#fb7185',
  },
  {
    id: 'emerald_orbit',
    name: 'Orbit Rings',
    description: 'Balanced concentric alignment icon.',
    unlockRule: { type: 'achievement_count', count: 1 },
    unlockLabel: 'Unlock any 1 Achievement',
    accentHex: '#10b981',
    secondaryHex: '#38bdf8',
  },
  {
    id: 'violet_crown',
    name: 'Amethyst Crown',
    description: 'Royal geometric crest for seasoned sorters.',
    unlockRule: { type: 'level', minLevel: 5 },
    unlockLabel: 'Reach Player Level 5',
    accentHex: '#c084fc',
    secondaryHex: '#6366f1',
  },
  {
    id: 'solar_beacon',
    name: 'Solar Compass',
    description: 'Ritual crest earned through daily consistency.',
    unlockRule: { type: 'daily_completed', count: 3 },
    unlockLabel: 'Complete 3 Daily Challenges',
    accentHex: '#fbbf24',
    secondaryHex: '#f97316',
  },
  {
    id: 'aurora_prism',
    name: 'Aurora Sigil',
    description: 'Faceted apex emblem of dual mastery.',
    unlockRule: { type: 'total_levels', count: 25 },
    unlockLabel: 'Complete 25 Total Levels',
    accentHex: '#a78bfa',
    secondaryHex: '#2dd4bf',
  },
];

export const FRAME_DEFINITIONS: FrameItem[] = [
  {
    id: 'classic_glass',
    name: 'Slate Glass',
    description: 'Refined frosted frame ring.',
    unlockRule: { type: 'starter' },
    unlockLabel: 'Starter Frame',
    ringClass: 'ring-2 ring-white/25',
    glowClass: 'shadow-[0_0_20px_rgba(148,163,184,0.16)]',
  },
  {
    id: 'azure_ripple',
    name: 'Azure Halo',
    description: 'Luminous sky-blue outer trim.',
    unlockRule: { type: 'level', minLevel: 3 },
    unlockLabel: 'Reach Player Level 3',
    ringClass: 'ring-2 ring-sky-400/80',
    glowClass: 'shadow-[0_0_24px_rgba(56,189,248,0.34)]',
  },
  {
    id: 'emerald_circuit',
    name: 'Emerald Sheen',
    description: 'Balanced jade-tinted avatar border.',
    unlockRule: { type: 'total_levels', count: 10 },
    unlockLabel: 'Complete 10 Total Levels',
    ringClass: 'ring-2 ring-emerald-400/80',
    glowClass: 'shadow-[0_0_24px_rgba(16,185,129,0.34)]',
  },
  {
    id: 'amethyst_crest',
    name: 'Amethyst Trim',
    description: 'Deep prism violet avatar rim.',
    unlockRule: { type: 'level', minLevel: 6 },
    unlockLabel: 'Reach Player Level 6',
    ringClass: 'ring-[3px] ring-purple-400/85',
    glowClass: 'shadow-[0_0_28px_rgba(168,85,247,0.40)]',
  },
  {
    id: 'crimson_ember',
    name: 'Ruby Crest',
    description: 'High-precision ruby ring for star hunters.',
    unlockRule: { type: 'total_stars', count: 30 },
    unlockLabel: 'Earn 30 Total Stars',
    ringClass: 'ring-[3px] ring-rose-400/85',
    glowClass: 'shadow-[0_0_28px_rgba(244,63,94,0.38)]',
  },
  {
    id: 'celestial_gold',
    name: 'Solar Aureole',
    description: 'Prestigious golden halo for dual specialists.',
    unlockRule: { type: 'achievement', achievementId: 'dual_master' },
    unlockLabel: 'Unlock Dual Specialist Achievement',
    ringClass: 'ring-[3px] ring-amber-300/90',
    glowClass: 'shadow-[0_0_32px_rgba(251,191,36,0.42)]',
  },
];

export const BACKGROUND_DEFINITIONS: BackgroundItem[] = [
  {
    id: 'deep_cosmos',
    name: 'Deep Indigo',
    description: 'Signature twilight navy gradient backdrop.',
    unlockRule: { type: 'starter' },
    unlockLabel: 'Starter Banner',
    bannerClass:
      'bg-[radial-gradient(circle_at_15%_15%,rgba(99,102,241,0.32),transparent_55%),radial-gradient(circle_at_88%_20%,rgba(168,85,247,0.22),transparent_52%),linear-gradient(155deg,rgba(24,30,68,0.92),rgba(13,17,44,0.88))]',
  },
  {
    id: 'oceanic_tide',
    name: 'Oceanic Tide',
    description: 'Crisp aqua currents across dark glass.',
    unlockRule: { type: 'water_levels', count: 5 },
    unlockLabel: 'Complete 5 Water Sort Levels',
    bannerClass:
      'bg-[radial-gradient(circle_at_18%_20%,rgba(14,165,233,0.34),transparent_55%),radial-gradient(circle_at_85%_80%,rgba(45,212,191,0.22),transparent_55%),linear-gradient(155deg,rgba(12,35,68,0.92),rgba(11,22,48,0.88))]',
  },
  {
    id: 'nebula_orbit',
    name: 'Nebula Violet',
    description: 'Deep plum and magenta orbital glow.',
    unlockRule: { type: 'ball_levels', count: 5 },
    unlockLabel: 'Complete 5 Ball Sort Levels',
    bannerClass:
      'bg-[radial-gradient(circle_at_20%_18%,rgba(168,85,247,0.36),transparent_56%),radial-gradient(circle_at_84%_75%,rgba(236,72,153,0.22),transparent_56%),linear-gradient(155deg,rgba(40,18,74,0.92),rgba(17,15,48,0.88))]',
  },
  {
    id: 'solar_horizon',
    name: 'Solar Dusk',
    description: 'Warm amber & horizon gold twilight sweep.',
    unlockRule: { type: 'daily_best_streak', count: 3 },
    unlockLabel: 'Reach a 3-Day Daily Challenge Streak',
    bannerClass:
      'bg-[radial-gradient(circle_at_22%_18%,rgba(245,158,11,0.30),transparent_56%),radial-gradient(circle_at_84%_78%,rgba(244,63,94,0.24),transparent_56%),linear-gradient(155deg,rgba(54,28,44,0.92),rgba(19,17,44,0.88))]',
  },
  {
    id: 'aurora_vault',
    name: 'Northern Aurora',
    description: 'Prismatic teal-violet atmospheric ribbon.',
    unlockRule: { type: 'level', minLevel: 8 },
    unlockLabel: 'Reach Player Level 8',
    bannerClass:
      'bg-[radial-gradient(circle_at_15%_15%,rgba(16,185,129,0.28),transparent_52%),radial-gradient(circle_at_88%_18%,rgba(99,102,241,0.32),transparent_56%),linear-gradient(155deg,rgba(14,40,62,0.92),rgba(20,18,56,0.88))]',
  },
];

export const THEME_DEFINITIONS: ThemeItem[] = [
  {
    id: 'indigo_prism',
    name: 'Indigo Prism',
    description: 'Signature cosmic indigo accents.',
    unlockRule: { type: 'starter' },
    unlockLabel: 'Starter Theme',
    xpBarClass: 'bg-gradient-to-r from-indigo-400 via-sky-400 to-purple-400',
    accentTextClass: 'text-indigo-300',
    panelRingClass: 'border-indigo-400/25',
    swatchHex: '#6366f1',
    previewBackdropClass:
      'bg-[radial-gradient(circle_at_18%_12%,rgba(99,102,241,0.48),transparent_58%),radial-gradient(circle_at_88%_22%,rgba(168,85,247,0.34),transparent_56%),linear-gradient(160deg,#070b1a_0%,#0d1330_56%,#150f32_100%)]',
    themeColorHex: '#070b1a',
  },
  {
    id: 'cyan_aqua',
    name: 'Arctic Cyan',
    description: 'Cool luminous liquid-inspired highlights.',
    unlockRule: { type: 'level', minLevel: 2 },
    unlockLabel: 'Reach Player Level 2',
    xpBarClass: 'bg-gradient-to-r from-sky-400 via-cyan-300 to-teal-400',
    accentTextClass: 'text-sky-300',
    panelRingClass: 'border-sky-400/30',
    swatchHex: '#38bdf8',
    previewBackdropClass:
      'bg-[radial-gradient(circle_at_18%_12%,rgba(56,189,248,0.45),transparent_58%),radial-gradient(circle_at_88%_26%,rgba(45,212,191,0.32),transparent_56%),linear-gradient(160deg,#061320_0%,#0b2236_56%,#0b1930_100%)]',
    themeColorHex: '#061320',
  },
  {
    id: 'violet_pulse',
    name: 'Royal Violet',
    description: 'Vivid sphere-inspired amethyst highlights.',
    unlockRule: { type: 'level', minLevel: 4 },
    unlockLabel: 'Reach Player Level 4',
    xpBarClass: 'bg-gradient-to-r from-purple-400 via-fuchsia-400 to-pink-400',
    accentTextClass: 'text-purple-300',
    panelRingClass: 'border-purple-400/30',
    swatchHex: '#c084fc',
    previewBackdropClass:
      'bg-[radial-gradient(circle_at_18%_14%,rgba(192,132,252,0.46),transparent_58%),radial-gradient(circle_at_86%_24%,rgba(232,121,249,0.30),transparent_56%),linear-gradient(160deg,#100822_0%,#1c103a_56%,#210d33_100%)]',
    themeColorHex: '#100822',
  },
  {
    id: 'emerald_mint',
    name: 'Jade Clarity',
    description: 'Sharp emerald focus and calm contrast.',
    unlockRule: { type: 'achievement_count', count: 2 },
    unlockLabel: 'Unlock 2 Achievements',
    xpBarClass: 'bg-gradient-to-r from-emerald-400 via-teal-300 to-sky-400',
    accentTextClass: 'text-emerald-300',
    panelRingClass: 'border-emerald-400/30',
    swatchHex: '#34d399',
    previewBackdropClass:
      'bg-[radial-gradient(circle_at_18%_12%,rgba(52,211,153,0.42),transparent_58%),radial-gradient(circle_at_86%_24%,rgba(45,212,191,0.30),transparent_56%),linear-gradient(160deg,#051514_0%,#0a2626_56%,#091b27_100%)]',
    themeColorHex: '#051514',
  },
  {
    id: 'amber_gold',
    name: 'Gilded Amber',
    description: 'Prestigious warm gold mastery finish.',
    unlockRule: { type: 'total_stars', count: 45 },
    unlockLabel: 'Earn 45 Total Stars',
    xpBarClass: 'bg-gradient-to-r from-amber-300 via-yellow-300 to-orange-400',
    accentTextClass: 'text-amber-200',
    panelRingClass: 'border-amber-300/35',
    swatchHex: '#fbbf24',
    previewBackdropClass:
      'bg-[radial-gradient(circle_at_18%_14%,rgba(251,191,36,0.42),transparent_58%),radial-gradient(circle_at_86%_26%,rgba(249,115,22,0.28),transparent_56%),linear-gradient(160deg,#140e07_0%,#25180c_56%,#1b1114_100%)]',
    themeColorHex: '#140e07',
  },
  {
    id: 'ocean',
    name: 'Ocean',
    description: 'Deep abyssal marine glass with luminous cerulean currents.',
    unlockRule: { type: 'water_levels', count: 3 },
    unlockLabel: 'Complete 3 Water Sort Levels',
    xpBarClass: 'bg-gradient-to-r from-sky-400 via-blue-400 to-cyan-300',
    accentTextClass: 'text-sky-300',
    panelRingClass: 'border-sky-400/35',
    swatchHex: '#0ea5e9',
    previewBackdropClass:
      'bg-[radial-gradient(circle_at_16%_14%,rgba(14,165,233,0.52),transparent_56%),radial-gradient(circle_at_86%_28%,rgba(6,182,212,0.34),transparent_56%),radial-gradient(circle_at_48%_100%,rgba(2,132,199,0.28),transparent_60%),linear-gradient(160deg,#041422_0%,#07233b_52%,#051b2d_100%)]',
    themeColorHex: '#041422',
  },
  {
    id: 'galaxy',
    name: 'Galaxy',
    description: 'Velvet nebula cosmos illuminated by violet and starlight hues.',
    unlockRule: { type: 'ball_levels', count: 3 },
    unlockLabel: 'Complete 3 Ball Sort Levels',
    xpBarClass: 'bg-gradient-to-r from-violet-400 via-fuchsia-400 to-indigo-300',
    accentTextClass: 'text-fuchsia-300',
    panelRingClass: 'border-fuchsia-400/35',
    swatchHex: '#a855f7',
    previewBackdropClass:
      'bg-[radial-gradient(circle_at_18%_14%,rgba(168,85,247,0.54),transparent_56%),radial-gradient(circle_at_84%_22%,rgba(236,72,153,0.34),transparent_56%),radial-gradient(circle_at_52%_98%,rgba(99,102,241,0.30),transparent_60%),linear-gradient(160deg,#090418_0%,#190b34_52%,#110829_100%)]',
    themeColorHex: '#090418',
  },
  {
    id: 'sunset',
    name: 'Sunset',
    description: 'Twilight coral dusk balanced with warm horizon amber glow.',
    unlockRule: { type: 'total_stars', count: 12 },
    unlockLabel: 'Earn 12 Total Stars',
    xpBarClass: 'bg-gradient-to-r from-rose-400 via-orange-300 to-amber-300',
    accentTextClass: 'text-rose-300',
    panelRingClass: 'border-rose-400/35',
    swatchHex: '#fb7185',
    previewBackdropClass:
      'bg-[radial-gradient(circle_at_16%_14%,rgba(251,113,133,0.48),transparent_56%),radial-gradient(circle_at_86%_26%,rgba(251,146,60,0.36),transparent_56%),radial-gradient(circle_at_50%_100%,rgba(244,63,94,0.24),transparent_60%),linear-gradient(160deg,#170812_0%,#2b1222_52%,#22101a_100%)]',
    themeColorHex: '#170812',
  },
  {
    id: 'emerald',
    name: 'Emerald',
    description: 'Rich verdant canopy depth with crisp malachite highlights.',
    unlockRule: { type: 'perfect_levels', count: 1 },
    unlockLabel: 'Earn 1 Perfect Level Badge',
    xpBarClass: 'bg-gradient-to-r from-emerald-400 via-green-300 to-teal-300',
    accentTextClass: 'text-emerald-300',
    panelRingClass: 'border-emerald-400/35',
    swatchHex: '#10b981',
    previewBackdropClass:
      'bg-[radial-gradient(circle_at_16%_14%,rgba(16,185,129,0.50),transparent_56%),radial-gradient(circle_at_86%_24%,rgba(52,211,153,0.32),transparent_56%),radial-gradient(circle_at_52%_100%,rgba(5,150,105,0.28),transparent_60%),linear-gradient(160deg,#041612_0%,#082920_52%,#061f1a_100%)]',
    themeColorHex: '#041612',
  },
];

export const TITLE_DEFINITIONS: TitleItem[] = [
  {
    id: 'puzzle_explorer',
    name: 'Puzzle Explorer',
    description: 'Starting rank for every local sorter.',
    unlockRule: { type: 'starter' },
    unlockLabel: 'Starter Title',
    toneClass: 'text-indigo-200',
  },
  {
    id: 'liquid_apprentice',
    name: 'Liquid Apprentice',
    description: 'Earned after mastering early Water Sort puzzles.',
    unlockRule: { type: 'water_levels', count: 5 },
    unlockLabel: 'Complete 5 Water Sort Levels',
    toneClass: 'text-sky-200',
  },
  {
    id: 'sphere_strategist',
    name: 'Sphere Strategist',
    description: 'Earned after mastering early Ball Sort tubes.',
    unlockRule: { type: 'ball_levels', count: 5 },
    unlockLabel: 'Complete 5 Ball Sort Levels',
    toneClass: 'text-purple-200',
  },
  {
    id: 'color_alchemist',
    name: 'Color Alchemist',
    description: 'Seasoned solver across multiple tiers.',
    unlockRule: { type: 'level', minLevel: 5 },
    unlockLabel: 'Reach Player Level 5',
    toneClass: 'text-emerald-200',
  },
  {
    id: 'daily_devotee',
    name: 'Ritual Keeper',
    description: 'Committed player of daily curated puzzles.',
    unlockRule: { type: 'daily_completed', count: 3 },
    unlockLabel: 'Complete 3 Daily Challenges',
    toneClass: 'text-amber-200',
  },
  {
    id: 'dual_specialist',
    name: 'Dual Specialist',
    description: 'Reached Level 10 in both Water Sort and Ball Sort.',
    unlockRule: { type: 'achievement', achievementId: 'dual_master' },
    unlockLabel: 'Unlock Dual Specialist Achievement',
    toneClass: 'text-amber-200',
  },
  {
    id: 'grand_sorter',
    name: 'Grand Sorter',
    description: 'Prestigious mastery rank.',
    unlockRule: { type: 'level', minLevel: 12 },
    unlockLabel: 'Reach Player Level 12',
    toneClass: 'text-rose-200',
  },
];

export const DISPLAY_BADGE_DEFINITIONS: DisplayBadgeItem[] = [
  {
    id: 'badge_first_ripple',
    name: 'First Ripple',
    description: 'Completed your first Water Sort level.',
    unlockRule: { type: 'achievement', achievementId: 'first_pour' },
    unlockLabel: 'Unlock First Ripple',
    iconKey: 'droplet',
    tintClass: 'text-sky-300 border-sky-400/30 bg-sky-500/15',
  },
  {
    id: 'badge_first_drop',
    name: 'Perfect Drop',
    description: 'Completed your first Ball Sort level.',
    unlockRule: { type: 'achievement', achievementId: 'first_drop' },
    unlockLabel: 'Unlock Perfect Alignment',
    iconKey: 'orbit',
    tintClass: 'text-purple-300 border-purple-400/30 bg-purple-500/15',
  },
  {
    id: 'badge_three_star_hunter',
    name: 'Perfectionist',
    description: 'Earned 10 three-star puzzle clears.',
    unlockRule: { type: 'three_star_clears', count: 10 },
    unlockLabel: 'Earn 10 Three-Star Clears',
    iconKey: 'star',
    tintClass: 'text-amber-200 border-amber-400/30 bg-amber-500/15',
  },
  {
    id: 'badge_daily_streak',
    name: 'Streak Flame',
    description: 'Sustained a 3-day Daily Challenge streak.',
    unlockRule: { type: 'daily_best_streak', count: 3 },
    unlockLabel: 'Reach a 3-Day Daily Streak',
    iconKey: 'flame',
    tintClass: 'text-orange-300 border-orange-400/30 bg-orange-500/15',
  },
  {
    id: 'badge_water_adept',
    name: 'Liquid Master',
    description: 'Mastered 25 Water Sort levels with 3 stars.',
    unlockRule: { type: 'achievement', achievementId: 'water_adept' },
    unlockLabel: 'Unlock Crystal Alchemist',
    iconKey: 'flask',
    tintClass: 'text-cyan-300 border-cyan-400/30 bg-cyan-500/15',
  },
  {
    id: 'badge_ball_adept',
    name: 'Sphere Master',
    description: 'Mastered 25 Ball Sort levels with 3 stars.',
    unlockRule: { type: 'achievement', achievementId: 'ball_adept' },
    unlockLabel: 'Unlock Sphere Tactician',
    iconKey: 'sparkles',
    tintClass: 'text-fuchsia-300 border-fuchsia-400/30 bg-fuchsia-500/15',
  },
  {
    id: 'badge_dual_master',
    name: 'Dual Emblem',
    description: 'Unlocked Dual Specialist across both game modes.',
    unlockRule: { type: 'achievement', achievementId: 'dual_master' },
    unlockLabel: 'Unlock Dual Specialist',
    iconKey: 'crown',
    tintClass: 'text-amber-200 border-amber-300/35 bg-amber-500/20',
  },
  {
    id: 'badge_weekly_ritual',
    name: '7-Day Crest',
    description: 'Completed a 7-day Daily Challenge streak.',
    unlockRule: { type: 'achievement', achievementId: 'daily_streak_7' },
    unlockLabel: 'Unlock Weekly Ritual',
    iconKey: 'calendar',
    tintClass: 'text-emerald-300 border-emerald-400/30 bg-emerald-500/15',
  },
  {
    id: 'badge_perfect_clear',
    name: 'Flawless Seal',
    description: 'Earned your first Perfect Level badge.',
    unlockRule: { type: 'achievement', achievementId: 'perfect_first' },
    unlockLabel: 'Unlock Flawless Start',
    iconKey: 'shield_check',
    tintClass: 'text-amber-200 border-amber-300/40 bg-amber-500/20',
  },
];

export const DEFAULT_CUSTOMIZATION_STATE: ProfileCustomizationState = {
  avatarId: 'prism_drop',
  frameId: 'classic_glass',
  backgroundId: 'deep_cosmos',
  themeId: 'indigo_prism',
  titleId: 'puzzle_explorer',
  equippedBadgeIds: [],
  waterBottleStyleId: DEFAULT_WATER_BOTTLE_STYLE_ID,
  ballTubeStyleId: DEFAULT_BALL_TUBE_STYLE_ID,
  ballSkinId: DEFAULT_BALL_SKIN_ID,
  gameplayBackgroundId: DEFAULT_GAMEPLAY_BACKGROUND_ID,
};

export function createInitialCustomizationState(): ProfileCustomizationState {
  return {
    ...DEFAULT_CUSTOMIZATION_STATE,
    equippedBadgeIds: [],
  };
}

interface UnlockMetrics {
  playerLevel: number;
  waterCompleted: number;
  ballCompleted: number;
  totalCompleted: number;
  totalStars: number;
  threeStarClears: number;
  perfectLevels: number;
  dailyCompleted: number;
  dailyBestStreak: number;
  achievementUnlockedCount: number;
  weeklyObjectivesCompleted: number;
  weeklyCyclesCleared: number;
  endlessWaterBestStreak: number;
  endlessBallBestStreak: number;
  masteryBronze: number;
  masterySilver: number;
  masteryGold: number;
}

function getProfileUnlockMetrics(profile: PlayerProfile): UnlockMetrics {
  const waterRecords = Object.values(profile.progression?.water?.records ?? {});
  const ballRecords = Object.values(profile.progression?.ball?.records ?? {});

  let waterCompleted = 0;
  let ballCompleted = 0;
  let totalStars = 0;
  let threeStarClears = 0;
  let perfectLevels = 0;

  for (const rec of waterRecords) {
    if (rec.completed) {
      waterCompleted += 1;
      totalStars += rec.stars;
      if (rec.stars === 3) threeStarClears += 1;
      if (rec.perfect === true) perfectLevels += 1;
    }
  }
  for (const rec of ballRecords) {
    if (rec.completed) {
      ballCompleted += 1;
      totalStars += rec.stars;
      if (rec.stars === 3) threeStarClears += 1;
      if (rec.perfect === true) perfectLevels += 1;
    }
  }

  const dailyCompleted = Math.max(
    profile.dailyChallenge?.totalCompleted ?? 0,
    profile.dailyChallenge?.completedDateKeys?.length ?? 0,
  );
  const dailyBestStreak = Math.max(
    profile.dailyChallenge?.bestStreak ?? 0,
    profile.dailyChallenge?.streakCount ?? 0,
  );
  const achievementUnlockedCount = Object.values(profile.achievements ?? {}).filter(
    (ach) => ach?.unlocked,
  ).length;
  const playerLevel = getPlayerLevelProgress(
    profile.xpProgression?.totalXp ?? 0,
  ).level;
  const weeklyObjectivesCompleted = Math.max(
    0,
    profile.weeklyChallenges?.completedObjectivesTotal ?? 0,
  );
  const weeklyCyclesCleared = Math.max(
    0,
    profile.weeklyChallenges?.completedWeeksCount ?? 0,
    profile.weeklyChallenges?.allClearBonusesClaimedTotal ?? 0,
  );
  const endlessWaterBestStreak = Math.max(
    0,
    profile.endless?.water?.bestStreak ?? 0,
  );
  const endlessBallBestStreak = Math.max(
    0,
    profile.endless?.ball?.bestStreak ?? 0,
  );
  const masteryBronze = Math.max(0, profile.levelMastery?.totalBronze ?? 0);
  const masterySilver = Math.max(0, profile.levelMastery?.totalSilver ?? 0);
  const masteryGold = Math.max(0, profile.levelMastery?.totalGold ?? 0);

  return {
    playerLevel,
    waterCompleted,
    ballCompleted,
    totalCompleted: waterCompleted + ballCompleted,
    totalStars,
    threeStarClears,
    perfectLevels,
    dailyCompleted,
    dailyBestStreak,
    achievementUnlockedCount,
    weeklyObjectivesCompleted,
    weeklyCyclesCleared,
    endlessWaterBestStreak,
    endlessBallBestStreak,
    masteryBronze,
    masterySilver,
    masteryGold,
  };
}

export function isCosmeticRuleSatisfied(
  rule: CosmeticUnlockRule,
  profile: PlayerProfile,
  metrics: UnlockMetrics = getProfileUnlockMetrics(profile),
): boolean {
  switch (rule.type) {
    case 'starter':
      return true;
    case 'level':
      return metrics.playerLevel >= rule.minLevel;
    case 'total_levels':
      return metrics.totalCompleted >= rule.count;
    case 'water_levels':
      return metrics.waterCompleted >= rule.count;
    case 'ball_levels':
      return metrics.ballCompleted >= rule.count;
    case 'total_stars':
      return metrics.totalStars >= rule.count;
    case 'three_star_clears':
      return metrics.threeStarClears >= rule.count;
    case 'perfect_levels':
      return metrics.perfectLevels >= rule.count;
    case 'daily_completed':
      return metrics.dailyCompleted >= rule.count;
    case 'daily_best_streak':
      return metrics.dailyBestStreak >= rule.count;
    case 'achievement_count':
      return metrics.achievementUnlockedCount >= rule.count;
    case 'achievement':
      return Boolean(profile.achievements?.[rule.achievementId]?.unlocked);
    case 'weekly_objectives_completed':
      return metrics.weeklyObjectivesCompleted >= rule.count;
    case 'weekly_cycles_cleared':
      return metrics.weeklyCyclesCleared >= rule.count;
    case 'endless_best_streak': {
      const value =
        rule.mode === 'water'
          ? metrics.endlessWaterBestStreak
          : rule.mode === 'ball'
            ? metrics.endlessBallBestStreak
            : Math.max(metrics.endlessWaterBestStreak, metrics.endlessBallBestStreak);
      return value >= rule.count;
    }
    case 'mastery_tiers': {
      const value =
        rule.tier === 'bronze'
          ? metrics.masteryBronze
          : rule.tier === 'silver'
            ? metrics.masterySilver
            : rule.tier === 'gold'
              ? metrics.masteryGold
              : metrics.masteryBronze + metrics.masterySilver + metrics.masteryGold;
      return value >= rule.count;
    }
  }
}

export interface CosmeticUnlockProgress {
  current: number;
  target: number;
  unlocked: boolean;
}

export function getCosmeticUnlockProgress(
  rule: CosmeticUnlockRule,
  profile: PlayerProfile,
  metrics: UnlockMetrics = getProfileUnlockMetrics(profile),
): CosmeticUnlockProgress {
  const clamp = (current: number, target: number): CosmeticUnlockProgress => {
    const safeTarget = Math.max(1, target);
    const safeCurrent = Math.max(0, Math.min(current, safeTarget));
    return {
      current: safeCurrent,
      target: safeTarget,
      unlocked: current >= safeTarget,
    };
  };

  switch (rule.type) {
    case 'starter':
      return { current: 1, target: 1, unlocked: true };
    case 'level':
      return clamp(metrics.playerLevel, rule.minLevel);
    case 'total_levels':
      return clamp(metrics.totalCompleted, rule.count);
    case 'water_levels':
      return clamp(metrics.waterCompleted, rule.count);
    case 'ball_levels':
      return clamp(metrics.ballCompleted, rule.count);
    case 'total_stars':
      return clamp(metrics.totalStars, rule.count);
    case 'three_star_clears':
      return clamp(metrics.threeStarClears, rule.count);
    case 'perfect_levels':
      return clamp(metrics.perfectLevels, rule.count);
    case 'daily_completed':
      return clamp(metrics.dailyCompleted, rule.count);
    case 'daily_best_streak':
      return clamp(metrics.dailyBestStreak, rule.count);
    case 'achievement_count':
      return clamp(metrics.achievementUnlockedCount, rule.count);
    case 'achievement': {
      const done = Boolean(profile.achievements?.[rule.achievementId]?.unlocked);
      return { current: done ? 1 : 0, target: 1, unlocked: done };
    }
    case 'weekly_objectives_completed':
      return clamp(metrics.weeklyObjectivesCompleted, rule.count);
    case 'weekly_cycles_cleared':
      return clamp(metrics.weeklyCyclesCleared, rule.count);
    case 'endless_best_streak': {
      const value =
        rule.mode === 'water'
          ? metrics.endlessWaterBestStreak
          : rule.mode === 'ball'
            ? metrics.endlessBallBestStreak
            : Math.max(metrics.endlessWaterBestStreak, metrics.endlessBallBestStreak);
      return clamp(value, rule.count);
    }
    case 'mastery_tiers': {
      const value =
        rule.tier === 'bronze'
          ? metrics.masteryBronze
          : rule.tier === 'silver'
            ? metrics.masterySilver
            : rule.tier === 'gold'
              ? metrics.masteryGold
              : metrics.masteryBronze + metrics.masterySilver + metrics.masteryGold;
      return clamp(value, rule.count);
    }
  }
}

export function getUnlockedCosmeticsSummary(profile: PlayerProfile) {
  const metrics = getProfileUnlockMetrics(profile);
  const isUnlocked = (item: CosmeticBaseItem) =>
    isCosmeticRuleSatisfied(item.unlockRule, profile, metrics);

  const unlockedAvatarIds = AVATAR_DEFINITIONS.filter(isUnlocked).map((i) => i.id);
  const unlockedFrameIds = FRAME_DEFINITIONS.filter(isUnlocked).map((i) => i.id);
  const unlockedBackgroundIds = BACKGROUND_DEFINITIONS.filter(isUnlocked).map((i) => i.id);
  const unlockedThemeIds = THEME_DEFINITIONS.filter(isUnlocked).map((i) => i.id);
  const unlockedTitleIds = TITLE_DEFINITIONS.filter(isUnlocked).map((i) => i.id);
  const unlockedBadgeIds = DISPLAY_BADGE_DEFINITIONS.filter(isUnlocked).map((i) => i.id);
  const unlockedWaterBottleStyleIds = WATER_BOTTLE_STYLE_DEFINITIONS.filter(isUnlocked).map((i) => i.id);
  const unlockedBallTubeStyleIds = BALL_TUBE_STYLE_DEFINITIONS.filter(isUnlocked).map((i) => i.id);
  const unlockedBallSkinIds = BALL_SKIN_DEFINITIONS.filter(isUnlocked).map((i) => i.id);
  const unlockedGameplayBackgroundIds = GAMEPLAY_BACKGROUND_DEFINITIONS.filter(isUnlocked).map((i) => i.id);

  return {
    unlockedAvatarIds,
    unlockedFrameIds,
    unlockedBackgroundIds,
    unlockedThemeIds,
    unlockedTitleIds,
    unlockedBadgeIds,
    unlockedWaterBottleStyleIds,
    unlockedBallTubeStyleIds,
    unlockedBallSkinIds,
    unlockedGameplayBackgroundIds,
    unlockedCount:
      unlockedAvatarIds.length +
      unlockedFrameIds.length +
      unlockedBackgroundIds.length +
      unlockedThemeIds.length +
      unlockedTitleIds.length +
      unlockedBadgeIds.length +
      unlockedWaterBottleStyleIds.length +
      unlockedBallTubeStyleIds.length +
      unlockedBallSkinIds.length +
      unlockedGameplayBackgroundIds.length,
    totalCount:
      AVATAR_DEFINITIONS.length +
      FRAME_DEFINITIONS.length +
      BACKGROUND_DEFINITIONS.length +
      THEME_DEFINITIONS.length +
      TITLE_DEFINITIONS.length +
      DISPLAY_BADGE_DEFINITIONS.length +
      WATER_BOTTLE_STYLE_DEFINITIONS.length +
      BALL_TUBE_STYLE_DEFINITIONS.length +
      BALL_SKIN_DEFINITIONS.length +
      GAMEPLAY_BACKGROUND_DEFINITIONS.length,
  };
}

export function resolveCustomizationWithUnlocks(
  profile: PlayerProfile,
  candidate?: Partial<ProfileCustomizationState> | null,
): ProfileCustomizationState {
  const unlocked = getUnlockedCosmeticsSummary(profile);
  const avatarSet = new Set(unlocked.unlockedAvatarIds);
  const frameSet = new Set(unlocked.unlockedFrameIds);
  const bgSet = new Set(unlocked.unlockedBackgroundIds);
  const themeSet = new Set(unlocked.unlockedThemeIds);
  const titleSet = new Set(unlocked.unlockedTitleIds);
  const badgeSet = new Set(unlocked.unlockedBadgeIds);

  const raw = candidate ?? profile.customization ?? DEFAULT_CUSTOMIZATION_STATE;

  const avatarId =
    typeof raw.avatarId === 'string' && avatarSet.has(raw.avatarId)
      ? raw.avatarId
      : DEFAULT_CUSTOMIZATION_STATE.avatarId;

  const frameId =
    typeof raw.frameId === 'string' && frameSet.has(raw.frameId)
      ? raw.frameId
      : DEFAULT_CUSTOMIZATION_STATE.frameId;

  const backgroundId =
    typeof raw.backgroundId === 'string' && bgSet.has(raw.backgroundId)
      ? raw.backgroundId
      : DEFAULT_CUSTOMIZATION_STATE.backgroundId;

  const themeId =
    typeof raw.themeId === 'string' && themeSet.has(raw.themeId)
      ? raw.themeId
      : DEFAULT_CUSTOMIZATION_STATE.themeId;

  let titleId: string | null = DEFAULT_CUSTOMIZATION_STATE.titleId;
  if (raw.titleId === null) {
    titleId = null;
  } else if (typeof raw.titleId === 'string' && titleSet.has(raw.titleId)) {
    titleId = raw.titleId;
  }

  const equippedBadgeIds = Array.isArray(raw.equippedBadgeIds)
    ? Array.from(
        new Set(
          raw.equippedBadgeIds.filter(
            (id): id is string => typeof id === 'string' && badgeSet.has(id),
          ),
        ),
      ).slice(0, MAX_EQUIPPED_BADGES)
    : [];

  const waterBottleSet = new Set(unlocked.unlockedWaterBottleStyleIds);
  const ballTubeSet = new Set(unlocked.unlockedBallTubeStyleIds);
  const ballSkinSet = new Set(unlocked.unlockedBallSkinIds);
  const gameplayBgSet = new Set(unlocked.unlockedGameplayBackgroundIds);

  const waterBottleStyleId =
    typeof raw.waterBottleStyleId === 'string' && waterBottleSet.has(raw.waterBottleStyleId)
      ? raw.waterBottleStyleId
      : DEFAULT_WATER_BOTTLE_STYLE_ID;

  const ballTubeStyleId =
    typeof raw.ballTubeStyleId === 'string' && ballTubeSet.has(raw.ballTubeStyleId)
      ? raw.ballTubeStyleId
      : DEFAULT_BALL_TUBE_STYLE_ID;

  const ballSkinId =
    typeof raw.ballSkinId === 'string' && ballSkinSet.has(raw.ballSkinId)
      ? raw.ballSkinId
      : DEFAULT_BALL_SKIN_ID;

  const gameplayBackgroundId =
    typeof raw.gameplayBackgroundId === 'string' && gameplayBgSet.has(raw.gameplayBackgroundId)
      ? raw.gameplayBackgroundId
      : DEFAULT_GAMEPLAY_BACKGROUND_ID;

  return {
    avatarId,
    frameId,
    backgroundId,
    themeId,
    titleId,
    equippedBadgeIds,
    waterBottleStyleId,
    ballTubeStyleId,
    ballSkinId,
    gameplayBackgroundId,
  };
}

export function sanitizeRawCustomization(raw: unknown): ProfileCustomizationState {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return createInitialCustomizationState();
  }
  const rec = raw as Record<string, unknown>;
  const validAvatars = new Set(AVATAR_DEFINITIONS.map((i) => i.id));
  const validFrames = new Set(FRAME_DEFINITIONS.map((i) => i.id));
  const validBgs = new Set(BACKGROUND_DEFINITIONS.map((i) => i.id));
  const validThemes = new Set(THEME_DEFINITIONS.map((i) => i.id));
  const validTitles = new Set(TITLE_DEFINITIONS.map((i) => i.id));
  const validBadges = new Set(DISPLAY_BADGE_DEFINITIONS.map((i) => i.id));
  const validWaterBottles = new Set(WATER_BOTTLE_STYLE_DEFINITIONS.map((i) => i.id));
  const validBallTubes = new Set(BALL_TUBE_STYLE_DEFINITIONS.map((i) => i.id));
  const validBallSkins = new Set(BALL_SKIN_DEFINITIONS.map((i) => i.id));
  const validGameplayBgs = new Set(GAMEPLAY_BACKGROUND_DEFINITIONS.map((i) => i.id));

  return {
    avatarId:
      typeof rec.avatarId === 'string' && validAvatars.has(rec.avatarId)
        ? rec.avatarId
        : DEFAULT_CUSTOMIZATION_STATE.avatarId,
    frameId:
      typeof rec.frameId === 'string' && validFrames.has(rec.frameId)
        ? rec.frameId
        : DEFAULT_CUSTOMIZATION_STATE.frameId,
    backgroundId:
      typeof rec.backgroundId === 'string' && validBgs.has(rec.backgroundId)
        ? rec.backgroundId
        : DEFAULT_CUSTOMIZATION_STATE.backgroundId,
    themeId:
      typeof rec.themeId === 'string' && validThemes.has(rec.themeId)
        ? rec.themeId
        : DEFAULT_CUSTOMIZATION_STATE.themeId,
    titleId:
      rec.titleId === null
        ? null
        : typeof rec.titleId === 'string' && validTitles.has(rec.titleId)
          ? rec.titleId
          : DEFAULT_CUSTOMIZATION_STATE.titleId,
    equippedBadgeIds: Array.isArray(rec.equippedBadgeIds)
      ? Array.from(
          new Set(
            rec.equippedBadgeIds.filter(
              (id): id is string => typeof id === 'string' && validBadges.has(id),
            ),
          ),
        ).slice(0, MAX_EQUIPPED_BADGES)
      : [],
    waterBottleStyleId:
      typeof rec.waterBottleStyleId === 'string' && validWaterBottles.has(rec.waterBottleStyleId)
        ? rec.waterBottleStyleId
        : DEFAULT_WATER_BOTTLE_STYLE_ID,
    ballTubeStyleId:
      typeof rec.ballTubeStyleId === 'string' && validBallTubes.has(rec.ballTubeStyleId)
        ? rec.ballTubeStyleId
        : DEFAULT_BALL_TUBE_STYLE_ID,
    ballSkinId:
      typeof rec.ballSkinId === 'string' && validBallSkins.has(rec.ballSkinId)
        ? rec.ballSkinId
        : DEFAULT_BALL_SKIN_ID,
    gameplayBackgroundId:
      typeof rec.gameplayBackgroundId === 'string' && validGameplayBgs.has(rec.gameplayBackgroundId)
        ? rec.gameplayBackgroundId
        : DEFAULT_GAMEPLAY_BACKGROUND_ID,
  };
}

export function applyCustomizationUpdate(
  profile: PlayerProfile,
  patch: Partial<ProfileCustomizationState>,
  nowIso: string = new Date().toISOString(),
): {
  ok: boolean;
  profile: PlayerProfile;
  customization: ProfileCustomizationState;
  error?: string;
} {
  const current = resolveCustomizationWithUnlocks(profile, profile.customization);
  const unlocked = getUnlockedCosmeticsSummary(profile);

  if (patch.avatarId !== undefined && !unlocked.unlockedAvatarIds.includes(patch.avatarId)) {
    return {
      ok: false,
      profile,
      customization: current,
      error: 'Selected avatar is still locked.',
    };
  }
  if (patch.frameId !== undefined && !unlocked.unlockedFrameIds.includes(patch.frameId)) {
    return {
      ok: false,
      profile,
      customization: current,
      error: 'Selected avatar frame is still locked.',
    };
  }
  if (
    patch.backgroundId !== undefined &&
    !unlocked.unlockedBackgroundIds.includes(patch.backgroundId)
  ) {
    return {
      ok: false,
      profile,
      customization: current,
      error: 'Selected profile banner is still locked.',
    };
  }
  if (patch.themeId !== undefined && !unlocked.unlockedThemeIds.includes(patch.themeId)) {
    return {
      ok: false,
      profile,
      customization: current,
      error: 'Selected profile theme is still locked.',
    };
  }
  if (
    patch.titleId !== undefined &&
    patch.titleId !== null &&
    !unlocked.unlockedTitleIds.includes(patch.titleId)
  ) {
    return {
      ok: false,
      profile,
      customization: current,
      error: 'Selected title is still locked.',
    };
  }
  if (patch.equippedBadgeIds !== undefined) {
    if (patch.equippedBadgeIds.length > MAX_EQUIPPED_BADGES) {
      return {
        ok: false,
        profile,
        customization: current,
        error: `You can equip up to ${MAX_EQUIPPED_BADGES} display badges.`,
      };
    }
    const hasLocked = patch.equippedBadgeIds.some(
      (id) => !unlocked.unlockedBadgeIds.includes(id),
    );
    if (hasLocked) {
      return {
        ok: false,
        profile,
        customization: current,
        error: 'One or more selected badges are still locked.',
      };
    }
  }
  if (
    patch.waterBottleStyleId !== undefined &&
    !unlocked.unlockedWaterBottleStyleIds.includes(patch.waterBottleStyleId)
  ) {
    return {
      ok: false,
      profile,
      customization: current,
      error: 'Selected water bottle appearance is still locked.',
    };
  }
  if (
    patch.ballTubeStyleId !== undefined &&
    !unlocked.unlockedBallTubeStyleIds.includes(patch.ballTubeStyleId)
  ) {
    return {
      ok: false,
      profile,
      customization: current,
      error: 'Selected ball tube appearance is still locked.',
    };
  }
  if (
    patch.ballSkinId !== undefined &&
    !unlocked.unlockedBallSkinIds.includes(patch.ballSkinId)
  ) {
    return {
      ok: false,
      profile,
      customization: current,
      error: 'Selected ball skin is still locked.',
    };
  }
  if (
    patch.gameplayBackgroundId !== undefined &&
    !unlocked.unlockedGameplayBackgroundIds.includes(patch.gameplayBackgroundId)
  ) {
    return {
      ok: false,
      profile,
      customization: current,
      error: 'Selected board backdrop is still locked.',
    };
  }

  const nextCustomization = resolveCustomizationWithUnlocks(profile, {
    ...current,
    ...patch,
  });

  return {
    ok: true,
    customization: nextCustomization,
    profile: {
      ...profile,
      lastActiveIso: nowIso,
      customization: nextCustomization,
    },
  };
}

export function getCosmeticLookups(customization?: ProfileCustomizationState) {
  const safe = customization ?? DEFAULT_CUSTOMIZATION_STATE;
  const avatar =
    AVATAR_DEFINITIONS.find((i) => i.id === safe.avatarId) ?? AVATAR_DEFINITIONS[0];
  const frame =
    FRAME_DEFINITIONS.find((i) => i.id === safe.frameId) ?? FRAME_DEFINITIONS[0];
  const background =
    BACKGROUND_DEFINITIONS.find((i) => i.id === safe.backgroundId) ??
    BACKGROUND_DEFINITIONS[0];
  const theme =
    THEME_DEFINITIONS.find((i) => i.id === safe.themeId) ?? THEME_DEFINITIONS[0];
  const title =
    safe.titleId === null
      ? null
      : TITLE_DEFINITIONS.find((i) => i.id === safe.titleId) ?? TITLE_DEFINITIONS[0];
  const badges = (safe.equippedBadgeIds ?? [])
    .map((id) => DISPLAY_BADGE_DEFINITIONS.find((b) => b.id === id))
    .filter((b): b is DisplayBadgeItem => Boolean(b));

  const waterBottleStyle = getWaterBottleStyle(safe.waterBottleStyleId);
  const ballTubeStyle = getBallTubeStyle(safe.ballTubeStyleId);
  const ballSkin = getBallSkin(safe.ballSkinId);
  const gameplayBackground = getGameplayBackground(safe.gameplayBackgroundId);

  return {
    avatar,
    frame,
    background,
    theme,
    title,
    badges,
    waterBottleStyle,
    ballTubeStyle,
    ballSkin,
    gameplayBackground,
  };
}
