import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseAndValidateImportedSave,
  serializeSaveExport,
} from '../storage/saveExportImport';
import {
  migrateSavePayload,
} from '../storage/saveSystem';
import {
  completeBallSortLevel,
  completeWaterSortLevel,
  createDefaultPlayerProfile,
  updateProfileCustomization,
} from '../systems/profileManager';
import {
  getCosmeticLookups,
  getCosmeticUnlockProgress,
  getUnlockedCosmeticsSummary,
  resolveCustomizationWithUnlocks,
  sanitizeRawCustomization,
  THEME_DEFINITIONS,
} from './profileCustomization';
import { applyDocumentTheme } from './themeService';

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

test('M16 Phase 5: all 9 themes exist with unique IDs, legacy themes preserved, and complete visual tokens', () => {
  assert.equal(THEME_DEFINITIONS.length, 9);

  const ids = THEME_DEFINITIONS.map((t) => t.id);
  assert.equal(new Set(ids).size, 9);

  for (const legacyId of [
    'indigo_prism',
    'cyan_aqua',
    'violet_pulse',
    'emerald_mint',
    'amber_gold',
  ]) {
    assert.equal(ids.includes(legacyId), true, `Missing legacy theme ${legacyId}`);
  }

  for (const newId of ['ocean', 'galaxy', 'sunset', 'emerald']) {
    assert.equal(ids.includes(newId), true, `Missing M16 Phase 5 theme ${newId}`);
  }

  for (const theme of THEME_DEFINITIONS) {
    assert.match(theme.swatchHex, HEX_COLOR_RE, `${theme.id} swatchHex`);
    assert.match(theme.themeColorHex, HEX_COLOR_RE, `${theme.id} themeColorHex`);
    assert.ok(theme.previewBackdropClass.length > 0, `${theme.id} previewBackdropClass`);
    assert.ok(theme.xpBarClass.length > 0, `${theme.id} xpBarClass`);
    assert.ok(theme.accentTextClass.length > 0, `${theme.id} accentTextClass`);
    assert.ok(theme.panelRingClass.length > 0, `${theme.id} panelRingClass`);
    assert.ok(theme.unlockLabel.length > 0, `${theme.id} unlockLabel`);
  }
});

test('M16 Phase 5: Ocean, Galaxy, Sunset, and Emerald start locked and unlock independently via their real rules', () => {
  const fresh = createDefaultPlayerProfile('2026-12-21T00:00:00.000Z');
  const starterUnlocked = getUnlockedCosmeticsSummary(fresh).unlockedThemeIds;

  assert.equal(starterUnlocked.includes('indigo_prism'), true);
  for (const lockedId of ['ocean', 'galaxy', 'sunset', 'emerald']) {
    assert.equal(starterUnlocked.includes(lockedId), false, `${lockedId} should start locked`);
  }

  // Attempting to equip any locked theme fails without mutating profile
  for (const lockedId of ['ocean', 'galaxy', 'sunset', 'emerald']) {
    const attempt = updateProfileCustomization(fresh, { themeId: lockedId });
    assert.equal(attempt.ok, false);
    assert.equal(attempt.profile.customization?.themeId, 'indigo_prism');
  }

  // 1) Emerald stays locked on a non-Perfect 3★ clear (used hint)
  const nonPerfectWater = completeWaterSortLevel(
    fresh,
    1,
    10,
    12,
    '2026-12-21T00:01:00.000Z',
    20,
    { usedUndo: false, usedHint: true, usedExtra: false },
  ).profile;
  assert.equal(
    getUnlockedCosmeticsSummary(nonPerfectWater).unlockedThemeIds.includes('emerald'),
    false,
  );
  assert.deepEqual(
    getCosmeticUnlockProgress({ type: 'perfect_levels', count: 1 }, nonPerfectWater),
    { current: 0, target: 1, unlocked: false },
  );

  // 2) Ocean unlocks at 3 Water Sort completions (not Ball Sort)
  let waterProfile = completeWaterSortLevel(
    nonPerfectWater,
    2,
    10,
    12,
    '2026-12-21T00:02:00.000Z',
    20,
    { usedUndo: true, usedHint: false, usedExtra: false },
  ).profile;
  assert.equal(
    getUnlockedCosmeticsSummary(waterProfile).unlockedThemeIds.includes('ocean'),
    false,
  );
  assert.deepEqual(
    getCosmeticUnlockProgress({ type: 'water_levels', count: 3 }, waterProfile),
    { current: 2, target: 3, unlocked: false },
  );

  // 3rd Water Sort level is a Perfect clear -> unlocks BOTH Ocean (3 water) & Emerald (1 perfect), NOT Galaxy (0 ball), NOT Sunset (9/12 stars)
  waterProfile = completeWaterSortLevel(
    waterProfile,
    3,
    10,
    12,
    '2026-12-21T00:03:00.000Z',
    18,
    { usedUndo: false, usedHint: false, usedExtra: false },
  ).profile;
  const afterWater3 = getUnlockedCosmeticsSummary(waterProfile).unlockedThemeIds;
  assert.equal(afterWater3.includes('ocean'), true);
  assert.equal(afterWater3.includes('emerald'), true);
  assert.equal(afterWater3.includes('galaxy'), false);
  assert.equal(afterWater3.includes('sunset'), false);
  assert.deepEqual(
    getCosmeticUnlockProgress({ type: 'total_stars', count: 12 }, waterProfile),
    { current: 9, target: 12, unlocked: false },
  );

  // 3) Ball Sort clears unlock Galaxy (3 ball levels) and Sunset (12 total stars reached on 1st Ball 3★ clear)
  let dualProfile = completeBallSortLevel(
    waterProfile,
    1,
    10,
    12,
    '2026-12-21T00:04:00.000Z',
    20,
    { usedUndo: true, usedHint: false, usedExtra: false },
  ).profile;
  const afterBall1 = getUnlockedCosmeticsSummary(dualProfile).unlockedThemeIds;
  assert.equal(afterBall1.includes('sunset'), true); // 9 + 3 = 12 stars
  assert.equal(afterBall1.includes('galaxy'), false);

  dualProfile = completeBallSortLevel(
    dualProfile,
    2,
    10,
    12,
    '2026-12-21T00:05:00.000Z',
    20,
    { usedUndo: true, usedHint: false, usedExtra: false },
  ).profile;
  dualProfile = completeBallSortLevel(
    dualProfile,
    3,
    10,
    12,
    '2026-12-21T00:06:00.000Z',
    20,
    { usedUndo: true, usedHint: false, usedExtra: false },
  ).profile;

  const afterBall3 = getUnlockedCosmeticsSummary(dualProfile).unlockedThemeIds;
  assert.equal(afterBall3.includes('galaxy'), true);
  assert.deepEqual(
    getCosmeticUnlockProgress({ type: 'ball_levels', count: 3 }, dualProfile),
    { current: 3, target: 3, unlocked: true },
  );
});

