import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  getXpValueForEventId,
  syncProfileXpProgression,
} from '../profile/playerProgressionService';
import {
  importSaveToStorage,
  parseAndValidateImportedSave,
  serializeSaveExport,
} from '../storage/saveExportImport';
import {
  loadSavedProfile,
  SAVE_BACKUP_KEY,
  SAVE_STORAGE_KEY,
  saveProfileToStorage,
  type StorageAdapter,
  validateAndSanitizeProfile,
} from '../storage/saveSystem';
import {
  completeBallSortLevel,
  completeWaterSortLevel,
  createDefaultPlayerProfile,
} from '../systems/profileManager';
import {
  MAX_WEEKLY_RECENT_SUMMARIES,
  WEEKLY_CHALLENGE_MAX_REWARD,
  WEEKLY_CHALLENGE_REWARDS,
} from '../types/weeklyChallenge';
import {
  addLocalCalendarDays,
  claimWeeklyAllClearBonus,
  claimWeeklyObjectiveReward,
  formatCountdownToWeekReset,
  getLocalWeekEndKey,
  getLocalWeekStartKey,
  getMsUntilNextLocalWeekReset,
  getWeeklyChallengeDefinition,
  getWeeklyChallengeStatus,
  isValidLocalWeekStartKey,
  recordWeeklyProgressForLevelClear,
  sanitizeWeeklyChallengesState,
} from './weeklyChallengeService';

function createMemoryStorage(): StorageAdapter {
  const store = new Map<string, string>();
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };
}

function makeLocalDate(y: number, m: number, d: number, hour = 12, min = 0): Date {
  return new Date(y, m - 1, d, hour, min, 0, 0);
}

describe('Weekly Challenge cycle keys and deterministic generation', () => {
  it('computes stable Monday-to-Sunday local week keys across week boundaries and DST dates', () => {
    const mon = makeLocalDate(2026, 12, 21); // Monday
    const sun = makeLocalDate(2026, 12, 27); // Sunday
    const nextMon = makeLocalDate(2026, 12, 28); // Next Monday
    const preEpoch = makeLocalDate(2025, 12, 31); // Wednesday before 2026-01-05

    assert.equal(getLocalWeekStartKey(mon), '2026-12-21');
    assert.equal(getLocalWeekStartKey(sun), '2026-12-21');
    assert.equal(getLocalWeekEndKey('2026-12-21'), '2026-12-27');
    assert.equal(getLocalWeekStartKey(nextMon), '2026-12-28');
    assert.equal(getLocalWeekStartKey(preEpoch), '2025-12-29');

    // DST spring/fall transition weeks stay aligned to Monday
    assert.equal(getLocalWeekStartKey(makeLocalDate(2026, 3, 8)), '2026-03-02');
    assert.equal(getLocalWeekStartKey(makeLocalDate(2026, 3, 9)), '2026-03-09');
    assert.equal(getLocalWeekStartKey(makeLocalDate(2026, 11, 1)), '2026-10-26');
    assert.equal(getLocalWeekStartKey(makeLocalDate(2026, 11, 2)), '2026-11-02');

    assert.equal(isValidLocalWeekStartKey('2026-12-21'), true);
    assert.equal(isValidLocalWeekStartKey('2026-12-22'), false); // Tuesday
    assert.equal(isValidLocalWeekStartKey('invalid'), false);
  });

  it('computes countdown milliseconds until next Monday midnight and formats cleanly', () => {
    const sundayEvening = makeLocalDate(2026, 12, 27, 23, 30);
    const ms = getMsUntilNextLocalWeekReset(sundayEvening);
    assert.equal(ms, 30 * 60 * 1000);
    assert.equal(formatCountdownToWeekReset(ms), '30m 00s');
    assert.equal(formatCountdownToWeekReset(4 * 86_400_000 + 10 * 3_600_000), '4d 10h');
    assert.equal(formatCountdownToWeekReset(5 * 3_600_000 + 18 * 60_000), '5h 18m');
    assert.equal(formatCountdownToWeekReset(9_000), '09s');
    assert.equal(formatCountdownToWeekReset(-100), '00s');
  });

  it('generates deterministic 2 standard + 2 skill objectives with approved reward balance', () => {
    const defA = getWeeklyChallengeDefinition('2026-12-21');
    const defB = getWeeklyChallengeDefinition('2026-12-21');
    assert.deepEqual(defA, defB);
    assert.equal(defA.objectives.length, 4);

    const standard = defA.objectives.filter((o) => o.tier === 'standard');
    const skill = defA.objectives.filter((o) => o.tier === 'skill');
    assert.equal(standard.length, 2);
    assert.equal(skill.length, 2);

    const types = new Set(defA.objectives.map((o) => o.type));
    assert.equal(types.size, 4);

    for (const obj of standard) {
      assert.equal(obj.rewardCoins, 60);
      assert.equal(obj.rewardXp, 80);
    }
    for (const obj of skill) {
      assert.equal(obj.rewardCoins, 85);
      assert.equal(obj.rewardXp, 110);
    }
    assert.equal(defA.allClearReward.coins, 150);
    assert.equal(defA.allClearReward.xp, 200);
    assert.equal(defA.allClearReward.boosters.hint, 1);
    assert.equal(defA.allClearReward.boosters.undo, 1);
    assert.equal(WEEKLY_CHALLENGE_MAX_REWARD.coins, 440);
    assert.equal(WEEKLY_CHALLENGE_MAX_REWARD.xp, 580);
    assert.equal(WEEKLY_CHALLENGE_MAX_REWARD.boosterCount, 2);
  });
});

