import { isValidLocalDateKey } from '../rewards/dailyRewardsService';
import type { GameMode } from '../types/game';
import type { PlayerProfile, PlayerXpProgressionState } from '../types/profile';
import {
  LEVEL_MASTERY_REWARDS,
  LEVEL_MASTERY_TIERS,
  type LevelMasteryTier,
} from '../types/levelMastery';
import { WEEKLY_CHALLENGE_REWARDS } from '../types/weeklyChallenge';

export const MAX_PLAYER_LEVEL = 100;
export const MAX_XP_EVENT_HISTORY = 4000;

export const XP_REWARDS = {
  LEVEL_FIRST_CLEAR: 40,
  LEVEL_STAR_2: 15,
  LEVEL_STAR_3: 25,
  DAILY_CHALLENGE_CLEAR: 75,
  WEEKLY_STANDARD_OBJECTIVE: WEEKLY_CHALLENGE_REWARDS.STANDARD_XP,
  WEEKLY_SKILL_OBJECTIVE: WEEKLY_CHALLENGE_REWARDS.SKILL_XP,
  WEEKLY_ALL_CLEAR_BONUS: WEEKLY_CHALLENGE_REWARDS.ALL_CLEAR_XP,
  MASTERY_BRONZE: LEVEL_MASTERY_REWARDS.bronze.xp,
  MASTERY_SILVER: LEVEL_MASTERY_REWARDS.silver.xp,
  MASTERY_GOLD: LEVEL_MASTERY_REWARDS.gold.xp,
} as const;

export const ACHIEVEMENT_XP_REWARDS: Record<string, number> = {
  first_pour: 60,
  first_drop: 60,
  water_adept: 220,
  ball_adept: 220,
  dual_master: 250,
  daily_streak_7: 300,
  perfect_first: 80,
  perfect_water_10: 220,
  perfect_ball_10: 220,
};

export const DEFAULT_ACHIEVEMENT_XP = 100;

export interface PlayerLevelProgress {
  level: number;
  totalXp: number;
  xpIntoCurrentLevel: number;
  xpRequiredForNextLevel: number;
  progressPercent: number;
  isMaxLevel: boolean;
}

export interface XpSyncResult {
  profile: PlayerProfile;
  xpAwarded: number;
  previousLevel: number;
  currentLevel: number;
  leveledUp: boolean;
  newlyAwardedEventIds: string[];
}

export function createInitialXpProgressionState(): PlayerXpProgressionState {
  return {
    totalXp: 0,
    awardedEventIds: [],
  };
}

export function getAchievementXpReward(achievementId: string): number {
  return ACHIEVEMENT_XP_REWARDS[achievementId] ?? DEFAULT_ACHIEVEMENT_XP;
}

/**
 * XP required to advance from `level` to `level + 1`.
 */
export function getXpRequiredForNextLevel(level: number): number {
  const safeLevel = Math.max(1, Math.min(MAX_PLAYER_LEVEL, Math.floor(level)));
  if (safeLevel >= MAX_PLAYER_LEVEL) {
    return 0;
  }
  return (
    100 +
    (safeLevel - 1) * 40 +
    Math.floor(Math.pow(safeLevel - 1, 1.35) * 10)
  );
}

export function getTotalXpForLevelStart(targetLevel: number): number {
  const clamped = Math.max(1, Math.min(MAX_PLAYER_LEVEL, Math.floor(targetLevel)));
  let cumulative = 0;
  for (let lvl = 1; lvl < clamped; lvl += 1) {
    cumulative += getXpRequiredForNextLevel(lvl);
  }
  return cumulative;
}

