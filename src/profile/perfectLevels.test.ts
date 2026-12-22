import assert from 'node:assert/strict';
import test from 'node:test';
import { createInitialBallSortState } from '../game/ball-sort/ballSortEngine';
import {
  filterPagedLevelNumbers,
  findNearestMatchingLevelPage,
} from '../game/shared/gameplayPolish';
import { createInitialWaterSortState } from '../game/water-sort/waterSortEngine';
import {
  loadActiveBallRunWithMeta,
  loadActiveWaterRunWithMeta,
  saveActiveBallRun,
  saveActiveWaterRun,
} from '../storage/activeRunStorage';
import {
  importSaveToStorage,
  parseAndValidateImportedSave,
  serializeSaveExport,
} from '../storage/saveExportImport';
import {
  loadSavedProfile,
  migrateSavePayload,
  SAVE_STORAGE_KEY,
  saveProfileToStorage,
  validateAndSanitizeProfile,
  type StorageAdapter,
} from '../storage/saveSystem';
import {
  completeBallSortLevel,
  completeWaterSortLevel,
  createDefaultPlayerProfile,
} from '../systems/profileManager';
import { buildPersonalRecordsDashboard } from './personalRecords';
import { getUnlockedCosmeticsSummary } from './profileCustomization';
import { computeProfileStatisticsSummary } from './profileStatistics';
import {
  countPerfectLevelsForMode,
  createCleanRunIntegrityFlags,
  evaluatePerfectLevelUpdate,
  formatDisqualifiedFlagsLabel,
  getPerfectLevelsForMode,
  getPerfectMissedReasons,
  getTotalPerfectLevelsCount,
  isLevelPerfect,
  isPerfectLevelClear,
  isRunEligibleForPerfect,
  markRunIntegrityFlag,
  sanitizeRunIntegrityFlags,
} from './perfectLevels';

