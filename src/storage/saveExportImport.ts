import { getModeSummaryStats } from '../progression/levelCatalog';
import { syncProfileXpProgression } from '../profile/playerProgressionService';
import { resolveCustomizationWithUnlocks } from '../profile/profileCustomization';
import { getLocalDateKey } from '../rewards/dailyRewardsService';
import { backfillUnlockedAchievementRewards } from '../systems/profileManager';
import type { PlayerProfile } from '../types/profile';
import {
  CURRENT_SAVE_VERSION,
  EXPORT_FORMAT_ID,
  EXPORT_FORMAT_VERSION,
  type ExportedSaveFileV1,
  type ImportSaveSummary,
  type SaveEnvelopeV1,
  type StorageSaveResult,
} from '../types/save';
import {
  CURRENT_APP_MILESTONE,
  hasMinimumValidSaveStructure,
  migrateSavePayload,
  saveProfileToStorage,
  type StorageAdapter,
} from './saveSystem';

const MAX_IMPORT_BYTES = 2 * 1024 * 1024;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function getSaveExportFilename(date: Date = new Date()): string {
  return `color-sorting-game-save-${getLocalDateKey(date)}.json`;
}

export function buildSaveExportPayload(
  profile: PlayerProfile,
  saveRevision: number = 1,
  nowIso: string = new Date().toISOString(),
): ExportedSaveFileV1 {
  const safeRevision =
    typeof saveRevision === 'number' && Number.isInteger(saveRevision) && saveRevision > 0
      ? saveRevision
      : 1;

  const envelope: SaveEnvelopeV1 = {
    schemaVersion: CURRENT_SAVE_VERSION,
    savedAtIso: nowIso,
    appMilestone: CURRENT_APP_MILESTONE,
    saveRevision: safeRevision,
    profile,
  };

  return {
    format: EXPORT_FORMAT_ID,
    formatVersion: EXPORT_FORMAT_VERSION,
    exportedAtIso: nowIso,
    appMilestone: CURRENT_APP_MILESTONE,
    envelope,
  };
}

export function serializeSaveExport(
  profile: PlayerProfile,
  saveRevision: number = 1,
  nowIso: string = new Date().toISOString(),
): string {
  return JSON.stringify(buildSaveExportPayload(profile, saveRevision, nowIso), null, 2);
}

export function buildImportSaveSummary(envelope: SaveEnvelopeV1): ImportSaveSummary {
  const { profile } = envelope;
  const waterStats = getModeSummaryStats(profile.progression.water);
  const ballStats = getModeSummaryStats(profile.progression.ball);

  return {
    playerId: profile.playerId,
    displayName: profile.displayName,
    coinBalance: profile.coinBalance,
    waterHighestUnlocked: profile.progression.water.highestUnlockedLevel,
    waterCompleted: waterStats.completedCount,
    ballHighestUnlocked: profile.progression.ball.highestUnlockedLevel,
    ballCompleted: ballStats.completedCount,
    totalStarsEarned: waterStats.totalStars + ballStats.totalStars,
    savedAtIso: envelope.savedAtIso,
  };
}

export type ParseImportResult =
  | {
      ok: true;
      envelope: SaveEnvelopeV1;
      summary: ImportSaveSummary;
      migratedFromVersion?: number;
    }
  | {
      ok: false;
      error: string;
    };

