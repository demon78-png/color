import { getDifficultyConfigForLevel, getDifficultyTierForLevel } from '../game/level-generation/difficultyConfig';
import {
  generateAndValidateLevel,
  generateAndValidateLevelAsync,
  getCachedGeneratedLevel,
  getGeneratorVersionForMode,
} from '../game/level-generation/levelGenerator';
import {
  getValidatedManifestEntry,
  isLevelInValidatedManifest,
  isManifestCompatibleForMode,
  VALIDATED_MANIFEST_VERSION,
} from '../game/level-generation/validatedManifest';
import type { GameMode, PuzzleColorId } from '../types/game';
import type {
  DifficultyCategory,
  LevelProgressRecord,
  LevelStarRating,
  ModeProgressionState,
  SeededLevelDefinition,
} from '../types/level';
import { CURATED_WATER_SORT_LEVELS } from './waterSortLevels';

export const TOTAL_WATER_LEVELS = 500;
export const TOTAL_BALL_LEVELS = 500;
export const CONTAINER_CAPACITY = 4;

/**
 * Curated Level 1 layout for Ball Sort (preserved untouched since M1/M3).
 */
export const BALL_LEVEL_1_CURATED: readonly (readonly PuzzleColorId[])[] = [
  ['violet', 'teal', 'gold', 'coral'],
  ['coral', 'violet', 'teal', 'gold'],
  ['gold', 'coral', 'violet', 'teal'],
  ['teal', 'gold', 'coral', 'violet'],
  [],
  [],
];

export function getTotalLevelsForMode(mode: GameMode): number {
  return mode === 'water' ? TOTAL_WATER_LEVELS : TOTAL_BALL_LEVELS;
}

export function getDifficultyForLevel(levelNumber: number): DifficultyCategory {
  return getDifficultyTierForLevel(levelNumber);
}

export function buildDeterministicLevelSeed(mode: GameMode, levelNumber: number): string {
  const prefix = mode === 'water' ? 'WS' : 'BS';
  const padded = String(levelNumber).padStart(4, '0');
  // Deterministic 4-char hex checksum so seeds remain stable across platforms & versions
  let hash = mode === 'water' ? 0x4a7c : 0x9e3b;
  hash = ((hash * 31 + levelNumber * 17) ^ (levelNumber << 5)) >>> 0;
  const tag = (hash & 0xffff).toString(16).toUpperCase().padStart(4, '0');
  return `${prefix}-${padded}-${tag}`;
}

function getCuratedContainers(
  mode: GameMode,
  levelNumber: number,
): PuzzleColorId[][] | undefined {
  if (mode === 'water') {
    const curated = CURATED_WATER_SORT_LEVELS[levelNumber];
    return curated ? curated.map((bottle) => [...bottle]) : undefined;
  }
  if (levelNumber === 1) {
    return BALL_LEVEL_1_CURATED.map((tube) => [...tube]);
  }
  return undefined;
}

export interface ManifestCheckOptions {
  activeGeneratorVersion?: string;
  manifestVersions?: Readonly<Record<GameMode, string>>;
}

/**
 * Computes scalable level metadata and validated configuration on demand
 * for any level from 1..500 per mode, preserving curated levels untouched
 * and lazily generating procedural levels using pre-validated deterministic seeds.
 */
