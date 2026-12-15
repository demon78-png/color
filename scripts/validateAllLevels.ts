/**
 * Exhaustive 1,000-level validation & manifest generator for Milestone 4.
 *
 * Generates and solves every level:
 * - Water Sort 1..500 (preserving curated 1..10, generating & solving 11..500)
 * - Ball Sort  1..500 (preserving curated 1,     generating & solving 2..500)
 *
 * Usage:
 *   npx tsx scripts/validateAllLevels.ts            # verify all 1,000 levels
 *   npx tsx scripts/validateAllLevels.ts --write    # also write src/game/level-generation/validatedManifest.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import { CURATED_WATER_SORT_LEVELS } from '../src/progression/waterSortLevels';
import type { GameMode, PuzzleColorId } from '../src/types/game';
import { getDifficultyConfigForLevel } from '../src/game/level-generation/difficultyConfig';
import {
  BALL_GENERATOR_VERSION,
  WATER_GENERATOR_VERSION,
} from '../src/game/level-generation/seededRandom';
import {
  encodeCanonicalBoardKey,
  verifyBallSortSolvability,
  verifyWaterSortSolvability,
} from '../src/game/level-generation/solvabilitySolver';
import { generateValidatedWaterSortLevel } from '../src/game/level-generation/waterSortGenerator';
import { generateValidatedBallSortLevel } from '../src/game/level-generation/ballSortGenerator';
import { validateGeneratedLevelConfiguration } from '../src/game/level-generation/levelValidator';

const BALL_LEVEL_1_CURATED: PuzzleColorId[][] = [
  ['violet', 'teal', 'gold', 'coral'],
  ['coral', 'violet', 'teal', 'gold'],
  ['gold', 'coral', 'violet', 'teal'],
  ['teal', 'gold', 'coral', 'violet'],
  [],
  [],
];

function buildDeterministicLevelSeedLocal(mode: GameMode, levelNumber: number): string {
  const prefix = mode === 'water' ? 'WS' : 'BS';
  const padded = String(levelNumber).padStart(4, '0');
  let hash = mode === 'water' ? 0x4a7c : 0x9e3b;
  hash = ((hash * 31 + levelNumber * 17) ^ (levelNumber << 5)) >>> 0;
  const tag = (hash & 0xffff).toString(16).toUpperCase().padStart(4, '0');
  return `${prefix}-${padded}-${tag}`;
}

interface ManifestTuple {
  attempt: number;
  solutionMoves: number;
  parMoves: number;
}

const shouldWriteManifest = process.argv.includes('--write');

const startedAll = performance.now();
const waterEntries: Record<number, ManifestTuple> = {};
const ballEntries: Record<number, ManifestTuple> = {};
const failures: string[] = [];

const seenWaterKeysByTier = new Map<string, Set<string>>();
const seenBallKeysByTier = new Map<string, Set<string>>();

let maxWaterMs = 0;
let maxBallMs = 0;
let totalWaterSolverMoves = 0;
let totalBallSolverMoves = 0;

// Validate Water Sort 1..500
for (let lvl = 1; lvl <= 500; lvl += 1) {
  const seed = buildDeterministicLevelSeedLocal('water', lvl);
  const diff = getDifficultyConfigForLevel('water', lvl);
  let tierSet = seenWaterKeysByTier.get(diff.tier);
  if (!tierSet) {
    tierSet = new Set<string>();
    seenWaterKeysByTier.set(diff.tier, tierSet);
  }

  const curated = CURATED_WATER_SORT_LEVELS[lvl];
  if (curated) {
    const valid = validateGeneratedLevelConfiguration(curated, {
      mode: 'water',
      capacity: 4,
    });
    const report = verifyWaterSortSolvability(curated, 4, {
      maxVisitedStates: 25000,
      maxTimeMs: 250,
    });
    if (!valid.valid || report.status !== 'solvable' || report.solutionLength === null) {
      failures.push(`water:${lvl} curated failed (${valid.reason ?? report.terminationReason})`);
    } else {
      const colorCount = Math.max(1, curated.filter((b) => b.length > 0).length);
      waterEntries[lvl] = {
        attempt: 0,
        solutionMoves: report.solutionLength,
        parMoves: colorCount * 4 + 2,
      };
      tierSet.add(encodeCanonicalBoardKey(curated));
    }
    continue;
  }

  const t0 = performance.now();
  const res = generateValidatedWaterSortLevel(lvl, seed, {
    maxAttempts: 80,
    disallowedCanonicalKeys: tierSet,
    solverOptions: {
      maxVisitedStates: 25000,
      maxDepth: 120,
      maxTimeMs: 150,
    },
  });
  const dt = performance.now() - t0;
  if (dt > maxWaterMs) maxWaterMs = dt;

  if (!res.ok || !res.containers || !res.solvability || res.solvability.solutionLength === null) {
    failures.push(`water:${lvl} failed (${res.error})`);
  } else {
    tierSet.add(encodeCanonicalBoardKey(res.containers));
    totalWaterSolverMoves += res.solvability.solutionLength;
    waterEntries[lvl] = {
      attempt: res.attemptUsed,
      solutionMoves: res.solvability.solutionLength,
      parMoves: res.parMoves,
    };
  }
}

// Validate Ball Sort 1..500
for (let lvl = 1; lvl <= 500; lvl += 1) {
  const seed = buildDeterministicLevelSeedLocal('ball', lvl);
  const diff = getDifficultyConfigForLevel('ball', lvl);
  let tierSet = seenBallKeysByTier.get(diff.tier);
  if (!tierSet) {
    tierSet = new Set<string>();
    seenBallKeysByTier.set(diff.tier, tierSet);
  }

  if (lvl === 1) {
    const valid = validateGeneratedLevelConfiguration(BALL_LEVEL_1_CURATED, {
      mode: 'ball',
      capacity: 4,
    });
    const report = verifyBallSortSolvability(BALL_LEVEL_1_CURATED, 4, {
      maxVisitedStates: 25000,
      maxTimeMs: 250,
    });
    if (!valid.valid || report.status !== 'solvable' || report.solutionLength === null) {
      failures.push(`ball:1 curated failed (${valid.reason ?? report.terminationReason})`);
    } else {
      ballEntries[lvl] = {
        attempt: 0,
        solutionMoves: report.solutionLength,
        parMoves: 18,
      };
      tierSet.add(encodeCanonicalBoardKey(BALL_LEVEL_1_CURATED));
    }
    continue;
  }

  const t0 = performance.now();
  const res = generateValidatedBallSortLevel(lvl, seed, {
    maxAttempts: 80,
    disallowedCanonicalKeys: tierSet,
    solverOptions: {
      maxVisitedStates: 25000,
      maxDepth: 120,
      maxTimeMs: 150,
    },
  });
  const dt = performance.now() - t0;
  if (dt > maxBallMs) maxBallMs = dt;

  if (!res.ok || !res.containers || !res.solvability || res.solvability.solutionLength === null) {
    failures.push(`ball:${lvl} failed (${res.error})`);
  } else {
    tierSet.add(encodeCanonicalBoardKey(res.containers));
    totalBallSolverMoves += res.solvability.solutionLength;
    ballEntries[lvl] = {
      attempt: res.attemptUsed,
      solutionMoves: res.solvability.solutionLength,
      parMoves: res.parMoves,
    };
  }
}

const totalMs = Math.round(performance.now() - startedAll);

console.log(
  JSON.stringify(
    {
      waterValidated: Object.keys(waterEntries).length,
      ballValidated: Object.keys(ballEntries).length,
      totalValidated: Object.keys(waterEntries).length + Object.keys(ballEntries).length,
      failureCount: failures.length,
      sampleFailures: failures.slice(0, 10),
      maxWaterMs: Math.round(maxWaterMs * 10) / 10,
      maxBallMs: Math.round(maxBallMs * 10) / 10,
      avgWaterSolvedMoves: Math.round(totalWaterSolverMoves / 490),
      avgBallSolvedMoves: Math.round(totalBallSolverMoves / 499),
      totalDurationMs: totalMs,
    },
    null,
    2,
  ),
);

if (failures.length > 0) {
  process.exit(1);
}

if (shouldWriteManifest) {
  // Compact tuple encoding: [attempt, solutionMoves, parMoves] per level 1..500
  const waterTupleList = Array.from({ length: 500 }, (_, idx) => {
    const e = waterEntries[idx + 1];
    return [e.attempt, e.solutionMoves, e.parMoves] as const;
  });
  const ballTupleList = Array.from({ length: 500 }, (_, idx) => {
    const e = ballEntries[idx + 1];
    return [e.attempt, e.solutionMoves, e.parMoves] as const;
  });

  const outPath = path.resolve(
    process.cwd(),
    'src/game/level-generation/validatedManifest.ts',
  );
  const fileContents = `// Auto-generated & verified by scripts/validateAllLevels.ts
// Do not edit manually without re-running exhaustive solver validation.
import type { GameMode } from '../../types/game';
import { BALL_GENERATOR_VERSION, WATER_GENERATOR_VERSION } from './seededRandom';

export const VALIDATED_MANIFEST_VERSION: Readonly<Record<GameMode, string>> = {
  water: '${WATER_GENERATOR_VERSION}',
  ball: '${BALL_GENERATOR_VERSION}',
};

export interface ValidatedLevelEntry {
  attempt: number;
  solutionMoves: number;
  parMoves: number;
  generatorVersion: string;
}

/**
 * Compact tuple [attemptUsed, solverMoves, parMoves] indexed 0..499 (Levels 1..500).
 * Every entry was generated deterministically, structurally validated, and confirmed
 * solvable under the exact mode engine rules.
 */
