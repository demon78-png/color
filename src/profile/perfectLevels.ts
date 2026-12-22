import { getTotalLevelsForMode } from '../progression/levelCatalog';
import type { GameMode } from '../types/game';
import type { LevelProgressRecord, LevelStarRating } from '../types/level';
import type { PlayerProfile } from '../types/profile';

/**
 * Tracks whether any assisting booster was actually used during the current
 * attempt. Restarting or loading a new level resets all flags to false.
 */
export interface RunIntegrityFlags {
  usedUndo: boolean;
  usedHint: boolean;
  usedExtra: boolean;
}

export type RunIntegrityFlagKey = 'undo' | 'hint' | 'extra';

export interface PerfectLevelCheckInput {
  starsEarned: LevelStarRating;
  movesUsed: number;
  parMoves: number;
  flags?: Partial<RunIntegrityFlags> | null;
  extraContainersAdded?: number;
}

export interface PerfectLevelEvaluation {
  achievedThisRun: boolean;
  isNewlyPerfect: boolean;
  alreadyPerfect: boolean;
  nextPerfect: boolean;
  nextPerfectAchievedAtIso: string | null;
  missedReasons: string[];
}

export interface PerfectLevelsSummary {
  waterCount: number;
  ballCount: number;
  totalCount: number;
  waterLevels: number[];
  ballLevels: number[];
}

export function createCleanRunIntegrityFlags(): RunIntegrityFlags {
  return {
    usedUndo: false,
    usedHint: false,
    usedExtra: false,
  };
}

export function hasAnyIntegrityFlag(
  flags?: Partial<RunIntegrityFlags> | null,
): boolean {
  if (!flags) return false;
  return Boolean(flags.usedUndo || flags.usedHint || flags.usedExtra);
}

/**
 * Sanitizes persisted run-integrity flags and enforces `usedExtra: true` if
 * the board state already shows extra containers added.
 */
export function sanitizeRunIntegrityFlags(
  raw: unknown,
  extraContainersAdded: number = 0,
): RunIntegrityFlags {
  const rec =
    typeof raw === 'object' && raw !== null && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};
  const hasExtraOnBoard =
    typeof extraContainersAdded === 'number' &&
    Number.isFinite(extraContainersAdded) &&
    extraContainersAdded > 0;
  return {
    usedUndo: rec.usedUndo === true,
    usedHint: rec.usedHint === true,
    usedExtra: rec.usedExtra === true || hasExtraOnBoard,
  };
}

export function markRunIntegrityFlag(
  flags: RunIntegrityFlags,
  key: RunIntegrityFlagKey,
): RunIntegrityFlags {
  if (key === 'undo') {
    return flags.usedUndo ? flags : { ...flags, usedUndo: true };
  }
  if (key === 'hint') {
    return flags.usedHint ? flags : { ...flags, usedHint: true };
  }
  return flags.usedExtra ? flags : { ...flags, usedExtra: true };
}

/**
 * Returns true if the active attempt has not used Undo, Hint, or Extra container yet.
 */
export function isRunEligibleForPerfect(
  flags?: Partial<RunIntegrityFlags> | null,
  extraContainersAdded: number = 0,
): boolean {
  if (extraContainersAdded > 0) return false;
  return !hasAnyIntegrityFlag(flags);
}

/**
 * Lists human-readable reasons why a run did not qualify for a Perfect Level badge.
 * Returns an empty array when the run satisfies all Perfect Level criteria.
 */
export function getPerfectMissedReasons(
  input: PerfectLevelCheckInput,
): string[] {
  const reasons: string[] = [];
  const hasTrackedFlags =
    input.flags !== undefined && input.flags !== null && typeof input.flags === 'object';

  if (!hasTrackedFlags) {
    reasons.push('Run integrity not tracked');
    return reasons;
  }

  const safeExtra =
    typeof input.extraContainersAdded === 'number' &&
    Number.isFinite(input.extraContainersAdded)
      ? Math.max(0, Math.floor(input.extraContainersAdded))
      : 0;

  if (input.starsEarned !== 3 || input.movesUsed > input.parMoves) {
    reasons.push('Finish with 3★ (at or under par)');
  }
  if (input.flags?.usedUndo) {
    reasons.push('Used Undo');
  }
  if (input.flags?.usedHint) {
    reasons.push('Used Hint');
  }
  if (input.flags?.usedExtra || safeExtra > 0) {
    reasons.push('Used Extra container');
  }

  return reasons;
}

