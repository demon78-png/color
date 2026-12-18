import { BOOSTER_DEFINITIONS } from '../economy/economyConfig';
import type { BoosterId } from '../types/economy';
import type { GameMode } from '../types/game';
import type { OnboardingState, PlayerProfile } from '../types/profile';

export type TutorialHighlightArea = 'board' | 'dock' | 'hud';

export interface TutorialStepDefinition {
  id: string;
  title: string;
  description: string;
  tip?: string;
  highlightArea: TutorialHighlightArea;
  highlightControls?: string[];
  accentBadge: string;
}

export interface ModeTutorialDefinition {
  mode: GameMode;
  title: string;
  subtitle: string;
  steps: readonly TutorialStepDefinition[];
}

export interface BoosterQuickReference {
  id: BoosterId;
  name: string;
  shortName: string;
  description: string;
  modeLabel: string;
}

export function createInitialOnboardingState(): OnboardingState {
  return {
    welcomeCompleted: false,
    welcomeSkipped: false,
    waterTutorialCompleted: false,
    ballTutorialCompleted: false,
  };
}

export function hasExistingGameplayProgress(profile: PlayerProfile): boolean {
  return (
    profile.statistics.totalLevelsCompleted > 0 ||
    profile.progression.water.highestUnlockedLevel > 1 ||
    profile.progression.ball.highestUnlockedLevel > 1 ||
    (profile.dailyChallenge?.totalCompleted ?? 0) > 0 ||
    (profile.xpProgression?.totalXp ?? 0) > 0
  );
}

export function sanitizeOnboardingState(
  raw: unknown,
  hasPriorProgress: boolean = false,
): OnboardingState {
  const baseline = createInitialOnboardingState();
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return {
      ...baseline,
      welcomeCompleted: hasPriorProgress,
    };
  }

  const record = raw as Record<string, unknown>;
  const welcomeCompleted =
    typeof record.welcomeCompleted === 'boolean'
      ? record.welcomeCompleted
      : hasPriorProgress;
  const welcomeSkipped =
    typeof record.welcomeSkipped === 'boolean' ? record.welcomeSkipped : false;
  const waterTutorialCompleted =
    typeof record.waterTutorialCompleted === 'boolean'
      ? record.waterTutorialCompleted
      : false;
  const ballTutorialCompleted =
    typeof record.ballTutorialCompleted === 'boolean'
      ? record.ballTutorialCompleted
      : false;

  return {
    welcomeCompleted,
    welcomeSkipped,
    waterTutorialCompleted,
    ballTutorialCompleted,
  };
}

export function shouldShowWelcomeOnboarding(
  profile: PlayerProfile,
  options: { autostart?: boolean } = {},
): boolean {
  if (options.autostart) {
    return false;
  }

  const onboarding = profile.onboarding;
  if (!onboarding) {
    return !hasExistingGameplayProgress(profile);
  }

  if (onboarding.welcomeCompleted || onboarding.welcomeSkipped) {
    return false;
  }

  return true;
}

export function shouldAutoOpenModeTutorial(
  profile: PlayerProfile,
  mode: GameMode,
  options: { autostart?: boolean } = {},
): boolean {
  if (options.autostart) {
    return false;
  }

  const onboarding = profile.onboarding;
  if (!onboarding) {
    return !hasExistingGameplayProgress(profile);
  }

  if (onboarding.welcomeSkipped) {
    return false;
  }

  return mode === 'water'
    ? !onboarding.waterTutorialCompleted
    : !onboarding.ballTutorialCompleted;
}

export function markWelcomeDismissed(
  state: OnboardingState | undefined,
  options: { skipped?: boolean } = {},
): OnboardingState {
  const current = state ?? createInitialOnboardingState();
  if (options.skipped) {
    return {
      ...current,
      welcomeSkipped: true,
    };
  }

  return {
    ...current,
    welcomeCompleted: true,
  };
}

export function markModeTutorialCompleted(
  state: OnboardingState | undefined,
  mode: GameMode,
): OnboardingState {
  const current = state ?? createInitialOnboardingState();
  if (mode === 'water') {
    return {
      ...current,
      waterTutorialCompleted: true,
    };
  }
  return {
    ...current,
    ballTutorialCompleted: true,
  };
}

export function resetOnboardingPrompts(): OnboardingState {
  return createInitialOnboardingState();
}