export function getSeededLevelDefinition(
  mode: GameMode,
  levelNumber: number,
  manifestOptions: ManifestCheckOptions = {},
): SeededLevelDefinition {
  const maxLevels = getTotalLevelsForMode(mode);
  const clampedLevel = Math.max(1, Math.min(maxLevels, Math.floor(levelNumber)));
  const difficultyConfig = getDifficultyConfigForLevel(mode, clampedLevel);
  const seed = buildDeterministicLevelSeed(mode, clampedLevel);
  const activeVersion =
    manifestOptions.activeGeneratorVersion ?? getGeneratorVersionForMode(mode);
  const manifestVersions =
    manifestOptions.manifestVersions ?? VALIDATED_MANIFEST_VERSION;
  const manifestCompatible = isManifestCompatibleForMode(
    mode,
    activeVersion,
    manifestVersions,
  );
  const manifestEntry = getValidatedManifestEntry(
    mode,
    clampedLevel,
    activeVersion,
    manifestVersions,
  );

  const curatedContainers = getCuratedContainers(mode, clampedLevel);
  if (curatedContainers) {
    const colorCount = Math.max(
      1,
      curatedContainers.filter((c) => c.length > 0).length,
    );
    const parMoves =
      manifestEntry?.parMoves ??
      colorCount * 4 + (difficultyConfig.tier === 'beginner' ? 2 : 6);

    return {
      mode,
      levelNumber: clampedLevel,
      seed,
      difficulty: difficultyConfig.tier,
      colorCount,
      containerCount: curatedContainers.length,
      emptyContainerCount: curatedContainers.filter((c) => c.length === 0).length,
      capacity: CONTAINER_CAPACITY,
      parMoves,
      hasPlayableConfiguration: true,
      previewContainers: curatedContainers,
      generatorVersion: 'curated',
      verifiedAttempt: 0,
      solverMoves: manifestEntry?.solutionMoves,
    };
  }

  if (manifestCompatible && manifestEntry) {
    const generated = generateAndValidateLevel(mode, clampedLevel, seed, {
      knownVerifiedAttempt: manifestEntry.attempt,
      knownGeneratorVersion: manifestEntry.generatorVersion,
      knownParMoves: manifestEntry.parMoves,
    });

    if (generated.ok && generated.containers) {
      return {
        mode,
        levelNumber: clampedLevel,
        seed,
        difficulty: difficultyConfig.tier,
        colorCount: generated.difficultyConfig.colorCount,
        containerCount: generated.containers.length,
        emptyContainerCount: generated.difficultyConfig.emptyContainerCount,
        capacity: generated.difficultyConfig.capacity,
        parMoves: generated.parMoves,
        hasPlayableConfiguration: true,
        previewContainers: generated.containers.map((c) => [...c]),
        generatorVersion: generated.generatorVersion,
        verifiedAttempt: generated.attemptUsed,
        solverMoves: manifestEntry.solutionMoves,
      };
    }

    return {
      mode,
      levelNumber: clampedLevel,
      seed,
      difficulty: difficultyConfig.tier,
      colorCount: difficultyConfig.colorCount,
      containerCount: difficultyConfig.containerCount,
      emptyContainerCount: difficultyConfig.emptyContainerCount,
      capacity: CONTAINER_CAPACITY,
      parMoves: manifestEntry.parMoves,
      hasPlayableConfiguration: false,
      generatorVersion: activeVersion,
      generationError: generated.error ?? 'Level configuration failed validation.',
    };
  }

  const cached = getCachedGeneratedLevel(mode, clampedLevel, activeVersion);
  if (cached && cached.ok && cached.containers) {
    return {
      mode,
      levelNumber: clampedLevel,
      seed,
      difficulty: difficultyConfig.tier,
      colorCount: cached.difficultyConfig.colorCount,
      containerCount: cached.containers.length,
      emptyContainerCount: cached.difficultyConfig.emptyContainerCount,
      capacity: cached.difficultyConfig.capacity,
      parMoves: cached.parMoves,
      hasPlayableConfiguration: true,
      previewContainers: cached.containers.map((c) => [...c]),
      generatorVersion: cached.generatorVersion,
      verifiedAttempt: cached.attemptUsed,
      solverMoves: cached.solvability?.solutionLength ?? undefined,
    };
  }

  return {
    mode,
    levelNumber: clampedLevel,
    seed,
    difficulty: difficultyConfig.tier,
    colorCount: difficultyConfig.colorCount,
    containerCount: difficultyConfig.containerCount,
    emptyContainerCount: difficultyConfig.emptyContainerCount,
    capacity: CONTAINER_CAPACITY,
    parMoves: difficultyConfig.colorCount * 4 + difficultyConfig.parSlackMoves,
    hasPlayableConfiguration: false,
    generatorVersion: activeVersion,
    generationError: manifestCompatible
      ? 'Level has not passed validation and solvability verification yet.'
      : `Validated manifest version (${manifestVersions[mode]}) does not match active generator (${activeVersion}).`,
  };
}

/**
 * Non-blocking async loader that verifies/regenerates a level on demand without
 * freezing the UI thread if called outside the manifest fast-path or on retry.
 */
