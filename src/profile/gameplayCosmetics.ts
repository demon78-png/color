import type { GameMode } from '../types/game';
import type { LevelMasteryTier } from '../types/levelMastery';
import type { PlayerProfile, ProfileCustomizationState } from '../types/profile';

export type GameplayCosmeticUnlockRule =
  | { type: 'starter' }
  | { type: 'level'; minLevel: number }
  | { type: 'total_levels'; count: number }
  | { type: 'water_levels'; count: number }
  | { type: 'ball_levels'; count: number }
  | { type: 'total_stars'; count: number }
  | { type: 'three_star_clears'; count: number }
  | { type: 'perfect_levels'; count: number }
  | { type: 'daily_completed'; count: number }
  | { type: 'daily_best_streak'; count: number }
  | { type: 'achievement_count'; count: number }
  | { type: 'achievement'; achievementId: string }
  | { type: 'weekly_objectives_completed'; count: number }
  | { type: 'weekly_cycles_cleared'; count: number }
  | { type: 'endless_best_streak'; mode?: GameMode; count: number }
  | { type: 'mastery_tiers'; tier?: LevelMasteryTier; count: number };

export interface GameplayCosmeticBaseItem {
  id: string;
  name: string;
  description: string;
  unlockRule: GameplayCosmeticUnlockRule;
  unlockLabel: string;
}

export interface GradientStopSpec {
  offset: string;
  color: string;
  opacity?: number;
}

export interface WaterBottleStyleItem extends GameplayCosmeticBaseItem {
  category: 'water_bottle';
  interiorFill: string;
  wallStroke: string;
  selectedStroke: string;
  validTargetStroke: string;
  lipFill: string;
  lipStroke: string;
  shineStrokeWidth: number;
  secondaryStreakColor: string;
  wallGradientStops: GradientStopSpec[];
  shineGradientStops: GradientStopSpec[];
  /** Optional subtle decorative markings drawn on the glass wall (never covers liquid center) */
  accentMark?: 'none' | 'graduations' | 'gilded_base' | 'aurora_neck';
  accentMarkColor?: string;
}

export interface BallTubeStyleItem extends GameplayCosmeticBaseItem {
  category: 'ball_tube';
  interiorFill: string;
  wallStroke: string;
  selectedStroke: string;
  validTargetStroke: string;
  lipFill: string;
  lipStroke: string;
  streakColor: string;
  wallGradientStops: GradientStopSpec[];
  accentMark?: 'none' | 'neck_collar' | 'gilded_base' | 'prism_ticks';
  accentMarkColor?: string;
}

export interface BallSkinItem extends GameplayCosmeticBaseItem {
  category: 'ball_skin';
  gradientCx: string;
  gradientCy: string;
  gradientR: string;
  highlightCoreOpacity: number;
  specHighlightOpacity: number;
  specHighlightRx: number;
  specHighlightRy: number;
  rimStroke: string;
  rimStrokeWidth: number;
  overlayStyle: 'none' | 'matte' | 'faceted' | 'equatorial_band' | 'pearl_luster';
}

export interface GameplayBackgroundItem extends GameplayCosmeticBaseItem {
  category: 'gameplay_bg';
  /** Pure CSS utility class applied behind gameplay boards without animated filters */
  boardPanelClass: string;
  /** Preview swatch styling for the customization gallery */
  previewClass: string;
  /** Optional subtle border accent matching the backdrop */
  borderAccentClass: string;
}

export const DEFAULT_WATER_BOTTLE_STYLE_ID = 'crystal_bottle';
export const DEFAULT_BALL_TUBE_STYLE_ID = 'classic_tube';
export const DEFAULT_BALL_SKIN_ID = 'glossy_sphere';
export const DEFAULT_GAMEPLAY_BACKGROUND_ID = 'theme_default';