export const MODE_TUTORIALS: Record<GameMode, ModeTutorialDefinition> = {
  water: {
    mode: 'water',
    title: 'Water Sort Guide',
    subtitle: '5 quick steps to start pouring cleanly',
    steps: [
      {
        id: 'water_goal',
        title: 'Fill Each Bottle With One Color',
        description:
          'Your goal is to separate mixed liquid layers so every filled bottle holds a single pure color. Empty bottles give you room to reorganize.',
        tip: 'Complete a bottle cleanly and it seals with a subtle glow.',
        highlightArea: 'board',
        accentBadge: 'Objective',
      },
      {
        id: 'water_select',
        title: 'Tap to Select, Tap to Pour',
        description:
          'Tap any non-empty bottle to select its top liquid, then tap a destination bottle to pour. Tap the same bottle again to deselect it.',
        tip: 'Keyboard works too: press 1–0 or arrow keys + Enter/Space.',
        highlightArea: 'board',
        accentBadge: 'Selection',
      },
      {
        id: 'water_rules',
        title: 'Matching Top Colors Pour Together',
        description:
          'You can only pour into an empty bottle or onto the same top color with space available. All consecutive matching top layers pour together until full.',
        tip: 'Plan ahead so you do not trap colors underneath mismatches.',
        highlightArea: 'board',
        accentBadge: 'Pour Rules',
      },
      {
        id: 'water_boosters',
        title: 'Use Boosters When You Need Help',
        description:
          'Undo Move steps back cleanly. Smart Hint highlights a valid move toward victory. Extra Bottle adds an empty bottle (up to 2 per level).',
        tip: 'You start with free boosters and can buy more with earned coins anytime.',
        highlightArea: 'dock',
        highlightControls: [
          BOOSTER_DEFINITIONS.undo.shortName,
          BOOSTER_DEFINITIONS.hint.shortName,
          BOOSTER_DEFINITIONS.extra_bottle.shortName,
        ],
        accentBadge: 'Action Dock',
      },
      {
        id: 'water_controls',
        title: 'Restart Free & Pause Anytime',
        description:
          'Tap Restart at the bottom to reset the board free of charge, or open the Pause menu at the top left to switch levels, adjust settings, or replay this guide.',
        tip: 'Fewer moves earn up to 3 stars and extra XP on first clears.',
        highlightArea: 'hud',
        highlightControls: ['Pause Menu', 'Restart'],
        accentBadge: 'Navigation & Pace',
      },
    ],
  },
  ball: {
    mode: 'ball',
    title: 'Ball Sort Guide',
    subtitle: '5 quick steps to sort spheres cleanly',
    steps: [
      {
        id: 'ball_goal',
        title: 'Group Matching Spheres by Tube',
        description:
          'Sort colored spheres so every non-empty glass tube contains only one matching color from bottom to top.',
        tip: 'Empty tubes are temporary staging slots while you sort.',
        highlightArea: 'board',
        accentBadge: 'Objective',
      },
      {
        id: 'ball_select',
        title: 'Lift & Drop One Ball at a Time',
        description:
          'Tap a tube to lift its top ball, then tap another tube to drop it in. Unlike Water Sort liquids, only one top ball moves per turn.',
        tip: 'Tap the selected tube again or switch to another source tube before dropping.',
        highlightArea: 'board',
        accentBadge: 'Movement',
      },
      {
        id: 'ball_rules',
        title: 'Match the Top Ball or Use an Empty Tube',
        description:
          'A lifted ball can drop into an empty tube or onto a ball of the exact same color as long as the tube is not full.',
        tip: 'Enable Colorblind Symbols in Settings anytime to show letter markers on spheres.',
        highlightArea: 'board',
        accentBadge: 'Move Rules',
      },
      {
        id: 'ball_boosters',
        title: 'Undo, Smart Hint & Extra Tube',
        description:
          'Use Undo Move to reverse a drop, Smart Hint to spotlight a helpful move, or Extra Tube to add an empty sorting tube (up to 2 per level).',
        tip: 'Your current puzzle progress saves automatically between turns.',
        highlightArea: 'dock',
        highlightControls: [
          BOOSTER_DEFINITIONS.undo.shortName,
          BOOSTER_DEFINITIONS.hint.shortName,
          BOOSTER_DEFINITIONS.extra_tube.shortName,
        ],
        accentBadge: 'Action Dock',
      },
      {
        id: 'ball_controls',
        title: 'Restart Free & Pause Anytime',
        description:
          'Tap Restart to reset all spheres back to the opening layout for free, or open Pause at the top left to change levels, tune audio/haptics, or replay this guide.',
        tip: 'Watch the star pace counter below the board to aim for 3★ clears.',
        highlightArea: 'hud',
        highlightControls: ['Pause Menu', 'Restart'],
        accentBadge: 'Navigation & Pace',
      },
    ],
  },
};

export const BOOSTER_QUICK_GUIDES: readonly BoosterQuickReference[] = [
  {
    id: 'undo',
    name: BOOSTER_DEFINITIONS.undo.name,
    shortName: BOOSTER_DEFINITIONS.undo.shortName,
    description: BOOSTER_DEFINITIONS.undo.description,
    modeLabel: 'Both Modes',
  },
  {
    id: 'hint',
    name: BOOSTER_DEFINITIONS.hint.name,
    shortName: BOOSTER_DEFINITIONS.hint.shortName,
    description: BOOSTER_DEFINITIONS.hint.description,
    modeLabel: 'Both Modes',
  },
  {
    id: 'extra_bottle',
    name: BOOSTER_DEFINITIONS.extra_bottle.name,
    shortName: BOOSTER_DEFINITIONS.extra_bottle.shortName,
    description: BOOSTER_DEFINITIONS.extra_bottle.description,
    modeLabel: 'Water Sort',
  },
  {
    id: 'extra_tube',
    name: BOOSTER_DEFINITIONS.extra_tube.name,
    shortName: BOOSTER_DEFINITIONS.extra_tube.shortName,
    description: BOOSTER_DEFINITIONS.extra_tube.description,
    modeLabel: 'Ball Sort',
  },
];