describe('Weekly Challenge progress tracking rules', () => {
  it('deduplicates repeat clears of the same mode:level within the same week', () => {
    const now = makeLocalDate(2026, 12, 22);
    const weekKey = getLocalWeekStartKey(now);
    const def = getWeeklyChallengeDefinition(weekKey);
    let profile = createDefaultPlayerProfile();

    // Clear water:1 three times with perfect integrity
    for (let i = 0; i < 3; i += 1) {
      profile = recordWeeklyProgressForLevelClear(profile, {
        mode: 'water',
        levelNumber: 1,
        starsEarned: 3,
        prevBestStars: i === 0 ? 0 : 3,
        hasRunIntegrity: true,
        usedHint: false,
        usedUndo: false,
        isPerfect: true,
        nowDate: now,
      });
    }

    const status = getWeeklyChallengeStatus(profile, now);
    for (const item of status.objectives) {
      if (item.definition.type === 'ball_clears') {
        assert.equal(item.progress, 0);
      } else if (item.definition.type === 'earn_stars') {
        assert.equal(item.progress, 3); // Only the first clear added 3 stars
      } else {
        assert.equal(item.progress, 1); // Repeat clears of water:1 count only once
      }
    }
    assert.equal(def.objectives.length, 4);
  });

  it('counts only newly earned star deltas and never re-counts previously earned stars', () => {
    const now = makeLocalDate(2026, 12, 22);
    // Find a week that includes `earn_stars`
    let weekKey = getLocalWeekStartKey(now);
    while (!getWeeklyChallengeDefinition(weekKey).objectives.some((o) => o.type === 'earn_stars')) {
      weekKey = addLocalCalendarDays(weekKey, 7);
    }
    const [y, m, d] = weekKey.split('-').map(Number);
    const testDate = makeLocalDate(y, m, d);

    let profile = createDefaultPlayerProfile();
    // Replaying an already 2-star level with 2 stars adds 0
    profile = recordWeeklyProgressForLevelClear(profile, {
      mode: 'water',
      levelNumber: 5,
      starsEarned: 2,
      prevBestStars: 2,
      hasRunIntegrity: true,
      usedHint: false,
      usedUndo: false,
      isPerfect: false,
      nowDate: testDate,
    });
    let earnStarsObj = getWeeklyChallengeStatus(profile, testDate).objectives.find(
      (o) => o.definition.type === 'earn_stars',
    )!;
    assert.equal(earnStarsObj.progress, 0);

    // Upgrading from 2 stars to 3 stars adds exactly 1
    profile = recordWeeklyProgressForLevelClear(profile, {
      mode: 'water',
      levelNumber: 5,
      starsEarned: 3,
      prevBestStars: 2,
      hasRunIntegrity: true,
      usedHint: false,
      usedUndo: false,
      isPerfect: false,
      nowDate: testDate,
    });
    earnStarsObj = getWeeklyChallengeStatus(profile, testDate).objectives.find(
      (o) => o.definition.type === 'earn_stars',
    )!;
    assert.equal(earnStarsObj.progress, 1);

    // Replaying an already 3-star level with 1 star adds 0
    profile = recordWeeklyProgressForLevelClear(profile, {
      mode: 'water',
      levelNumber: 5,
      starsEarned: 1,
      prevBestStars: 3,
      hasRunIntegrity: true,
      usedHint: false,
      usedUndo: false,
      isPerfect: false,
      nowDate: testDate,
    });
    earnStarsObj = getWeeklyChallengeStatus(profile, testDate).objectives.find(
      (o) => o.definition.type === 'earn_stars',
    )!;
    assert.equal(earnStarsObj.progress, 1);
  });

  it('does not fabricate skill objective progress when runIntegrity is missing', () => {
    const now = makeLocalDate(2026, 12, 22);
    let profile = createDefaultPlayerProfile();
    profile = recordWeeklyProgressForLevelClear(profile, {
      mode: 'water',
      levelNumber: 1,
      starsEarned: 3,
      prevBestStars: 0,
      hasRunIntegrity: false,
      usedHint: false,
      usedUndo: false,
      isPerfect: false,
      nowDate: now,
    });

    const status = getWeeklyChallengeStatus(profile, now);
    for (const item of status.objectives) {
      if (item.definition.tier === 'skill') {
        assert.equal(item.progress, 0);
      }
    }
  });
});