export function getPlayerLevelProgress(totalXpRaw: number): PlayerLevelProgress {
  const totalXp =
    typeof totalXpRaw === 'number' && Number.isFinite(totalXpRaw)
      ? Math.max(0, Math.floor(totalXpRaw))
      : 0;

  let level = 1;
  let remainingXp = totalXp;

  while (level < MAX_PLAYER_LEVEL) {
    const needed = getXpRequiredForNextLevel(level);
    if (remainingXp < needed) {
      const progressPercent =
        needed > 0
          ? Math.min(99, Math.max(0, Math.floor((remainingXp / needed) * 100)))
          : 100;
      return {
        level,
        totalXp,
        xpIntoCurrentLevel: remainingXp,
        xpRequiredForNextLevel: needed,
        progressPercent,
        isMaxLevel: false,
      };
    }
    remainingXp -= needed;
    level += 1;
  }

  return {
    level: MAX_PLAYER_LEVEL,
    totalXp,
    xpIntoCurrentLevel: remainingXp,
    xpRequiredForNextLevel: 0,
    progressPercent: 100,
    isMaxLevel: true,
  };
}

export function getLevelClearXpEventId(mode: GameMode, levelNumber: number): string {
  return `xp:level_clear:${mode}:${Math.floor(levelNumber)}`;
}

export function getLevelStarXpEventId(
  mode: GameMode,
  levelNumber: number,
  starTier: 2 | 3,
): string {
  return `xp:level_stars:${mode}:${Math.floor(levelNumber)}:star_${starTier}`;
}

export function getDailyChallengeXpEventId(dateKey: string): string {
  return `xp:daily_challenge:${dateKey}`;
}

export function getAchievementXpEventId(achievementId: string): string {
  return `xp:achievement:${achievementId}`;
}

export function getWeeklyObjectiveXpEventId(objectiveId: string): string {
  return `xp:weekly_obj:${objectiveId}`;
}

export function getWeeklyAllClearXpEventId(weekStartKey: string): string {
  return `xp:weekly_all_clear:${weekStartKey}`;
}

export function getLevelMasteryXpEventId(
  mode: GameMode,
  levelNumber: number,
  tier: LevelMasteryTier,
): string {
  return `xp:level_mastery:${mode}:${Math.floor(levelNumber)}:${tier}`;
}

/**
 * Resolves the exact XP value of a deterministic event ID, returning 0 for
 * unrecognized or malformed event identifiers so fabricated save entries cannot
 * inflate player XP.
 */
export function getXpValueForEventId(eventId: string): number {
  if (typeof eventId !== 'string' || eventId.length === 0) return 0;

  const levelClearMatch = /^xp:level_clear:(water|ball):(\d+)$/.exec(eventId);
  if (levelClearMatch) {
    const levelNum = Number(levelClearMatch[2]);
    return Number.isInteger(levelNum) && levelNum >= 1 && levelNum <= 500
      ? XP_REWARDS.LEVEL_FIRST_CLEAR
      : 0;
  }

  const starMatch = /^xp:level_stars:(water|ball):(\d+):star_(2|3)$/.exec(eventId);
  if (starMatch) {
    const levelNum = Number(starMatch[2]);
    const tier = starMatch[3];
    if (!Number.isInteger(levelNum) || levelNum < 1 || levelNum > 500) {
      return 0;
    }
    return tier === '2' ? XP_REWARDS.LEVEL_STAR_2 : XP_REWARDS.LEVEL_STAR_3;
  }

  const dailyMatch = /^xp:daily_challenge:(\d{4}-\d{2}-\d{2})$/.exec(eventId);
  if (dailyMatch) {
    return isValidLocalDateKey(dailyMatch[1]) ? XP_REWARDS.DAILY_CHALLENGE_CLEAR : 0;
  }

  const achMatch = /^xp:achievement:([a-z0-9_]+)$/.exec(eventId);
  if (achMatch) {
    const id = achMatch[1];
    return id in ACHIEVEMENT_XP_REWARDS ? getAchievementXpReward(id) : 0;
  }

  const weeklyObjMatch =
    /^xp:weekly_obj:(\d{4}-\d{2}-\d{2}):(std|skl)_([a-z0-9_]+)$/.exec(eventId);
  if (weeklyObjMatch) {
    if (!isValidLocalDateKey(weeklyObjMatch[1])) return 0;
    return weeklyObjMatch[2] === 'std'
      ? XP_REWARDS.WEEKLY_STANDARD_OBJECTIVE
      : XP_REWARDS.WEEKLY_SKILL_OBJECTIVE;
  }

  const weeklyAllClearMatch = /^xp:weekly_all_clear:(\d{4}-\d{2}-\d{2})$/.exec(
    eventId,
  );
  if (weeklyAllClearMatch) {
    return isValidLocalDateKey(weeklyAllClearMatch[1])
      ? XP_REWARDS.WEEKLY_ALL_CLEAR_BONUS
      : 0;
  }

  const masteryMatch = /^xp:level_mastery:(water|ball):(\d+):(bronze|silver|gold)$/.exec(
    eventId,
  );
  if (masteryMatch) {
    const levelNum = Number(masteryMatch[2]);
    if (!Number.isInteger(levelNum) || levelNum < 1 || levelNum > 500) {
      return 0;
    }
    const tier = masteryMatch[3] as LevelMasteryTier;
    return LEVEL_MASTERY_REWARDS[tier].xp;
  }

  return 0;
}

