import { getDifficultyTierForLevel } from '../game/level-generation/difficultyConfig';
import { getValidatedManifestEntry } from '../game/level-generation/validatedManifest';
import type { GameMode } from '../types/game';
import type { LevelStarRating } from '../types/level';
import {
  LEVEL_MASTERY_REWARDS,
  LEVEL_MASTERY_TIERS,
  type LevelMasteryCompletionOutcome,
  type LevelMasteryDefinition,
  type LevelMasteryModeSummary,
  type LevelMasteryObjectiveDefinition,
  type LevelMasteryOverallSummary,
  type LevelMasteryRecord,
  type LevelMasteryState,
  type LevelMasteryTier,
  type LevelMasteryTierResult,
  type LiveMasteryObjectiveStatus,
} from '../types/levelMastery';
import type { PlayerProfile } from '../types/profile';
import type { RunIntegrityFlags } from './perfectLevels';

const MIN_LEVEL = 1;
const MAX_LEVEL = 500;
const MAX_TIERS_PER_LEVEL = LEVEL_MASTERY_TIERS.length;

function clampLevelNumber(levelNumber: number): number {
  if (!Number.isFinite(levelNumber)) return MIN_LEVEL;
  return Math.max(MIN_LEVEL, Math.min(MAX_LEVEL, Math.floor(levelNumber)));
}

function getExtraLabel(mode: GameMode): string {
  return mode === 'water' ? 'Extra Bottle' : 'Extra Tube';
}

export function getLevelMasteryObjectiveId(
  mode: GameMode,
  levelNumber: number,
  tier: LevelMasteryTier,
): string {
  return `${mode}:${clampLevelNumber(levelNumber)}:${tier}`;
}

export function getLevelMasteryRewardKey(
  mode: GameMode,
  levelNumber: number,
  tier: LevelMasteryTier,
): string {
  return `level_mastery:${mode}:${clampLevelNumber(levelNumber)}:${tier}`;
}

export function createInitialLevelMasteryState(): LevelMasteryState {
  return {
    water: {},
    ball: {},
    totalBronze: 0,
    totalSilver: 0,
    totalGold: 0,
    totalCoinsEarned: 0,
    totalXpEarned: 0,
  };
}

export function createEmptyLevelMasteryRecord(): LevelMasteryRecord {
  return {
    bronze: false,
    silver: false,
    gold: false,
    bronzeAchievedAtIso: null,
    silverAchievedAtIso: null,
    goldAchievedAtIso: null,
    claimedTiers: [],
  };
}

export interface MasteryMetadataOverride {
  solverMoves?: number;
  parMoves?: number;
}

/**
 * Computes deterministic, solver-feasible Bronze, Silver, and Gold mastery
 * objectives for any Water Sort or Ball Sort level (1–500).
 *
 * Feasibility invariant:
 * - Every move-based objective enforces `targetMoves >= solverMoves`.
 * - If a level's verified `solverMoves` exceeds `parMoves` (e.g., Ball Level 1),
 *   Gold falls back to a solver-verified move-threshold + no-boosters rule
 *   instead of assuming `parMoves` is reachable by the solver.
 */
