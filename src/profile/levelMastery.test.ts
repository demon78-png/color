import assert from 'node:assert/strict';
import test from 'node:test';
import {
  evaluateLevelMasteryCompletion,
  getClaimableMasterySummary,
  getLevelMasteryDefinition,
  getLevelMasteryRecord,
  getLevelMasterySummary,
  getLiveMasteryStatuses,
  sanitizeLevelMasteryState,
  validateLevelMasteryFeasibility,
} from './levelMastery';
import {
  getLevelMasteryXpEventId,
  getXpValueForEventId,
  syncProfileXpProgression,
} from './playerProgressionService';
import {
  claimAllProfileLevelMasteryRewards,
  claimProfileLevelMasteryTiers,
  completeBallSortLevel,
  completeWaterSortLevel,
  createDefaultPlayerProfile,
  toggleProfileFavoriteLevel,
} from '../systems/profileManager';
import {
  loadSavedProfile,
  migrateSavePayload,
  saveProfileToStorage,
  validateAndSanitizeProfile,
  type StorageAdapter,
} from '../storage/saveSystem';
import {
  importSaveToStorage,
  serializeSaveExport,
} from '../storage/saveExportImport';
import {
  clearActiveRun,
  loadActiveWaterRunWithMeta,
  saveActiveWaterRun,
} from '../storage/activeRunStorage';
import { createInitialWaterSortState } from '../game/water-sort/waterSortEngine';
import {
  LEVEL_MASTERY_MAX_PER_LEVEL,
  LEVEL_MASTERY_REWARDS,
  LEVEL_MASTERY_TIERS,
} from '../types/levelMastery';