/**
 * Derives all earned deterministic XP event IDs from the player's authoritative
 * level records, daily challenges, and unlocked achievements.
 */
export function collectEarnedXpEvents(profile: PlayerProfile): Array<{
  id: string;
  amount: number;
}> {
  const events: Array<{ id: string; amount: number }> = [];
  const seen = new Set<string>();

  const pushEvent = (id: string, amount: number) => {
    if (seen.has(id) || amount <= 0) return;
    seen.add(id);
    events.push({ id, amount });
  };

  for (const mode of ['water', 'ball'] as const) {
    const records = profile.progression?.[mode]?.records ?? {};
    const sortedLevels = Object.values(records).sort(
      (a, b) => a.levelNumber - b.levelNumber,
    );
    for (const rec of sortedLevels) {
      if (!rec.completed) continue;
      pushEvent(
        getLevelClearXpEventId(mode, rec.levelNumber),
        XP_REWARDS.LEVEL_FIRST_CLEAR,
      );
      if (rec.stars >= 2) {
        pushEvent(
          getLevelStarXpEventId(mode, rec.levelNumber, 2),
          XP_REWARDS.LEVEL_STAR_2,
        );
      }
      if (rec.stars >= 3) {
        pushEvent(
          getLevelStarXpEventId(mode, rec.levelNumber, 3),
          XP_REWARDS.LEVEL_STAR_3,
        );
      }
    }
  }

  const dailyDateKeys = new Set<string>();
  const completedDailyKeys = Array.isArray(profile.dailyChallenge?.completedDateKeys)
    ? profile.dailyChallenge.completedDateKeys
    : [];
  for (const key of completedDailyKeys) {
    if (isValidLocalDateKey(key)) {
      dailyDateKeys.add(key);
    }
  }
  if (
    profile.dailyChallenge?.lastCompletedDateKey &&
    isValidLocalDateKey(profile.dailyChallenge.lastCompletedDateKey)
  ) {
    dailyDateKeys.add(profile.dailyChallenge.lastCompletedDateKey);
  }
  for (const key of Array.from(dailyDateKeys).sort()) {
    pushEvent(getDailyChallengeXpEventId(key), XP_REWARDS.DAILY_CHALLENGE_CLEAR);
  }

  // Preserve valid previously recorded daily challenge events beyond the 90-day rolling window
  // only up to the authoritative totalCompleted count.
  const recordedDailyIds = Array.isArray(profile.xpProgression?.awardedEventIds)
    ? profile.xpProgression.awardedEventIds.filter((id) =>
        /^xp:daily_challenge:\d{4}-\d{2}-\d{2}$/.test(id),
      )
    : [];
  const totalDailyCap =
    typeof profile.dailyChallenge?.totalCompleted === 'number' &&
    Number.isFinite(profile.dailyChallenge.totalCompleted)
      ? Math.max(dailyDateKeys.size, Math.floor(profile.dailyChallenge.totalCompleted))
      : dailyDateKeys.size;
  let dailyCount = dailyDateKeys.size;
  for (const oldDailyId of recordedDailyIds) {
    if (dailyCount >= totalDailyCap) break;
    if (!seen.has(oldDailyId) && getXpValueForEventId(oldDailyId) > 0) {
      pushEvent(oldDailyId, XP_REWARDS.DAILY_CHALLENGE_CLEAR);
      dailyCount += 1;
    }
  }

  for (const ach of Object.values(profile.achievements ?? {})) {
    if (!ach?.unlocked) continue;
    pushEvent(
      getAchievementXpEventId(ach.achievementId),
      getAchievementXpReward(ach.achievementId),
    );
  }

  const weekly = profile.weeklyChallenges;
  if (weekly) {
    let activeStdCount = 0;
    let activeSklCount = 0;
    const claimedIds = Array.isArray(weekly.claimedObjectiveIds)
      ? weekly.claimedObjectiveIds
      : [];
    for (const objId of claimedIds) {
      const evtId = getWeeklyObjectiveXpEventId(objId);
      const val = getXpValueForEventId(evtId);
      if (val <= 0 || seen.has(evtId)) continue;
      pushEvent(evtId, val);
      if (val === XP_REWARDS.WEEKLY_STANDARD_OBJECTIVE) activeStdCount += 1;
      else if (val === XP_REWARDS.WEEKLY_SKILL_OBJECTIVE) activeSklCount += 1;
    }

    let activeAllClearCount = 0;
    if (
      weekly.allClearBonusClaimed &&
      weekly.currentWeekKey &&
      isValidLocalDateKey(weekly.currentWeekKey)
    ) {
      const allClearEvtId = getWeeklyAllClearXpEventId(weekly.currentWeekKey);
      if (!seen.has(allClearEvtId)) {
        pushEvent(allClearEvtId, XP_REWARDS.WEEKLY_ALL_CLEAR_BONUS);
        activeAllClearCount = 1;
      }
    }

    // Preserve valid prior-week XP event IDs capped strictly by authoritative claim totals
    const priorIds = Array.isArray(profile.xpProgression?.awardedEventIds)
      ? profile.xpProgression.awardedEventIds
      : [];
    const stdCap = Math.max(
      activeStdCount,
      typeof weekly.standardObjectivesClaimedTotal === 'number' &&
        Number.isFinite(weekly.standardObjectivesClaimedTotal)
        ? Math.floor(weekly.standardObjectivesClaimedTotal)
        : 0,
    );
    const sklCap = Math.max(
      activeSklCount,
      typeof weekly.skillObjectivesClaimedTotal === 'number' &&
        Number.isFinite(weekly.skillObjectivesClaimedTotal)
        ? Math.floor(weekly.skillObjectivesClaimedTotal)
        : 0,
    );
    const allClearCap = Math.max(
      activeAllClearCount,
      typeof weekly.allClearBonusesClaimedTotal === 'number' &&
        Number.isFinite(weekly.allClearBonusesClaimedTotal)
        ? Math.floor(weekly.allClearBonusesClaimedTotal)
        : 0,
    );

    let stdCount = activeStdCount;
    let sklCount = activeSklCount;
    let allClearCount = activeAllClearCount;

    for (const oldId of priorIds) {
      if (seen.has(oldId)) continue;
      if (/^xp:weekly_obj:\d{4}-\d{2}-\d{2}:std_[a-z0-9_]+$/.test(oldId)) {
        const val = getXpValueForEventId(oldId);
        if (val > 0 && stdCount < stdCap) {
          pushEvent(oldId, val);
          stdCount += 1;
        }
      } else if (/^xp:weekly_obj:\d{4}-\d{2}-\d{2}:skl_[a-z0-9_]+$/.test(oldId)) {
        const val = getXpValueForEventId(oldId);
        if (val > 0 && sklCount < sklCap) {
          pushEvent(oldId, val);
          sklCount += 1;
        }
      } else if (/^xp:weekly_all_clear:\d{4}-\d{2}-\d{2}$/.test(oldId)) {
        const val = getXpValueForEventId(oldId);
        if (val > 0 && allClearCount < allClearCap) {
          pushEvent(oldId, val);
          allClearCount += 1;
        }
      }
    }
  }

  const mastery = profile.levelMastery;
  if (mastery) {
    for (const mode of ['water', 'ball'] as const) {
      const records = mastery[mode];
      if (!records) continue;
      const levelNums = Object.keys(records)
        .map((k) => Number(k))
        .filter((n) => Number.isInteger(n) && n >= 1 && n <= 500)
        .sort((a, b) => a - b);
      for (const levelNum of levelNums) {
        const rec = records[levelNum];
        if (!rec) continue;
        for (const tier of LEVEL_MASTERY_TIERS) {
          if (rec[tier] && Array.isArray(rec.claimedTiers) && rec.claimedTiers.includes(tier)) {
            pushEvent(
              getLevelMasteryXpEventId(mode, levelNum, tier),
              LEVEL_MASTERY_REWARDS[tier].xp,
            );
          }
        }
      }
    }
  }

  return events;
}

