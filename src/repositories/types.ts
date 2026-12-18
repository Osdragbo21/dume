import type {
  BackupPayload,
  CustomCollection,
  LibraryEntry,
  TrackStatus,
  UserPreferences,
} from '@/types/library';
import type { MediaCategory } from '@/types/media';

export interface ListEntriesOptions {
  includeDeleted?: boolean;
  category?: MediaCategory;
  status?: TrackStatus;
}

export interface GetEntryOptions {
  includeDeleted?: boolean;
}

export interface ListCollectionsOptions {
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
  collectionsImported?: number;
  collectionsUpdated?: number;
  preferences: UserPreferences;
}

export interface LibraryRepository {
  listEntries(options?: ListEntriesOptions): Promise<LibraryEntry[]>;
  getEntry(id: string, options?: GetEntryOptions): Promise<LibraryEntry | null>;
  upsertEntry(entry: LibraryEntry): Promise<LibraryEntry>;
  deleteEntry(id: string, deletedAt?: string): Promise<LibraryEntry | null>;
  bulkUpsert(entries: LibraryEntry[], options?: BulkUpsertOptions): Promise<LibraryEntry[]>;
  listCollections(options?: ListCollectionsOptions): Promise<CustomCollection[]>;
  upsertCollection(collection: CustomCollection): Promise<CustomCollection>;
  deleteCollection(id: string, deletedAt?: string): Promise<CustomCollection | null>;
  bulkUpsertCollections(
    collections: CustomCollection[],
    options?: BulkUpsertOptions,
  ): Promise<CustomCollection[]>;
  exportBackup(preferences: UserPreferences): Promise<BackupPayload>;
  importBackup(payload: BackupPayload, options?: ImportBackupOptions): Promise<ImportBackupResult>;
}
