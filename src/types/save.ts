import type { PlayerProfile } from './profile';

export const CURRENT_SAVE_VERSION = 1;

export interface SaveEnvelopeV1 {
  schemaVersion: 1;
  savedAtIso: string;
  appMilestone: 'M1';
  profile: PlayerProfile;
}

export type AnySaveEnvelope = SaveEnvelopeV1;

export interface StorageLoadResult {
  ok: boolean;
  source: 'storage' | 'migrated' | 'fresh' | 'recovered';
  profile: PlayerProfile;
  migratedFromVersion?: number;
  warning?: string;
}

export interface StorageSaveResult {
  ok: boolean;
  error?: string;
}