export function getLevelMasteryDefinition(
  mode: GameMode,
  levelNumber: number,
  override?: MasteryMetadataOverride,
): LevelMasteryDefinition {
  const safeLevel = clampLevelNumber(levelNumber);
  const difficulty = getDifficultyTierForLevel(safeLevel);
  const manifest = getValidatedManifestEntry(mode, safeLevel);
  const solverMoves = Math.max(
    1,
    Math.floor(override?.solverMoves ?? manifest?.solutionMoves ?? manifest?.parMoves ?? 20),
  );
  const parMoves = Math.max(
    1,
    Math.floor(override?.parMoves ?? manifest?.parMoves ?? solverMoves),
  );
  const solverMeetsPar = parMoves >= solverMoves;
  const extraLabel = getExtraLabel(mode);
  const modeOffset = mode === 'ball' ? 1 : 0;

  // --- Bronze: welcoming, reliable first mastery tier ---
  const bronzeSlack = Math.max(3, Math.ceil(parMoves * 0.25));
  const bronzeVariant = safeLevel <= 5 ? 0 : (safeLevel + modeOffset) % 3;
  let bronze: LevelMasteryObjectiveDefinition;

  if (bronzeVariant === 0) {
    const targetMoves = Math.max(solverMoves, parMoves + bronzeSlack);
    bronze = {
      id: getLevelMasteryObjectiveId(mode, safeLevel, 'bronze'),
      tier: 'bronze',
      type: 'move_threshold',
      title: 'Steady Clear',
      description: `Complete in ${targetMoves} moves or fewer.`,
      shortLabel: `≤ ${targetMoves} moves`,
      targetMoves,
      requiresNoUndo: false,
      requiresNoHint: false,
      requiresNoExtra: false,
      requiresThreeStars: false,
      solverMoves,
      parMoves,
      rewardCoins: LEVEL_MASTERY_REWARDS.bronze.coins,
      rewardXp: LEVEL_MASTERY_REWARDS.bronze.xp,
    };
  } else if (bronzeVariant === 1) {
    bronze = {
      id: getLevelMasteryObjectiveId(mode, safeLevel, 'bronze'),
      tier: 'bronze',
      type: 'no_extra_container',
      title: 'Pure Space',
      description: `Complete without adding an ${extraLabel}.`,
      shortLabel: `No ${extraLabel}`,
      requiresNoUndo: false,
      requiresNoHint: false,
      requiresNoExtra: true,
      requiresThreeStars: false,
      solverMoves,
      parMoves,
      rewardCoins: LEVEL_MASTERY_REWARDS.bronze.coins,
      rewardXp: LEVEL_MASTERY_REWARDS.bronze.xp,
    };
  } else {
    bronze = {
      id: getLevelMasteryObjectiveId(mode, safeLevel, 'bronze'),
      tier: 'bronze',
      type: 'no_hint',
      title: 'Own Vision',
      description: 'Complete without using a Hint.',
      shortLabel: 'No Hint',
      requiresNoUndo: false,
      requiresNoHint: true,
      requiresNoExtra: false,
      requiresThreeStars: false,
      solverMoves,
      parMoves,
      rewardCoins: LEVEL_MASTERY_REWARDS.bronze.coins,
      rewardXp: LEVEL_MASTERY_REWARDS.bronze.xp,
    };
  }

  // --- Silver: disciplined play (always distinct from Bronze variant) ---
  let silverVariant = (safeLevel + (mode === 'ball' ? 2 : 0)) % 4;
  if (bronze.type === 'no_hint' && silverVariant === 1) {
    silverVariant = 0; // swap to no_undo so Silver is distinct from Bronze
  }
  if (bronze.type === 'move_threshold' && silverVariant === 3 && safeLevel <= 5) {
    silverVariant = 0;
  }

  let silver: LevelMasteryObjectiveDefinition;
  if (silverVariant === 0) {
    silver = {
      id: getLevelMasteryObjectiveId(mode, safeLevel, 'silver'),
      tier: 'silver',
      type: 'no_undo',
      title: 'Committed Moves',
      description: 'Complete without using Undo.',
      shortLabel: 'No Undo',
      requiresNoUndo: true,
      requiresNoHint: false,
      requiresNoExtra: false,
      requiresThreeStars: false,
      solverMoves,
      parMoves,
      rewardCoins: LEVEL_MASTERY_REWARDS.silver.coins,
      rewardXp: LEVEL_MASTERY_REWARDS.silver.xp,
    };
  } else if (silverVariant === 1) {
    silver = {
      id: getLevelMasteryObjectiveId(mode, safeLevel, 'silver'),
      tier: 'silver',
      type: 'no_hint',
      title: 'Sharp Instinct',
      description: 'Complete without using a Hint.',
      shortLabel: 'No Hint',
      requiresNoUndo: false,
      requiresNoHint: true,
      requiresNoExtra: false,
      requiresThreeStars: false,
      solverMoves,
      parMoves,
      rewardCoins: LEVEL_MASTERY_REWARDS.silver.coins,
      rewardXp: LEVEL_MASTERY_REWARDS.silver.xp,
    };
  } else if (silverVariant === 2) {
    silver = {
      id: getLevelMasteryObjectiveId(mode, safeLevel, 'silver'),
      tier: 'silver',
      type: 'no_boosters',
      title: 'Purist Clear',
      description: `Complete without Undo, Hint, or ${extraLabel}.`,
      shortLabel: 'No Boosters',
      requiresNoUndo: true,
      requiresNoHint: true,
      requiresNoExtra: true,
      requiresThreeStars: false,
      solverMoves,
      parMoves,
      rewardCoins: LEVEL_MASTERY_REWARDS.silver.coins,
      rewardXp: LEVEL_MASTERY_REWARDS.silver.xp,
    };
  } else {
    const targetMoves = Math.max(solverMoves, parMoves);
    silver = {
      id: getLevelMasteryObjectiveId(mode, safeLevel, 'silver'),
      tier: 'silver',
      type: 'move_threshold',
      title: 'On Par',
      description: `Complete in ${targetMoves} moves or fewer.`,
      shortLabel: `≤ ${targetMoves} moves`,
      targetMoves,
      requiresNoUndo: false,
      requiresNoHint: false,
      requiresNoExtra: false,
      requiresThreeStars: false,
      solverMoves,
      parMoves,
      rewardCoins: LEVEL_MASTERY_REWARDS.silver.coins,
      rewardXp: LEVEL_MASTERY_REWARDS.silver.xp,
    };
  }

  // --- Gold: peak skill mastery (strictly solver-verified feasible) ---
  const usePerfectVariant = solverMeetsPar && (safeLevel + modeOffset) % 2 === 0;
  let gold: LevelMasteryObjectiveDefinition;

  if (usePerfectVariant) {
    gold = {
      id: getLevelMasteryObjectiveId(mode, safeLevel, 'gold'),
      tier: 'gold',
      type: 'perfect_clear',
      title: 'Flawless Mastery',
      description: `Earn 3★ (≤ ${parMoves} moves) without Undo, Hint, or ${extraLabel}.`,
      shortLabel: `3★ · No Boosters`,
      targetMoves: parMoves,
      requiresNoUndo: true,
      requiresNoHint: true,
      requiresNoExtra: true,
      requiresThreeStars: true,
      solverMoves,
      parMoves,
      rewardCoins: LEVEL_MASTERY_REWARDS.gold.coins,
      rewardXp: LEVEL_MASTERY_REWARDS.gold.xp,
    };
  } else {
    // Tighten target below par by 1 move when solver headroom permits, never below solverMoves
    const headroom = Math.max(0, parMoves - solverMoves);
    const tightened = solverMeetsPar ? parMoves - Math.min(1, headroom) : solverMoves;
    const targetMoves = Math.max(solverMoves, tightened);
    gold = {
      id: getLevelMasteryObjectiveId(mode, safeLevel, 'gold'),
      tier: 'gold',
      type: 'move_threshold_no_boosters',
      title: 'Precision Master',
      description: `Complete in ${targetMoves} moves or fewer without Undo, Hint, or ${extraLabel}.`,
      shortLabel: `≤ ${targetMoves} · Clean`,
      targetMoves,
      requiresNoUndo: true,
      requiresNoHint: true,
      requiresNoExtra: true,
      requiresThreeStars: false,
      solverMoves,
      parMoves,
      rewardCoins: LEVEL_MASTERY_REWARDS.gold.coins,
      rewardXp: LEVEL_MASTERY_REWARDS.gold.xp,
    };
  }

  return {
    mode,
    levelNumber: safeLevel,
    difficulty,
    solverMoves,
    parMoves,
    solverMeetsPar,
    objectives: {
      bronze,
      silver,
      gold,
    },
  };
}

