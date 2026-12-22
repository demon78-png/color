import {
  getDifficultyTierForLevel,
  LEVEL_DIFFICULTY_RANGES,
} from '../game/level-generation/difficultyConfig';
import { getLevelProgress, getTotalLevelsForMode, isLevelPlayable } from './levelCatalog';
import type { GameMode } from '../types/game';
import type {
  DifficultyCategory,
  LevelStarRating,
  ModeProgressionState,
} from '../types/level';

export interface DifficultyTierDisplayMeta {
  id: DifficultyCategory;
  label: string;
  rangeLabel: string;
  minLevel: number;
  maxLevel: number;
  accentBarClass: string;
  activeBorderClass: string;
  activeTextClass: string;
}

export const DIFFICULTY_TIER_META: readonly DifficultyTierDisplayMeta[] = [
  {
    id: 'beginner',
    label: 'Beginner',
    rangeLabel: '1–20',
    ...LEVEL_DIFFICULTY_RANGES.beginner,
    accentBarClass: 'bg-gradient-to-r from-emerald-400 to-teal-300',
    activeBorderClass: 'border-emerald-400/55 bg-emerald-500/18',
    activeTextClass: 'text-emerald-200',
  },
  {
    id: 'easy',
    label: 'Easy',
    rangeLabel: '21–80',
    ...LEVEL_DIFFICULTY_RANGES.easy,
    accentBarClass: 'bg-gradient-to-r from-sky-400 to-cyan-300',
    activeBorderClass: 'border-sky-400/55 bg-sky-500/18',
    activeTextClass: 'text-sky-200',
  },
  {
    id: 'medium',
    label: 'Medium',
    rangeLabel: '81–180',
    ...LEVEL_DIFFICULTY_RANGES.medium,
    accentBarClass: 'bg-gradient-to-r from-indigo-400 to-blue-400',
    activeBorderClass: 'border-indigo-400/55 bg-indigo-500/22',
    activeTextClass: 'text-indigo-200',
  },
  {
    id: 'hard',
    label: 'Hard',
    rangeLabel: '181–320',
    ...LEVEL_DIFFICULTY_RANGES.hard,
    accentBarClass: 'bg-gradient-to-r from-purple-400 to-violet-400',
    activeBorderClass: 'border-purple-400/55 bg-purple-500/20',
    activeTextClass: 'text-purple-200',
  },
  {
    id: 'expert',
    label: 'Expert',
    rangeLabel: '321–430',
    ...LEVEL_DIFFICULTY_RANGES.expert,
    accentBarClass: 'bg-gradient-to-r from-fuchsia-400 to-pink-400',
    activeBorderClass: 'border-fuchsia-400/55 bg-fuchsia-500/18',
    activeTextClass: 'text-fuchsia-200',
  },
  {
    id: 'master',
    label: 'Master',
    rangeLabel: '431–500',
    ...LEVEL_DIFFICULTY_RANGES.master,
    accentBarClass: 'bg-gradient-to-r from-amber-400 to-orange-400',
    activeBorderClass: 'border-amber-400/55 bg-amber-500/18',
    activeTextClass: 'text-amber-200',
  },
];

export interface DifficultyTierSummary extends DifficultyTierDisplayMeta {
  totalLevels: number;
  completedCount: number;
  unlockedCount: number;
  starsEarned: number;
  maxStars: number;
  threeStarCount: number;
  completionPercent: number;
  isUnlocked: boolean;
  isCompleted: boolean;
  containsCurrentLevel: boolean;
}

export type LevelCardVisualState = 'current' | 'completed' | 'unlocked' | 'locked';

export interface LevelCardDescriptor {
  levelNumber: number;
  difficulty: DifficultyCategory;
  state: LevelCardVisualState;
  unlocked: boolean;
  completed: boolean;
  playable: boolean;
  canEnter: boolean;
  isCurrent: boolean;
  stars: LevelStarRating;
  bestMoves: number | null;
  perfect?: boolean;
}

export interface LevelPageSummary {
  pageIndex: number;
  startLevel: number;
  endLevel: number;
  label: string;
  totalOnPage: number;
  unlockedOnPage: number;
  completedOnPage: number;
  starsOnPage: number;
  hasCurrentLevel: boolean;
}

export type LevelJumpParseResult =
  | { valid: true; levelNumber: number }
  | { valid: false; message: string };

