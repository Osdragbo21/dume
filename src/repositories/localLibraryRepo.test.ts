import type { IDBPDatabase } from 'idb';
import { describe, expect, it } from 'vitest';
import type {
  BackupPayload,
  CustomCollection,
  LibraryEntry,
  UserPreferences,
} from '@/types/library';
import type { MediaSummary } from '@/types/media';
import { DUME_STORES, type DumeDbSchema } from './indexedDb';
import { LocalLibraryRepository } from './localLibraryRepo';

function createMemoryDumeDb(): {
  db: IDBPDatabase<DumeDbSchema>;
  libraryStore: Map<string, LibraryEntry>;
  snapshotStore: Map<string, MediaSummary>;
  collectionStore: Map<string, CustomCollection>;
} {
  const libraryStore = new Map<string, LibraryEntry>();
  const snapshotStore = new Map<string, MediaSummary>();
  const collectionStore = new Map<string, CustomCollection>();

  const getStoreMap = (storeName: string): Map<string, unknown> => {
    if (storeName === DUME_STORES.LIBRARY_ENTRIES) {
      return libraryStore as unknown as Map<string, unknown>;
    }
    if (storeName === DUME_STORES.MEDIA_SNAPSHOTS) {
      return snapshotStore as unknown as Map<string, unknown>;
    }
    if (storeName === DUME_STORES.CUSTOM_COLLECTIONS) {
      return collectionStore as unknown as Map<string, unknown>;
    }
    throw new Error(`Unexpected store ${storeName}`);
  };

  const getKey = (storeName: string, value: unknown): string => {
    if (storeName === DUME_STORES.LIBRARY_ENTRIES) {
      return (value as LibraryEntry).id;
    }
    if (storeName === DUME_STORES.CUSTOM_COLLECTIONS) {
      return (value as CustomCollection).id;
    }
    return (value as MediaSummary).key;
  };

  const fakeDb = {
    getAll: async (storeName: string) => Array.from(getStoreMap(storeName).values()),
    get: async (storeName: string, key: string) => getStoreMap(storeName).get(key),
    transaction: () => ({
      objectStore: (storeName: string) => {
        const store = getStoreMap(storeName);
        return {
          put: async (value: unknown) => {
            const key = getKey(storeName, value);
            store.set(key, structuredClone(value));
            return key;
          },
          clear: async () => {
            store.clear();
          },
        };
      },
      done: Promise.resolve(),
    }),
  } as unknown as IDBPDatabase<DumeDbSchema>;

  return { db: fakeDb, libraryStore, snapshotStore, collectionStore };
}

function makePreferences(): UserPreferences {
  return {
    theme: 'dark',
    titleLanguage: 'romaji',
    hideEpisodeSpoilers: true,
    defaultLibraryView: 'grid',
  };
}

function makeEntry(idNumber: number, overrides: Partial<LibraryEntry> = {}): LibraryEntry {
  const category = overrides.category ?? 'ANIME';
  const key = `${category}:${idNumber}`;
  return {
    id: key,
    anilistId: idNumber,
    malId: idNumber * 10,
    category,
    status: 'ACTIVE',
    progress: 3,
    progressVolumes: null,
    watchedEpisodes: [1, 2, 3],
    score: 8.5,
    isFavorite: false,
    preferredPlatform: 'Crunchyroll',
    notes: '',
    startedAt: '2026-10-01T00:00:00.000Z',
    completedAt: null,
    createdAt: '2026-10-01T00:00:00.000Z',
    updatedAt: '2026-10-02T00:00:00.000Z',
    deletedAt: null,
    syncStatus: 'local',
    snapshot: {
      key,
      anilistId: idNumber,
      malId: idNumber * 10,
      category,
      format: 'TV',
      releaseStatus: 'RELEASING',
      titles: {
        romaji: `Título ${idNumber}`,
        english: `Title ${idNumber}`,
        native: null,
      },
      coverImage: {
        large: 'https://cdn.example.com/large.jpg',
        extraLarge: 'https://cdn.example.com/xl.jpg',
        accentColor: '#38bdf8',
      },
      genres: ['Action'],
      averageScore: 84,
      totalEpisodes: 12,
      totalChapters: null,
      nextAiring: null,
    },
    ...overrides,
  };
}

