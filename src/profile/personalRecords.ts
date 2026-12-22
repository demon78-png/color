import { getValidatedManifestEntry } from '../game/level-generation/validatedManifest';
import type { GameMode } from '../types/game';
import type { LevelProgressRecord, LevelStarRating } from '../types/level';
import type {
  PersonalRecordEntry,
  PersonalRecordMetric,
  PlayerProfile,
} from '../types/profile';

export const MAX_RECENT_RECORDS = 20;

export interface PersonalRecordEvaluation {
  isFirstRecord: boolean;
  isNewBestMoves: boolean;
  isNewBestTime: boolean;
  previousBestMoves: number | null;
  previousBestTimeSeconds: number | null;
  nextBestMoves: number;
  nextBestTimeSeconds: number | null;
  metric: PersonalRecordMetric | null;
}

export interface LevelPersonalRecordItem {
  mode: GameMode;
  levelNumber: number;
  stars: 1 | 2 | 3;
  bestMoves: number;
  parMoves: number | null;
  parDelta: number | null;
  bestTimeSeconds: number | null;
  completionCount: number;
  completedAtIso: string | null;
  bestMovesAchievedAtIso: string | null;
  bestTimeAchievedAtIso: string | null;
  lastCompletedAtIso: string | null;
  perfect?: boolean;
}

export interface ModePersonalRecordsSummary {
  mode: GameMode;
  completedLevelsCount: number;
  timedLevelsCount: number;
  perfectLevelsCount: number;
  totalRecordedCompletions: number;
  fastestCompletion: LevelPersonalRecordItem | null;
  fewestMoves: LevelPersonalRecordItem | null;
  bestPerformance: LevelPersonalRecordItem | null;
  levelRecords: LevelPersonalRecordItem[];
}

export interface PersonalRecordsDashboardSummary {
  water: ModePersonalRecordsSummary;
  ball: ModePersonalRecordsSummary;
  recentRecords: PersonalRecordEntry[];
  totalLevelsWithRecords: number;
  totalTimedLevels: number;
}

/**
 * Sanitizes an active-play completion duration in whole seconds.
 * Returns null for missing, non-finite, zero, or negative inputs so invalid
 * or untracked data is never stored as a fake 0s record.
 */
export function sanitizeRecordTimeSeconds(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return null;
  }
  const whole = Math.floor(value);
  if (whole < 1) {
    return null;
  }
  return whole;
}

/**
 * Converts active elapsed milliseconds from the gameplay timer into whole seconds.
 * Only positive elapsed runs return a time value (clamped to >= 1s for sub-second clears).
 */
export function elapsedMsToRecordSeconds(elapsedMs: number | null | undefined): number | null {
  if (typeof elapsedMs !== 'number' || !Number.isFinite(elapsedMs) || elapsedMs <= 0) {
    return null;
  }
  return Math.max(1, Math.floor(elapsedMs / 1000));
}

function sanitizePositiveMoves(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return null;
  }
  const whole = Math.floor(value);
  return whole >= 1 ? whole : null;
}

function sanitizeValidStars(value: unknown): 1 | 2 | 3 | null {
  if (value === 1 || value === 2 || value === 3) {
    return value;
  }
  return null;
}

/**
 * Evaluates whether a genuine completed run sets a first record or improves
 * previous best moves and/or fastest active time. Ties NEVER overwrite earlier
 * records or trigger new-record indicators.
 */
export function evaluatePersonalRecordUpdate(
  prev: Pick<LevelProgressRecord, 'completed' | 'bestMoves' | 'bestTimeSeconds'>,
  movesUsed: number,
  timeSecondsRaw: number | null | undefined,
): PersonalRecordEvaluation {
  const safeMoves = Math.max(1, Math.floor(movesUsed));
  const safeTime = sanitizeRecordTimeSeconds(timeSecondsRaw);
  const previousBestMoves = sanitizePositiveMoves(prev.bestMoves);
  const previousBestTimeSeconds = sanitizeRecordTimeSeconds(prev.bestTimeSeconds);

  const isFirstRecord = !prev.completed;
  const isNewBestMoves = previousBestMoves === null || safeMoves < previousBestMoves;
  const isNewBestTime =
    safeTime !== null &&
    (previousBestTimeSeconds === null || safeTime < previousBestTimeSeconds);

  const nextBestMoves = isNewBestMoves ? safeMoves : (previousBestMoves as number);
  const nextBestTimeSeconds = isNewBestTime ? safeTime : previousBestTimeSeconds;

  let metric: PersonalRecordMetric | null = null;
  if (isNewBestMoves && isNewBestTime) {
    metric = 'both';
  } else if (isNewBestMoves) {
    metric = 'fewest_moves';
  } else if (isNewBestTime) {
    metric = 'fastest_time';
  }

  return {
    isFirstRecord,
    isNewBestMoves,
    isNewBestTime,
    previousBestMoves,
    previousBestTimeSeconds,
    nextBestMoves,
    nextBestTimeSeconds,
    metric,
  };
}

/**
 * Appends a new personal-record entry deterministically, avoiding duplicates
 * for the same mode/level/metric/timestamp and capping history length.
 */
