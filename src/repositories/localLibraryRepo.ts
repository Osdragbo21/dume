import type { IDBPDatabase } from 'idb';
import type {
  BackupPayload,
  CustomCollection,
  LibraryEntry,
  UserPreferences,
} from '@/types/library';
import type { MediaSummary } from '@/types/media';
import { validateBackupPayload } from './backupSchema';
import { DUME_STORES, type DumeDbSchema, getDumeDb } from './indexedDb';
import type {
  BulkUpsertOptions,
  GetEntryOptions,
  ImportBackupOptions,
  ImportBackupResult,
  LibraryRepository,
  ListCollectionsOptions,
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

function normalizeCollectionName(name: string): string {
  return name.trim().toLowerCase();
}

function dedupeStrings(values: readonly string[]): string[] {
  return Array.from(new Set(values));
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

function filterAndSortCollections(
  allCollections: CustomCollection[],
  options: ListCollectionsOptions = {},
): CustomCollection[] {
  const { includeDeleted = false } = options;

  return allCollections
    .filter((collection) => includeDeleted || collection.deletedAt === null)
    .sort((a, b) => parseTimestampMs(a.createdAt) - parseTimestampMs(b.createdAt));
}

export class LocalLibraryRepository implements LibraryRepository {
  private readonly dbProvider: DumeDbProvider;
  private readonly fallbackEntries = new Map<string, LibraryEntry>();
  private readonly fallbackSnapshots = new Map<string, MediaSummary>();
  private readonly fallbackCollections = new Map<string, CustomCollection>();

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

    const existingCollections = await this.listCollections({ includeDeleted: true });
    const cleanedCollections: CustomCollection[] = [];
    for (const collection of existingCollections) {
      if (!collection.mediaKeys.includes(id)) {
        continue;
      }
      cleanedCollections.push({
        ...collection,
        mediaKeys: collection.mediaKeys.filter((key) => key !== id),
        updatedAt: timestamp,
        syncStatus: collection.syncStatus === 'synced' ? 'pending' : 'local',
      });
    }

    const db = await this.dbProvider();
    if (!db) {
      this.fallbackEntries.set(softDeletedEntry.id, softDeletedEntry);
      for (const collection of cleanedCollections) {
        this.fallbackCollections.set(collection.id, collection);
      }
      return softDeletedEntry;
    }

    const stores =
      cleanedCollections.length > 0
        ? [DUME_STORES.LIBRARY_ENTRIES, DUME_STORES.CUSTOM_COLLECTIONS]
        : [DUME_STORES.LIBRARY_ENTRIES];
    const tx = db.transaction(stores, 'readwrite');
    const writes: Promise<unknown>[] = [
      tx.objectStore(DUME_STORES.LIBRARY_ENTRIES).put(softDeletedEntry),
    ];
    if (cleanedCollections.length > 0) {
      const colStore = tx.objectStore(DUME_STORES.CUSTOM_COLLECTIONS);
      for (const collection of cleanedCollections) {
        writes.push(colStore.put(collection));
      }
    }
    await Promise.all([...writes, tx.done]);

    return softDeletedEntry;
  }

  async listCollections(options: ListCollectionsOptions = {}): Promise<CustomCollection[]> {
    const db = await this.dbProvider();
    if (!db) {
      return filterAndSortCollections(Array.from(this.fallbackCollections.values()), options);
    }

    const allCollections = await db.getAll(DUME_STORES.CUSTOM_COLLECTIONS);
    return filterAndSortCollections(allCollections, options);
  }

  async upsertCollection(collection: CustomCollection): Promise<CustomCollection> {
    const timestamp = nowUtcIso();
    const normalizedCollection: CustomCollection = {
      ...collection,
      name: collection.name.trim(),
      description: collection.description?.trim() || undefined,
      mediaKeys: dedupeStrings(collection.mediaKeys),
      createdAt: collection.createdAt || timestamp,
      updatedAt: timestamp,
    };

    await this.writeCollections([normalizedCollection]);
    return normalizedCollection;
  }

  async bulkUpsertCollections(
    collections: CustomCollection[],
    options: BulkUpsertOptions = {},
  ): Promise<CustomCollection[]> {
    if (collections.length === 0) {
      return [];
    }

    const timestamp = nowUtcIso();
    const preserveUpdatedAt = Boolean(options.preserveUpdatedAt);
    const normalizedCollections = collections.map((collection) => ({
      ...collection,
      name: collection.name.trim(),
      description: collection.description?.trim() || undefined,
      mediaKeys: dedupeStrings(collection.mediaKeys),
      createdAt: collection.createdAt || timestamp,
      updatedAt: preserveUpdatedAt && collection.updatedAt ? collection.updatedAt : timestamp,
    }));

    await this.writeCollections(normalizedCollections);
    return normalizedCollections;
  }

  async deleteCollection(id: string, deletedAt?: string): Promise<CustomCollection | null> {
    const all = await this.listCollections({ includeDeleted: true });
    const existing = all.find((collection) => collection.id === id) ?? null;
    if (!existing) {
      return null;
    }

    const timestamp = deletedAt ?? nowUtcIso();
    const softDeleted: CustomCollection = {
      ...existing,
      deletedAt: timestamp,
      updatedAt: timestamp,
      syncStatus: existing.syncStatus === 'synced' ? 'pending' : 'local',
    };

    await this.writeCollections([softDeleted]);
    return softDeleted;
  }

  async exportBackup(preferences: UserPreferences): Promise<BackupPayload> {
    const [entries, collections] = await Promise.all([
      this.listEntries({ includeDeleted: false }),
      this.listCollections({ includeDeleted: false }),
    ]);
    return {
      schemaVersion: 1,
      exportedAt: nowUtcIso(),
      entries,
      collections,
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
    const incomingCollections = validated.collections ?? [];
    const strategy = options.strategy ?? 'merge';

    let imported = 0;
    let updated = 0;
    let skipped = 0;
    let collectionsImported = 0;
    let collectionsUpdated = 0;

    if (strategy === 'replace') {
      await Promise.all([
        this.writeEntriesWithSnapshots(validated.entries, true),
        this.writeCollections(incomingCollections, true),
      ]);
      imported = validated.entries.length;
      collectionsImported = incomingCollections.length;
    } else {
      const [existingEntries, existingCollections] = await Promise.all([
        this.listEntries({ includeDeleted: true }),
        this.listCollections({ includeDeleted: true }),
      ]);

      const existingById = new Map(existingEntries.map((entry) => [entry.id, entry]));
      const toWriteEntries: LibraryEntry[] = [];

      for (const incoming of validated.entries) {
        const existing = existingById.get(incoming.id);
        if (!existing) {
          toWriteEntries.push(incoming);
          existingById.set(incoming.id, incoming);
          imported += 1;
          continue;
        }

        if (parseTimestampMs(incoming.updatedAt) > parseTimestampMs(existing.updatedAt)) {
          toWriteEntries.push(incoming);
          existingById.set(incoming.id, incoming);
          updated += 1;
        } else {
          skipped += 1;
        }
      }

      if (toWriteEntries.length > 0) {
        await this.writeEntriesWithSnapshots(toWriteEntries);
      }

      const existingColById = new Map(existingCollections.map((col) => [col.id, col]));
      const activeColByName = new Map<string, CustomCollection>();
      for (const col of existingCollections) {
        if (col.deletedAt === null) {
          activeColByName.set(normalizeCollectionName(col.name), col);
        }
      }

      const toWriteCollections = new Map<string, CustomCollection>();

      for (const incoming of incomingCollections) {
        const existingByColId = existingColById.get(incoming.id);
        if (existingByColId) {
          if (parseTimestampMs(incoming.updatedAt) > parseTimestampMs(existingByColId.updatedAt)) {
            toWriteCollections.set(incoming.id, incoming);
            existingColById.set(incoming.id, incoming);
            if (incoming.deletedAt === null) {
              activeColByName.set(normalizeCollectionName(incoming.name), incoming);
            }
            collectionsUpdated += 1;
          }
          continue;
        }

        const normalizedName = normalizeCollectionName(incoming.name);
        const matchingByName =
          incoming.deletedAt === null ? activeColByName.get(normalizedName) : undefined;
        if (matchingByName) {
          const incomingIsNewer =
            parseTimestampMs(incoming.updatedAt) > parseTimestampMs(matchingByName.updatedAt);
          const mergedCollection: CustomCollection = {
            ...(incomingIsNewer ? incoming : matchingByName),
            id: matchingByName.id,
            createdAt:
              parseTimestampMs(matchingByName.createdAt) <= parseTimestampMs(incoming.createdAt)
                ? matchingByName.createdAt
                : incoming.createdAt,
            updatedAt: incomingIsNewer ? incoming.updatedAt : matchingByName.updatedAt,
            mediaKeys: dedupeStrings([...matchingByName.mediaKeys, ...incoming.mediaKeys]),
            deletedAt: null,
            syncStatus:
              matchingByName.syncStatus === 'synced' ? 'pending' : matchingByName.syncStatus,
          };
          toWriteCollections.set(mergedCollection.id, mergedCollection);
          existingColById.set(mergedCollection.id, mergedCollection);
          activeColByName.set(normalizedName, mergedCollection);
          collectionsUpdated += 1;
          continue;
        }

        toWriteCollections.set(incoming.id, incoming);
        existingColById.set(incoming.id, incoming);
        if (incoming.deletedAt === null) {
          activeColByName.set(normalizedName, incoming);
        }
        collectionsImported += 1;
      }

      if (toWriteCollections.size > 0) {
        await this.writeCollections(Array.from(toWriteCollections.values()));
      }
    }

    const activeEntries = await this.listEntries({ includeDeleted: false });

    return {
      imported,
      updated,
      skipped,
      totalActive: activeEntries.length,
      collectionsImported,
      collectionsUpdated,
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

  private async writeCollections(
    collections: CustomCollection[],
    clearFirst = false,
  ): Promise<void> {
    const db = await this.dbProvider();
    if (!db) {
      if (clearFirst) {
        this.fallbackCollections.clear();
      }
      for (const collection of collections) {
        this.fallbackCollections.set(collection.id, collection);
      }
      return;
    }

    const tx = db.transaction(DUME_STORES.CUSTOM_COLLECTIONS, 'readwrite');
    const colStore = tx.objectStore(DUME_STORES.CUSTOM_COLLECTIONS);

    if (clearFirst) {
      await colStore.clear();
    }

    await Promise.all([...collections.map((collection) => colStore.put(collection)), tx.done]);
  }
}

export const localLibraryRepo = new LocalLibraryRepository();
