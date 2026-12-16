import type { IDBPDatabase } from 'idb';
import type { BackupPayload, LibraryEntry, UserPreferences } from '@/types/library';
import type { MediaSummary } from '@/types/media';
import { validateBackupPayload } from './backupSchema';
import { DUME_STORES, type DumeDbSchema, getDumeDb } from './indexedDb';
import type {
  BulkUpsertOptions,
  GetEntryOptions,
  ImportBackupOptions,
  ImportBackupResult,
  LibraryRepository,
  ListEntriesOptions,
} from './types';

export type DumeDbProvider = () => Promise<IDBPDatabase<DumeDbSchema> | null>;

function nowUtcIso(): string {
  return new Date().toISOString();
}

function parseTimestampMs(iso: string): number {
  const parsed = Date.parse(iso);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function filterAndSortEntries(
  allEntries: LibraryEntry[],
  options: ListEntriesOptions = {},
): LibraryEntry[] {
  const { includeDeleted = false, category, status } = options;

  return allEntries
    .filter((entry) => {
      if (!includeDeleted && entry.deletedAt !== null) {
        return false;
      }
      if (category !== undefined && entry.category !== category) {
        return false;
      }
      if (status !== undefined && entry.status !== status) {
        return false;
      }
      return true;
    })
    .sort((a, b) => parseTimestampMs(b.updatedAt) - parseTimestampMs(a.updatedAt));
}

export class LocalLibraryRepository implements LibraryRepository {
  private readonly dbProvider: DumeDbProvider;
  private readonly fallbackEntries = new Map<string, LibraryEntry>();
  private readonly fallbackSnapshots = new Map<string, MediaSummary>();

  constructor(dbProvider: DumeDbProvider = getDumeDb) {
    this.dbProvider = dbProvider;
  }

  async listEntries(options: ListEntriesOptions = {}): Promise<LibraryEntry[]> {
    const db = await this.dbProvider();
    if (!db) {
      return filterAndSortEntries(Array.from(this.fallbackEntries.values()), options);
    }

    const allEntries = await db.getAll(DUME_STORES.LIBRARY_ENTRIES);
    return filterAndSortEntries(allEntries, options);
  }

  async getEntry(id: string, options: GetEntryOptions = {}): Promise<LibraryEntry | null> {
    const db = await this.dbProvider();
    const entry = db
      ? ((await db.get(DUME_STORES.LIBRARY_ENTRIES, id)) ?? null)
      : (this.fallbackEntries.get(id) ?? null);

    if (!entry) {
      return null;
    }

    if (!options.includeDeleted && entry.deletedAt !== null) {
      return null;
    }

    return entry;
  }

  async upsertEntry(entry: LibraryEntry): Promise<LibraryEntry> {
    const timestamp = nowUtcIso();
    const normalizedEntry: LibraryEntry = {
      ...entry,
      createdAt: entry.createdAt || timestamp,
      updatedAt: timestamp,
    };

    await this.writeEntriesWithSnapshots([normalizedEntry]);
    return normalizedEntry;
  }

  async bulkUpsert(
    entries: LibraryEntry[],
    options: BulkUpsertOptions = {},
  ): Promise<LibraryEntry[]> {
    if (entries.length === 0) {
      return [];
    }

    const timestamp = nowUtcIso();
    const preserveUpdatedAt = Boolean(options.preserveUpdatedAt);
    const normalizedEntries = entries.map((entry) => ({
      ...entry,
      createdAt: entry.createdAt || timestamp,
      updatedAt: preserveUpdatedAt && entry.updatedAt ? entry.updatedAt : timestamp,
    }));

    await this.writeEntriesWithSnapshots(normalizedEntries);
    return normalizedEntries;
  }

  async deleteEntry(id: string, deletedAt?: string): Promise<LibraryEntry | null> {
    const existing = await this.getEntry(id, { includeDeleted: true });
    if (!existing) {
      return null;
    }

    const timestamp = deletedAt ?? nowUtcIso();
    const softDeletedEntry: LibraryEntry = {
      ...existing,
      deletedAt: timestamp,
      updatedAt: timestamp,
      syncStatus: existing.syncStatus === 'synced' ? 'pending' : 'local',
    };

    const db = await this.dbProvider();
    if (!db) {
      this.fallbackEntries.set(softDeletedEntry.id, softDeletedEntry);
      return softDeletedEntry;
    }

    const tx = db.transaction(DUME_STORES.LIBRARY_ENTRIES, 'readwrite');
    await Promise.all([tx.objectStore(DUME_STORES.LIBRARY_ENTRIES).put(softDeletedEntry), tx.done]);

    return softDeletedEntry;
  }

  async exportBackup(preferences: UserPreferences): Promise<BackupPayload> {
    const entries = await this.listEntries({ includeDeleted: false });
    return {
      schemaVersion: 1,
      exportedAt: nowUtcIso(),
      entries,
      preferences,
    };
  }

  async importBackup(
    payload: BackupPayload,
    options: ImportBackupOptions = {},
  ): Promise<ImportBackupResult> {
    const validation = validateBackupPayload(payload);
    if (!validation.ok) {
      throw new Error(validation.error);
    }

    const validated = validation.data;
    const strategy = options.strategy ?? 'merge';

    let imported = 0;
    let updated = 0;
    let skipped = 0;

    if (strategy === 'replace') {
      await this.writeEntriesWithSnapshots(validated.entries, true);
      imported = validated.entries.length;
    } else {
      const existingEntries = await this.listEntries({ includeDeleted: true });
      const existingById = new Map(existingEntries.map((entry) => [entry.id, entry]));
      const toWrite: LibraryEntry[] = [];

      for (const incoming of validated.entries) {
        const existing = existingById.get(incoming.id);
        if (!existing) {
          toWrite.push(incoming);
          existingById.set(incoming.id, incoming);
          imported += 1;
          continue;
        }

        if (parseTimestampMs(incoming.updatedAt) > parseTimestampMs(existing.updatedAt)) {
          toWrite.push(incoming);
          existingById.set(incoming.id, incoming);
          updated += 1;
        } else {
          skipped += 1;
        }
      }

      if (toWrite.length > 0) {
        await this.writeEntriesWithSnapshots(toWrite);
      }
    }

    const activeEntries = await this.listEntries({ includeDeleted: false });

    return {
      imported,
      updated,
      skipped,
      totalActive: activeEntries.length,
      preferences: validated.preferences,
    };
  }

  private async writeEntriesWithSnapshots(
    entries: LibraryEntry[],
    clearFirst = false,
  ): Promise<void> {
    const db = await this.dbProvider();
    if (!db) {
      if (clearFirst) {
        this.fallbackEntries.clear();
        this.fallbackSnapshots.clear();
      }
      for (const entry of entries) {
        this.fallbackEntries.set(entry.id, entry);
        this.fallbackSnapshots.set(entry.snapshot.key, entry.snapshot);
      }
      return;
    }

    const tx = db.transaction(
      [DUME_STORES.LIBRARY_ENTRIES, DUME_STORES.MEDIA_SNAPSHOTS],
      'readwrite',
    );
    const entryStore = tx.objectStore(DUME_STORES.LIBRARY_ENTRIES);
    const snapshotStore = tx.objectStore(DUME_STORES.MEDIA_SNAPSHOTS);

    if (clearFirst) {
      await Promise.all([entryStore.clear(), snapshotStore.clear()]);
    }

    await Promise.all([
      ...entries.flatMap((entry) => [entryStore.put(entry), snapshotStore.put(entry.snapshot)]),
      tx.done,
    ]);
  }
}

export const localLibraryRepo = new LocalLibraryRepository();