/**
 * Authoritative Perfect Level check:
 * 1. Explicit run-integrity tracking was provided (never fabricated for untracked/legacy calls)
 * 2. Level earned 3 stars (`movesUsed <= parMoves`)
 * 3. No Undo, Hint, or Extra container was used during the run.
 */
export function isPerfectLevelClear(input: PerfectLevelCheckInput): boolean {
  return getPerfectMissedReasons(input).length === 0;
}

/**
 * Checks whether a saved level record genuinely holds a Perfect Level badge.
 */
export function isLevelPerfect(
  record: Pick<LevelProgressRecord, 'completed' | 'perfect'> | null | undefined,
): boolean {
  return Boolean(record && record.completed === true && record.perfect === true);
}

/**
 * Evaluates a completed run against the previous level record without ever
 * revoking an already-earned Perfect Level badge on later imperfect replays.
 */
export function evaluatePerfectLevelUpdate(
  prevRecord: Pick<LevelProgressRecord, 'completed' | 'perfect' | 'perfectAchievedAtIso'>,
  input: PerfectLevelCheckInput,
  nowIso: string = new Date().toISOString(),
): PerfectLevelEvaluation {
  const alreadyPerfect = isLevelPerfect(prevRecord);
  const missedReasons = getPerfectMissedReasons(input);
  const achievedThisRun = missedReasons.length === 0;
  const isNewlyPerfect = achievedThisRun && !alreadyPerfect;
  const nextPerfect = alreadyPerfect || achievedThisRun;
  const nextPerfectAchievedAtIso = alreadyPerfect
    ? typeof prevRecord.perfectAchievedAtIso === 'string'
      ? prevRecord.perfectAchievedAtIso
      : null
    : achievedThisRun
      ? nowIso
      : null;

  return {
    achievedThisRun,
    isNewlyPerfect,
    alreadyPerfect,
    nextPerfect,
    nextPerfectAchievedAtIso,
    missedReasons,
  };
}

/**
 * Returns sorted, valid level numbers holding a Perfect Level badge for one mode.
 */
export function getPerfectLevelsForMode(
  profile: Pick<PlayerProfile, 'progression'>,
  mode: GameMode,
): number[] {
  const maxLevels = getTotalLevelsForMode(mode);
  const records = profile.progression?.[mode]?.records ?? {};
  const list: number[] = [];

  for (const record of Object.values(records)) {
    if (!record || !isLevelPerfect(record)) continue;
    if (
      Number.isInteger(record.levelNumber) &&
      record.levelNumber >= 1 &&
      record.levelNumber <= maxLevels
    ) {
      list.push(record.levelNumber);
    }
  }

  return list.sort((a, b) => a - b);
}

export function countPerfectLevelsForMode(
  profile: Pick<PlayerProfile, 'progression'>,
  mode: GameMode,
): number {
  return getPerfectLevelsForMode(profile, mode).length;
}

export function getTotalPerfectLevelsCount(
  profile: Pick<PlayerProfile, 'progression'>,
): number {
  return (
    countPerfectLevelsForMode(profile, 'water') +
    countPerfectLevelsForMode(profile, 'ball')
  );
}

export function getPerfectLevelsSummary(
  profile: Pick<PlayerProfile, 'progression'>,
): PerfectLevelsSummary {
  const waterLevels = getPerfectLevelsForMode(profile, 'water');
  const ballLevels = getPerfectLevelsForMode(profile, 'ball');
  return {
    waterCount: waterLevels.length,
    ballCount: ballLevels.length,
    totalCount: waterLevels.length + ballLevels.length,
    waterLevels,
    ballLevels,
  };
}

/**
 * Compact label for why a run is no longer eligible for a Perfect Level badge.
 */
export function formatDisqualifiedFlagsLabel(
  flags?: Partial<RunIntegrityFlags> | null,
  extraContainersAdded: number = 0,
): string {
  const used: string[] = [];
  if (flags?.usedUndo) used.push('Undo');
  if (flags?.usedHint) used.push('Hint');
  if (flags?.usedExtra || extraContainersAdded > 0) used.push('Extra');
  if (used.length === 0) return 'Clean run';
  return `Used ${used.join(', ')}`;
}