describe('Weekly Challenge rewards, exact-once claims, XP persistence, and rollover', () => {
  it('awards exact approved maximum weekly payout (440 coins, 580 XP, 2 boosters) once and blocks duplicates', () => {
    const now = makeLocalDate(2026, 12, 22);
    const weekKey = getLocalWeekStartKey(now);
    const def = getWeeklyChallengeDefinition(weekKey);
    let profile = createDefaultPlayerProfile();
    const initialCoins = profile.coinBalance;
    const initialHints = profile.boosters.hint;
    const initialUndos = profile.boosters.undo;
    const initialXp = profile.xpProgression?.totalXp ?? 0;

    // Attempting to claim before completion fails
    const earlyClaim = claimWeeklyObjectiveReward(profile, def.objectives[0].id, now);
    assert.equal(earlyClaim.ok, false);
    assert.equal(earlyClaim.errorCode, 'objective_incomplete');

    const earlyAllClear = claimWeeklyAllClearBonus(profile, now);
    assert.equal(earlyAllClear.ok, false);
    assert.equal(earlyAllClear.errorCode, 'all_clear_incomplete');

    // Clear 5 distinct Water and 5 distinct Ball levels with perfect integrity to satisfy all 4 objectives
    for (let lvl = 1; lvl <= 5; lvl += 1) {
      profile = recordWeeklyProgressForLevelClear(profile, {
        mode: 'water',
        levelNumber: lvl,
        starsEarned: 3,
        prevBestStars: 0,
        hasRunIntegrity: true,
        usedHint: false,
        usedUndo: false,
        isPerfect: true,
        nowDate: now,
      });
      profile = recordWeeklyProgressForLevelClear(profile, {
        mode: 'ball',
        levelNumber: lvl,
        starsEarned: 3,
        prevBestStars: 0,
        hasRunIntegrity: true,
        usedHint: false,
        usedUndo: false,
        isPerfect: true,
        nowDate: now,
      });
    }

    let status = getWeeklyChallengeStatus(profile, now);
    assert.equal(status.completedCount, 4);
    assert.equal(status.allCompleted, true);
    assert.equal(status.canClaimAllClear, true);

    let totalCoinsEarned = 0;
    let totalXpEarned = 0;

    for (const item of status.objectives) {
      const claim = claimWeeklyObjectiveReward(profile, item.definition.id, now);
      assert.equal(claim.ok, true);
      totalCoinsEarned += claim.coinsAwarded;
      totalXpEarned += claim.xpAwarded;
      profile = claim.profile;

      // Duplicate claim rejected
      const dup = claimWeeklyObjectiveReward(profile, item.definition.id, now);
      assert.equal(dup.ok, false);
      assert.equal(dup.errorCode, 'already_claimed');
    }

    const allClear = claimWeeklyAllClearBonus(profile, now);
    assert.equal(allClear.ok, true);
    assert.equal(allClear.coinsAwarded, WEEKLY_CHALLENGE_REWARDS.ALL_CLEAR_COINS);
    assert.equal(allClear.xpAwarded, WEEKLY_CHALLENGE_REWARDS.ALL_CLEAR_XP);
    totalCoinsEarned += allClear.coinsAwarded;
    totalXpEarned += allClear.xpAwarded;
    profile = allClear.profile;

    // Duplicate All-Clear claim rejected
    const dupAllClear = claimWeeklyAllClearBonus(profile, now);
    assert.equal(dupAllClear.ok, false);
    assert.equal(dupAllClear.errorCode, 'already_claimed');

    assert.equal(totalCoinsEarned, 440);
    assert.equal(totalXpEarned, 580);
    assert.equal(profile.coinBalance, initialCoins + 440);
    assert.equal(profile.xpProgression?.totalXp, initialXp + 580);
    assert.equal(profile.boosters.hint, initialHints + 1);
    assert.equal(profile.boosters.undo, initialUndos + 1);

    // XP survives authoritative recomputation both in active week and after rolling forward to next week
    const syncedSameWeek = syncProfileXpProgression(profile);
    assert.equal(syncedSameWeek.profile.xpProgression?.totalXp, initialXp + 580);

    const nextWeekDate = makeLocalDate(2026, 12, 29);
    const rolledProfile = recordWeeklyProgressForLevelClear(profile, {
      mode: 'water',
      levelNumber: 1, // Replaying water:1 in new week IS allowed
      starsEarned: 3,
      prevBestStars: 3,
      hasRunIntegrity: true,
      usedHint: false,
      usedUndo: false,
      isPerfect: true,
      nowDate: nextWeekDate,
    });
    const syncedNextWeek = syncProfileXpProgression(rolledProfile);
    assert.equal(syncedNextWeek.profile.xpProgression?.totalXp, initialXp + 580);

    status = getWeeklyChallengeStatus(rolledProfile, nextWeekDate);
    assert.equal(status.weekStartKey, '2026-12-28');
    assert.equal(status.recentWeeks.length, 1);
    assert.equal(status.recentWeeks[0].weekStartKey, '2026-12-21');
    assert.equal(status.recentWeeks[0].allClearClaimed, true);
    assert.equal(status.completedWeeksCount, 1);

    // Forged XP event IDs yield 0
    assert.equal(getXpValueForEventId('xp:weekly_obj:2026-13-40:std_fake'), 0);
    assert.equal(getXpValueForEventId('xp:weekly_obj:2026-12-21:admin_hack'), 0);
    assert.equal(getXpValueForEventId('xp:weekly_all_clear:bad'), 0);
  });

  it('blocks claims and progress writes on clock rollback and multi-tab save conflicts', () => {
    const week2Date = makeLocalDate(2026, 12, 29);
    const week1Date = makeLocalDate(2026, 12, 22);
    let profile = createDefaultPlayerProfile();
    profile = recordWeeklyProgressForLevelClear(profile, {
      mode: 'water',
      levelNumber: 1,
      starsEarned: 3,
      prevBestStars: 0,
      hasRunIntegrity: true,
      usedHint: false,
      usedUndo: false,
      isPerfect: true,
      nowDate: week2Date,
    });

    const rolledBackStatus = getWeeklyChallengeStatus(profile, week1Date);
    assert.equal(rolledBackStatus.clockMismatch, true);
    assert.equal(rolledBackStatus.canClaimAllClear, false);

    const beforeSnapshot = JSON.stringify(profile.weeklyChallenges);
    const unchanged = recordWeeklyProgressForLevelClear(profile, {
      mode: 'water',
      levelNumber: 2,
      starsEarned: 3,
      prevBestStars: 0,
      hasRunIntegrity: true,
      usedHint: false,
      usedUndo: false,
      isPerfect: true,
      nowDate: week1Date,
    });
    assert.equal(JSON.stringify(unchanged.weeklyChallenges), beforeSnapshot);

    const rollbackClaim = claimWeeklyObjectiveReward(
      profile,
      getWeeklyChallengeDefinition('2026-12-28').objectives[0].id,
      week1Date,
    );
    assert.equal(rollbackClaim.ok, false);
    assert.equal(rollbackClaim.errorCode, 'clock_rollback');

    const conflictClaim = claimWeeklyObjectiveReward(
      profile,
      getWeeklyChallengeDefinition('2026-12-28').objectives[0].id,
      week2Date,
      { saveConflictDetected: true },
    );
    assert.equal(conflictClaim.ok, false);
    assert.equal(conflictClaim.errorCode, 'save_conflict');

    const conflictAllClear = claimWeeklyAllClearBonus(profile, week2Date, {
      saveConflictDetected: true,
    });
    assert.equal(conflictAllClear.ok, false);
    assert.equal(conflictAllClear.errorCode, 'save_conflict');
  });

  it('caps recentWeeks history at MAX_WEEKLY_RECENT_SUMMARIES', () => {
    let profile = createDefaultPlayerProfile();
    const startMonday = '2026-01-05';
    for (let w = 0; w < 12; w += 1) {
      const key = addLocalCalendarDays(startMonday, w * 7);
      const [y, m, d] = key.split('-').map(Number);
      profile = recordWeeklyProgressForLevelClear(profile, {
        mode: 'water',
        levelNumber: 1,
        starsEarned: 3,
        prevBestStars: 0,
        hasRunIntegrity: true,
        usedHint: false,
        usedUndo: false,
        isPerfect: true,
        nowDate: makeLocalDate(y, m, d),
      });
    }
    assert.equal(profile.weeklyChallenges?.recentWeeks.length, MAX_WEEKLY_RECENT_SUMMARIES);
  });
});