export const WATER_BOTTLE_STYLE_DEFINITIONS: WaterBottleStyleItem[] = [
  {
    id: 'crystal_bottle',
    category: 'water_bottle',
    name: 'Crystal Glass',
    description: 'Signature clear glass vessel with crisp specular highlights.',
    unlockRule: { type: 'starter' },
    unlockLabel: 'Starter Appearance',
    interiorFill: 'rgba(12, 18, 44, 0.48)',
    wallStroke: 'rgba(255,255,255,0.44)',
    selectedStroke: 'rgba(125,211,252,0.95)',
    validTargetStroke: 'rgba(125,211,252,0.78)',
    lipFill: 'rgba(226, 232, 240, 0.16)',
    lipStroke: 'rgba(255,255,255,0.48)',
    shineStrokeWidth: 3.2,
    secondaryStreakColor: 'rgba(255,255,255,0.16)',
    wallGradientStops: [
      { offset: '0%', color: 'rgba(255,255,255,0.34)' },
      { offset: '22%', color: 'rgba(255,255,255,0.08)' },
      { offset: '78%', color: 'rgba(255,255,255,0.04)' },
      { offset: '100%', color: 'rgba(255,255,255,0.24)' },
    ],
    shineGradientStops: [
      { offset: '0%', color: 'rgba(255,255,255,0.48)' },
      { offset: '50%', color: 'rgba(255,255,255,0.12)' },
      { offset: '100%', color: 'rgba(255,255,255,0.28)' },
    ],
    accentMark: 'none',
  },
  {
    id: 'frosted_quartz',
    category: 'water_bottle',
    name: 'Frosted Quartz',
    description: 'Soft satin-frosted glass rim that keeps every liquid hue bold.',
    unlockRule: { type: 'water_levels', count: 5 },
    unlockLabel: 'Complete 5 Water Sort Levels',
    interiorFill: 'rgba(18, 28, 56, 0.56)',
    wallStroke: 'rgba(226,232,240,0.62)',
    selectedStroke: 'rgba(186,230,253,0.98)',
    validTargetStroke: 'rgba(186,230,253,0.82)',
    lipFill: 'rgba(241, 245, 249, 0.28)',
    lipStroke: 'rgba(241,245,249,0.72)',
    shineStrokeWidth: 3.6,
    secondaryStreakColor: 'rgba(226,232,240,0.28)',
    wallGradientStops: [
      { offset: '0%', color: 'rgba(241,245,249,0.42)' },
      { offset: '22%', color: 'rgba(226,232,240,0.14)' },
      { offset: '78%', color: 'rgba(203,213,225,0.10)' },
      { offset: '100%', color: 'rgba(241,245,249,0.34)' },
    ],
    shineGradientStops: [
      { offset: '0%', color: 'rgba(255,255,255,0.60)' },
      { offset: '55%', color: 'rgba(226,232,240,0.22)' },
      { offset: '100%', color: 'rgba(255,255,255,0.38)' },
    ],
    accentMark: 'none',
  },
  {
    id: 'azure_borosilicate',
    category: 'water_bottle',
    name: 'Lab Borosilicate',
    description: 'Precision cyan-rimmed flask with subtle level graduation marks.',
    unlockRule: { type: 'total_stars', count: 15 },
    unlockLabel: 'Earn 15 Total Stars',
    interiorFill: 'rgba(8, 22, 46, 0.50)',
    wallStroke: 'rgba(125,211,252,0.62)',
    selectedStroke: 'rgba(56,189,248,1)',
    validTargetStroke: 'rgba(125,211,252,0.88)',
    lipFill: 'rgba(56, 189, 248, 0.22)',
    lipStroke: 'rgba(125,211,252,0.74)',
    shineStrokeWidth: 3.0,
    secondaryStreakColor: 'rgba(125,211,252,0.30)',
    wallGradientStops: [
      { offset: '0%', color: 'rgba(186,230,253,0.40)' },
      { offset: '22%', color: 'rgba(56,189,248,0.10)' },
      { offset: '78%', color: 'rgba(14,165,233,0.06)' },
      { offset: '100%', color: 'rgba(125,211,252,0.30)' },
    ],
    shineGradientStops: [
      { offset: '0%', color: 'rgba(224,242,254,0.62)' },
      { offset: '50%', color: 'rgba(56,189,248,0.18)' },
      { offset: '100%', color: 'rgba(186,230,253,0.36)' },
    ],
    accentMark: 'graduations',
    accentMarkColor: 'rgba(186,230,253,0.58)',
  },
  {
    id: 'gilded_vial',
    category: 'water_bottle',
    name: 'Gilded Vial',
    description: 'Warm champagne-gold lip and base trim celebrating mastery.',
    unlockRule: { type: 'mastery_tiers', tier: 'bronze', count: 6 },
    unlockLabel: 'Earn 6 Bronze Mastery Tiers',
    interiorFill: 'rgba(22, 18, 36, 0.52)',
    wallStroke: 'rgba(252,211,77,0.62)',
    selectedStroke: 'rgba(253,224,71,0.98)',
    validTargetStroke: 'rgba(252,211,77,0.85)',
    lipFill: 'rgba(251, 191, 36, 0.24)',
    lipStroke: 'rgba(253,230,138,0.84)',
    shineStrokeWidth: 3.1,
    secondaryStreakColor: 'rgba(253,230,138,0.28)',
    wallGradientStops: [
      { offset: '0%', color: 'rgba(254,243,199,0.40)' },
      { offset: '22%', color: 'rgba(251,191,36,0.09)' },
      { offset: '78%', color: 'rgba(245,158,11,0.05)' },
      { offset: '100%', color: 'rgba(252,211,77,0.30)' },
    ],
    shineGradientStops: [
      { offset: '0%', color: 'rgba(254,249,195,0.64)' },
      { offset: '50%', color: 'rgba(251,191,36,0.16)' },
      { offset: '100%', color: 'rgba(253,230,138,0.36)' },
    ],
    accentMark: 'gilded_base',
    accentMarkColor: 'rgba(253,224,71,0.72)',
  },
  {
    id: 'aurora_crystal',
    category: 'water_bottle',
    name: 'Aurora Crystal',
    description: 'Teal-to-violet luminous rim forged in Endless Water Sort.',
    unlockRule: { type: 'endless_best_streak', mode: 'water', count: 5 },
    unlockLabel: 'Reach a 5-Stage Water Endless Streak',
    interiorFill: 'rgba(10, 20, 44, 0.50)',
    wallStroke: 'rgba(94,234,212,0.66)',
    selectedStroke: 'rgba(167,139,250,0.98)',
    validTargetStroke: 'rgba(94,234,212,0.88)',
    lipFill: 'rgba(45, 212, 191, 0.22)',
    lipStroke: 'rgba(196,181,253,0.86)',
    shineStrokeWidth: 3.3,
    secondaryStreakColor: 'rgba(167,139,250,0.34)',
    wallGradientStops: [
      { offset: '0%', color: 'rgba(153,246,228,0.40)' },
      { offset: '26%', color: 'rgba(45,212,191,0.10)' },
      { offset: '76%', color: 'rgba(139,92,246,0.10)' },
      { offset: '100%', color: 'rgba(196,181,253,0.34)' },
    ],
    shineGradientStops: [
      { offset: '0%', color: 'rgba(204,251,241,0.64)' },
      { offset: '50%', color: 'rgba(167,139,250,0.22)' },
      { offset: '100%', color: 'rgba(153,246,228,0.40)' },
    ],
    accentMark: 'aurora_neck',
    accentMarkColor: 'rgba(196,181,253,0.72)',
  },
];