export interface MasteryFeasibilityCheck {
  ok: boolean;
  issues: string[];
}

/**
 * Validates that every tier objective for a level is mathematically achievable
 * under the verified solver solution and contains valid reward metadata.
 */
export function validateLevelMasteryFeasibility(
  def: LevelMasteryDefinition,
): MasteryFeasibilityCheck {
  const issues: string[] = [];
  if (def.solverMoves < 1) {
    issues.push(`Invalid solverMoves (${def.solverMoves})`);
  }
  const seenIds = new Set<string>();
  for (const tier of LEVEL_MASTERY_TIERS) {
    const obj = def.objectives[tier];
    if (seenIds.has(obj.id)) {
      issues.push(`Duplicate objective id ${obj.id}`);
    }
    seenIds.add(obj.id);
    if (obj.targetMoves !== undefined && obj.targetMoves < def.solverMoves) {
      issues.push(
        `${tier} targetMoves (${obj.targetMoves}) is below verified solverMoves (${def.solverMoves})`,
      );
    }
    if (obj.requiresThreeStars && def.parMoves < def.solverMoves) {
      issues.push(
        `${tier} requires 3★ (≤ ${def.parMoves}) but verified solverMoves is ${def.solverMoves}`,
      );
    }
    if (obj.rewardCoins !== LEVEL_MASTERY_REWARDS[tier].coins) {
      issues.push(`${tier} coin reward mismatch`);
    }
    if (obj.rewardXp !== LEVEL_MASTERY_REWARDS[tier].xp) {
      issues.push(`${tier} XP reward mismatch`);
    }
  }
  return { ok: issues.length === 0, issues };
}