function createMemoryStorage(): StorageAdapter {
  const map = new Map<string, string>();
  return {
    getItem: (key) => (map.has(key) ? map.get(key)! : null),
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

test('deterministic assignment is stable and distinct across modes', () => {
  const w1a = getLevelMasteryDefinition('water', 1);
  const w1b = getLevelMasteryDefinition('water', 1);
  assert.deepEqual(w1a, w1b);

  const w12a = getLevelMasteryDefinition('water', 12);
  const w12b = getLevelMasteryDefinition('water', 12);
  assert.deepEqual(w12a, w12b);

  const b12 = getLevelMasteryDefinition('ball', 12);
  assert.notEqual(w12a.objectives.bronze.id, b12.objectives.bronze.id);
  assert.equal(w12a.objectives.gold.id, 'water:12:gold');
  assert.equal(b12.objectives.gold.id, 'ball:12:gold');
});

test('all 1,000 levels (3,000 mastery objectives) pass strict solver feasibility validation', () => {
  let checkedCount = 0;
  for (const mode of ['water', 'ball'] as const) {
    for (let levelNumber = 1; levelNumber <= 500; levelNumber += 1) {
      const def = getLevelMasteryDefinition(mode, levelNumber);
      const res = validateLevelMasteryFeasibility(def);
      assert.equal(
        res.ok,
        true,
        `${mode} level ${levelNumber} failed feasibility: ${res.issues.join('; ')}`,
      );
      checkedCount += 1;
    }
  }
  assert.equal(checkedCount, 1000);

  // Explicit check for Ball Level 1 where verified solverMoves (22) > parMoves (18)
  const ball1 = getLevelMasteryDefinition('ball', 1);
  assert.equal(ball1.solverMeetsPar, false);
  assert.equal(ball1.objectives.gold.requiresThreeStars, false);
  assert.ok((ball1.objectives.gold.targetMoves ?? 0) >= ball1.solverMoves);
  assert.ok(
    ball1.objectives.silver.targetMoves === undefined ||
      ball1.objectives.silver.targetMoves >= ball1.solverMoves,
  );
});

test('clean run unlocks Bronze, Silver, and Gold; explicit claims pay exact-once without altering Perfect Badge rewards', () => {
  const base = createDefaultPlayerProfile('2026-12-25T10:00:00.000Z');
  const def = getLevelMasteryDefinition('water', 1);

  const first = completeWaterSortLevel(
    base,
    1,
    def.solverMoves,
    def.parMoves,
    '2026-12-25T10:05:00.000Z',
    32,
    { usedUndo: false, usedHint: false, usedExtra: false },
    0,
  );

  assert.ok(first.masteryOutcome);
  assert.equal(first.masteryOutcome.skippedUntracked, false);
  assert.deepEqual(first.masteryOutcome.newlyAchievedTiers, ['bronze', 'silver', 'gold']);
  assert.equal(first.masteryCoinsAwarded, 0); // not auto-claimed!
  assert.equal(first.masteryOutcome.coinsAwarded, LEVEL_MASTERY_MAX_PER_LEVEL.coins);
  assert.equal(first.masteryOutcome.xpAwarded, LEVEL_MASTERY_MAX_PER_LEVEL.xp);

  const claimableBefore = getClaimableMasterySummary(first.profile);
  assert.equal(claimableBefore.claimableCount, 3);
  assert.equal(claimableBefore.claimableCoins, LEVEL_MASTERY_MAX_PER_LEVEL.coins);
  assert.equal(claimableBefore.claimableXp, LEVEL_MASTERY_MAX_PER_LEVEL.xp);

  // Claim once
  const claimed = claimProfileLevelMasteryTiers(
    first.profile,
    'water',
    1,
    LEVEL_MASTERY_TIERS,
    '2026-12-25T10:05:30.000Z',
  );
  assert.equal(claimed.ok, true);
  assert.equal(claimed.claimedCount, 3);
  assert.equal(claimed.coinsAwarded, LEVEL_MASTERY_MAX_PER_LEVEL.coins);
  assert.equal(claimed.xpAwarded, LEVEL_MASTERY_MAX_PER_LEVEL.xp);
  assert.equal(
    claimed.profile.coinBalance,
    first.profile.coinBalance + LEVEL_MASTERY_MAX_PER_LEVEL.coins,
  );

  // Duplicate claim NEVER pays again
  const duplicateClaim = claimProfileLevelMasteryTiers(claimed.profile, 'water', 1);
  assert.equal(duplicateClaim.ok, false);
  assert.equal(duplicateClaim.coinsAwarded, 0);
  assert.equal(duplicateClaim.xpAwarded, 0);
  assert.equal(duplicateClaim.profile.coinBalance, claimed.profile.coinBalance);

  // Replay with messy boosters NEVER revokes earned tiers or double-pays
  const replay = completeWaterSortLevel(
    claimed.profile,
    1,
    def.parMoves + 12,
    def.parMoves,
    '2026-12-25T10:06:00.000Z',
    90,
    { usedUndo: true, usedHint: true, usedExtra: true },
    1,
  );

  assert.equal(replay.masteryCoinsAwarded, 0);
  assert.deepEqual(replay.masteryOutcome?.newlyAchievedTiers, []);
  assert.equal(replay.xpAwarded, 0);
  assert.equal(replay.profile.coinBalance, claimed.profile.coinBalance);
  const recAfterReplay = getLevelMasteryRecord(replay.profile, 'water', 1);
  assert.equal(recAfterReplay.bronze, true);
  assert.equal(recAfterReplay.silver, true);
  assert.equal(recAfterReplay.gold, true);
  assert.deepEqual(recAfterReplay.claimedTiers, ['bronze', 'silver', 'gold']);
  assert.equal(replay.profile.progression.water.records[1].stars, 3);
  assert.equal(replay.profile.progression.water.records[1].perfect, true);
});

test('undo, hint, and extra container flags accurately restrict tiers and preserve permanent earns', () => {
  const base = createDefaultPlayerProfile('2026-12-25T10:00:00.000Z');
  const def = getLevelMasteryDefinition('water', 2);

  const run1 = completeWaterSortLevel(
    base,
    2,
    def.parMoves,
    def.parMoves,
    '2026-12-25T10:05:00.000Z',
    40,
    { usedUndo: true, usedHint: false, usedExtra: false },
    0,
  );
  assert.deepEqual(run1.masteryOutcome?.newlyAchievedTiers, ['bronze']);
  assert.equal(run1.masteryOutcome?.tiers.gold.achievedThisRun, false);
  assert.ok(run1.masteryOutcome?.tiers.gold.missedReasons.includes('Undo used'));

  const run2 = completeWaterSortLevel(
    run1.profile,
    2,
    def.parMoves,
    def.parMoves,
    '2026-12-25T10:08:00.000Z',
    40,
    { usedUndo: false, usedHint: false, usedExtra: true },
    1,
  );
  assert.deepEqual(run2.masteryOutcome?.newlyAchievedTiers, []);
  assert.equal(getLevelMasteryRecord(run2.profile, 'water', 2).bronze, true);

  const run3 = completeWaterSortLevel(
    run2.profile,
    2,
    def.solverMoves,
    def.parMoves,
    '2026-12-25T10:10:00.000Z',
    30,
    { usedUndo: false, usedHint: false, usedExtra: false },
    0,
  );
  assert.deepEqual(run3.masteryOutcome?.newlyAchievedTiers, ['silver', 'gold']);

  const claimAll = claimAllProfileLevelMasteryRewards(run3.profile, '2026-12-25T10:12:00.000Z');
  assert.equal(claimAll.ok, true);
  assert.equal(claimAll.claimedCount, 3);
  assert.equal(claimAll.coinsAwarded, LEVEL_MASTERY_MAX_PER_LEVEL.coins);
  assert.equal(claimAll.xpAwarded, LEVEL_MASTERY_MAX_PER_LEVEL.xp);
  assert.equal(claimAllProfileLevelMasteryRewards(claimAll.profile).ok, false);
});

test('live mastery status reflects run integrity and resets cleanly after restart', () => {
  const base = createDefaultPlayerProfile('2026-12-25T10:00:00.000Z');
  const def = getLevelMasteryDefinition('ball', 2);
  const emptyRec = getLevelMasteryRecord(base, 'ball', 2);

  const clean = getLiveMasteryStatuses(def, emptyRec, 0, {
    usedUndo: false,
    usedHint: false,
    usedExtra: false,
  });
  assert.equal(clean.every((s) => s.stillEligible), true);

  const afterUndo = getLiveMasteryStatuses(def, emptyRec, 5, {
    usedUndo: true,
    usedHint: false,
    usedExtra: false,
  });
  assert.equal(afterUndo.find((s) => s.tier === 'gold')!.stillEligible, false);

  const afterRestart = getLiveMasteryStatuses(def, emptyRec, 0, {
    usedUndo: false,
    usedHint: false,
    usedExtra: false,
  });
  assert.equal(afterRestart.find((s) => s.tier === 'gold')!.stillEligible, true);
});

test('active-run persistence preserves runIntegrityFlags across reloads', () => {
  const storage = createMemoryStorage();
  const bottles = [['crimson', 'amber', 'crimson', 'amber'], ['amber', 'crimson', 'amber', 'crimson'], []] as const;
  const state = createInitialWaterSortState({
    levelNumber: 1,
    bottles,
    capacity: 4,
  });
  state.moves = 2;

  saveActiveWaterRun(
    {
      playerId: 'p1',
      slot: 'water',
      seed: 'WS-0001-TEST',
      state,
      elapsedActiveMs: 12000,
      runFlags: { usedUndo: true, usedHint: false, usedExtra: false },
    },
    storage,
  );
  const loaded = loadActiveWaterRunWithMeta(
    {
      playerId: 'p1',
      slot: 'water',
      levelNumber: 1,
      seed: 'WS-0001-TEST',
      capacity: 4,
      expectedStartingBottles: bottles,
    },
    storage,
  );
  assert.ok(loaded);
  assert.deepEqual(loaded.runFlags, { usedUndo: true, usedHint: false, usedExtra: false });
  clearActiveRun('water', storage);
});

test('legacy saves migrate cleanly with zero retroactive mastery awards', () => {
  const legacyProfile = createDefaultPlayerProfile('2026-01-01T00:00:00.000Z');
  legacyProfile.progression.water.records[1] = {
    levelNumber: 1,
    unlocked: true,
    completed: true,
    stars: 3,
    bestMoves: 13,
    bestTimeSeconds: 20,
    completedAtIso: '2026-01-02T00:00:00.000Z',
    perfect: true,
    perfectAchievedAtIso: '2026-01-02T00:00:00.000Z',
  };
  delete (legacyProfile as Partial<typeof legacyProfile>).levelMastery;

  const { envelope } = migrateSavePayload({
    schemaVersion: 1,
    savedAtIso: '2026-01-02T00:00:00.000Z',
    profile: legacyProfile,
  });

  assert.equal(envelope.profile.levelMastery, undefined);
  assert.equal(envelope.profile.progression.water.records[1].stars, 3);
  assert.equal(envelope.profile.progression.water.records[1].perfect, true);
  assert.equal(getLevelMasterySummary(envelope.profile).totalTiersEarned, 0);

  const untracked = evaluateLevelMasteryCompletion(
    undefined,
    'water',
    1,
    { movesUsed: 13, starsEarned: 3, flags: null },
    '2026-12-25T10:00:00.000Z',
  );
  assert.equal(untracked.outcome.skippedUntracked, true);
  assert.equal(untracked.outcome.coinsAwarded, 0);
  assert.equal(untracked.outcome.newlyAchievedTiers.length, 0);
});

test('existing stars, favorites, records, and perfect badges remain untouched across mastery saves', () => {
  let profile = createDefaultPlayerProfile('2026-12-25T10:00:00.000Z');
  const fav = toggleProfileFavoriteLevel(profile, 'ball', 1);
  assert.equal(fav.valid, true);
  profile = fav.profile;

  const ballDef = getLevelMasteryDefinition('ball', 1);
  const completed = completeBallSortLevel(
    profile,
    1,
    ballDef.solverMoves,
    ballDef.parMoves,
    '2026-12-25T10:15:00.000Z',
    45,
    { usedUndo: false, usedHint: false, usedExtra: false },
    0,
  );

  assert.equal(completed.profile.favorites?.ball.includes(1), true);
  assert.equal(completed.profile.progression.ball.records[1].bestMoves, ballDef.solverMoves);
  assert.equal(completed.profile.progression.ball.records[1].bestTimeSeconds, 45);
  assert.deepEqual(completed.masteryOutcome?.newlyAchievedTiers, ['bronze', 'silver', 'gold']);
});

test('sanitization strips invalid mastery data and import/export round-trips cleanly', () => {
  const dirty = sanitizeLevelMasteryState({
    water: {
      1: {
        bronze: true,
        silver: false,
        gold: false,
        claimedTiers: ['bronze', 'silver', 'gold', 'platinum'],
      },
      999: { bronze: true, silver: true, gold: true, claimedTiers: ['bronze'] },
    },
    ball: {
      2: { bronze: false, silver: false, gold: false, claimedTiers: ['bronze'] },
    },
    totalBronze: 9999,
    totalCoinsEarned: 999999,
  });

  assert.equal(dirty.totalBronze, 1);
  assert.equal(dirty.totalSilver, 0);
  assert.equal(dirty.totalGold, 0);
  assert.deepEqual(dirty.water[1].claimedTiers, ['bronze']);
  assert.equal(dirty.water[999], undefined);
  assert.equal(dirty.ball[2], undefined);
  assert.equal(dirty.totalCoinsEarned, LEVEL_MASTERY_REWARDS.bronze.coins);
  assert.equal(dirty.totalXpEarned, LEVEL_MASTERY_REWARDS.bronze.xp);

  for (const tier of LEVEL_MASTERY_TIERS) {
    assert.equal(
      getXpValueForEventId(getLevelMasteryXpEventId('water', 10, tier)),
      LEVEL_MASTERY_REWARDS[tier].xp,
    );
  }
  assert.equal(getXpValueForEventId('xp:level_mastery:water:999:gold'), 0);

  const storage = createMemoryStorage();
  const base = createDefaultPlayerProfile('2026-12-25T10:00:00.000Z');
  const def = getLevelMasteryDefinition('water', 1);
  const done = completeWaterSortLevel(
    base,
    1,
    def.solverMoves,
    def.parMoves,
    '2026-12-25T10:20:00.000Z',
    30,
    { usedUndo: false, usedHint: false, usedExtra: false },
    0,
  );
  const claimed = claimProfileLevelMasteryTiers(done.profile, 'water', 1, LEVEL_MASTERY_TIERS);
  const saveRes = saveProfileToStorage(claimed.profile, storage);
  assert.equal(saveRes.ok, true);

  const loaded = loadSavedProfile(storage);
  assert.equal(loaded.ok, true);
  assert.equal(getLevelMasterySummary(loaded.profile).totalTiersEarned, 3);
  assert.equal(getClaimableMasterySummary(loaded.profile).claimableCount, 0);

  const exported = serializeSaveExport(loaded.profile, loaded.saveRevision);
  const imported = importSaveToStorage(exported, storage);
  assert.equal(imported.ok, true);
  assert.ok(imported.envelope);
  assert.equal(getLevelMasterySummary(imported.envelope.profile).totalTiersEarned, 3);

  const sanitized = validateAndSanitizeProfile(imported.envelope.profile);
  const xpSynced = syncProfileXpProgression(sanitized);
  assert.equal(xpSynced.xpAwarded, 0);
});