export const BALL_TUBE_STYLE_DEFINITIONS: BallTubeStyleItem[] = [
  {
    id: 'classic_tube',
    category: 'ball_tube',
    name: 'Classic Tube',
    description: 'Signature clear vertical glass tube with rolled rim.',
    unlockRule: { type: 'starter' },
    unlockLabel: 'Starter Appearance',
    interiorFill: 'rgba(12, 18, 44, 0.52)',
    wallStroke: 'rgba(255,255,255,0.44)',
    selectedStroke: 'rgba(216,180,254,0.95)',
    validTargetStroke: 'rgba(216,180,254,0.78)',
    lipFill: 'rgba(226, 232, 240, 0.16)',
    lipStroke: 'rgba(255,255,255,0.52)',
    streakColor: 'rgba(255,255,255,0.34)',
    wallGradientStops: [
      { offset: '0%', color: 'rgba(255,255,255,0.32)' },
      { offset: '25%', color: 'rgba(255,255,255,0.06)' },
      { offset: '78%', color: 'rgba(255,255,255,0.03)' },
      { offset: '100%', color: 'rgba(255,255,255,0.24)' },
    ],
    accentMark: 'none',
  },
  {
    id: 'smoked_quartz',
    category: 'ball_tube',
    name: 'Smoked Quartz',
    description: 'High-contrast slate glass cylinder that makes bright spheres pop.',
    unlockRule: { type: 'ball_levels', count: 5 },
    unlockLabel: 'Complete 5 Ball Sort Levels',
    interiorFill: 'rgba(9, 12, 26, 0.72)',
    wallStroke: 'rgba(203,213,225,0.58)',
    selectedStroke: 'rgba(226,232,240,0.98)',
    validTargetStroke: 'rgba(203,213,225,0.84)',
    lipFill: 'rgba(148, 163, 184, 0.24)',
    lipStroke: 'rgba(226,232,240,0.68)',
    streakColor: 'rgba(241,245,249,0.40)',
    wallGradientStops: [
      { offset: '0%', color: 'rgba(226,232,240,0.28)' },
      { offset: '25%', color: 'rgba(15,23,42,0.16)' },
      { offset: '78%', color: 'rgba(15,23,42,0.18)' },
      { offset: '100%', color: 'rgba(203,213,225,0.26)' },
    ],
    accentMark: 'none',
  },
  {
    id: 'violet_prism',
    category: 'ball_tube',
    name: 'Prism Tube',
    description: 'Amethyst-edged tube with delicate neck collar accent.',
    unlockRule: { type: 'total_stars', count: 15 },
    unlockLabel: 'Earn 15 Total Stars',
    interiorFill: 'rgba(22, 12, 46, 0.54)',
    wallStroke: 'rgba(216,180,254,0.64)',
    selectedStroke: 'rgba(232,121,249,0.98)',
    validTargetStroke: 'rgba(216,180,254,0.86)',
    lipFill: 'rgba(192, 132, 252, 0.24)',
    lipStroke: 'rgba(233,213,255,0.82)',
    streakColor: 'rgba(243,232,255,0.42)',
    wallGradientStops: [
      { offset: '0%', color: 'rgba(233,213,255,0.38)' },
      { offset: '25%', color: 'rgba(168,85,247,0.10)' },
      { offset: '78%', color: 'rgba(139,92,246,0.06)' },
      { offset: '100%', color: 'rgba(216,180,254,0.30)' },
    ],
    accentMark: 'neck_collar',
    accentMarkColor: 'rgba(233,213,255,0.66)',
  },
  {
    id: 'obsidian_bronze',
    category: 'ball_tube',
    name: 'Gilded Tube',
    description: 'Deep obsidian recess framed by refined bronze trim.',
    unlockRule: { type: 'mastery_tiers', tier: 'silver', count: 6 },
    unlockLabel: 'Earn 6 Silver Mastery Tiers',
    interiorFill: 'rgba(18, 14, 24, 0.62)',
    wallStroke: 'rgba(251,191,36,0.58)',
    selectedStroke: 'rgba(253,224,71,0.98)',
    validTargetStroke: 'rgba(251,191,36,0.82)',
    lipFill: 'rgba(245, 158, 11, 0.22)',
    lipStroke: 'rgba(253,230,138,0.82)',
    streakColor: 'rgba(254,243,199,0.38)',
    wallGradientStops: [
      { offset: '0%', color: 'rgba(254,243,199,0.36)' },
      { offset: '25%', color: 'rgba(245,158,11,0.08)' },
      { offset: '78%', color: 'rgba(217,119,6,0.05)' },
      { offset: '100%', color: 'rgba(251,191,36,0.28)' },
    ],
    accentMark: 'gilded_base',
    accentMarkColor: 'rgba(253,224,71,0.68)',
  },
  {
    id: 'nebula_glass',
    category: 'ball_tube',
    name: 'Nebula Glass',
    description: 'Cosmic indigo-magenta etched tube earned in Endless Ball Sort.',
    unlockRule: { type: 'endless_best_streak', mode: 'ball', count: 5 },
    unlockLabel: 'Reach a 5-Stage Ball Endless Streak',
    interiorFill: 'rgba(18, 10, 42, 0.56)',
    wallStroke: 'rgba(244,114,182,0.62)',
    selectedStroke: 'rgba(192,132,252,1)',
    validTargetStroke: 'rgba(244,114,182,0.86)',
    lipFill: 'rgba(236, 72, 153, 0.22)',
    lipStroke: 'rgba(249,168,212,0.86)',
    streakColor: 'rgba(251,207,232,0.40)',
    wallGradientStops: [
      { offset: '0%', color: 'rgba(251,207,232,0.38)' },
      { offset: '28%', color: 'rgba(236,72,153,0.09)' },
      { offset: '76%', color: 'rgba(99,102,241,0.10)' },
      { offset: '100%', color: 'rgba(196,181,253,0.34)' },
    ],
    accentMark: 'prism_ticks',
    accentMarkColor: 'rgba(249,168,212,0.58)',
  },
];