export function getDifficultyTierSummaries(
  progression: ModeProgressionState,
): DifficultyTierSummary[] {
  const totalConfigured = Math.max(
    1,
    progression.totalConfiguredLevels || getTotalLevelsForMode(progression.mode),
  );

  return DIFFICULTY_TIER_META.map((meta) => {
    const clampedMax = Math.min(meta.maxLevel, totalConfigured);
    const totalLevels = Math.max(0, clampedMax - meta.minLevel + 1);
    let completedCount = 0;
    let starsEarned = 0;
    let threeStarCount = 0;

    for (let lvl = meta.minLevel; lvl <= clampedMax; lvl += 1) {
      const record = getLevelProgress(progression, lvl);
      if (record.completed) {
        completedCount += 1;
        if (record.stars === 3) {
          threeStarCount += 1;
        }
      }
      starsEarned += record.stars;
    }

    const unlockedCount = Math.max(
      0,
      Math.min(progression.highestUnlockedLevel, clampedMax) - meta.minLevel + 1,
    );
    const maxStars = totalLevels * 3;
    const completionPercent =
      totalLevels > 0 ? Math.round((completedCount / totalLevels) * 100) : 0;

    return {
      ...meta,
      totalLevels,
      completedCount,
      unlockedCount,
      starsEarned,
      maxStars,
      threeStarCount,
      completionPercent,
      isUnlocked: progression.highestUnlockedLevel >= meta.minLevel,
      isCompleted: totalLevels > 0 && completedCount === totalLevels,
      containsCurrentLevel:
        progression.currentLevel >= meta.minLevel && progression.currentLevel <= clampedMax,
    };
  });
}

export function getLevelCardDescriptor(
  progression: ModeProgressionState,
  mode: GameMode,
  levelNumber: number,
): LevelCardDescriptor {
  const record = getLevelProgress(progression, levelNumber);
  const difficulty = getDifficultyTierForLevel(levelNumber);
  const playable = isLevelPlayable(mode, levelNumber);
  const canEnter = record.unlocked && playable;
  const isCurrent = canEnter && levelNumber === progression.currentLevel;

  let state: LevelCardVisualState = 'locked';
  if (isCurrent) {
    state = 'current';
  } else if (canEnter && record.completed) {
    state = 'completed';
  } else if (canEnter) {
    state = 'unlocked';
  }

  return {
    levelNumber,
    difficulty,
    state,
    unlocked: record.unlocked,
    completed: record.completed,
    playable,
    canEnter,
    isCurrent,
    stars: record.stars,
    bestMoves: record.bestMoves,
    perfect: record.completed && record.perfect === true,
  };
}

export function getLevelPageSummaries(
  progression: ModeProgressionState,
  levelsPerPage: number = 50,
): LevelPageSummary[] {
  const totalLevels = Math.max(1, progression.totalConfiguredLevels);
  const safePerPage = Math.max(1, Math.floor(levelsPerPage));
  const totalPages = Math.ceil(totalLevels / safePerPage);
  const pages: LevelPageSummary[] = [];

  for (let pageIndex = 0; pageIndex < totalPages; pageIndex += 1) {
    const startLevel = pageIndex * safePerPage + 1;
    const endLevel = Math.min(totalLevels, startLevel + safePerPage - 1);
    const totalOnPage = endLevel - startLevel + 1;
    let unlockedOnPage = 0;
    let completedOnPage = 0;
    let starsOnPage = 0;

    for (let lvl = startLevel; lvl <= endLevel; lvl += 1) {
      const record = getLevelProgress(progression, lvl);
      if (record.unlocked) {
        unlockedOnPage += 1;
      }
      if (record.completed) {
        completedOnPage += 1;
      }
      starsOnPage += record.stars;
    }

    pages.push({
      pageIndex,
      startLevel,
      endLevel,
      label: `${startLevel}–${endLevel}`,
      totalOnPage,
      unlockedOnPage,
      completedOnPage,
      starsOnPage,
      hasCurrentLevel:
        progression.currentLevel >= startLevel && progression.currentLevel <= endLevel,
    });
  }

  return pages;
}

export function resolveActiveTierForPage(
  pageStart: number,
  pageEnd: number,
  preferredTier: DifficultyCategory | null,
  currentLevel: number,
): DifficultyCategory {
  if (preferredTier) {
    const preferredRange = LEVEL_DIFFICULTY_RANGES[preferredTier];
    if (pageStart <= preferredRange.maxLevel && pageEnd >= preferredRange.minLevel) {
      return preferredTier;
    }
  }

  if (currentLevel >= pageStart && currentLevel <= pageEnd) {
    return getDifficultyTierForLevel(currentLevel);
  }

  return getDifficultyTierForLevel(pageStart);
}

export function parseLevelJumpInput(
  rawValue: string,
  totalLevels: number,
): LevelJumpParseResult {
  const trimmed = rawValue.trim();
  if (!trimmed) {
    return {
      valid: false,
      message: `Enter a level number from 1 to ${totalLevels}.`,
    };
  }
  if (!/^\d+$/.test(trimmed)) {
    return {
      valid: false,
      message: `Use whole numbers between 1 and ${totalLevels}.`,
    };
  }
  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isFinite(parsed) || parsed < 1 || parsed > totalLevels) {
    return {
      valid: false,
      message: `Level ${trimmed} is out of range (1–${totalLevels}).`,
    };
  }
  return {
    valid: true,
    levelNumber: parsed,
  };
}
