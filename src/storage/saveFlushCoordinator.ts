import type { PlayerProfile } from '../types/profile';
import {
  readSaveEnvelopeFromStorage,
  saveProfileToStorage,
  type StorageAdapter,
} from './saveSystem';

export type FlushSaveStatus =
  | 'saved'
  | 'no_pending_changes'
  | 'conflict'
  | 'failed';

export interface FlushSaveResult {
  ok: boolean;
  status: FlushSaveStatus;
  saveRevision: number;
  savedAtIso?: string;
  backupWritten?: boolean;
  externalRevision?: number;
  externalSavedAtIso?: string;
  error?: string;
}

export interface FlushPendingSaveParams {
  profile: PlayerProfile;
  pendingFlush: boolean;
  conflictActive: boolean;
  expectedRevision: number;
  writerId: string;
  adapter?: StorageAdapter | null;
}

export interface PwaUpdateAttemptResult {
  reloaded: boolean;
  status: FlushSaveStatus | 'already_updating';
  flushResult?: FlushSaveResult;
  blockedReason?: 'conflict' | 'failed';
  bannerMessage?: string;
}

export function flushPendingProfileSave(
  params: FlushPendingSaveParams,
): FlushSaveResult {
  const {
    profile,
    pendingFlush,
    conflictActive,
    expectedRevision,
    writerId,
    adapter,
  } = params;

  if (conflictActive) {
    return {
      ok: false,
      status: 'conflict',
      saveRevision: expectedRevision,
      error:
        'Another open tab updated your save. Resolve the conflict before reloading.',
    };
  }

  if (!pendingFlush) {
    // Check whether another tab wrote a newer revision before an active listener fired
    const latest = readSaveEnvelopeFromStorage(adapter);
    if (latest.ok && latest.envelope) {
      const latestRev =
        typeof latest.envelope.saveRevision === 'number' &&
        Number.isInteger(latest.envelope.saveRevision) &&
        latest.envelope.saveRevision >= 0
          ? latest.envelope.saveRevision
          : 0;
      if (
        latest.envelope.lastWriterId !== writerId &&
        latestRev > expectedRevision
      ) {
        return {
          ok: false,
          status: 'conflict',
          saveRevision: latestRev,
          externalRevision: latestRev,
          externalSavedAtIso: latest.envelope.savedAtIso,
          error:
            'Another open tab updated your save. Resolve the conflict before reloading.',
        };
      }
    }

    return {
      ok: true,
      status: 'no_pending_changes',
      saveRevision: expectedRevision,
    };
  }

  const writeResult = saveProfileToStorage(profile, adapter, {
    expectedRevision,
    writerId,
    skipIfUnchanged: true,
  });

  if (writeResult.conflictDetected) {
    return {
      ok: false,
      status: 'conflict',
      saveRevision: writeResult.saveRevision,
      externalRevision: writeResult.externalRevision,
      externalSavedAtIso: writeResult.externalSavedAtIso,
      error:
        writeResult.error ??
        'Another open tab updated your save. Resolve the conflict before reloading.',
    };
  }

  if (!writeResult.ok) {
    return {
      ok: false,
      status: 'failed',
      saveRevision: writeResult.saveRevision,
      error:
        writeResult.error ??
        'Pending profile changes could not be written to local storage.',
    };
  }

  return {
    ok: true,
    status: 'saved',
    saveRevision: writeResult.saveRevision,
    savedAtIso: writeResult.savedAtIso,
    backupWritten: writeResult.backupWritten,
  };
}

export function formatPwaUpdateBlockedMessage(
  result: FlushSaveResult,
): { reason: 'conflict' | 'failed'; message: string } {
  if (result.status === 'conflict') {
    return {
      reason: 'conflict',
      message:
        'Update is waiting: another browser tab updated your save. Resolve the conflict in Settings first so neither tab’s progress is overwritten, then retry the update.',
    };
  }

  return {
    reason: 'failed',
    message:
      'Update is waiting because your latest progress could not be safely saved to local storage. Free browser storage or export a backup, then retry the update.',
  };
}

export async function attemptPwaUpdateWithFlush(params: {
  flushPendingSave: () => FlushSaveResult | Promise<FlushSaveResult>;
  applyUpdate: () => void | Promise<void>;
}): Promise<PwaUpdateAttemptResult> {
  const flushResult = await params.flushPendingSave();

  if (!flushResult.ok) {
    const blocked = formatPwaUpdateBlockedMessage(flushResult);
    return {
      reloaded: false,
      status: flushResult.status,
      flushResult,
      blockedReason: blocked.reason,
      bannerMessage: blocked.message,
    };
  }

  await params.applyUpdate();
  return {
    reloaded: true,
    status: flushResult.status,
    flushResult,
  };
}