export const BALL_SKIN_DEFINITIONS: BallSkinItem[] = [
  {
    id: 'glossy_sphere',
    category: 'ball_skin',
    name: 'Glossy Sphere',
    description: 'Signature luminous 3D spheres with sharp specular sheen.',
    unlockRule: { type: 'starter' },
    unlockLabel: 'Starter Skin',
    gradientCx: '34%',
    gradientCy: '28%',
    gradientR: '68%',
    highlightCoreOpacity: 0.92,
    specHighlightOpacity: 0.68,
    specHighlightRx: 4.6,
    specHighlightRy: 2.8,
    rimStroke: 'rgba(255,255,255,0.22)',
    rimStrokeWidth: 0.8,
    overlayStyle: 'none',
  },
  {
    id: 'matte_ceramic',
    category: 'ball_skin',
    name: 'Matte Ceramic',
    description: 'Velvety low-glare finish for ultra-calm visual focus.',
    unlockRule: { type: 'ball_levels', count: 3 },
    unlockLabel: 'Complete 3 Ball Sort Levels',
    gradientCx: '38%',
    gradientCy: '30%',
    gradientR: '76%',
    highlightCoreOpacity: 0.38,
    specHighlightOpacity: 0.24,
    specHighlightRx: 4.0,
    specHighlightRy: 2.4,
    rimStroke: 'rgba(255,255,255,0.18)',
    rimStrokeWidth: 1.0,
    overlayStyle: 'matte',
  },
  {
    id: 'crystalline_orb',
    category: 'ball_skin',
    name: 'Faceted Crystal',
    description: 'Clean geometric diamond sheen inside every sphere.',
    unlockRule: { type: 'perfect_levels', count: 1 },
    unlockLabel: 'Earn 1 Perfect Level Badge',
    gradientCx: '32%',
    gradientCy: '26%',
    gradientR: '66%',
    highlightCoreOpacity: 0.95,
    specHighlightOpacity: 0.78,
    specHighlightRx: 4.4,
    specHighlightRy: 2.6,
    rimStroke: 'rgba(255,255,255,0.38)',
    rimStrokeWidth: 1.05,
    overlayStyle: 'faceted',
  },
  {
    id: 'ringed_marble',
    category: 'ball_skin',
    name: 'Equatorial Band',
    description: 'Crisp translucent satin band arcing gently across each sphere.',
    unlockRule: { type: 'mastery_tiers', tier: 'gold', count: 3 },
    unlockLabel: 'Earn 3 Gold Mastery Tiers',
    gradientCx: '34%',
    gradientCy: '28%',
    gradientR: '70%',
    highlightCoreOpacity: 0.85,
    specHighlightOpacity: 0.58,
    specHighlightRx: 4.5,
    specHighlightRy: 2.6,
    rimStroke: 'rgba(255,255,255,0.28)',
    rimStrokeWidth: 0.95,
    overlayStyle: 'equatorial_band',
  },
  {
    id: 'celestial_pearl',
    category: 'ball_skin',
    name: 'Pearl Luster',
    description: 'Soft dual-glint nacre pearl finish earned via Weekly Challenges.',
    unlockRule: { type: 'weekly_objectives_completed', count: 2 },
    unlockLabel: 'Complete 2 Weekly Challenge Objectives',
    gradientCx: '36%',
    gradientCy: '24%',
    gradientR: '72%',
    highlightCoreOpacity: 0.96,
    specHighlightOpacity: 0.74,
    specHighlightRx: 5.0,
    specHighlightRy: 2.9,
    rimStroke: 'rgba(255,255,255,0.46)',
    rimStrokeWidth: 1.2,
    overlayStyle: 'pearl_luster',
  },
];