export interface MasteryRunInput {
  movesUsed: number;
  starsEarned: LevelStarRating;
  flags?: Partial<RunIntegrityFlags> | null;
  extraContainersAdded?: number;
}

function evaluateSingleObjective(
  obj: LevelMasteryObjectiveDefinition,
  mode: GameMode,
  input: MasteryRunInput,
): { passed: boolean; missedReasons: string[] } {
  const missed: string[] = [];
  const safeMoves = Math.max(1, Math.floor(input.movesUsed));
  const usedUndo = Boolean(input.flags?.usedUndo);
  const usedHint = Boolean(input.flags?.usedHint);
  const usedExtra =
    Boolean(input.flags?.usedExtra) ||
    Math.max(0, Math.floor(input.extraContainersAdded ?? 0)) > 0;
  const extraLabel = getExtraLabel(mode);

  if (obj.requiresThreeStars && input.starsEarned < 3) {
    missed.push(`Need 3★ (≤ ${obj.parMoves} moves)`);
  } else if (obj.targetMoves !== undefined && safeMoves > obj.targetMoves) {
    missed.push(`Finish in ≤ ${obj.targetMoves} moves (used ${safeMoves})`);
  }

  if (obj.requiresNoUndo && usedUndo) {
    missed.push('Undo used');
  }
  if (obj.requiresNoHint && usedHint) {
    missed.push('Hint used');
  }
  if (obj.requiresNoExtra && usedExtra) {
    missed.push(`${extraLabel} used`);
  }

  return {
    passed: missed.length === 0,
    missedReasons: missed,
  };
}

export function recomputeLevelMasteryTotals(
  state: Pick<LevelMasteryState, 'water' | 'ball'>,
): LevelMasteryState {
  let totalBronze = 0;
  let totalSilver = 0;
  let totalGold = 0;
  let totalCoinsEarned = 0;
  let totalXpEarned = 0;

  for (const mode of ['water', 'ball'] as const) {
    const records = state[mode];
    for (const rec of Object.values(records)) {
      if (rec.bronze) totalBronze += 1;
      if (rec.silver) totalSilver += 1;
      if (rec.gold) totalGold += 1;
      for (const tier of rec.claimedTiers) {
        if (rec[tier]) {
          totalCoinsEarned += LEVEL_MASTERY_REWARDS[tier].coins;
          totalXpEarned += LEVEL_MASTERY_REWARDS[tier].xp;
        }
      }
    }
  }

  return {
    water: state.water,
    ball: state.ball,
    totalBronze,
    totalSilver,
    totalGold,
    totalCoinsEarned,
    totalXpEarned,
  };
}

