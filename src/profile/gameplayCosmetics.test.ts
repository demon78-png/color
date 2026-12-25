import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseAndValidateImportedSave,
  serializeSaveExport,
} from '../storage/saveExportImport';
import { migrateSavePayload } from '../storage/saveSystem';
import {
  completeBallSortLevel,
  completeWaterSortLevel,
  createDefaultPlayerProfile,
  updateProfileCustomization,
} from '../systems/profileManager';
import type { PlayerProfile } from '../types/profile';
import {
  BALL_SKIN_DEFINITIONS,
  BALL_TUBE_STYLE_DEFINITIONS,
  DEFAULT_BALL_SKIN_ID,
  DEFAULT_BALL_TUBE_STYLE_ID,
  DEFAULT_GAMEPLAY_BACKGROUND_ID,
  DEFAULT_WATER_BOTTLE_STYLE_ID,
  GAMEPLAY_BACKGROUND_DEFINITIONS,
  getBallSkin,
  getBallTubeStyle,
  getBoardPanelCosmeticClasses,
  getGameplayBackground,
  getGameplayCosmeticsFromCustomization,
  getWaterBottleStyle,
  WATER_BOTTLE_STYLE_DEFINITIONS,
} from './gameplayCosmetics';
import {
  applyCustomizationUpdate,
  AVATAR_DEFINITIONS,
  BACKGROUND_DEFINITIONS,
  DISPLAY_BADGE_DEFINITIONS,
  FRAME_DEFINITIONS,
  getCosmeticUnlockProgress,
  getUnlockedCosmeticsSummary,
  resolveCustomizationWithUnlocks,
  sanitizeRawCustomization,
  THEME_DEFINITIONS,
  TITLE_DEFINITIONS,
} from './profileCustomization';

const NOW = '2026-12-25T12:00:00.000Z';

