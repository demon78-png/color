import { grantBoosters } from '../economy/boosterService';
import { awardCoins, hasProcessedRewardKey } from '../economy/economyService';
import { createSeededRng } from '../game/level-generation/seededRandom';
import {
  getPlayerLevelProgress,
  syncProfileXpProgression,
} from '../profile/playerProgressionService';
import { resolveCustomizationWithUnlocks } from '../profile/profileCustomization';
import type { BoosterInventory, EconomyTransaction } from '../types/economy';
import type { GameMode } from '../types/game';
import type { PlayerProfile } from '../types/profile';
import {
  MAX_WEEKLY_COUNTED_KEYS_PER_OBJECTIVE,
  MAX_WEEKLY_RECENT_SUMMARIES,
  WEEKLY_CHALLENGE_MAX_REWARD,
  WEEKLY_CHALLENGE_OBJECTIVES_PER_WEEK,
  WEEKLY_CHALLENGE_REWARDS,
  type WeeklyChallengeDefinition,
  type WeeklyChallengeObjectiveDefinition,
  type WeeklyChallengeObjectiveType,
  type WeeklyChallengeRecentSummary,
  type WeeklyChallengesState,
  type WeeklyChallengeTier,
} from '../types/weeklyChallenge';
import {
  diffLocalCalendarDays,
  getLocalDateKey,
  isValidLocalDateKey,
} from './dailyRewardsService';

/** Known Monday in local calendar used as the stable epoch for week cycles. */
const EPOCH_MONDAY_KEY = '2026-01-05';
const MAX_WEEKLY_CACHE_SIZE = 12;

const weeklyDefinitionCache = new Map<string, WeeklyChallengeDefinition>();

interface ObjectiveTemplate {
  slotKey: string;
  tier: WeeklyChallengeTier;
  type: WeeklyChallengeObjectiveType;
  title: string;
  description: string;
  modeScope: GameMode | 'both';
  target: number;
  rewardCoins: number;
  rewardXp: number;
}

const STANDARD_OBJECTIVE_TEMPLATES: readonly ObjectiveTemplate[] = [
  {
    slotKey: 'std_water_clears',
    tier: 'standard',
    type: 'water_clears',
    title: 'Water Sort Sprint',
    description: 'Clear 3 distinct Water Sort levels this week.',
    modeScope: 'water',
    target: 3,
    rewardCoins: WEEKLY_CHALLENGE_REWARDS.STANDARD_COINS,
    rewardXp: WEEKLY_CHALLENGE_REWARDS.STANDARD_XP,
  },
  {
    slotKey: 'std_ball_clears',
    tier: 'standard',
    type: 'ball_clears',
    title: 'Ball Sort Run',
    description: 'Clear 3 distinct Ball Sort levels this week.',
    modeScope: 'ball',
    target: 3,
    rewardCoins: WEEKLY_CHALLENGE_REWARDS.STANDARD_COINS,
    rewardXp: WEEKLY_CHALLENGE_REWARDS.STANDARD_XP,
  },
  {
    slotKey: 'std_mixed_clears',
    tier: 'standard',
    type: 'mixed_clears',
    title: 'Dual-Mode Explorer',
    description: 'Clear 4 distinct levels across Water or Ball Sort.',
    modeScope: 'both',
    target: 4,
    rewardCoins: WEEKLY_CHALLENGE_REWARDS.STANDARD_COINS,
    rewardXp: WEEKLY_CHALLENGE_REWARDS.STANDARD_XP,
  },
  {
    slotKey: 'std_earn_stars',
    tier: 'standard',
    type: 'earn_stars',
    title: 'Star Collector',
    description: 'Earn 6 new stars from level completions or upgrades.',
    modeScope: 'both',
    target: 6,
    rewardCoins: WEEKLY_CHALLENGE_REWARDS.STANDARD_COINS,
    rewardXp: WEEKLY_CHALLENGE_REWARDS.STANDARD_XP,
  },
];

const SKILL_OBJECTIVE_TEMPLATES: readonly ObjectiveTemplate[] = [
  {
    slotKey: 'skl_no_hint_clears',
    tier: 'skill',
    type: 'no_hint_clears',
    title: 'Sharp Instincts',
    description: 'Clear 3 distinct levels without using hints.',
    modeScope: 'both',
    target: 3,
    rewardCoins: WEEKLY_CHALLENGE_REWARDS.SKILL_COINS,
    rewardXp: WEEKLY_CHALLENGE_REWARDS.SKILL_XP,
  },
  {
    slotKey: 'skl_no_undo_clears',
    tier: 'skill',
    type: 'no_undo_clears',
    title: 'Steady Hands',
    description: 'Clear 2 distinct levels without using Undo.',
    modeScope: 'both',
    target: 2,
    rewardCoins: WEEKLY_CHALLENGE_REWARDS.SKILL_COINS,
    rewardXp: WEEKLY_CHALLENGE_REWARDS.SKILL_XP,
  },
  {
    slotKey: 'skl_perfect_clears',
    tier: 'skill',
    type: 'perfect_clears',
    title: 'Flawless Solve',
    description: 'Earn 1 Perfect level clear (3 stars, no boosters).',
    modeScope: 'both',
    target: 1,
    rewardCoins: WEEKLY_CHALLENGE_REWARDS.SKILL_COINS,
    rewardXp: WEEKLY_CHALLENGE_REWARDS.SKILL_XP,
  },
];