export function appendPersonalRecordEntry(
  existing: readonly PersonalRecordEntry[] | undefined,
  entry: PersonalRecordEntry,
): PersonalRecordEntry[] {
  const list = Array.isArray(existing) ? existing : [];
  if (list.some((item) => item.id === entry.id)) {
    return list.slice(0, MAX_RECENT_RECORDS);
  }
  return [entry, ...list].slice(0, MAX_RECENT_RECORDS);
}

/**
 * Deterministic comparator for Best Personal Performance derived strictly
 * from genuine gameplay data (no invented score):
 * 1. Highest star rating earned (3★ > 2★ > 1★)
 * 2. Smallest move delta relative to level parMoves (bestMoves - parMoves)
 * 3. Fewest raw moves (bestMoves)
 * 4. Fastest active clear time (bestTimeSeconds, timed beats untimed)
 * 5. Lowest levelNumber (deterministic tie-breaker)
 */
export function compareBestPerformance(
  a: LevelPersonalRecordItem,
  b: LevelPersonalRecordItem,
): number {
  if (a.stars !== b.stars) {
    return b.stars - a.stars;
  }

  const aHasPar = a.parDelta !== null;
  const bHasPar = b.parDelta !== null;
  if (aHasPar && bHasPar && a.parDelta !== b.parDelta) {
    return (a.parDelta as number) - (b.parDelta as number);
  }

  if (a.bestMoves !== b.bestMoves) {
    return a.bestMoves - b.bestMoves;
  }

  const aTime = a.bestTimeSeconds;
  const bTime = b.bestTimeSeconds;
  if (aTime !== null && bTime !== null && aTime !== bTime) {
    return aTime - bTime;
  }
  if (aTime !== null && bTime === null) return -1;
  if (aTime === null && bTime !== null) return 1;

  return a.levelNumber - b.levelNumber;
}

export function compareFastestCompletion(
  a: LevelPersonalRecordItem,
  b: LevelPersonalRecordItem,
): number {
  const aTime = a.bestTimeSeconds;
  const bTime = b.bestTimeSeconds;
  if (aTime !== null && bTime !== null && aTime !== bTime) {
    return aTime - bTime;
  }
  if (aTime !== null && bTime === null) return -1;
  if (aTime === null && bTime !== null) return 1;
  if (a.bestMoves !== b.bestMoves) return a.bestMoves - b.bestMoves;
  return a.levelNumber - b.levelNumber;
}

export function compareFewestMoves(
  a: LevelPersonalRecordItem,
  b: LevelPersonalRecordItem,
): number {
  if (a.bestMoves !== b.bestMoves) {
    return a.bestMoves - b.bestMoves;
  }
  const aTime = a.bestTimeSeconds;
  const bTime = b.bestTimeSeconds;
  if (aTime !== null && bTime !== null && aTime !== bTime) {
    return aTime - bTime;
  }
  if (aTime !== null && bTime === null) return -1;
  if (aTime === null && bTime !== null) return 1;
  return a.levelNumber - b.levelNumber;
}

function getSafeParMoves(mode: GameMode, levelNumber: number): number | null {
  const entry = getValidatedManifestEntry(mode, levelNumber);
  if (entry && typeof entry.parMoves === 'number' && Number.isFinite(entry.parMoves)) {
    return entry.parMoves;
  }
  return null;
}

export function computeModePersonalRecords(
  profile: PlayerProfile,
  mode: GameMode,
): ModePersonalRecordsSummary {
  const recordsMap = profile.progression?.[mode]?.records ?? {};
  const levelRecords: LevelPersonalRecordItem[] = [];
  let totalRecordedCompletions = 0;

  for (const rawRec of Object.values(recordsMap)) {
    if (!rawRec || !rawRec.completed) continue;
    const bestMoves = sanitizePositiveMoves(rawRec.bestMoves);
    if (bestMoves === null) continue;

    const validStars = (sanitizeValidStars(rawRec.stars) ?? 1) as 1 | 2 | 3;
    const bestTimeSeconds = sanitizeRecordTimeSeconds(rawRec.bestTimeSeconds);
    const parMoves = getSafeParMoves(mode, rawRec.levelNumber);
    const parDelta = parMoves !== null ? bestMoves - parMoves : null;
    const completionCount =
      typeof rawRec.completionCount === 'number' &&
      Number.isInteger(rawRec.completionCount) &&
      rawRec.completionCount >= 1
        ? rawRec.completionCount
        : 1;

    totalRecordedCompletions += completionCount;

    levelRecords.push({
      mode,
      levelNumber: rawRec.levelNumber,
      stars: validStars,
      bestMoves,
      parMoves,
      parDelta,
      bestTimeSeconds,
      completionCount,
      completedAtIso:
        typeof rawRec.completedAtIso === 'string' ? rawRec.completedAtIso : null,
      bestMovesAchievedAtIso:
        typeof rawRec.bestMovesAchievedAtIso === 'string'
          ? rawRec.bestMovesAchievedAtIso
          : typeof rawRec.completedAtIso === 'string'
            ? rawRec.completedAtIso
            : null,
      bestTimeAchievedAtIso:
        typeof rawRec.bestTimeAchievedAtIso === 'string'
          ? rawRec.bestTimeAchievedAtIso
          : null,
      lastCompletedAtIso:
        typeof rawRec.lastCompletedAtIso === 'string'
          ? rawRec.lastCompletedAtIso
          : typeof rawRec.completedAtIso === 'string'
            ? rawRec.completedAtIso
            : null,
      perfect: rawRec.perfect === true,
    });
  }

  levelRecords.sort((a, b) => a.levelNumber - b.levelNumber);

  const timedRecords = levelRecords.filter((rec) => rec.bestTimeSeconds !== null);
  const perfectLevelsCount = levelRecords.filter((rec) => rec.perfect === true).length;
  const fastestCompletion =
    timedRecords.length > 0
      ? [...timedRecords].sort(compareFastestCompletion)[0]
      : null;
  const fewestMoves =
    levelRecords.length > 0
      ? [...levelRecords].sort(compareFewestMoves)[0]
      : null;
  const bestPerformance =
    levelRecords.length > 0
      ? [...levelRecords].sort(compareBestPerformance)[0]
      : null;

  return {
    mode,
    completedLevelsCount: levelRecords.length,
    timedLevelsCount: timedRecords.length,
    perfectLevelsCount,
    totalRecordedCompletions,
    fastestCompletion,
    fewestMoves,
    bestPerformance,
    levelRecords,
  };
}