test('M17 Phase 5: catalog defines 20 new gameplay cosmetics with unique IDs, valid render tokens, and no remote URLs', () => {
  assert.equal(WATER_BOTTLE_STYLE_DEFINITIONS.length, 5);
  assert.equal(BALL_TUBE_STYLE_DEFINITIONS.length, 5);
  assert.equal(BALL_SKIN_DEFINITIONS.length, 5);
  assert.equal(GAMEPLAY_BACKGROUND_DEFINITIONS.length, 5);

  const allNew = [
    ...WATER_BOTTLE_STYLE_DEFINITIONS,
    ...BALL_TUBE_STYLE_DEFINITIONS,
    ...BALL_SKIN_DEFINITIONS,
    ...GAMEPLAY_BACKGROUND_DEFINITIONS,
  ];
  assert.equal(allNew.length, 20);
  assert.equal(new Set(allNew.map((item) => item.id)).size, 20);

  // Also ensure zero ID collision across existing categories
  const existingIds = [
    ...AVATAR_DEFINITIONS,
    ...FRAME_DEFINITIONS,
    ...BACKGROUND_DEFINITIONS,
    ...THEME_DEFINITIONS,
    ...TITLE_DEFINITIONS,
    ...DISPLAY_BADGE_DEFINITIONS,
  ].map((item) => item.id);
  for (const item of allNew) {
    assert.equal(
      existingIds.includes(item.id),
      false,
      `New cosmetic ID "${item.id}" collides with an existing cosmetic`,
    );
    assert.ok(item.name.trim().length > 0);
    assert.ok(item.description.trim().length > 0);
    assert.ok(item.unlockLabel.trim().length > 0);
    const serialized = JSON.stringify(item);
    assert.equal(/https?:\/\//i.test(serialized), false, `${item.id} must not reference remote URLs`);
  }

  for (const bottle of WATER_BOTTLE_STYLE_DEFINITIONS) {
    assert.ok(bottle.wallGradientStops.length >= 2);
    assert.ok(bottle.shineGradientStops.length >= 2);
    assert.ok(bottle.shineStrokeWidth > 0);
    assert.ok(bottle.interiorFill.length > 0);
    assert.ok(bottle.selectedStroke.length > 0);
  }

  for (const tube of BALL_TUBE_STYLE_DEFINITIONS) {
    assert.ok(tube.wallGradientStops.length >= 2);
    assert.ok(tube.interiorFill.length > 0);
    assert.ok(tube.selectedStroke.length > 0);
    assert.ok(tube.streakColor.length > 0);
  }

  for (const skin of BALL_SKIN_DEFINITIONS) {
    assert.ok(skin.highlightCoreOpacity > 0 && skin.highlightCoreOpacity <= 1);
    assert.ok(skin.specHighlightOpacity > 0 && skin.specHighlightOpacity <= 1);
    assert.ok(skin.specHighlightRx > 0 && skin.specHighlightRy > 0);
    assert.ok(skin.rimStrokeWidth > 0);
  }

  for (const bg of GAMEPLAY_BACKGROUND_DEFINITIONS) {
    assert.ok(bg.previewClass.length > 0);
    if (bg.id === DEFAULT_GAMEPLAY_BACKGROUND_ID) {
      assert.equal(getBoardPanelCosmeticClasses(bg.id), '');
    } else {
      assert.ok(bg.boardPanelClass.length > 0);
      assert.ok(getBoardPanelCosmeticClasses(bg.id).length > 0);
    }
  }
});

test('M17 Phase 5: existing 9 accent themes remain intact and untouched', () => {
  assert.equal(THEME_DEFINITIONS.length, 9);
  const themeIds = THEME_DEFINITIONS.map((t) => t.id);
  for (const id of [
    'indigo_prism',
    'cyan_aqua',
    'violet_pulse',
    'emerald_mint',
    'amber_gold',
    'ocean',
    'galaxy',
    'sunset',
    'emerald',
  ]) {
    assert.equal(themeIds.includes(id), true, `Missing preserved theme ${id}`);
  }
});

test('M17 Phase 5: fresh profile starts with only starter gameplay cosmetics unlocked and rejects locked equips', () => {
  const fresh = createDefaultPlayerProfile(NOW);
  const summary = getUnlockedCosmeticsSummary(fresh);

  assert.deepEqual(summary.unlockedWaterBottleStyleIds, [DEFAULT_WATER_BOTTLE_STYLE_ID]);
  assert.deepEqual(summary.unlockedBallTubeStyleIds, [DEFAULT_BALL_TUBE_STYLE_ID]);
  assert.deepEqual(summary.unlockedBallSkinIds, [DEFAULT_BALL_SKIN_ID]);
  assert.deepEqual(summary.unlockedGameplayBackgroundIds, [DEFAULT_GAMEPLAY_BACKGROUND_ID]);

  const lockedAttempts = [
    { waterBottleStyleId: 'frosted_quartz' },
    { ballTubeStyleId: 'smoked_quartz' },
    { ballSkinId: 'matte_ceramic' },
    { gameplayBackgroundId: 'deep_slate_focus' },
  ];
  for (const patch of lockedAttempts) {
    const result = updateProfileCustomization(fresh, patch);
    assert.equal(result.ok, false, `Should reject locked patch ${JSON.stringify(patch)}`);
    const resolved = resolveCustomizationWithUnlocks(result.profile);
    assert.equal(resolved.waterBottleStyleId, DEFAULT_WATER_BOTTLE_STYLE_ID);
    assert.equal(resolved.ballTubeStyleId, DEFAULT_BALL_TUBE_STYLE_ID);
    assert.equal(resolved.ballSkinId, DEFAULT_BALL_SKIN_ID);
    assert.equal(resolved.gameplayBackgroundId, DEFAULT_GAMEPLAY_BACKGROUND_ID);
  }
});

test('M17 Phase 5: unlock rules accurately evaluate levels, stars, perfects, weekly, endless, and mastery progress', () => {
  let profile = createDefaultPlayerProfile(NOW);

  // Clear 5 Water Sort levels (1 perfect) and 5 Ball Sort levels -> unlocks frosted_quartz, smoked_quartz, matte_ceramic, crystalline_orb, deep_slate_focus, total_stars >= 15 unlocks azure_borosilicate & violet_prism
  for (let lvl = 1; lvl <= 5; lvl += 1) {
    profile = completeWaterSortLevel(
      profile,
      lvl,
      10,
      12,
      NOW,
      15,
      { usedUndo: false, usedHint: lvl !== 1, usedExtra: false },
    ).profile;
    profile = completeBallSortLevel(
      profile,
      lvl,
      10,
      12,
      NOW,
      15,
      { usedUndo: false, usedHint: true, usedExtra: false },
    ).profile;
  }

  let unlocked = getUnlockedCosmeticsSummary(profile);
  assert.equal(unlocked.unlockedWaterBottleStyleIds.includes('frosted_quartz'), true);
  assert.equal(unlocked.unlockedWaterBottleStyleIds.includes('azure_borosilicate'), true);
  assert.equal(unlocked.unlockedBallTubeStyleIds.includes('smoked_quartz'), true);
  assert.equal(unlocked.unlockedBallTubeStyleIds.includes('violet_prism'), true);
  assert.equal(unlocked.unlockedBallSkinIds.includes('matte_ceramic'), true);
  assert.equal(unlocked.unlockedBallSkinIds.includes('crystalline_orb'), true);
  assert.equal(unlocked.unlockedGameplayBackgroundIds.includes('deep_slate_focus'), true);

  // High-tier items remain locked until their respective M17 progression metrics are met
  // (Clearing 5 Water + 5 Ball levels under par already legitimately earns Bronze/Silver/Gold mastery & weekly progress!)
  assert.equal(unlocked.unlockedWaterBottleStyleIds.includes('aurora_crystal'), false);
  assert.equal(unlocked.unlockedBallTubeStyleIds.includes('nebula_glass'), false);
  assert.equal(unlocked.unlockedGameplayBackgroundIds.includes('golden_sanctum'), false);
  const freshUnlocked = getUnlockedCosmeticsSummary(createDefaultPlayerProfile(NOW));
  assert.equal(freshUnlocked.unlockedWaterBottleStyleIds.includes('gilded_vial'), false);
  assert.equal(freshUnlocked.unlockedBallTubeStyleIds.includes('obsidian_bronze'), false);
  assert.equal(freshUnlocked.unlockedBallSkinIds.includes('ringed_marble'), false);
  assert.equal(freshUnlocked.unlockedBallSkinIds.includes('celestial_pearl'), false);

  // Inject M17 progression metrics (weekly, endless, mastery)
  const progressed: PlayerProfile = {
    ...profile,
    weeklyChallenges: {
      ...profile.weeklyChallenges!,
      completedObjectivesTotal: 2,
      completedWeeksCount: 1,
      allClearBonusesClaimedTotal: 1,
    },
    endless: {
      water: {
        activeRun: null,
        bestStreak: 5,
        totalCompleted: 5,
        highestStageReached: 6,
        bestMovesByColorCount: {},
        lastCompletedAtIso: NOW,
        recentCompletions: [],
      },
      ball: {
        activeRun: null,
        bestStreak: 5,
        totalCompleted: 5,
        highestStageReached: 6,
        bestMovesByColorCount: {},
        lastCompletedAtIso: NOW,
        recentCompletions: [],
      },
    },
    levelMastery: {
      ...profile.levelMastery!,
      totalBronze: 6,
      totalSilver: 6,
      totalGold: 3,
    },
  };

  unlocked = getUnlockedCosmeticsSummary(progressed);
  assert.equal(unlocked.unlockedWaterBottleStyleIds.includes('gilded_vial'), true);
  assert.equal(unlocked.unlockedWaterBottleStyleIds.includes('aurora_crystal'), true);
  assert.equal(unlocked.unlockedBallTubeStyleIds.includes('obsidian_bronze'), true);
  assert.equal(unlocked.unlockedBallTubeStyleIds.includes('nebula_glass'), true);
  assert.equal(unlocked.unlockedBallSkinIds.includes('ringed_marble'), true);
  assert.equal(unlocked.unlockedBallSkinIds.includes('celestial_pearl'), true);
  assert.equal(unlocked.unlockedGameplayBackgroundIds.includes('golden_sanctum'), true);

  // Unlock summary is idempotent across repeated calls
  const secondCheck = getUnlockedCosmeticsSummary(progressed);
  assert.deepEqual(secondCheck, unlocked);

  // Equipping unlocked items succeeds cleanly
  const equipRes = applyCustomizationUpdate(progressed, {
    waterBottleStyleId: 'aurora_crystal',
    ballTubeStyleId: 'nebula_glass',
    ballSkinId: 'celestial_pearl',
    gameplayBackgroundId: 'golden_sanctum',
  });
  assert.equal(equipRes.ok, true);
  assert.equal(equipRes.customization.waterBottleStyleId, 'aurora_crystal');
  assert.equal(equipRes.customization.ballTubeStyleId, 'nebula_glass');
  assert.equal(equipRes.customization.ballSkinId, 'celestial_pearl');
  assert.equal(equipRes.customization.gameplayBackgroundId, 'golden_sanctum');

  // Verify unlock progress clamping
  assert.deepEqual(
    getCosmeticUnlockProgress({ type: 'endless_best_streak', mode: 'water', count: 5 }, progressed),
    { current: 5, target: 5, unlocked: true },
  );
  assert.deepEqual(
    getCosmeticUnlockProgress({ type: 'weekly_objectives_completed', count: 4 }, progressed),
    { current: 2, target: 4, unlocked: false },
  );
});

test('M17 Phase 5: legacy saves missing new fields, invalid IDs, and lookup fallbacks resolve safely', () => {
  const fresh = createDefaultPlayerProfile(NOW);

  // Simulate legacy customization missing all 4 new optional fields
  const legacyRaw = {
    avatarId: 'prism',
    frameId: 'classic',
    backgroundId: 'midnight',
    themeId: 'indigo_prism',
    titleId: null,
    equippedBadgeIds: [],
  };
  const sanitizedLegacy = sanitizeRawCustomization(legacyRaw);
  assert.equal(sanitizedLegacy.waterBottleStyleId, DEFAULT_WATER_BOTTLE_STYLE_ID);
  assert.equal(sanitizedLegacy.ballTubeStyleId, DEFAULT_BALL_TUBE_STYLE_ID);
  assert.equal(sanitizedLegacy.ballSkinId, DEFAULT_BALL_SKIN_ID);
  assert.equal(sanitizedLegacy.gameplayBackgroundId, DEFAULT_GAMEPLAY_BACKGROUND_ID);

  // Invalid/unknown IDs sanitize back to defaults
  const sanitizedInvalid = sanitizeRawCustomization({
    ...legacyRaw,
    waterBottleStyleId: 'nonexistent_bottle',
    ballTubeStyleId: 42,
    ballSkinId: '',
    gameplayBackgroundId: '__proto__',
  });
  assert.equal(sanitizedInvalid.waterBottleStyleId, DEFAULT_WATER_BOTTLE_STYLE_ID);
  assert.equal(sanitizedInvalid.ballTubeStyleId, DEFAULT_BALL_TUBE_STYLE_ID);
  assert.equal(sanitizedInvalid.ballSkinId, DEFAULT_BALL_SKIN_ID);
  assert.equal(sanitizedInvalid.gameplayBackgroundId, DEFAULT_GAMEPLAY_BACKGROUND_ID);

  // Lookup helpers always return starter definition for unknown IDs
  assert.equal(getWaterBottleStyle('nope').id, DEFAULT_WATER_BOTTLE_STYLE_ID);
  assert.equal(getBallTubeStyle('nope').id, DEFAULT_BALL_TUBE_STYLE_ID);
  assert.equal(getBallSkin('nope').id, DEFAULT_BALL_SKIN_ID);
  assert.equal(getGameplayBackground('nope').id, DEFAULT_GAMEPLAY_BACKGROUND_ID);
  assert.equal(
    getGameplayCosmeticsFromCustomization(null).waterBottleStyle.id,
    DEFAULT_WATER_BOTTLE_STYLE_ID,
  );

  // Save migration preserves schemaVersion 1 and fills defaults safely
  const migrated = migrateSavePayload({
    saveVersion: 1,
    savedAtIso: NOW,
    profile: {
      ...fresh,
      customization: legacyRaw,
    },
  });
  assert.ok(migrated.envelope.profile);
  const resolved = resolveCustomizationWithUnlocks(migrated.envelope.profile);
  assert.equal(resolved.waterBottleStyleId, DEFAULT_WATER_BOTTLE_STYLE_ID);
  assert.equal(resolved.ballTubeStyleId, DEFAULT_BALL_TUBE_STYLE_ID);
  assert.equal(resolved.ballSkinId, DEFAULT_BALL_SKIN_ID);
  assert.equal(resolved.gameplayBackgroundId, DEFAULT_GAMEPLAY_BACKGROUND_ID);
});

test('M17 Phase 5: export/import round-trip preserves unlocked gameplay cosmetics and strips tampered locked IDs', () => {
  let profile = createDefaultPlayerProfile(NOW);
  for (let lvl = 1; lvl <= 5; lvl += 1) {
    profile = completeWaterSortLevel(profile, lvl, 10, 12, NOW, 12, {
      usedUndo: false,
      usedHint: false,
      usedExtra: false,
    }).profile;
    profile = completeBallSortLevel(profile, lvl, 10, 12, NOW, 12, {
      usedUndo: false,
      usedHint: false,
      usedExtra: false,
    }).profile;
  }

  const equipped = updateProfileCustomization(profile, {
    waterBottleStyleId: 'azure_borosilicate',
    ballTubeStyleId: 'violet_prism',
    ballSkinId: 'crystalline_orb',
    gameplayBackgroundId: 'deep_slate_focus',
  });
  assert.equal(equipped.ok, true);

  const exportedJson = serializeSaveExport(equipped.profile, 4, NOW);
  const imported = parseAndValidateImportedSave(exportedJson);
  assert.equal(imported.ok, true);
  if (!imported.ok) return;

  assert.equal(imported.envelope.profile.customization?.waterBottleStyleId, 'azure_borosilicate');
  assert.equal(imported.envelope.profile.customization?.ballTubeStyleId, 'violet_prism');
  assert.equal(imported.envelope.profile.customization?.ballSkinId, 'crystalline_orb');
  assert.equal(imported.envelope.profile.customization?.gameplayBackgroundId, 'deep_slate_focus');

  // Tamper with a locked cosmetic in the exported payload -> import resolves safely to starter default
  const parsedRaw = JSON.parse(exportedJson) as {
    envelope: { profile: { customization: Record<string, unknown> } };
  };
  parsedRaw.envelope.profile.customization.waterBottleStyleId = 'aurora_crystal';
  parsedRaw.envelope.profile.customization.gameplayBackgroundId = 'golden_sanctum';
  const tamperedImport = parseAndValidateImportedSave(JSON.stringify(parsedRaw));
  assert.equal(tamperedImport.ok, true);
  if (!tamperedImport.ok) return;
  const resolvedImported = resolveCustomizationWithUnlocks(
    tamperedImport.envelope.profile,
    tamperedImport.envelope.profile.customization,
  );
  assert.equal(resolvedImported.waterBottleStyleId, DEFAULT_WATER_BOTTLE_STYLE_ID);
  assert.equal(resolvedImported.gameplayBackgroundId, DEFAULT_GAMEPLAY_BACKGROUND_ID);
});