function sanitizeLevelMasteryRecord(raw: unknown): LevelMasteryRecord | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const rec = raw as Record<string, unknown>;
  const bronze = rec.bronze === true;
  const silver = rec.silver === true;
  const gold = rec.gold === true;
  if (!bronze && !silver && !gold) {
    return null;
  }

  const rawClaimed = Array.isArray(rec.claimedTiers) ? rec.claimedTiers : [];
  const claimedSet = new Set<LevelMasteryTier>();
  for (const t of rawClaimed) {
    if (
      (t === 'bronze' && bronze) ||
      (t === 'silver' && silver) ||
      (t === 'gold' && gold)
    ) {
      claimedSet.add(t);
    }
  }

  return {
    bronze,
    silver,
    gold,
    bronzeAchievedAtIso:
      bronze && typeof rec.bronzeAchievedAtIso === 'string'
        ? rec.bronzeAchievedAtIso
        : null,
    silverAchievedAtIso:
      silver && typeof rec.silverAchievedAtIso === 'string'
        ? rec.silverAchievedAtIso
        : null,
    goldAchievedAtIso:
      gold && typeof rec.goldAchievedAtIso === 'string'
        ? rec.goldAchievedAtIso
        : null,
    claimedTiers: LEVEL_MASTERY_TIERS.filter((t) => claimedSet.has(t)),
  };
}

export function sanitizeLevelMasteryState(raw: unknown): LevelMasteryState {
  const empty = createInitialLevelMasteryState();
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return empty;
  }
  const source = raw as Record<string, unknown>;
  const water: Record<number, LevelMasteryRecord> = {};
  const ball: Record<number, LevelMasteryRecord> = {};

  for (const [mode, target] of [
    ['water', water],
    ['ball', ball],
  ] as const) {
    const modeRaw = source[mode];
    if (typeof modeRaw !== 'object' || modeRaw === null || Array.isArray(modeRaw)) {
      continue;
    }
    for (const [key, val] of Object.entries(modeRaw as Record<string, unknown>)) {
      const levelNum = Number(key);
      if (!Number.isInteger(levelNum) || levelNum < MIN_LEVEL || levelNum > MAX_LEVEL) {
        continue;
      }
      const cleaned = sanitizeLevelMasteryRecord(val);
      if (cleaned) {
        target[levelNum] = cleaned;
      }
    }
  }

  return recomputeLevelMasteryTotals({ water, ball });
}

/**
 * Evaluates Bronze, Silver, and Gold mastery progress for a completed level run.
 * - Never revokes previously earned tiers.
 * - Never retroactively evaluates or awards when run integrity flags are missing.
 * - Returns exact-once reward eligibility via `claimedTiers` (and caller must also
 *   apply idempotent coin/XP ledgers).
 */