export function parseAndValidateImportedSave(rawText: string): ParseImportResult {
  if (typeof rawText !== 'string' || rawText.trim().length === 0) {
    return { ok: false, error: 'Selected file is empty.' };
  }
  if (rawText.length > MAX_IMPORT_BYTES) {
    return { ok: false, error: 'Selected file exceeds the maximum supported save size (2 MB).' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: 'File does not contain valid JSON.' };
  }

  if (!isPlainRecord(parsed)) {
    return { ok: false, error: 'Save file root must be a valid JSON object.' };
  }

  let targetPayload: unknown = parsed;

  if ('format' in parsed || 'formatVersion' in parsed || 'envelope' in parsed) {
    if (parsed.format !== EXPORT_FORMAT_ID) {
      return {
        ok: false,
        error: 'Unsupported save file format identifier.',
      };
    }
    if (
      typeof parsed.formatVersion !== 'number' ||
      !Number.isInteger(parsed.formatVersion) ||
      parsed.formatVersion < 1 ||
      parsed.formatVersion > EXPORT_FORMAT_VERSION
    ) {
      return {
        ok: false,
        error: 'Unsupported exported save format version.',
      };
    }
    if (!isPlainRecord(parsed.envelope)) {
      return {
        ok: false,
        error: 'Exported save file is missing a valid save envelope.',
      };
    }
    targetPayload = parsed.envelope;
  }

  if (!isPlainRecord(targetPayload)) {
    return { ok: false, error: 'Save payload structure is invalid.' };
  }

  if ('schemaVersion' in targetPayload) {
    if (
      typeof targetPayload.schemaVersion !== 'number' ||
      !Number.isInteger(targetPayload.schemaVersion) ||
      targetPayload.schemaVersion < 0 ||
      targetPayload.schemaVersion > CURRENT_SAVE_VERSION
    ) {
      return {
        ok: false,
        error: 'This save file uses an unsupported schema version.',
      };
    }
  }

  if (!hasMinimumValidSaveStructure(targetPayload)) {
    return {
      ok: false,
      error: 'File does not match the Color Sorting Game save structure.',
    };
  }

  const rawProfile = isPlainRecord(targetPayload.profile)
    ? targetPayload.profile
    : targetPayload;

  if (
    'playerId' in rawProfile &&
    (typeof rawProfile.playerId !== 'string' || rawProfile.playerId.trim().length === 0)
  ) {
    return {
      ok: false,
      error: 'Imported save contains an invalid player ID.',
    };
  }

  if (
    'coinBalance' in rawProfile &&
    (typeof rawProfile.coinBalance !== 'number' ||
      !Number.isFinite(rawProfile.coinBalance) ||
      rawProfile.coinBalance < 0)
  ) {
    return {
      ok: false,
      error: 'Imported save contains an invalid coin balance.',
    };
  }

  if (
    'coins' in rawProfile &&
    (typeof rawProfile.coins !== 'number' ||
      !Number.isFinite(rawProfile.coins) ||
      rawProfile.coins < 0)
  ) {
    return {
      ok: false,
      error: 'Imported save contains an invalid legacy coin balance.',
    };
  }

  if ('progression' in rawProfile && !isPlainRecord(rawProfile.progression)) {
    return {
      ok: false,
      error: 'Imported save contains malformed progression data.',
    };
  }

  const { envelope, migratedFromVersion } = migrateSavePayload(targetPayload);

  return {
    ok: true,
    envelope,
    summary: buildImportSaveSummary(envelope),
    migratedFromVersion,
  };
}

export function importSaveToStorage(
  rawText: string,
  adapter?: StorageAdapter | null,
  writerId?: string,
): {
  ok: boolean;
  envelope?: SaveEnvelopeV1;
  summary?: ImportSaveSummary;
  saveResult?: StorageSaveResult;
  error?: string;
} {
  const parsed = parseAndValidateImportedSave(rawText);
  if (!parsed.ok) {
    return { ok: false, error: parsed.error };
  }

  const backfilled = backfillUnlockedAchievementRewards(parsed.envelope.profile);
  const xpSynced = syncProfileXpProgression(backfilled.profile);
  const importedProfile: PlayerProfile = {
    ...xpSynced.profile,
    customization: resolveCustomizationWithUnlocks(
      xpSynced.profile,
      xpSynced.profile.customization,
    ),
  };

  const saveResult = saveProfileToStorage(importedProfile, adapter, {
    forceOverwrite: true,
    writerId,
  });

  if (!saveResult.ok) {
    return {
      ok: false,
      error: saveResult.error ?? 'Could not write imported save to local storage.',
    };
  }

  const finalEnvelope: SaveEnvelopeV1 = {
    ...parsed.envelope,
    profile: importedProfile,
    saveRevision: saveResult.saveRevision,
    savedAtIso: saveResult.savedAtIso ?? parsed.envelope.savedAtIso,
  };

  return {
    ok: true,
    envelope: finalEnvelope,
    summary: buildImportSaveSummary(finalEnvelope),
    saveResult,
  };
}

export function triggerSaveFileDownload(content: string, filename: string): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return false;
  }
  try {
    const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch {
    return false;
  }
}