class MemoryStorage implements StorageAdapter {
  private map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

test('clean 3-star clear awards Perfect badge, unlocks perfect_first achievement, and unlocks Flawless Seal display badge', () => {
  const base = createDefaultPlayerProfile('2026-02-01T10:00:00.000Z');
  const outcome = completeWaterSortLevel(
    base,
    1,
    4,
    5,
    '2026-02-01T10:05:00.000Z',
    12.4,
    createCleanRunIntegrityFlags(),
    0,
  );

  assert.equal(outcome.starsEarned, 3);
  assert.equal(outcome.perfectEarnedThisRun, true);
  assert.equal(outcome.isNewlyPerfect, true);
  assert.equal(outcome.alreadyPerfect, false);
  assert.deepEqual(outcome.perfectMissedReasons, []);

  const rec = outcome.profile.progression.water.records[1];
  assert.equal(rec.perfect, true);
  assert.equal(rec.perfectAchievedAtIso, '2026-02-01T10:05:00.000Z');
  assert.equal(isLevelPerfect(rec), true);
  assert.equal(countPerfectLevelsForMode(outcome.profile, 'water'), 1);
  assert.equal(countPerfectLevelsForMode(outcome.profile, 'ball'), 0);

  const unlockedIds = (outcome.newlyUnlockedAchievements ?? []).map((a) => a.id);
  assert.ok(unlockedIds.includes('perfect_first'));
  assert.equal(outcome.profile.achievements.perfect_first.unlocked, true);
  assert.ok(outcome.profile.achievements.perfect_first.unlockedAtIso);

  // Confirm coin & XP rewards include perfect_first (+100 coins, +80 XP)
  const untracked = completeWaterSortLevel(
    base,
    1,
    4,
    5,
    '2026-02-01T10:05:00.000Z',
    12.4,
  );
  assert.equal(outcome.profile.coinBalance - untracked.profile.coinBalance, 100);
  assert.equal(
    (outcome.profile.xpProgression?.totalXp ?? 0) -
      (untracked.profile.xpProgression?.totalXp ?? 0),
    80,
  );

  // Equippable display badge unlocked via perfect_first achievement
  const cosmetics = getUnlockedCosmeticsSummary(outcome.profile);
  assert.ok(cosmetics.unlockedBadgeIds.includes('badge_perfect_clear'));
});

test('using undo, hint, or extra container disqualifies Perfect badge even at 3 stars', () => {
  const base = createDefaultPlayerProfile('2026-02-01T10:00:00.000Z');

  for (const flagKey of ['undo', 'hint', 'extra'] as const) {
    const flags = markRunIntegrityFlag(createCleanRunIntegrityFlags(), flagKey);
    assert.equal(isRunEligibleForPerfect(flags, 0), false);
    const outcome = completeWaterSortLevel(
      base,
      1,
      4,
      5,
      '2026-02-01T10:05:00.000Z',
      10,
      flags,
      flagKey === 'extra' ? 1 : 0,
    );

    assert.equal(outcome.starsEarned, 3);
    assert.equal(outcome.perfectEarnedThisRun, false);
    assert.equal(outcome.isNewlyPerfect, false);
    assert.equal(outcome.profile.progression.water.records[1].perfect, undefined);
    assert.equal(outcome.profile.achievements.perfect_first.unlocked, false);
    assert.ok((outcome.perfectMissedReasons?.length ?? 0) > 0);
  }

  // Board extraContainersAdded > 0 disqualifies even if flags say usedExtra: false
  assert.equal(
    isPerfectLevelClear({
      starsEarned: 3,
      movesUsed: 4,
      parMoves: 5,
      flags: createCleanRunIntegrityFlags(),
      extraContainersAdded: 1,
    }),
    false,
  );
  assert.equal(
    formatDisqualifiedFlagsLabel(createCleanRunIntegrityFlags(), 1),
    'Used Extra',
  );
  assert.equal(
    formatDisqualifiedFlagsLabel({ usedUndo: true, usedHint: true, usedExtra: false }, 0),
    'Used Undo, Hint',
  );
});

test('non-3-star clean clears and untracked legacy calls never fabricate Perfect badges', () => {
  const base = createDefaultPlayerProfile('2026-02-01T10:00:00.000Z');

  // 2-star clean run
  const twoStar = completeBallSortLevel(
    base,
    1,
    7,
    5,
    '2026-02-01T10:05:00.000Z',
    18,
    createCleanRunIntegrityFlags(),
    0,
  );
  assert.equal(twoStar.starsEarned, 2);
  assert.equal(twoStar.perfectEarnedThisRun, false);
  assert.equal(twoStar.profile.progression.ball.records[1].perfect, undefined);
  assert.deepEqual(
    getPerfectMissedReasons({
      starsEarned: 2,
      movesUsed: 7,
      parMoves: 5,
      flags: createCleanRunIntegrityFlags(),
    }),
    ['Finish with 3★ (at or under par)'],
  );

  // Untracked call (no runIntegrity flags)
  const untracked = completeWaterSortLevel(
    base,
    1,
    4,
    5,
    '2026-02-01T10:05:00.000Z',
    10,
  );
  assert.equal(untracked.starsEarned, 3);
  assert.equal(untracked.perfectEarnedThisRun, false);
  assert.equal(untracked.profile.progression.water.records[1].perfect, undefined);
  assert.equal(getTotalPerfectLevelsCount(untracked.profile), 0);
});

test('imperfect replay never revokes an earned Perfect badge or its timestamp', () => {
  const base = createDefaultPlayerProfile('2026-02-01T10:00:00.000Z');
  const first = completeWaterSortLevel(
    base,
    1,
    4,
    5,
    '2026-02-01T10:05:00.000Z',
    10,
    createCleanRunIntegrityFlags(),
    0,
  );

  const coinsAfterFirst = first.profile.coinBalance;
  const xpAfterFirst = first.profile.xpProgression?.totalXp ?? 0;

  // Replay imperfectly with Undo and worse moves
  const replay = completeWaterSortLevel(
    first.profile,
    1,
    12,
    5,
    '2026-02-01T12:00:00.000Z',
    30,
    { usedUndo: true, usedHint: false, usedExtra: false },
    0,
  );

  assert.equal(replay.perfectEarnedThisRun, false);
  assert.equal(replay.isNewlyPerfect, false);
  assert.equal(replay.alreadyPerfect, true);
  assert.equal(replay.profile.progression.water.records[1].perfect, true);
  assert.equal(
    replay.profile.progression.water.records[1].perfectAchievedAtIso,
    '2026-02-01T10:05:00.000Z',
  );
  assert.equal(replay.profile.coinBalance, coinsAfterFirst);
  assert.equal(replay.profile.xpProgression?.totalXp ?? 0, xpAfterFirst);

  const evalRes = evaluatePerfectLevelUpdate(
    replay.profile.progression.water.records[1],
    {
      starsEarned: 1,
      movesUsed: 20,
      parMoves: 5,
      flags: { usedUndo: true, usedHint: true, usedExtra: true },
    },
    '2026-02-02T00:00:00.000Z',
  );
  assert.equal(evalRes.nextPerfect, true);
  assert.equal(evalRes.nextPerfectAchievedAtIso, '2026-02-01T10:05:00.000Z');
});

test('10-perfect milestones stay separate per mode and prevent duplicate coin/XP payouts', () => {
  let profile = createDefaultPlayerProfile('2026-02-01T10:00:00.000Z');

  for (let lvl = 1; lvl <= 10; lvl += 1) {
    const res = completeWaterSortLevel(
      profile,
      lvl,
      5,
      6,
      `2026-02-01T10:${String(lvl).padStart(2, '0')}:00.000Z`,
      11,
      createCleanRunIntegrityFlags(),
      0,
    );
    profile = res.profile;
  }

  assert.equal(countPerfectLevelsForMode(profile, 'water'), 10);
  assert.equal(countPerfectLevelsForMode(profile, 'ball'), 0);
  assert.equal(profile.achievements.perfect_water_10.unlocked, true);
  assert.equal(profile.achievements.perfect_ball_10.unlocked, false);

  const coinsAfterWater10 = profile.coinBalance;
  const xpAfterWater10 = profile.xpProgression?.totalXp ?? 0;

  // Replaying level 10 cleanly must NOT re-grant achievement coins or XP
  const replay10 = completeWaterSortLevel(
    profile,
    10,
    5,
    6,
    '2026-02-01T11:00:00.000Z',
    10,
    createCleanRunIntegrityFlags(),
    0,
  );
  assert.equal(replay10.isNewlyPerfect, false);
  assert.equal(replay10.alreadyPerfect, true);
  assert.equal((replay10.newlyUnlockedAchievements ?? []).length, 0);
  assert.equal(replay10.profile.coinBalance, coinsAfterWater10);
  assert.equal(replay10.profile.xpProgression?.totalXp ?? 0, xpAfterWater10);

  // Now earn 10 Ball Sort perfect clears independently
  profile = replay10.profile;
  for (let lvl = 1; lvl <= 10; lvl += 1) {
    const res = completeBallSortLevel(
      profile,
      lvl,
      5,
      6,
      `2026-02-01T12:${String(lvl).padStart(2, '0')}:00.000Z`,
      13,
      createCleanRunIntegrityFlags(),
      0,
    );
    profile = res.profile;
  }

  assert.equal(countPerfectLevelsForMode(profile, 'ball'), 10);
  assert.equal(getTotalPerfectLevelsCount(profile), 20);
  assert.equal(profile.achievements.perfect_ball_10.unlocked, true);
  assert.ok(profile.achievements.perfect_ball_10.unlockedAtIso);
});

test('active run storage persists runFlags across reload including move-0 hint usage', () => {
  const storage = new MemoryStorage();
  const waterStart = [
    ['crimson', 'azure', 'crimson', 'azure'] as const,
    ['azure', 'crimson', 'azure', 'crimson'] as const,
    [] as const,
  ];
  const waterState = createInitialWaterSortState({
    levelNumber: 1,
    capacity: 4,
    bottles: waterStart.map((b) => [...b]),
  });

  // Move-0 hint flag MUST persist so reload cannot wash away a used hint
  saveActiveWaterRun(
    {
      playerId: 'p1',
      slot: 'water',
      seed: 'water-1',
      state: waterState,
      elapsedActiveMs: 2500,
      runFlags: { usedUndo: false, usedHint: true, usedExtra: false },
    },
    storage,
  );
  const restoredWater = loadActiveWaterRunWithMeta(
    {
      playerId: 'p1',
      slot: 'water',
      levelNumber: 1,
      seed: 'water-1',
      capacity: 4,
      expectedStartingBottles: waterStart.map((b) => [...b]),
    },
    storage,
  );
  assert.ok(restoredWater);
  assert.deepEqual(restoredWater.runFlags, {
    usedUndo: false,
    usedHint: true,
    usedExtra: false,
  });

  // Ball sort extraTubesAdded > 0 enforces usedExtra even if runFlags omitted
  const ballStart = [
    ['emerald', 'amber', 'emerald', 'amber'] as const,
    ['amber', 'emerald', 'amber', 'emerald'] as const,
    [] as const,
  ];
  const ballState = createInitialBallSortState({
    levelNumber: 1,
    capacity: 4,
    tubes: ballStart.map((t) => [...t]),
  });
  ballState.tubes.push([]);
  ballState.extraTubesAdded = 1;

  saveActiveBallRun(
    {
      playerId: 'p1',
      slot: 'ball',
      seed: 'ball-1',
      state: ballState,
      elapsedActiveMs: 1800,
    },
    storage,
  );
  const restoredBall = loadActiveBallRunWithMeta(
    {
      playerId: 'p1',
      slot: 'ball',
      levelNumber: 1,
      seed: 'ball-1',
      capacity: 4,
      expectedStartingTubes: ballStart.map((t) => [...t]),
    },
    storage,
  );
  assert.ok(restoredBall);
  assert.equal(restoredBall.runFlags.usedExtra, true);
  assert.deepEqual(sanitizeRunIntegrityFlags(null, 2), {
    usedUndo: false,
    usedHint: false,
    usedExtra: true,
  });
});

test('save sanitization, V0/V1 migration, export/import, filters, stats, and records dashboard handle Perfect badges cleanly', () => {
  const storage = new MemoryStorage();
  let profile = createDefaultPlayerProfile('2026-02-01T10:00:00.000Z');
  profile = completeWaterSortLevel(
    profile,
    1,
    4,
    5,
    '2026-02-01T10:05:00.000Z',
    9.2,
    createCleanRunIntegrityFlags(),
    0,
  ).profile;
  profile = completeWaterSortLevel(
    profile,
    2,
    5,
    6,
    '2026-02-01T10:06:00.000Z',
    11.0,
    { usedUndo: true, usedHint: false, usedExtra: false },
    0,
  ).profile;
  profile = completeBallSortLevel(
    profile,
    1,
    4,
    5,
    '2026-02-01T10:07:00.000Z',
    10.5,
    createCleanRunIntegrityFlags(),
    0,
  ).profile;

  // Corrupt an incomplete record to claim perfect: true — sanitization must strip it
  profile.progression.water.records[3] = {
    levelNumber: 3,
    unlocked: true,
    completed: false,
    stars: 0,
    bestMoves: null,
    completedAtIso: null,
    perfect: true,
    perfectAchievedAtIso: '2026-02-01T10:08:00.000Z',
  };

  const sanitized = validateAndSanitizeProfile(profile);
  assert.equal(sanitized.progression.water.records[1].perfect, true);
  assert.equal(sanitized.progression.water.records[2].perfect, undefined);
  assert.equal(sanitized.progression.water.records[3].perfect, undefined);
  assert.deepEqual(getPerfectLevelsForMode(sanitized, 'water'), [1]);
  assert.deepEqual(getPerfectLevelsForMode(sanitized, 'ball'), [1]);

  // Storage + JSON export/import round-trip
  assert.equal(saveProfileToStorage(sanitized, storage).ok, true);
  const loaded = loadSavedProfile(storage);
  const exported = serializeSaveExport(
    loaded.profile,
    loaded.saveRevision,
    '2026-02-01T11:00:00.000Z',
  );
  assert.equal(parseAndValidateImportedSave(exported).ok, true);
  const importTarget = new MemoryStorage();
  assert.equal(importSaveToStorage(exported, importTarget).ok, true);
  const importedProfile = loadSavedProfile(importTarget).profile;
  assert.equal(importedProfile.progression.water.records[1].perfect, true);
  assert.equal(
    importedProfile.progression.water.records[1].perfectAchievedAtIso,
    '2026-02-01T10:05:00.000Z',
  );
  assert.equal(importedProfile.achievements.perfect_first.unlocked, true);

  // V0/V1 migration initializes new achievements without fabricating Perfect badges
  const v0 = migrateSavePayload({
    playerId: 'legacy-p0',
    displayName: 'Legacy',
    coinBalance: 500,
  });
  assert.ok(v0.envelope);
  assert.equal(v0.envelope.profile.achievements.perfect_first.unlocked, false);
  assert.equal(getTotalPerfectLevelsCount(v0.envelope.profile), 0);

  const v1Profile = createDefaultPlayerProfile('2025-11-01T00:00:00.000Z');
  delete (v1Profile.achievements as Record<string, unknown>).perfect_first;
  const legacyStorage = new MemoryStorage();
  legacyStorage.setItem(
    SAVE_STORAGE_KEY,
    JSON.stringify({
      schemaVersion: 1,
      appMilestone: 'M12',
      savedAtIso: '2025-11-01T00:00:00.000Z',
      profile: v1Profile,
    }),
  );
  const legacyLoaded = loadSavedProfile(legacyStorage).profile;
  assert.equal(legacyLoaded.achievements.perfect_first.unlocked, false);

  // Level selection filters, stats summary, and records dashboard
  const page1 = Array.from({ length: 50 }, (_, i) => i + 1);
  assert.deepEqual(
    filterPagedLevelNumbers(page1, importedProfile.progression.water, 'perfect'),
    [1],
  );
  const nearest = findNearestMatchingLevelPage(
    importedProfile.progression.water,
    'perfect',
    2,
    50,
    500,
  );
  assert.equal(nearest.totalMatchingCount, 1);
  assert.equal(nearest.nearestPageIndex, 0);
  assert.equal(nearest.firstMatchLevelOnNearestPage, 1);

  const stats = computeProfileStatisticsSummary(importedProfile);
  assert.equal(stats.waterPerfectClears, 1);
  assert.equal(stats.ballPerfectClears, 1);
  assert.equal(stats.totalPerfectClears, 2);

  const dashboard = buildPersonalRecordsDashboard(importedProfile);
  assert.equal(dashboard.water.perfectLevelsCount, 1);
  assert.equal(dashboard.ball.perfectLevelsCount, 1);
  assert.equal(
    dashboard.water.levelRecords.find((r) => r.levelNumber === 1)?.perfect,
    true,
  );
  assert.equal(
    dashboard.water.levelRecords.find((r) => r.levelNumber === 2)?.perfect,
    false,
  );
});