export function evaluateLevelMasteryCompletion(
  prevStateInput: LevelMasteryState | undefined,
  mode: GameMode,
  levelNumber: number,
  input: MasteryRunInput,
  nowIso: string = new Date().toISOString(),
  override?: MasteryMetadataOverride,
): {
  nextState: LevelMasteryState;
  outcome: LevelMasteryCompletionOutcome;
} {
  const safeLevel = clampLevelNumber(levelNumber);
  const baseState = sanitizeLevelMasteryState(prevStateInput);
  const existingRecord = baseState[mode][safeLevel] ?? createEmptyLevelMasteryRecord();
  const def = getLevelMasteryDefinition(mode, safeLevel, override);

  const hasTrackedFlags =
    input.flags !== undefined && input.flags !== null;

  if (!hasTrackedFlags) {
    const buildUntracked = (tier: LevelMasteryTier): LevelMasteryTierResult => ({
      tier,
      id: def.objectives[tier].id,
      achievedThisRun: false,
      alreadyAchieved: existingRecord[tier],
      newlyAchieved: false,
      coinsAwarded: 0,
      xpAwarded: 0,
      missedReasons: ['Run integrity data unavailable'],
    });
    return {
      nextState: baseState,
      outcome: {
        mode,
        levelNumber: safeLevel,
        skippedUntracked: true,
        tiers: {
          bronze: buildUntracked('bronze'),
          silver: buildUntracked('silver'),
          gold: buildUntracked('gold'),
        },
        newlyAchievedTiers: [],
        coinsAwarded: 0,
        xpAwarded: 0,
      },
    };
  }

  const nextRecord: LevelMasteryRecord = {
    ...existingRecord,
    claimedTiers: [...existingRecord.claimedTiers],
  };
  const claimedSet = new Set<LevelMasteryTier>(nextRecord.claimedTiers);
  const newlyAchievedTiers: LevelMasteryTier[] = [];
  let coinsAwarded = 0;
  let xpAwarded = 0;

  const tierResults = {} as Record<LevelMasteryTier, LevelMasteryTierResult>;

  for (const tier of LEVEL_MASTERY_TIERS) {
    const obj = def.objectives[tier];
    const alreadyAchieved = existingRecord[tier];
    const evalRes = evaluateSingleObjective(obj, mode, input);
    const achievedThisRun = evalRes.passed;
    const newlyAchieved = !alreadyAchieved && achievedThisRun;

    let tierCoins = 0;
    let tierXp = 0;

    if (newlyAchieved) {
      nextRecord[tier] = true;
      const isoField =
        tier === 'bronze'
          ? 'bronzeAchievedAtIso'
          : tier === 'silver'
            ? 'silverAchievedAtIso'
            : 'goldAchievedAtIso';
      nextRecord[isoField] = nextRecord[isoField] ?? nowIso;
      newlyAchievedTiers.push(tier);
    }

    if (newlyAchieved && !claimedSet.has(tier)) {
      tierCoins = obj.rewardCoins;
      tierXp = obj.rewardXp;
      coinsAwarded += tierCoins;
      xpAwarded += tierXp;
    }

    tierResults[tier] = {
      tier,
      id: obj.id,
      achievedThisRun,
      alreadyAchieved,
      newlyAchieved,
      coinsAwarded: tierCoins,
      xpAwarded: tierXp,
      missedReasons: evalRes.missedReasons,
    };
  }

  if (newlyAchievedTiers.length === 0) {
    return {
      nextState: baseState,
      outcome: {
        mode,
        levelNumber: safeLevel,
        skippedUntracked: false,
        tiers: tierResults,
        newlyAchievedTiers: [],
        coinsAwarded: 0,
        xpAwarded: 0,
      },
    };
  }

  nextRecord.claimedTiers = LEVEL_MASTERY_TIERS.filter((t) => claimedSet.has(t));
  const nextWater = mode === 'water' ? { ...baseState.water, [safeLevel]: nextRecord } : baseState.water;
  const nextBall = mode === 'ball' ? { ...baseState.ball, [safeLevel]: nextRecord } : baseState.ball;
  const nextState = recomputeLevelMasteryTotals({ water: nextWater, ball: nextBall });

  return {
    nextState,
    outcome: {
      mode,
      levelNumber: safeLevel,
      skippedUntracked: false,
      tiers: tierResults,
      newlyAchievedTiers,
      coinsAwarded,
      xpAwarded,
    },
  };
}