test('M16 Phase 5: equipping unlocked themes preserves progression, persists via export/import & migration, and sanitizes unknown IDs', () => {
  let profile = createDefaultPlayerProfile('2026-12-21T00:00:00.000Z');
  for (let lvl = 1; lvl <= 3; lvl += 1) {
    profile = completeWaterSortLevel(
      profile,
      lvl,
      10,
      12,
      `2026-12-21T00:0${lvl}:00.000Z`,
      15,
      { usedUndo: false, usedHint: false, usedExtra: false },
    ).profile;
  }

  const coinsBefore = profile.coinBalance;
  const xpBefore = profile.xpProgression?.totalXp ?? 0;

  const equipOcean = updateProfileCustomization(profile, { themeId: 'ocean' });
  assert.equal(equipOcean.ok, true);
  assert.equal(equipOcean.profile.customization?.themeId, 'ocean');
  assert.equal(equipOcean.profile.coinBalance, coinsBefore);
  assert.equal(equipOcean.profile.xpProgression?.totalXp ?? 0, xpBefore);

  // Round-trip via JSON save export & import
  const exportedJson = serializeSaveExport(equipOcean.profile, 4, '2026-12-21T00:10:00.000Z');
  const parsed = parseAndValidateImportedSave(exportedJson);
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.envelope.profile.customization?.themeId, 'ocean');
    assert.equal(getCosmeticLookups(parsed.envelope.profile.customization).theme.name, 'Ocean');
  }

  // Round-trip through save migration for Emerald
  const equipEmerald = updateProfileCustomization(equipOcean.profile, { themeId: 'emerald' });
  assert.equal(equipEmerald.ok, true);
  const migrated = migrateSavePayload({
    saveVersion: 1,
    savedAtIso: '2026-12-21T00:12:00.000Z',
    profile: equipEmerald.profile,
  });
  assert.equal(migrated.envelope?.profile.customization?.themeId, 'emerald');

  // Unknown / tampered theme IDs fall back safely to indigo_prism
  const sanitized = sanitizeRawCustomization({ themeId: 'nonexistent_theme_99' });
  assert.equal(sanitized.themeId, 'indigo_prism');

  const resolvedLocked = resolveCustomizationWithUnlocks(profile, { themeId: 'galaxy' });
  assert.equal(resolvedLocked.themeId, 'indigo_prism');

  // applyDocumentTheme is safe to invoke outside the browser
  assert.doesNotThrow(() => applyDocumentTheme('ocean', '#041422'));
  assert.doesNotThrow(() => applyDocumentTheme('invalid_id'));
});