const WATER_VERIFIED_TUPLES: readonly (readonly [number, number, number])[] = ${JSON.stringify(
    waterTupleList,
  )};

const BALL_VERIFIED_TUPLES: readonly (readonly [number, number, number])[] = ${JSON.stringify(
    ballTupleList,
  )};

function getDefaultActiveGeneratorVersion(mode: GameMode): string {
  return mode === 'water' ? WATER_GENERATOR_VERSION : BALL_GENERATOR_VERSION;
}

export function isManifestCompatibleForMode(
  mode: GameMode,
  activeGeneratorVersion: string = getDefaultActiveGeneratorVersion(mode),
  manifestVersions: Readonly<Record<GameMode, string>> = VALIDATED_MANIFEST_VERSION,
): boolean {
  return manifestVersions[mode] === activeGeneratorVersion;
}

export function getValidatedManifestEntry(
  mode: GameMode,
  levelNumber: number,
  activeGeneratorVersion: string = getDefaultActiveGeneratorVersion(mode),
  manifestVersions: Readonly<Record<GameMode, string>> = VALIDATED_MANIFEST_VERSION,
): ValidatedLevelEntry | null {
  if (!isManifestCompatibleForMode(mode, activeGeneratorVersion, manifestVersions)) {
    return null;
  }
  if (!Number.isInteger(levelNumber) || levelNumber < 1 || levelNumber > 500) {
    return null;
  }
  const tuple =
    mode === 'water'
      ? WATER_VERIFIED_TUPLES[levelNumber - 1]
      : BALL_VERIFIED_TUPLES[levelNumber - 1];
  if (!tuple) return null;
  return {
    attempt: tuple[0],
    solutionMoves: tuple[1],
    parMoves: tuple[2],
    generatorVersion: manifestVersions[mode],
  };
}

export function isLevelInValidatedManifest(
  mode: GameMode,
  levelNumber: number,
  activeGeneratorVersion: string = getDefaultActiveGeneratorVersion(mode),
  manifestVersions: Readonly<Record<GameMode, string>> = VALIDATED_MANIFEST_VERSION,
): boolean {
  return (
    getValidatedManifestEntry(
      mode,
      levelNumber,
      activeGeneratorVersion,
      manifestVersions,
    ) !== null
  );
}
`;
  fs.writeFileSync(outPath, fileContents, 'utf8');
  console.log(`Wrote ${outPath}`);
}