export function getLevelMasteryRecord(
  profile: Pick<PlayerProfile, 'levelMastery'>,
  mode: GameMode,
  levelNumber: number,
): LevelMasteryRecord {
  const safeLevel = clampLevelNumber(levelNumber);
  const existing = profile.levelMastery?.[mode]?.[safeLevel];
  if (!existing) return createEmptyLevelMasteryRecord();
  return existing;
}

export function getEarnedMasteryTierCount(record: LevelMasteryRecord): number {
  return (record.bronze ? 1 : 0) + (record.silver ? 1 : 0) + (record.gold ? 1 : 0);
}

/**
 * Evaluates live objective eligibility during active gameplay for the HUD strip
 * and Pause menu without mutating any save data.
 */
export function getLiveMasteryStatuses(
  def: LevelMasteryDefinition,
  existingRecord: LevelMasteryRecord,
  movesUsed: number,
  flags: Partial<RunIntegrityFlags> | null | undefined,
  extraContainersAdded: number = 0,
): LiveMasteryObjectiveStatus[] {
  const safeMoves = Math.max(0, Math.floor(movesUsed));
  const usedUndo = Boolean(flags?.usedUndo);
  const usedHint = Boolean(flags?.usedHint);
  const usedExtra =
    Boolean(flags?.usedExtra) || Math.max(0, Math.floor(extraContainersAdded)) > 0;
  const extraLabel = getExtraLabel(def.mode);

  return LEVEL_MASTERY_TIERS.map((tier) => {
    const obj = def.objectives[tier];
    const alreadyAchieved = Boolean(existingRecord[tier]);

    if (alreadyAchieved) {
      return {
        tier,
        shortLabel: obj.shortLabel,
        description: obj.description,
        alreadyAchieved: true,
        stillEligible: true,
        statusText: 'Earned',
      };
    }

    const blockers: string[] = [];
    if (obj.targetMoves !== undefined && safeMoves > obj.targetMoves) {
      blockers.push(`> ${obj.targetMoves} moves`);
    }
    if (obj.requiresNoUndo && usedUndo) {
      blockers.push('Undo used');
    }
    if (obj.requiresNoHint && usedHint) {
      blockers.push('Hint used');
    }
    if (obj.requiresNoExtra && usedExtra) {
      blockers.push(`${extraLabel} used`);
    }

    const stillEligible = blockers.length === 0;
    let statusText = 'Active';
    if (!stillEligible) {
      statusText = blockers[0];
    } else if (obj.targetMoves !== undefined) {
      const left = Math.max(0, obj.targetMoves - safeMoves);
      statusText = `${left} left`;
    }

    return {
      tier,
      shortLabel: obj.shortLabel,
      description: obj.description,
      alreadyAchieved: false,
      stillEligible,
      statusText,
    };
  });
}

function summarizeModeMastery(
  records: Record<number, LevelMasteryRecord> | undefined,
): LevelMasteryModeSummary {
  let bronzeCount = 0;
  let silverCount = 0;
  let goldCount = 0;
  let levelsWithAnyMastery = 0;
  let levelsFullyMastered = 0;

  if (records) {
    for (const rec of Object.values(records)) {
      if (!rec) continue;
      const b = rec.bronze ? 1 : 0;
      const s = rec.silver ? 1 : 0;
      const g = rec.gold ? 1 : 0;
      const total = b + s + g;
      if (total > 0) levelsWithAnyMastery += 1;
      if (total === MAX_TIERS_PER_LEVEL) levelsFullyMastered += 1;
      bronzeCount += b;
      silverCount += s;
      goldCount += g;
    }
  }

  return {
    bronzeCount,
    silverCount,
    goldCount,
    levelsWithAnyMastery,
    levelsFullyMastered,
    totalTiersEarned: bronzeCount + silverCount + goldCount,
    totalTiersPossible: MAX_LEVEL * MAX_TIERS_PER_LEVEL,
    totalLevels: MAX_LEVEL,
  };
}

