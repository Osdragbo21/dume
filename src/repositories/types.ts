import type { BackupPayload, LibraryEntry, TrackStatus, UserPreferences } from '@/types/library';
import type { MediaCategory } from '@/types/media';

export interface ListEntriesOptions {
  includeDeleted?: boolean;
  category?: MediaCategory;
  status?: TrackStatus;
}

export interface GetEntryOptions {
  includeDeleted?: boolean;
}

export type ImportStrategy = 'merge' | 'replace';

export interface ImportBackupOptions {
  strategy?: ImportStrategy;
}

export interface BulkUpsertOptions {
  preserveUpdatedAt?: boolean;
}

export interface ImportBackupResult {
  imported: number;
  updated: number;
  skipped: number;
  totalActive: number;
  preferences: UserPreferences;
}

export interface LibraryRepository {
  listEntries(options?: ListEntriesOptions): Promise<LibraryEntry[]>;
  getEntry(id: string, options?: GetEntryOptions): Promise<LibraryEntry | null>;
  upsertEntry(entry: LibraryEntry): Promise<LibraryEntry>;
  deleteEntry(id: string, deletedAt?: string): Promise<LibraryEntry | null>;
  bulkUpsert(entries: LibraryEntry[], options?: BulkUpsertOptions): Promise<LibraryEntry[]>;
  exportBackup(preferences: UserPreferences): Promise<BackupPayload>;
  importBackup(payload: BackupPayload, options?: ImportBackupOptions): Promise<ImportBackupResult>;
}