export function sanitizePersonalRecordEntry(raw: unknown): PersonalRecordEntry | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return null;
  }
  const rec = raw as Record<string, unknown>;
  if (typeof rec.id !== 'string' || rec.id.trim().length === 0) {
    return null;
  }
  if (rec.mode !== 'water' && rec.mode !== 'ball') {
    return null;
  }
  if (
    typeof rec.levelNumber !== 'number' ||
    !Number.isInteger(rec.levelNumber) ||
    rec.levelNumber < 1 ||
    rec.levelNumber > 500
  ) {
    return null;
  }
  if (
    rec.metric !== 'fastest_time' &&
    rec.metric !== 'fewest_moves' &&
    rec.metric !== 'both'
  ) {
    return null;
  }
  const moves = sanitizePositiveMoves(rec.moves);
  if (moves === null) {
    return null;
  }
  const stars = sanitizeValidStars(rec.stars);
  if (stars === null) {
    return null;
  }
  if (typeof rec.achievedAtIso !== 'string' || Number.isNaN(Date.parse(rec.achievedAtIso))) {
    return null;
  }
  const timeSeconds = sanitizeRecordTimeSeconds(rec.timeSeconds);
  if (rec.metric === 'fastest_time' && timeSeconds === null) {
    return null;
  }

  return {
    id: rec.id.trim(),
    mode: rec.mode,
    levelNumber: rec.levelNumber,
    metric: rec.metric === 'both' && timeSeconds === null ? 'fewest_moves' : rec.metric,
    moves,
    timeSeconds,
    stars: stars as 1 | 2 | 3,
    achievedAtIso: rec.achievedAtIso,
    isFirstRecord: typeof rec.isFirstRecord === 'boolean' ? rec.isFirstRecord : undefined,
  };
}

export function sanitizeRecentRecords(raw: unknown): PersonalRecordEntry[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const seen = new Set<string>();
  const clean: PersonalRecordEntry[] = [];
  for (const item of raw) {
    const entry = sanitizePersonalRecordEntry(item);
    if (!entry || seen.has(entry.id)) continue;
    seen.add(entry.id);
    clean.push(entry);
    if (clean.length >= MAX_RECENT_RECORDS) break;
  }
  clean.sort((a, b) => Date.parse(b.achievedAtIso) - Date.parse(a.achievedAtIso));
  return clean;
}

export function buildPersonalRecordsDashboard(
  profile: PlayerProfile,
): PersonalRecordsDashboardSummary {
  const water = computeModePersonalRecords(profile, 'water');
  const ball = computeModePersonalRecords(profile, 'ball');
  const recentRecords = sanitizeRecentRecords(profile.recentRecords);

  return {
    water,
    ball,
    recentRecords,
    totalLevelsWithRecords: water.completedLevelsCount + ball.completedLevelsCount,
    totalTimedLevels: water.timedLevelsCount + ball.timedLevelsCount,
  };
}

export function formatRecordMetricLabel(metric: PersonalRecordMetric): string {
  switch (metric) {
    case 'both':
      return 'New Best Moves & Time';
    case 'fastest_time':
      return 'Fastest Time';
    case 'fewest_moves':
      return 'Fewest Moves';
  }
}

export function formatParDeltaLabel(parDelta: number | null): string {
  if (parDelta === null) return '—';
  if (parDelta === 0) return 'On par';
  if (parDelta < 0) return `${Math.abs(parDelta)} under par`;
  return `${parDelta} over par`;
}

export function getStarRatingLabel(stars: LevelStarRating): string {
  return `${stars}★`;
}