export async function loadValidatedLevelDefinitionAsync(
  mode: GameMode,
  levelNumber: number,
  forceRegenerate: boolean = false,
): Promise<SeededLevelDefinition> {
  if (!forceRegenerate) {
    const quick = getSeededLevelDefinition(mode, levelNumber);
    if (quick.hasPlayableConfiguration && quick.previewContainers) {
      return quick;
    }
  }

  const maxLevels = getTotalLevelsForMode(mode);
  const clampedLevel = Math.max(1, Math.min(maxLevels, Math.floor(levelNumber)));
  const difficultyConfig = getDifficultyConfigForLevel(mode, clampedLevel);
  const seed = buildDeterministicLevelSeed(mode, clampedLevel);
  const curatedContainers = getCuratedContainers(mode, clampedLevel);
  if (curatedContainers) {
    return getSeededLevelDefinition(mode, clampedLevel);
  }

  const activeVersion = getGeneratorVersionForMode(mode);
  const manifestEntry = getValidatedManifestEntry(mode, clampedLevel, activeVersion);
  const generated = await generateAndValidateLevelAsync(mode, clampedLevel, seed, {
    knownVerifiedAttempt: forceRegenerate ? undefined : manifestEntry?.attempt,
    knownGeneratorVersion: forceRegenerate ? undefined : manifestEntry?.generatorVersion,
    knownParMoves: forceRegenerate ? undefined : manifestEntry?.parMoves,
    forceRegenerate,
  });

  if (generated.ok && generated.containers) {
    return {
      mode,
      levelNumber: clampedLevel,
      seed,
      difficulty: difficultyConfig.tier,
      colorCount: generated.difficultyConfig.colorCount,
      containerCount: generated.containers.length,
      emptyContainerCount: generated.difficultyConfig.emptyContainerCount,
      capacity: generated.difficultyConfig.capacity,
      parMoves: generated.parMoves,
      hasPlayableConfiguration: true,
      previewContainers: generated.containers.map((c) => [...c]),
      generatorVersion: generated.generatorVersion,
      verifiedAttempt: generated.attemptUsed,
      solverMoves: generated.solvability?.solutionLength ?? manifestEntry?.solutionMoves,
    };
  }

  return {
    mode,
    levelNumber: clampedLevel,
    seed,
    difficulty: difficultyConfig.tier,
    colorCount: difficultyConfig.colorCount,
    containerCount: difficultyConfig.containerCount,
    emptyContainerCount: difficultyConfig.emptyContainerCount,
    capacity: CONTAINER_CAPACITY,
    parMoves: difficultyConfig.colorCount * 4 + difficultyConfig.parSlackMoves,
    hasPlayableConfiguration: false,
    generatorVersion: generated.generatorVersion,
    generationError:
      generated.error ?? 'Could not validate a solvable board for this level.',
  };
}

/**
 * O(1) availability check: a level is only marked playable when it is a
 * curated puzzle OR has passed validation & solver verification under the active
 * generator version (either in a version-matching manifest or runtime cache).
 */
export function isLevelPlayable(
  mode: GameMode,
  levelNumber: number,
  manifestOptions: ManifestCheckOptions = {},
): boolean {
  const maxLevels = getTotalLevelsForMode(mode);
  if (!Number.isInteger(levelNumber) || levelNumber < 1 || levelNumber > maxLevels) {
    return false;
  }
  if (mode === 'water' && CURATED_WATER_SORT_LEVELS[levelNumber]) {
    return true;
  }
  if (mode === 'ball' && levelNumber === 1) {
    return true;
  }
  const activeVersion =
    manifestOptions.activeGeneratorVersion ?? getGeneratorVersionForMode(mode);
  const manifestVersions =
    manifestOptions.manifestVersions ?? VALIDATED_MANIFEST_VERSION;
  if (isLevelInValidatedManifest(mode, levelNumber, activeVersion, manifestVersions)) {
    return true;
  }
  return Boolean(getCachedGeneratedLevel(mode, levelNumber, activeVersion)?.ok);
}

export function resolvePlayableLevel(mode: GameMode, requestedLevel: number): number {
  const maxLevels = getTotalLevelsForMode(mode);
  const clamped = Math.max(1, Math.min(maxLevels, Math.floor(requestedLevel)));
  if (isLevelPlayable(mode, clamped)) {
    return clamped;
  }
  for (let lvl = clamped; lvl >= 1; lvl -= 1) {
    if (isLevelPlayable(mode, lvl)) {
      return lvl;
    }
  }
  return 1;
}

export function resolvePlayableWaterLevel(requestedLevel: number): number {
  return resolvePlayableLevel('water', requestedLevel);
}

export function resolvePlayableBallLevel(requestedLevel: number): number {
  return resolvePlayableLevel('ball', requestedLevel);
}

export function getPlayableCountForMode(mode: GameMode): number {
  const maxLevels = getTotalLevelsForMode(mode);
  let count = 0;
  for (let lvl = 1; lvl <= maxLevels; lvl += 1) {
    if (isLevelPlayable(mode, lvl)) {
      count += 1;
    }
  }
  return count;
}

export function getWaterPlayableCount(): number {
  return getPlayableCountForMode('water');
}

export function createInitialModeProgression(mode: GameMode): ModeProgressionState {
  const totalConfiguredLevels = getTotalLevelsForMode(mode);
  return {
    mode,
    totalConfiguredLevels,
    currentLevel: 1,
    highestUnlockedLevel: 1,
    records: {
      1: {
        levelNumber: 1,
        unlocked: true,
        completed: false,
        stars: 0,
        bestMoves: null,
        completedAtIso: null,
      },
    },
  };
}

export function getLevelProgress(
  progression: ModeProgressionState,
  levelNumber: number,
): LevelProgressRecord {
  const existing = progression.records[levelNumber];
  if (existing) {
    return existing;
  }
  const unlocked = levelNumber <= progression.highestUnlockedLevel;
  return {
    levelNumber,
    unlocked,
    completed: false,
    stars: 0,
    bestMoves: null,
    completedAtIso: null,
  };
}

