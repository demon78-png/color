import type { PlayerProfile } from './profile';

export const CURRENT_SAVE_VERSION = 1;

export type AppMilestoneTag = 'M1' | 'M2' | 'M3' | 'M4' | 'M5' | 'M6' | 'M7' | 'M8' | 'M9' | 'M10';

export interface SaveEnvelopeV1 {
  schemaVersion: 1;
  savedAtIso: string;
  appMilestone: AppMilestoneTag;
  saveRevision?: number;
  lastWriterId?: string;
  profile: PlayerProfile;
}

export type AnySaveEnvelope = SaveEnvelopeV1;

export type SaveLoadSource =
  | 'storage'
  | 'migrated'
  | 'backup_recovered'
  | 'fresh'
  | 'recovered';

export type SaveHealthStatus =
  | 'saved'
  | 'backup_recovered'
  | 'conflict'
  | 'warning';

export interface StorageLoadResult {
  ok: boolean;
  source: SaveLoadSource;
  profile: PlayerProfile;
  migratedFromVersion?: number;
  saveRevision: number;
  savedAtIso?: string;
  lastWriterId?: string;
  hasValidBackup: boolean;
  backupSavedAtIso?: string;
  warning?: string;
}

export interface StorageSaveResult {
  ok: boolean;
  skipped?: boolean;
  verified?: boolean;
  backupWritten?: boolean;
  conflictDetected?: boolean;
  externalRevision?: number;
  externalSavedAtIso?: string;
  saveRevision: number;
  savedAtIso?: string;
  error?: string;
}

export const EXPORT_FORMAT_ID = 'color-sorting-game-save';
export const EXPORT_FORMAT_VERSION = 1;

export interface ExportedSaveFileV1 {
  format: typeof EXPORT_FORMAT_ID;
  formatVersion: typeof EXPORT_FORMAT_VERSION;
  exportedAtIso: string;
  appMilestone: AppMilestoneTag;
  envelope: SaveEnvelopeV1;
}

export interface ImportSaveSummary {
  playerId: string;
  displayName: string;
  coinBalance: number;
  waterHighestUnlocked: number;
  waterCompleted: number;
  ballHighestUnlocked: number;
  ballCompleted: number;
  totalStarsEarned: number;
  savedAtIso: string;
}