export const GAMEPLAY_BACKGROUND_DEFINITIONS: GameplayBackgroundItem[] = [
  {
    id: 'theme_default',
    category: 'gameplay_bg',
    name: 'Theme Default',
    description: 'Matches your active Accent Theme backdrop naturally.',
    unlockRule: { type: 'starter' },
    unlockLabel: 'Starter Backdrop',
    boardPanelClass: '',
    previewClass:
      'bg-[radial-gradient(circle_at_22%_18%,rgba(99,102,241,0.30),transparent_58%),linear-gradient(155deg,rgba(15,23,42,0.88),rgba(9,13,32,0.92))]',
    borderAccentClass: '',
  },
  {
    id: 'deep_slate_focus',
    category: 'gameplay_bg',
    name: 'Focus Slate',
    description: 'Calm, high-contrast obsidian board canvas with minimal distraction.',
    unlockRule: { type: 'total_levels', count: 5 },
    unlockLabel: 'Complete 5 Total Levels',
    boardPanelClass:
      'bg-[linear-gradient(165deg,rgba(11,15,28,0.94),rgba(6,9,18,0.96))]',
    previewClass:
      'bg-[linear-gradient(165deg,rgba(15,23,42,0.94),rgba(6,9,18,0.98))]',
    borderAccentClass: 'border-slate-500/25',
  },
  {
    id: 'tidal_mist',
    category: 'gameplay_bg',
    name: 'Tidal Mist',
    description: 'Deep marine cyan radial vignette behind your bottles and tubes.',
    unlockRule: { type: 'water_levels', count: 10 },
    unlockLabel: 'Complete 10 Water Sort Levels',
    boardPanelClass:
      'bg-[radial-gradient(circle_at_20%_15%,rgba(14,165,233,0.20),transparent_55%),radial-gradient(circle_at_82%_85%,rgba(45,212,191,0.16),transparent_55%),linear-gradient(160deg,rgba(6,22,38,0.92),rgba(7,14,28,0.95))]',
    previewClass:
      'bg-[radial-gradient(circle_at_20%_15%,rgba(14,165,233,0.36),transparent_55%),radial-gradient(circle_at_82%_85%,rgba(45,212,191,0.24),transparent_55%),linear-gradient(160deg,#061626,#070e1c)]',
    borderAccentClass: 'border-sky-400/25',
  },
  {
    id: 'velvet_cosmos',
    category: 'gameplay_bg',
    name: 'Velvet Cosmos',
    description: 'Deep plum-indigo nebula wash designed for luminous spheres.',
    unlockRule: { type: 'ball_levels', count: 10 },
    unlockLabel: 'Complete 10 Ball Sort Levels',
    boardPanelClass:
      'bg-[radial-gradient(circle_at_22%_18%,rgba(168,85,247,0.20),transparent_56%),radial-gradient(circle_at_80%_84%,rgba(236,72,153,0.14),transparent_56%),linear-gradient(160deg,rgba(24,10,44,0.92),rgba(11,9,28,0.95))]',
    previewClass:
      'bg-[radial-gradient(circle_at_22%_18%,rgba(168,85,247,0.38),transparent_56%),radial-gradient(circle_at_80%_84%,rgba(236,72,153,0.24),transparent_56%),linear-gradient(160deg,#180a2c,#0b091c)]',
    borderAccentClass: 'border-purple-400/25',
  },
  {
    id: 'golden_sanctum',
    category: 'gameplay_bg',
    name: 'Aurora Dusk',
    description: 'Twilight emerald and soft horizon gold sheen earned via Weekly All-Clear.',
    unlockRule: { type: 'weekly_cycles_cleared', count: 1 },
    unlockLabel: 'Complete a Full Weekly Challenge (4/4)',
    boardPanelClass:
      'bg-[radial-gradient(circle_at_18%_16%,rgba(16,185,129,0.18),transparent_54%),radial-gradient(circle_at_85%_82%,rgba(251,191,36,0.15),transparent_54%),linear-gradient(160deg,rgba(8,26,30,0.92),rgba(16,14,26,0.95))]',
    previewClass:
      'bg-[radial-gradient(circle_at_18%_16%,rgba(16,185,129,0.34),transparent_54%),radial-gradient(circle_at_85%_82%,rgba(251,191,36,0.26),transparent_54%),linear-gradient(160deg,#081a1e,#100e1a)]',
    borderAccentClass: 'border-amber-300/25',
  },
];