/**
 * Reconciles `xpProgression` deterministically against authoritative save data.
 * Safe against replay double-counting, screen reloads, missing legacy XP fields,
 * negative/corrupted XP values, and fabricated save XP.
 */
export function syncProfileXpProgression(profile: PlayerProfile): XpSyncResult {
  const prevTotalXp =
    typeof profile.xpProgression?.totalXp === 'number' &&
    Number.isFinite(profile.xpProgression.totalXp)
      ? Math.max(0, Math.floor(profile.xpProgression.totalXp))
      : 0;
  const previousLevel = getPlayerLevelProgress(prevTotalXp).level;

  const existingIds = new Set(
    Array.isArray(profile.xpProgression?.awardedEventIds)
      ? profile.xpProgression.awardedEventIds.filter((id) => getXpValueForEventId(id) > 0)
      : [],
  );

  const earnedEvents = collectEarnedXpEvents(profile);
  const newlyAwardedEventIds: string[] = [];
  let authoritativeTotalXp = 0;

  for (const evt of earnedEvents) {
    authoritativeTotalXp += evt.amount;
    if (!existingIds.has(evt.id)) {
      newlyAwardedEventIds.push(evt.id);
    }
  }

  const xpAwarded = Math.max(0, authoritativeTotalXp - prevTotalXp);
  const currentLevel = getPlayerLevelProgress(authoritativeTotalXp).level;
  const nextAwardedEventIds = earnedEvents
    .map((evt) => evt.id)
    .slice(-MAX_XP_EVENT_HISTORY);

  const prevStoredIds = Array.isArray(profile.xpProgression?.awardedEventIds)
    ? profile.xpProgression.awardedEventIds
    : [];
  const sameIds =
    prevStoredIds.length === nextAwardedEventIds.length &&
    prevStoredIds.every((val, idx) => val === nextAwardedEventIds[idx]);

  if (
    profile.xpProgression &&
    profile.xpProgression.totalXp === authoritativeTotalXp &&
    sameIds
  ) {
    return {
      profile,
      xpAwarded: 0,
      previousLevel,
      currentLevel,
      leveledUp: false,
      newlyAwardedEventIds: [],
    };
  }

  return {
    profile: {
      ...profile,
      xpProgression: {
        totalXp: authoritativeTotalXp,
        awardedEventIds: nextAwardedEventIds,
      },
    },
    xpAwarded,
    previousLevel,
    currentLevel,
    leveledUp: currentLevel > previousLevel,
    newlyAwardedEventIds,
  };
}

export function sanitizeXpProgression(raw: unknown): PlayerXpProgressionState {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return createInitialXpProgressionState();
  }
  const rec = raw as Record<string, unknown>;
  const rawIds = Array.isArray(rec.awardedEventIds)
    ? Array.from(
        new Set(
          rec.awardedEventIds.filter(
            (id): id is string =>
              typeof id === 'string' && getXpValueForEventId(id) > 0,
          ),
        ),
      ).slice(-MAX_XP_EVENT_HISTORY)
    : [];

  const totalXpFromIds = rawIds.reduce(
    (sum, id) => sum + getXpValueForEventId(id),
    0,
  );
  const rawTotal =
    typeof rec.totalXp === 'number' && Number.isFinite(rec.totalXp)
      ? Math.max(0, Math.floor(rec.totalXp))
      : 0;

  return {
    totalXp: rawIds.length > 0 ? totalXpFromIds : rawTotal,
    awardedEventIds: rawIds,
  };
}