export function recordLevelCompletion(
  progression: ModeProgressionState,
  levelNumber: number,
  movesUsed: number,
  starsEarned: LevelStarRating,
  completedAtIso: string = new Date().toISOString(),
  completionTimeSeconds?: number | null,
  perfectOptions?: {
    perfect?: boolean;
    perfectAchievedAtIso?: string | null;
  },
): ModeProgressionState {
  if (levelNumber < 1 || levelNumber > progression.totalConfiguredLevels) {
    return progression;
  }

  const prev = getLevelProgress(progression, levelNumber);
  const nextStars = Math.max(prev.stars, starsEarned) as LevelStarRating;
  const isBetterMoves = prev.bestMoves === null || movesUsed < prev.bestMoves;
  const nextBestMoves = isBetterMoves ? movesUsed : prev.bestMoves;

  const validTime =
    typeof completionTimeSeconds === 'number' &&
    Number.isFinite(completionTimeSeconds) &&
    completionTimeSeconds >= 1
      ? Math.floor(completionTimeSeconds)
      : null;
  const prevBestTime =
    typeof prev.bestTimeSeconds === 'number' &&
    Number.isFinite(prev.bestTimeSeconds) &&
    prev.bestTimeSeconds >= 1
      ? Math.floor(prev.bestTimeSeconds)
      : null;
  const isBetterTime =
    validTime !== null && (prevBestTime === null || validTime < prevBestTime);
  const nextBestTime = isBetterTime ? validTime : prevBestTime;

  const prevCompletionCount =
    typeof prev.completionCount === 'number' &&
    Number.isInteger(prev.completionCount) &&
    prev.completionCount >= 1
      ? prev.completionCount
      : prev.completed
        ? 1
        : 0;

  const prevPerfect = prev.completed === true && prev.perfect === true;
  const nextPerfect = prevPerfect || perfectOptions?.perfect === true;
  const nextPerfectAchievedAtIso = prevPerfect
    ? prev.perfectAchievedAtIso ?? null
    : perfectOptions?.perfect === true
      ? perfectOptions.perfectAchievedAtIso ?? completedAtIso
      : null;

  const nextHighest = Math.min(
    progression.totalConfiguredLevels,
    Math.max(progression.highestUnlockedLevel, levelNumber + 1),
  );

  const nextRecord: LevelProgressRecord = {
    ...prev,
    levelNumber,
    unlocked: true,
    completed: true,
    stars: nextStars,
    bestMoves: nextBestMoves,
    completedAtIso: prev.completedAtIso ?? completedAtIso,
    bestTimeSeconds: nextBestTime,
    bestMovesAchievedAtIso: isBetterMoves
      ? completedAtIso
      : prev.bestMovesAchievedAtIso ?? prev.completedAtIso ?? completedAtIso,
    bestTimeAchievedAtIso: isBetterTime
      ? completedAtIso
      : prev.bestTimeAchievedAtIso ?? null,
    completionCount: prevCompletionCount + 1,
    lastCompletedAtIso: completedAtIso,
  };

  if (nextPerfect) {
    nextRecord.perfect = true;
    if (nextPerfectAchievedAtIso) {
      nextRecord.perfectAchievedAtIso = nextPerfectAchievedAtIso;
    }
  }

  const nextRecords: Record<number, LevelProgressRecord> = {
    ...progression.records,
    [levelNumber]: nextRecord,
  };

  if (levelNumber + 1 <= progression.totalConfiguredLevels && !nextRecords[levelNumber + 1]) {
    nextRecords[levelNumber + 1] = {
      levelNumber: levelNumber + 1,
      unlocked: true,
      completed: false,
      stars: 0,
      bestMoves: null,
      completedAtIso: null,
    };
  }

  const candidateCurrent = Math.min(progression.totalConfiguredLevels, levelNumber + 1);
  const nextCurrent = resolvePlayableLevel(progression.mode, candidateCurrent);

  return {
    ...progression,
    currentLevel: nextCurrent,
    highestUnlockedLevel: nextHighest,
    records: nextRecords,
  };
}

export function getModeSummaryStats(progression: ModeProgressionState): {
  completedCount: number;
  totalStars: number;
  maxStars: number;
  completionPercent: number;
} {
  let completedCount = 0;
  let totalStars = 0;

  for (const record of Object.values(progression.records)) {
    if (record.completed) {
      completedCount += 1;
    }
    totalStars += record.stars;
  }

  const maxStars = progression.totalConfiguredLevels * 3;
  const completionPercent =
    progression.totalConfiguredLevels > 0
      ? Math.round((completedCount / progression.totalConfiguredLevels) * 100)
      : 0;

  return {
    completedCount,
    totalStars,
    maxStars,
    completionPercent,
  };
}