export function getWaterBottleStyle(id?: string): WaterBottleStyleItem {
  return (
    WATER_BOTTLE_STYLE_DEFINITIONS.find((s) => s.id === id) ??
    WATER_BOTTLE_STYLE_DEFINITIONS[0]
  );
}

export function getBallTubeStyle(id?: string): BallTubeStyleItem {
  return (
    BALL_TUBE_STYLE_DEFINITIONS.find((s) => s.id === id) ??
    BALL_TUBE_STYLE_DEFINITIONS[0]
  );
}

export function getBallSkin(id?: string): BallSkinItem {
  return (
    BALL_SKIN_DEFINITIONS.find((s) => s.id === id) ??
    BALL_SKIN_DEFINITIONS[0]
  );
}

export function getGameplayBackground(id?: string): GameplayBackgroundItem {
  return (
    GAMEPLAY_BACKGROUND_DEFINITIONS.find((s) => s.id === id) ??
    GAMEPLAY_BACKGROUND_DEFINITIONS[0]
  );
}

export function getGameplayCosmeticsFromCustomization(
  customization?: Partial<ProfileCustomizationState> | null,
) {
  return {
    waterBottleStyle: getWaterBottleStyle(customization?.waterBottleStyleId),
    ballTubeStyle: getBallTubeStyle(customization?.ballTubeStyleId),
    ballSkin: getBallSkin(customization?.ballSkinId),
    gameplayBackground: getGameplayBackground(customization?.gameplayBackgroundId),
  };
}

export function getBoardPanelCosmeticClasses(gameplayBackgroundId?: string): string {
  const bg = getGameplayBackground(gameplayBackgroundId);
  if (bg.id === DEFAULT_GAMEPLAY_BACKGROUND_ID) return '';
  return `${bg.boardPanelClass} ${bg.borderAccentClass}`.trim();
}

export function getGameplayCosmeticsSnapshotFromProfile(profile?: PlayerProfile | null) {
  return getGameplayCosmeticsFromCustomization(profile?.customization);
}