export type WeeklyChallengeErrorCode =
  | 'invalid_week'
  | 'clock_rollback'
  | 'save_conflict'
  | 'objective_not_found'
  | 'objective_incomplete'
  | 'already_claimed'
  | 'all_clear_incomplete';

export interface WeeklyObjectiveStatus {
  definition: WeeklyChallengeObjectiveDefinition;
  progress: number;
  target: number;
  completed: boolean;
  claimed: boolean;
  canClaim: boolean;
  percentComplete: number;
}

export interface WeeklyChallengeStatus {
  weekStartKey: string;
  weekEndKey: string;
  title: string;
  seed: string;
  objectives: WeeklyObjectiveStatus[];
  completedCount: number;
  claimedCount: number;
  totalObjectives: number;
  allCompleted: boolean;
  allClearClaimed: boolean;
  canClaimAllClear: boolean;
  allClearReward: WeeklyChallengeDefinition['allClearReward'];
  maxWeeklyReward: WeeklyChallengeDefinition['maxWeeklyReward'];
  clockMismatch: boolean;
  msUntilReset: number;
  completedWeeksCount: number;
  completedObjectivesTotal: number;
  recentWeeks: WeeklyChallengeRecentSummary[];
}

export interface WeeklyProgressLevelInput {
  mode: GameMode;
  levelNumber: number;
  starsEarned: number;
  prevBestStars: number;
  hasRunIntegrity: boolean;
  usedHint: boolean;
  usedUndo: boolean;
  isPerfect: boolean;
  nowDate?: Date;
}

export interface WeeklyClaimOptions {
  saveConflictDetected?: boolean;
  nowIso?: string;
}

export interface WeeklyObjectiveClaimResult {
  ok: boolean;
  profile: PlayerProfile;
  objectiveId: string;
  coinsAwarded: number;
  xpAwarded: number;
  leveledUp: boolean;
  previousLevel: number;
  currentLevel: number;
  transaction?: EconomyTransaction;
  error?: string;
  errorCode?: WeeklyChallengeErrorCode;
}

export interface WeeklyAllClearClaimResult {
  ok: boolean;
  profile: PlayerProfile;
  weekStartKey: string;
  coinsAwarded: number;
  xpAwarded: number;
  boostersAwarded: Partial<BoosterInventory>;
  leveledUp: boolean;
  previousLevel: number;
  currentLevel: number;
  transaction?: EconomyTransaction;
  error?: string;
  errorCode?: WeeklyChallengeErrorCode;
}

export function createInitialWeeklyChallengesState(): WeeklyChallengesState {
  return {
    currentWeekKey: null,
    lastSeenWeekKey: null,
    progressByObjective: {},
    countedKeysByObjective: {},
    claimedObjectiveIds: [],
    allClearBonusClaimed: false,
    completedObjectivesTotal: 0,
    standardObjectivesClaimedTotal: 0,
    skillObjectivesClaimedTotal: 0,
    allClearBonusesClaimedTotal: 0,
    completedWeeksCount: 0,
    recentWeeks: [],
  };
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sanitizeNonNegativeInt(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.floor(value));
}

/**
 * Adds whole local calendar days safely at local noon to prevent DST hour-shift bugs.
 */
export function addLocalCalendarDays(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const shifted = new Date(y, m - 1, d, 12, 0, 0, 0);
  shifted.setDate(shifted.getDate() + Math.floor(deltaDays));
  return getLocalDateKey(shifted);
}