describe('LocalLibraryRepository', () => {
  it('guarda simultáneamente en library_entries y media_snapshots con updatedAt ISO-8601 UTC', async () => {
    const { db, libraryStore, snapshotStore } = createMemoryDumeDb();
    const repo = new LocalLibraryRepository(async () => db);

    const saved = await repo.upsertEntry(makeEntry(10));

    expect(saved.updatedAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    expect(libraryStore.get('ANIME:10')).toEqual(saved);
    expect(snapshotStore.get('ANIME:10')).toEqual(saved.snapshot);

    const fetched = await repo.getEntry('ANIME:10');
    expect(fetched).toEqual(saved);
  });

  it('aplica borrado lógico en deleteEntry y excluye borrados por defecto en listEntries', async () => {
    const { db, snapshotStore } = createMemoryDumeDb();
    const repo = new LocalLibraryRepository(async () => db);

    await repo.bulkUpsert([
      makeEntry(1, { category: 'ANIME', status: 'ACTIVE' }),
      makeEntry(2, { category: 'DONGHUA', status: 'PLANNED', malId: null }),
    ]);

    const deleted = await repo.deleteEntry('ANIME:1', '2026-11-01T10:00:00.000Z');
    expect(deleted?.deletedAt).toBe('2026-11-01T10:00:00.000Z');
    expect(snapshotStore.has('ANIME:1')).toBe(true);

    const active = await repo.listEntries();
    expect(active).toHaveLength(1);
    expect(active[0]?.id).toBe('DONGHUA:2');

    expect(await repo.getEntry('ANIME:1')).toBeNull();
    expect(await repo.getEntry('ANIME:1', { includeDeleted: true })).not.toBeNull();

    const withDeleted = await repo.listEntries({ includeDeleted: true });
    expect(withDeleted).toHaveLength(2);
  });

  it('exporta respaldo y fusiona por updatedAt conservando el updatedAt original del archivo', async () => {
    const { db, libraryStore } = createMemoryDumeDb();
    const repo = new LocalLibraryRepository(async () => db);

    // Sembramos directamente estado local con fechas controladas
    const localOlder = makeEntry(1, {
      progress: 2,
      updatedAt: '2026-10-10T10:00:00.000Z',
    });
    const localNewer = makeEntry(2, {
      progress: 9,
      updatedAt: '2026-11-20T10:00:00.000Z',
    });
    libraryStore.set(localOlder.id, localOlder);
    libraryStore.set(localNewer.id, localNewer);

    const incomingNewer = makeEntry(1, {
      progress: 7,
      updatedAt: '2026-11-15T12:00:00.000Z',
    });
    const incomingOlder = makeEntry(2, {
      progress: 1,
      updatedAt: '2026-10-05T08:00:00.000Z',
    });
    const incomingBrandNew = makeEntry(3, {
      category: 'MANGA',
      progress: 25,
      updatedAt: '2026-11-18T09:00:00.000Z',
    });

    const payload: BackupPayload = {
      schemaVersion: 1,
      exportedAt: '2026-11-25T00:00:00.000Z',
      entries: [incomingNewer, incomingOlder, incomingBrandNew],
      preferences: makePreferences(),
    };

    const mergeResult = await repo.importBackup(payload, { strategy: 'merge' });

    expect(mergeResult.imported).toBe(1);
    expect(mergeResult.updated).toBe(1);
    expect(mergeResult.skipped).toBe(1);
    expect(mergeResult.totalActive).toBe(3);

    const merged1 = await repo.getEntry('ANIME:1');
    const merged2 = await repo.getEntry('ANIME:2');
    const merged3 = await repo.getEntry('MANGA:3');

    // Conserva updatedAt original del respaldo (Last-Write-Wins intacto)
    expect(merged1?.progress).toBe(7);
    expect(merged1?.updatedAt).toBe('2026-11-15T12:00:00.000Z');
    expect(merged2?.progress).toBe(9);
    expect(merged2?.updatedAt).toBe('2026-11-20T10:00:00.000Z');
    expect(merged3?.updatedAt).toBe('2026-11-18T09:00:00.000Z');

    const exported = await repo.exportBackup(makePreferences());
    expect(exported.schemaVersion).toBe(1);
    expect(exported.entries).toHaveLength(3);
  });

  it('reemplaza completamente biblioteca y snapshots en estrategia replace preservando updatedAt', async () => {
    const { db, libraryStore, snapshotStore } = createMemoryDumeDb();
    const repo = new LocalLibraryRepository(async () => db);

    await repo.upsertEntry(makeEntry(99));
    expect(libraryStore.has('ANIME:99')).toBe(true);

    const restoredEntry = makeEntry(7, {
      progress: 12,
      status: 'COMPLETED',
      updatedAt: '2026-09-01T00:00:00.000Z',
    });

    const result = await repo.importBackup(
      {
        schemaVersion: 1,
        exportedAt: '2026-09-02T00:00:00.000Z',
        entries: [restoredEntry],
        preferences: makePreferences(),
      },
      { strategy: 'replace' },
    );

    expect(result.imported).toBe(1);
    expect(result.totalActive).toBe(1);
    expect(libraryStore.has('ANIME:99')).toBe(false);
    expect(snapshotStore.has('ANIME:99')).toBe(false);
    expect(libraryStore.get('ANIME:7')?.updatedAt).toBe('2026-09-01T00:00:00.000Z');
  });

  it('degrada de forma segura en memoria cuando IndexedDB no está disponible', async () => {
    const repo = new LocalLibraryRepository(async () => null);
    await repo.upsertEntry(makeEntry(55));
    const entries = await repo.listEntries();

    expect(entries).toHaveLength(1);
    expect(entries[0]?.id).toBe('ANIME:55');
  });

  it('limpia mediaKeys y actualiza updatedAt de colecciones al borrar entradas, y fusiona colecciones por nombre sin duplicar', async () => {
    const { db, collectionStore } = createMemoryDumeDb();
    const repo = new LocalLibraryRepository(async () => db);

    await repo.bulkUpsert([makeEntry(10), makeEntry(11)]);
    const collection: CustomCollection = {
      id: 'col-local',
      name: 'Favoritos',
      accent: 'jade',
      mediaKeys: ['ANIME:10', 'ANIME:11'],
      createdAt: '2026-10-01T00:00:00.000Z',
      updatedAt: '2026-10-01T00:00:00.000Z',
      deletedAt: null,
      syncStatus: 'synced',
    };
    await repo.bulkUpsertCollections([collection], { preserveUpdatedAt: true });

    // Borrado lógico de ANIME:10 -> limpia referencia en Favoritos y marca pending + nuevo updatedAt
    await repo.deleteEntry('ANIME:10', '2026-11-10T10:00:00.000Z');
    const updatedCol = collectionStore.get('col-local');
    expect(updatedCol?.mediaKeys).toEqual(['ANIME:11']);
    expect(updatedCol?.updatedAt).toBe('2026-11-10T10:00:00.000Z');
    expect(updatedCol?.syncStatus).toBe('pending');

    // Importación merge con otro ID pero mismo nombre normalizado -> fusiona/deduplica mediaKeys
    const mergeResult = await repo.importBackup(
      {
        schemaVersion: 1,
        exportedAt: '2026-12-01T00:00:00.000Z',
        entries: [makeEntry(12)],
        collections: [
          {
            id: 'col-other-device',
            name: ' favoritos ',
            accent: 'gold',
            mediaKeys: ['ANIME:11', 'ANIME:12'],
            createdAt: '2026-10-05T00:00:00.000Z',
            updatedAt: '2026-12-01T00:00:00.000Z',
            deletedAt: null,
            syncStatus: 'local',
          },
        ],
        preferences: makePreferences(),
      },
      { strategy: 'merge' },
    );

    expect(mergeResult.collectionsUpdated).toBe(1);
    const activeCollections = await repo.listCollections();
    expect(activeCollections).toHaveLength(1);
    expect(activeCollections[0]?.id).toBe('col-local');
    expect(activeCollections[0]?.mediaKeys).toEqual(['ANIME:11', 'ANIME:12']);
    expect(activeCollections[0]?.accent).toBe('gold');

    const exported = await repo.exportBackup(makePreferences());
    expect(exported.collections).toHaveLength(1);
  });
});