describe('Weekly Challenge save compatibility, sanitization, import/export, and level integration', () => {
  it('supports legacy V0 and V1 saves without weeklyChallenges cleanly', () => {
    const legacyProfile = createDefaultPlayerProfile();
    delete legacyProfile.weeklyChallenges;
    const sanitized = validateAndSanitizeProfile(legacyProfile);
    assert.equal(sanitized.weeklyChallenges, undefined);

    const status = getWeeklyChallengeStatus(sanitized, makeLocalDate(2026, 12, 22));
    assert.equal(status.completedCount, 0);
    assert.equal(status.objectives.length, 4);
    assert.equal(status.clockMismatch, false);

    // Malformed weekly data sanitizes safely
    const dirty = sanitizeWeeklyChallengesState({
      currentWeekKey: '2026-12-22', // Tuesday (invalid)
      progressByObjective: { '2026-12-21:std_water_clears': -5 },
      countedKeysByObjective: {
        '2026-12-21:std_water_clears': ['water:1', 'water:1', 'invalid', 'water:999999'],
      },
      claimedObjectiveIds: ['a', 'a', 'b', 'c', 'd', 'e'],
      allClearBonusClaimed: 'yes',
      recentWeeks: [{ weekStartKey: 'not-a-date' }],
    });
    assert.equal(dirty.currentWeekKey, null);
    assert.equal(dirty.progressByObjective['2026-12-21:std_water_clears'], 0);
    assert.deepEqual(dirty.countedKeysByObjective['2026-12-21:std_water_clears'], ['water:1']);
    assert.equal(dirty.claimedObjectiveIds.length, 4);
    assert.equal(dirty.allClearBonusClaimed, false);
    assert.equal(dirty.recentWeeks.length, 0);
  });

  it('persists, recovers from backup, and round-trips through JSON export/import', () => {
    const storage = createMemoryStorage();
    const now = makeLocalDate(2026, 12, 22);
    let profile = createDefaultPlayerProfile();
    profile = completeWaterSortLevel(
      profile,
      1,
      8,
      10,
      now.toISOString(),
      25,
      { usedUndo: false, usedHint: false, usedExtra: false },
      0,
    ).profile;
    profile = completeBallSortLevel(
      profile,
      1,
      10,
      12,
      now.toISOString(),
      30,
      { usedUndo: false, usedHint: false, usedExtra: false },
      0,
    ).profile;

    assert.ok(profile.weeklyChallenges);
    const saved = saveProfileToStorage(profile, storage);
    assert.equal(saved.ok, true);

    const loaded = loadSavedProfile(storage);
    assert.equal(loaded.ok, true);
    assert.deepEqual(loaded.profile.weeklyChallenges, profile.weeklyChallenges);

    // Backup recovery after corrupting primary
    saveProfileToStorage(profile, storage); // ensure backup populated
    const backupRaw = storage.getItem(SAVE_BACKUP_KEY);
    assert.ok(backupRaw);
    storage.setItem(SAVE_STORAGE_KEY, '{corrupt json');
    const recovered = loadSavedProfile(storage);
    assert.equal(recovered.source, 'backup_recovered');
    assert.deepEqual(recovered.profile.weeklyChallenges, profile.weeklyChallenges);

    // Export / Import round-trip
    const exported = serializeSaveExport(profile, saved.saveRevision, now.toISOString());
    const preview = parseAndValidateImportedSave(exported);
    assert.equal(preview.ok, true);
    const freshStorage = createMemoryStorage();
    const imported = importSaveToStorage(exported, freshStorage);
    assert.equal(imported.ok, true);
    assert.deepEqual(imported.envelope?.profile.weeklyChallenges, profile.weeklyChallenges);
  });
});