export function getLevelMasterySummary(
  profile: Pick<PlayerProfile, 'levelMastery'>,
): LevelMasteryOverallSummary {
  const water = summarizeModeMastery(profile.levelMastery?.water);
  const ball = summarizeModeMastery(profile.levelMastery?.ball);
  const totalBronze = water.bronzeCount + ball.bronzeCount;
  const totalSilver = water.silverCount + ball.silverCount;
  const totalGold = water.goldCount + ball.goldCount;
  const sanitized = profile.levelMastery
    ? recomputeLevelMasteryTotals(profile.levelMastery)
    : createInitialLevelMasteryState();

  return {
    water,
    ball,
    totalBronze,
    totalSilver,
    totalGold,
    totalTiersEarned: totalBronze + totalSilver + totalGold,
    totalTiersPossible: MAX_LEVEL * MAX_TIERS_PER_LEVEL * 2,
    totalCoinsEarned: sanitized.totalCoinsEarned,
    totalXpEarned: sanitized.totalXpEarned,
  };
}

export interface ClaimableMasterySummary {
  claimableCount: number;
  claimableCoins: number;
  claimableXp: number;
}

export function getClaimableMasterySummary(
  profile: Pick<PlayerProfile, 'levelMastery'>,
): ClaimableMasterySummary {
  let claimableCount = 0;
  let claimableCoins = 0;
  let claimableXp = 0;
  const mastery = profile.levelMastery;
  if (!mastery) {
    return { claimableCount, claimableCoins, claimableXp };
  }
  for (const mode of ['water', 'ball'] as const) {
    const records = mastery[mode];
    if (!records) continue;
    for (const rec of Object.values(records)) {
      if (!rec) continue;
      for (const tier of LEVEL_MASTERY_TIERS) {
        if (rec[tier] && !rec.claimedTiers.includes(tier)) {
          claimableCount += 1;
          claimableCoins += LEVEL_MASTERY_REWARDS[tier].coins;
          claimableXp += LEVEL_MASTERY_REWARDS[tier].xp;
        }
      }
    }
  }
  return { claimableCount, claimableCoins, claimableXp };
}

export function markLevelMasteryTiersClaimed(
  prevStateInput: LevelMasteryState | undefined,
  mode: GameMode,
  levelNumber: number,
  tiers: readonly LevelMasteryTier[],
): {
  nextState: LevelMasteryState;
  newlyClaimed: LevelMasteryTier[];
  coinsToAward: number;
  xpToAward: number;
} {
  const safeLevel = clampLevelNumber(levelNumber);
  const base = sanitizeLevelMasteryState(prevStateInput);
  const existing = base[mode][safeLevel];
  if (!existing) {
    return { nextState: base, newlyClaimed: [], coinsToAward: 0, xpToAward: 0 };
  }

  const claimedSet = new Set<LevelMasteryTier>(existing.claimedTiers);
  const newlyClaimed: LevelMasteryTier[] = [];
  let coinsToAward = 0;
  let xpToAward = 0;

  for (const tier of tiers) {
    if (existing[tier] && !claimedSet.has(tier)) {
      claimedSet.add(tier);
      newlyClaimed.push(tier);
      coinsToAward += LEVEL_MASTERY_REWARDS[tier].coins;
      xpToAward += LEVEL_MASTERY_REWARDS[tier].xp;
    }
  }

  if (newlyClaimed.length === 0) {
    return { nextState: base, newlyClaimed: [], coinsToAward: 0, xpToAward: 0 };
  }

  const updatedRecord: LevelMasteryRecord = {
    ...existing,
    claimedTiers: LEVEL_MASTERY_TIERS.filter((t) => claimedSet.has(t)),
  };
  const nextWater = mode === 'water' ? { ...base.water, [safeLevel]: updatedRecord } : base.water;
  const nextBall = mode === 'ball' ? { ...base.ball, [safeLevel]: updatedRecord } : base.ball;
  return {
    nextState: recomputeLevelMasteryTotals({ water: nextWater, ball: nextBall }),
    newlyClaimed,
    coinsToAward,
    xpToAward,
  };
}