export function isValidLocalWeekStartKey(value: unknown): value is string {
  if (!isValidLocalDateKey(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const probe = new Date(y, m - 1, d, 12, 0, 0, 0);
  return probe.getDay() === 1;
}

/**
 * Returns the local Monday YYYY-MM-DD key identifying the weekly cycle for `date`.
 * Uses DST-safe noon calendar day diffs relative to EPOCH_MONDAY_KEY.
 */
export function getLocalWeekStartKey(date: Date = new Date()): string {
  const todayKey = getLocalDateKey(date);
  const diffDays = diffLocalCalendarDays(EPOCH_MONDAY_KEY, todayKey);
  const weekIndex = Math.floor(diffDays / 7);
  return addLocalCalendarDays(EPOCH_MONDAY_KEY, weekIndex * 7);
}

export function getLocalWeekEndKey(weekStartKey: string): string {
  return addLocalCalendarDays(weekStartKey, 6);
}

export function getMsUntilNextLocalWeekReset(now: Date = new Date()): number {
  const weekStartKey = getLocalWeekStartKey(now);
  const nextWeekStartKey = addLocalCalendarDays(weekStartKey, 7);
  const [y, m, d] = nextWeekStartKey.split('-').map(Number);
  const nextMondayMidnight = new Date(y, m - 1, d, 0, 0, 0, 0);
  return Math.max(0, nextMondayMidnight.getTime() - now.getTime());
}

export function formatCountdownToWeekReset(msRaw: number): string {
  const safeMs =
    typeof msRaw === 'number' && Number.isFinite(msRaw) ? Math.max(0, msRaw) : 0;
  const totalSeconds = Math.floor(safeMs / 1000);
  const days = Math.floor(totalSeconds / 86_400);
  const hours = Math.floor((totalSeconds % 86_400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (days >= 1) {
    return `${days}d ${String(hours).padStart(2, '0')}h`;
  }
  if (hours >= 1) {
    return `${hours}h ${String(minutes).padStart(2, '0')}m`;
  }
  if (minutes >= 1) {
    return `${minutes}m ${String(seconds).padStart(2, '0')}s`;
  }
  return `${String(seconds).padStart(2, '0')}s`;
}

export function formatWeekDateRange(weekStartKey: string): string {
  if (!isValidLocalWeekStartKey(weekStartKey)) return weekStartKey;
  const endKey = getLocalWeekEndKey(weekStartKey);
  const [sy, sm, sd] = weekStartKey.split('-').map(Number);
  const [ey, em, ed] = endKey.split('-').map(Number);
  const start = new Date(sy, sm - 1, sd, 12, 0, 0, 0);
  const end = new Date(ey, em - 1, ed, 12, 0, 0, 0);
  const startLabel = start.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const endLabel = end.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  return `${startLabel} – ${endLabel}`;
}

export function getWeeklyObjectiveId(weekStartKey: string, slotKey: string): string {
  return `${weekStartKey}:${slotKey}`;
}

export function getWeeklyObjectiveCoinKey(objectiveId: string): string {
  return `weekly_challenge:${objectiveId}`;
}

export function getWeeklyAllClearCoinKey(weekStartKey: string): string {
  return `weekly_challenge:${weekStartKey}:all_clear`;
}

/**
 * Generates a deterministic weekly challenge definition containing exactly
 * 2 standard objectives and 2 skill objectives with approved reward values.
 */
export function getWeeklyChallengeDefinition(
  weekStartKey: string,
): WeeklyChallengeDefinition {
  const safeWeekKey = isValidLocalWeekStartKey(weekStartKey)
    ? weekStartKey
    : EPOCH_MONDAY_KEY;
  const cached = weeklyDefinitionCache.get(safeWeekKey);
  if (cached) return cached;

  const seed = `WC-${safeWeekKey}`;
  const rng = createSeededRng(seed);

  const [stdA, stdB] = rng.shuffle(STANDARD_OBJECTIVE_TEMPLATES).slice(0, 2);
  const [sklA, sklB] = rng.shuffle(SKILL_OBJECTIVE_TEMPLATES).slice(0, 2);

  const selected = [stdA, stdB, sklA, sklB];
  const objectives: WeeklyChallengeObjectiveDefinition[] = selected.map((tpl) => ({
    id: getWeeklyObjectiveId(safeWeekKey, tpl.slotKey),
    slotKey: tpl.slotKey,
    tier: tpl.tier,
    type: tpl.type,
    title: tpl.title,
    description: tpl.description,
    modeScope: tpl.modeScope,
    target: tpl.target,
    rewardCoins: tpl.rewardCoins,
    rewardXp: tpl.rewardXp,
  }));

  const weekIndex = Math.floor(
    diffLocalCalendarDays(EPOCH_MONDAY_KEY, safeWeekKey) / 7,
  );
  const cycleLabel = weekIndex >= 0 ? `Week ${weekIndex + 1}` : 'Weekly Challenge';

  const definition: WeeklyChallengeDefinition = {
    weekStartKey: safeWeekKey,
    weekEndKey: getLocalWeekEndKey(safeWeekKey),
    seed,
    title: `${cycleLabel} Objectives`,
    objectives,
    allClearReward: {
      coins: WEEKLY_CHALLENGE_REWARDS.ALL_CLEAR_COINS,
      xp: WEEKLY_CHALLENGE_REWARDS.ALL_CLEAR_XP,
      boosters: { ...WEEKLY_CHALLENGE_REWARDS.ALL_CLEAR_BOOSTERS },
    },
    maxWeeklyReward: { ...WEEKLY_CHALLENGE_MAX_REWARD },
  };

  if (weeklyDefinitionCache.size >= MAX_WEEKLY_CACHE_SIZE) {
    const oldestKey = weeklyDefinitionCache.keys().next().value;
    if (oldestKey) weeklyDefinitionCache.delete(oldestKey);
  }
  weeklyDefinitionCache.set(safeWeekKey, definition);
  return definition;
}

export function sanitizeWeeklyChallengesState(raw: unknown): WeeklyChallengesState {
  const baseline = createInitialWeeklyChallengesState();
  if (!isPlainRecord(raw)) return baseline;

  const currentWeekKey = isValidLocalWeekStartKey(raw.currentWeekKey)
    ? raw.currentWeekKey
    : null;
  const lastSeenWeekKey = isValidLocalWeekStartKey(raw.lastSeenWeekKey)
    ? raw.lastSeenWeekKey
    : currentWeekKey;

  const progressByObjective: Record<string, number> = {};
  if (isPlainRecord(raw.progressByObjective)) {
    const entries = Object.entries(raw.progressByObjective);
    for (const [key, value] of entries.slice(0, 12)) {
      if (typeof key === 'string' && key.trim().length > 0 && key.length <= 80) {
        progressByObjective[key] = sanitizeNonNegativeInt(value, 0);
      }
    }
  }

  const countedKeysByObjective: Record<string, string[]> = {};
  if (isPlainRecord(raw.countedKeysByObjective)) {
    const entries = Object.entries(raw.countedKeysByObjective);
    for (const [key, value] of entries.slice(0, 12)) {
      if (
        typeof key === 'string' &&
        key.trim().length > 0 &&
        key.length <= 80 &&
        Array.isArray(value)
      ) {
        const deduped = Array.from(
          new Set(
            value.filter(
              (item): item is string =>
                typeof item === 'string' &&
                /^(water|ball):[1-9]\d{0,2}$/.test(item),
            ),
          ),
        ).slice(0, MAX_WEEKLY_COUNTED_KEYS_PER_OBJECTIVE);
        countedKeysByObjective[key] = deduped;
      }
    }
  }

  const claimedObjectiveIds = Array.isArray(raw.claimedObjectiveIds)
    ? Array.from(
        new Set(
          raw.claimedObjectiveIds.filter(
            (id): id is string =>
              typeof id === 'string' && id.trim().length > 0 && id.length <= 80,
          ),
        ),
      ).slice(0, WEEKLY_CHALLENGE_OBJECTIVES_PER_WEEK)
    : [];

  const allClearBonusClaimed = raw.allClearBonusClaimed === true;

  const recentWeeks: WeeklyChallengeRecentSummary[] = [];
  if (Array.isArray(raw.recentWeeks)) {
    const seenWeeks = new Set<string>();
    for (const item of raw.recentWeeks) {
      if (!isPlainRecord(item)) continue;
      if (!isValidLocalWeekStartKey(item.weekStartKey)) continue;
      if (seenWeeks.has(item.weekStartKey)) continue;
      seenWeeks.add(item.weekStartKey);
      const totalObjectives = Math.max(
        1,
        Math.min(
          WEEKLY_CHALLENGE_OBJECTIVES_PER_WEEK,
          sanitizeNonNegativeInt(
            item.totalObjectives,
            WEEKLY_CHALLENGE_OBJECTIVES_PER_WEEK,
          ),
        ),
      );
      recentWeeks.push({
        weekStartKey: item.weekStartKey,
        weekEndKey: isValidLocalDateKey(item.weekEndKey)
          ? item.weekEndKey
          : getLocalWeekEndKey(item.weekStartKey),
        completedObjectives: Math.min(
          totalObjectives,
          sanitizeNonNegativeInt(item.completedObjectives, 0),
        ),
        totalObjectives,
        claimedObjectives: Math.min(
          totalObjectives,
          sanitizeNonNegativeInt(item.claimedObjectives, 0),
        ),
        allClearClaimed: item.allClearClaimed === true,
      });
      if (recentWeeks.length >= MAX_WEEKLY_RECENT_SUMMARIES) break;
    }
  }

  const standardObjectivesClaimedTotal = sanitizeNonNegativeInt(
    raw.standardObjectivesClaimedTotal,
    0,
  );
  const skillObjectivesClaimedTotal = sanitizeNonNegativeInt(
    raw.skillObjectivesClaimedTotal,
    0,
  );
  const allClearBonusesClaimedTotal = sanitizeNonNegativeInt(
    raw.allClearBonusesClaimedTotal,
    0,
  );
  const completedObjectivesTotal = Math.max(
    standardObjectivesClaimedTotal + skillObjectivesClaimedTotal,
    sanitizeNonNegativeInt(raw.completedObjectivesTotal, 0),
  );
  const completedWeeksCount = Math.max(
    allClearBonusesClaimedTotal,
    sanitizeNonNegativeInt(raw.completedWeeksCount, 0),
  );

  return {
    currentWeekKey,
    lastSeenWeekKey,
    progressByObjective,
    countedKeysByObjective,
    claimedObjectiveIds,
    allClearBonusClaimed,
    completedObjectivesTotal,
    standardObjectivesClaimedTotal,
    skillObjectivesClaimedTotal,
    allClearBonusesClaimedTotal,
    completedWeeksCount,
    recentWeeks,
  };
}

function getSafeWeeklyState(profile: PlayerProfile): WeeklyChallengesState {
  if (!profile.weeklyChallenges) return createInitialWeeklyChallengesState();
  return sanitizeWeeklyChallengesState(profile.weeklyChallenges);
}

function isClockRollbackForWeek(
  state: WeeklyChallengesState,
  activeWeekKey: string,
): boolean {
  if (!state.lastSeenWeekKey) return false;
  return diffLocalCalendarDays(activeWeekKey, state.lastSeenWeekKey) > 0;
}

function buildRecentSummary(
  state: WeeklyChallengesState,
  weekStartKey: string,
): WeeklyChallengeRecentSummary {
  const def = getWeeklyChallengeDefinition(weekStartKey);
  let completedObjectives = 0;
  let claimedObjectives = 0;
  for (const obj of def.objectives) {
    const progress = state.progressByObjective[obj.id] ?? 0;
    if (progress >= obj.target) completedObjectives += 1;
    if (state.claimedObjectiveIds.includes(obj.id)) claimedObjectives += 1;
  }
  return {
    weekStartKey,
    weekEndKey: def.weekEndKey,
    completedObjectives,
    totalObjectives: def.objectives.length,
    claimedObjectives,
    allClearClaimed: state.allClearBonusClaimed,
  };
}

/**
 * Transitions the weekly state forward safely when the calendar advances to a
 * new Monday cycle, archiving the prior week summary. Never wipes state when
 * the local clock moves backward.
 */
export function rolloverWeeklyChallengesState(
  state: WeeklyChallengesState,
  activeWeekKey: string,
): { state: WeeklyChallengesState; clockMismatch: boolean; rolledOver: boolean } {
  if (isClockRollbackForWeek(state, activeWeekKey)) {
    return { state, clockMismatch: true, rolledOver: false };
  }

  if (state.currentWeekKey === activeWeekKey) {
    if (state.lastSeenWeekKey !== activeWeekKey) {
      return {
        state: { ...state, lastSeenWeekKey: activeWeekKey },
        clockMismatch: false,
        rolledOver: false,
      };
    }
    return { state, clockMismatch: false, rolledOver: false };
  }

  const nextRecentWeeks = [...state.recentWeeks];
  if (state.currentWeekKey && isValidLocalWeekStartKey(state.currentWeekKey)) {
    const summary = buildRecentSummary(state, state.currentWeekKey);
    const hasActivity =
      summary.completedObjectives > 0 ||
      summary.claimedObjectives > 0 ||
      summary.allClearClaimed ||
      Object.values(state.progressByObjective).some((n) => n > 0);
    if (hasActivity) {
      const filtered = nextRecentWeeks.filter(
        (entry) => entry.weekStartKey !== state.currentWeekKey,
      );
      nextRecentWeeks.length = 0;
      nextRecentWeeks.push(summary, ...filtered);
      nextRecentWeeks.splice(MAX_WEEKLY_RECENT_SUMMARIES);
    }
  }

  return {
    state: {
      ...state,
      currentWeekKey: activeWeekKey,
      lastSeenWeekKey: activeWeekKey,
      progressByObjective: {},
      countedKeysByObjective: {},
      claimedObjectiveIds: [],
      allClearBonusClaimed: false,
      recentWeeks: nextRecentWeeks,
    },
    clockMismatch: false,
    rolledOver: state.currentWeekKey !== null,
  };
}

export function getWeeklyChallengeStatus(
  profile: PlayerProfile,
  nowDate: Date = new Date(),
  options: { saveConflictDetected?: boolean } = {},
): WeeklyChallengeStatus {
  const activeWeekKey = getLocalWeekStartKey(nowDate);
  const rawState = getSafeWeeklyState(profile);
  const clockMismatch = isClockRollbackForWeek(rawState, activeWeekKey);

  // During clock rollback keep viewing the last seen week safely, read-only.
  const displayWeekKey =
    clockMismatch && rawState.currentWeekKey ? rawState.currentWeekKey : activeWeekKey;
  const effectiveState =
    clockMismatch || rawState.currentWeekKey === activeWeekKey
      ? rawState
      : rolloverWeeklyChallengesState(rawState, activeWeekKey).state;

  const definition = getWeeklyChallengeDefinition(displayWeekKey);
  const blockClaims = clockMismatch || Boolean(options.saveConflictDetected);

  let completedCount = 0;
  let claimedCount = 0;

  const objectives: WeeklyObjectiveStatus[] = definition.objectives.map((def) => {
    const rawProgress = effectiveState.progressByObjective[def.id] ?? 0;
    const progress = Math.min(def.target, Math.max(0, rawProgress));
    const completed = progress >= def.target;
    const claimed =
      effectiveState.claimedObjectiveIds.includes(def.id) ||
      hasProcessedRewardKey(profile, getWeeklyObjectiveCoinKey(def.id));
    const canClaim = completed && !claimed && !blockClaims;
    if (completed) completedCount += 1;
    if (claimed) claimedCount += 1;
    const percentComplete =
      def.target > 0 ? Math.min(100, Math.round((progress / def.target) * 100)) : 100;
    return {
      definition: def,
      progress,
      target: def.target,
      completed,
      claimed,
      canClaim,
      percentComplete,
    };
  });

  const allCompleted = completedCount === definition.objectives.length;
  const allClearClaimed =
    effectiveState.allClearBonusClaimed ||
    hasProcessedRewardKey(profile, getWeeklyAllClearCoinKey(definition.weekStartKey));
  const canClaimAllClear = allCompleted && !allClearClaimed && !blockClaims;

  return {
    weekStartKey: definition.weekStartKey,
    weekEndKey: definition.weekEndKey,
    title: definition.title,
    seed: definition.seed,
    objectives,
    completedCount,
    claimedCount,
    totalObjectives: definition.objectives.length,
    allCompleted,
    allClearClaimed,
    canClaimAllClear,
    allClearReward: definition.allClearReward,
    maxWeeklyReward: definition.maxWeeklyReward,
    clockMismatch,
    msUntilReset: getMsUntilNextLocalWeekReset(nowDate),
    completedWeeksCount: effectiveState.completedWeeksCount,
    completedObjectivesTotal: effectiveState.completedObjectivesTotal,
    recentWeeks: effectiveState.recentWeeks,
  };
}

/**
 * Updates weekly objective progress after a standard level completion.
 * - Clear-count and skill objectives count each unique `mode:levelNumber` at most once per objective per week.
 * - `earn_stars` counts ONLY newly earned star delta (`starsEarned - prevBestStars`).
 * - Skill objectives require explicit `hasRunIntegrity` so untracked runs cannot fabricate progress.
 * - Blocked safely during clock rollback.
 */
export function recordWeeklyProgressForLevelClear(
  profile: PlayerProfile,
  input: WeeklyProgressLevelInput,
): PlayerProfile {
  const nowDate = input.nowDate ?? new Date();
  const activeWeekKey = getLocalWeekStartKey(nowDate);
  const currentState = getSafeWeeklyState(profile);
  const { state: nextState, clockMismatch } = rolloverWeeklyChallengesState(
    currentState,
    activeWeekKey,
  );
  if (clockMismatch) {
    return profile;
  }

  const definition = getWeeklyChallengeDefinition(activeWeekKey);
  const levelKey = `${input.mode}:${Math.floor(input.levelNumber)}`;
  const starDelta = Math.max(
    0,
    Math.floor(input.starsEarned) - Math.max(0, Math.floor(input.prevBestStars)),
  );

  const progressByObjective = { ...nextState.progressByObjective };
  const countedKeysByObjective: Record<string, string[]> = {
    ...nextState.countedKeysByObjective,
  };
  let completedObjectivesTotal = nextState.completedObjectivesTotal;
  let changed = nextState !== currentState;

  for (const obj of definition.objectives) {
    const prevProgress = progressByObjective[obj.id] ?? 0;
    if (prevProgress >= obj.target) continue;

    if (obj.type === 'earn_stars') {
      if (starDelta > 0) {
        const updated = Math.min(obj.target, prevProgress + starDelta);
        progressByObjective[obj.id] = updated;
        if (updated >= obj.target && prevProgress < obj.target) {
          completedObjectivesTotal += 1;
        }
        changed = true;
      }
      continue;
    }

    // All other objectives count each unique `mode:level` combination once per week per objective
    const existingKeys = countedKeysByObjective[obj.id] ?? [];
    if (existingKeys.includes(levelKey)) continue;

    let qualifies = false;
    switch (obj.type) {
      case 'water_clears':
        qualifies = input.mode === 'water';
        break;
      case 'ball_clears':
        qualifies = input.mode === 'ball';
        break;
      case 'mixed_clears':
        qualifies = input.mode === 'water' || input.mode === 'ball';
        break;
      case 'no_hint_clears':
        qualifies = input.hasRunIntegrity && !input.usedHint;
        break;
      case 'no_undo_clears':
        qualifies = input.hasRunIntegrity && !input.usedUndo;
        break;
      case 'perfect_clears':
        qualifies = input.hasRunIntegrity && input.isPerfect;
        break;
      default:
        qualifies = false;
    }

    if (!qualifies) continue;

    const updatedProgress = Math.min(obj.target, prevProgress + 1);
    progressByObjective[obj.id] = updatedProgress;
    countedKeysByObjective[obj.id] = [...existingKeys, levelKey].slice(
      -MAX_WEEKLY_COUNTED_KEYS_PER_OBJECTIVE,
    );
    if (updatedProgress >= obj.target && prevProgress < obj.target) {
      completedObjectivesTotal += 1;
    }
    changed = true;
  }

  if (!changed) {
    return profile;
  }

  return {
    ...profile,
    weeklyChallenges: {
      ...nextState,
      progressByObjective,
      countedKeysByObjective,
      completedObjectivesTotal,
    },
  };
}

export function claimWeeklyObjectiveReward(
  profile: PlayerProfile,
  objectiveId: string,
  nowDate: Date = new Date(),
  options: WeeklyClaimOptions = {},
): WeeklyObjectiveClaimResult {
  const previousLevel = getPlayerLevelProgress(
    profile.xpProgression?.totalXp ?? 0,
  ).level;

  if (options.saveConflictDetected) {
    return {
      ok: false,
      profile,
      objectiveId,
      coinsAwarded: 0,
      xpAwarded: 0,
      leveledUp: false,
      previousLevel,
      currentLevel: previousLevel,
      error:
        'Another open tab updated your save. Open Settings to resolve the conflict before claiming rewards.',
      errorCode: 'save_conflict',
    };
  }

  const activeWeekKey = getLocalWeekStartKey(nowDate);
  const currentState = getSafeWeeklyState(profile);
  const { state: rolledState, clockMismatch } = rolloverWeeklyChallengesState(
    currentState,
    activeWeekKey,
  );

  if (clockMismatch) {
    return {
      ok: false,
      profile,
      objectiveId,
      coinsAwarded: 0,
      xpAwarded: 0,
      leveledUp: false,
      previousLevel,
      currentLevel: previousLevel,
      error:
        'Your device clock appears earlier than your last saved week. Rewards are paused to protect progress.',
      errorCode: 'clock_rollback',
    };
  }

  const definition = getWeeklyChallengeDefinition(activeWeekKey);
  const objective = definition.objectives.find((o) => o.id === objectiveId);
  if (!objective) {
    return {
      ok: false,
      profile,
      objectiveId,
      coinsAwarded: 0,
      xpAwarded: 0,
      leveledUp: false,
      previousLevel,
      currentLevel: previousLevel,
      error: 'That objective is no longer part of this week’s challenge.',
      errorCode: 'objective_not_found',
    };
  }

  const idempotencyKey = getWeeklyObjectiveCoinKey(objective.id);
  if (
    rolledState.claimedObjectiveIds.includes(objective.id) ||
    hasProcessedRewardKey(profile, idempotencyKey)
  ) {
    return {
      ok: false,
      profile,
      objectiveId,
      coinsAwarded: 0,
      xpAwarded: 0,
      leveledUp: false,
      previousLevel,
      currentLevel: previousLevel,
      error: 'Reward already claimed for this objective.',
      errorCode: 'already_claimed',
    };
  }

  const progress = rolledState.progressByObjective[objective.id] ?? 0;
  if (progress < objective.target) {
    return {
      ok: false,
      profile,
      objectiveId,
      coinsAwarded: 0,
      xpAwarded: 0,
      leveledUp: false,
      previousLevel,
      currentLevel: previousLevel,
      error: 'Complete this objective before claiming its reward.',
      errorCode: 'objective_incomplete',
    };
  }

  const nowIso = options.nowIso ?? nowDate.toISOString();
  const nextClaimedIds = Array.from(
    new Set([...rolledState.claimedObjectiveIds, objective.id]),
  ).slice(0, WEEKLY_CHALLENGE_OBJECTIVES_PER_WEEK);

  const updatedWeeklyState: WeeklyChallengesState = {
    ...rolledState,
    claimedObjectiveIds: nextClaimedIds,
    standardObjectivesClaimedTotal:
      rolledState.standardObjectivesClaimedTotal +
      (objective.tier === 'standard' ? 1 : 0),
    skillObjectivesClaimedTotal:
      rolledState.skillObjectivesClaimedTotal +
      (objective.tier === 'skill' ? 1 : 0),
  };

  let nextProfile: PlayerProfile = {
    ...profile,
    lastActiveIso: nowIso,
    weeklyChallenges: updatedWeeklyState,
  };

  const coinResult = awardCoins(nextProfile, {
    amount: objective.rewardCoins,
    source: 'weekly_challenge',
    idempotencyKey,
    rewardId: objective.id,
    nowIso,
  });

  if (!coinResult.ok) {
    return {
      ok: false,
      profile,
      objectiveId,
      coinsAwarded: 0,
      xpAwarded: 0,
      leveledUp: false,
      previousLevel,
      currentLevel: previousLevel,
      error: coinResult.error ?? 'Reward already claimed.',
      errorCode: coinResult.duplicate ? 'already_claimed' : undefined,
    };
  }

  nextProfile = coinResult.profile;
  const xpSync = syncProfileXpProgression(nextProfile);
  nextProfile = {
    ...xpSync.profile,
    customization: resolveCustomizationWithUnlocks(
      xpSync.profile,
      xpSync.profile.customization,
    ),
  };

  return {
    ok: true,
    profile: nextProfile,
    objectiveId: objective.id,
    coinsAwarded: objective.rewardCoins,
    xpAwarded: xpSync.xpAwarded,
    leveledUp: xpSync.currentLevel > previousLevel,
    previousLevel,
    currentLevel: xpSync.currentLevel,
    transaction: coinResult.transaction,
  };
}

export function claimWeeklyAllClearBonus(
  profile: PlayerProfile,
  nowDate: Date = new Date(),
  options: WeeklyClaimOptions = {},
): WeeklyAllClearClaimResult {
  const activeWeekKey = getLocalWeekStartKey(nowDate);
  const previousLevel = getPlayerLevelProgress(
    profile.xpProgression?.totalXp ?? 0,
  ).level;

  if (options.saveConflictDetected) {
    return {
      ok: false,
      profile,
      weekStartKey: activeWeekKey,
      coinsAwarded: 0,
      xpAwarded: 0,
      boostersAwarded: {},
      leveledUp: false,
      previousLevel,
      currentLevel: previousLevel,
      error:
        'Another open tab updated your save. Open Settings to resolve the conflict before claiming the All-Clear bonus.',
      errorCode: 'save_conflict',
    };
  }

  const currentState = getSafeWeeklyState(profile);
  const { state: rolledState, clockMismatch } = rolloverWeeklyChallengesState(
    currentState,
    activeWeekKey,
  );

  if (clockMismatch) {
    return {
      ok: false,
      profile,
      weekStartKey: activeWeekKey,
      coinsAwarded: 0,
      xpAwarded: 0,
      boostersAwarded: {},
      leveledUp: false,
      previousLevel,
      currentLevel: previousLevel,
      error:
        'Your device clock appears earlier than your last saved week. Rewards are paused to protect progress.',
      errorCode: 'clock_rollback',
    };
  }

  const definition = getWeeklyChallengeDefinition(activeWeekKey);
  const idempotencyKey = getWeeklyAllClearCoinKey(definition.weekStartKey);

  if (
    rolledState.allClearBonusClaimed ||
    hasProcessedRewardKey(profile, idempotencyKey)
  ) {
    return {
      ok: false,
      profile,
      weekStartKey: definition.weekStartKey,
      coinsAwarded: 0,
      xpAwarded: 0,
      boostersAwarded: {},
      leveledUp: false,
      previousLevel,
      currentLevel: previousLevel,
      error: 'All-Clear bonus already claimed for this week.',
      errorCode: 'already_claimed',
    };
  }

  const allCompleted = definition.objectives.every(
    (obj) => (rolledState.progressByObjective[obj.id] ?? 0) >= obj.target,
  );
  if (!allCompleted) {
    return {
      ok: false,
      profile,
      weekStartKey: definition.weekStartKey,
      coinsAwarded: 0,
      xpAwarded: 0,
      boostersAwarded: {},
      leveledUp: false,
      previousLevel,
      currentLevel: previousLevel,
      error: 'Complete all 4 weekly objectives to unlock the All-Clear bonus.',
      errorCode: 'all_clear_incomplete',
    };
  }

  const nowIso = options.nowIso ?? nowDate.toISOString();
  const updatedWeeklyState: WeeklyChallengesState = {
    ...rolledState,
    allClearBonusClaimed: true,
    allClearBonusesClaimedTotal: rolledState.allClearBonusesClaimedTotal + 1,
    completedWeeksCount: rolledState.completedWeeksCount + 1,
  };

  let nextProfile: PlayerProfile = {
    ...profile,
    lastActiveIso: nowIso,
    weeklyChallenges: updatedWeeklyState,
  };

  const coinResult = awardCoins(nextProfile, {
    amount: definition.allClearReward.coins,
    source: 'weekly_challenge',
    idempotencyKey,
    rewardId: `${definition.weekStartKey}:all_clear`,
    nowIso,
  });

  if (!coinResult.ok) {
    return {
      ok: false,
      profile,
      weekStartKey: definition.weekStartKey,
      coinsAwarded: 0,
      xpAwarded: 0,
      boostersAwarded: {},
      leveledUp: false,
      previousLevel,
      currentLevel: previousLevel,
      error: coinResult.error ?? 'All-Clear bonus already claimed.',
      errorCode: coinResult.duplicate ? 'already_claimed' : undefined,
    };
  }

  nextProfile = grantBoosters(
    coinResult.profile,
    definition.allClearReward.boosters,
    nowIso,
  );

  const xpSync = syncProfileXpProgression(nextProfile);
  nextProfile = {
    ...xpSync.profile,
    customization: resolveCustomizationWithUnlocks(
      xpSync.profile,
      xpSync.profile.customization,
    ),
  };

  return {
    ok: true,
    profile: nextProfile,
    weekStartKey: definition.weekStartKey,
    coinsAwarded: definition.allClearReward.coins,
    xpAwarded: xpSync.xpAwarded,
    boostersAwarded: { ...definition.allClearReward.boosters },
    leveledUp: xpSync.currentLevel > previousLevel,
    previousLevel,
    currentLevel: xpSync.currentLevel,
    transaction: coinResult.transaction,
  };
}
