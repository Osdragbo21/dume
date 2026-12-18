import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CloudSyncRepository, RemoteCollectionsDoc } from '@/repositories/firestoreSyncRepo';
import { stripUndefinedDeep } from '@/repositories/firestoreSyncRepo';
import { LocalLibraryRepository } from '@/repositories/localLibraryRepo';
import type { CustomCollection, LibraryEntry, UserPreferences } from '@/types/library';
import {
  INCREMENTAL_SYNC_SKEW_MS,
  computeIncrementalCursor,
  mergeCollectionsLWW,
  mergeLibraryEntriesLWW,
  pushLocalCollectionsToCloud,
  pushLocalEntriesToCloud,
  runCloudSync,
} from './syncService';

function makeEntry(
  anilistId: number,
  updatedAt: string,
  overrides: Partial<LibraryEntry> = {},
): LibraryEntry {
  const key = `ANIME:${anilistId}`;
  return {
    id: key,
    anilistId,
    malId: 1000 + anilistId,
    category: 'ANIME',
    status: 'ACTIVE',
    progress: 3,
    progressVolumes: null,
    watchedEpisodes: [1, 2, 3],
    score: 8,
    isFavorite: false,
    preferredPlatform: null,
    notes: '',
    startedAt: '2026-10-01T00:00:00.000Z',
    completedAt: null,
    createdAt: '2026-10-01T00:00:00.000Z',
    updatedAt,
    deletedAt: null,
    syncStatus: 'local',
    snapshot: {
      key,
      anilistId,
      malId: 1000 + anilistId,
      category: 'ANIME',
      format: 'TV',
      releaseStatus: 'FINISHED',
      titles: { romaji: `Obra ${anilistId}`, english: null, native: null },
      coverImage: {
        large: 'https://s4.anilist.co/l.jpg',
        extraLarge: 'https://s4.anilist.co/xl.jpg',
        accentColor: null,
      },
      genres: ['Action'],
      averageScore: 80,
      totalEpisodes: 12,
      totalChapters: null,
      nextAiring: null,
    },
    ...overrides,
  };
}

function makePreferences(): UserPreferences {
  return {
    theme: 'dark',
    titleLanguage: 'romaji',
    hideEpisodeSpoilers: true,
    defaultLibraryView: 'grid',
    autoTranslateSynopsis: false,
  };
}

describe('syncService (Last-Write-Wins & incremental)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('sanea propiedades undefined antes de escribir en Firestore', () => {
    const cleaned = stripUndefinedDeep({
      id: 'ANIME:1',
      optional: undefined,
      nested: { keep: 'ok', drop: undefined },
      list: [{ a: 1, b: undefined }],
    });

    expect(cleaned).toEqual({
      id: 'ANIME:1',
      nested: { keep: 'ok' },
      list: [{ a: 1 }],
    });
    expect('optional' in cleaned).toBe(false);
  });

  it('aplica margen de 2 minutos en computeIncrementalCursor para tolerar desfase de reloj', () => {
    const cursor = computeIncrementalCursor('2026-12-15T12:00:00.000Z');
    expect(cursor).toBe(
      new Date(Date.parse('2026-12-15T12:00:00.000Z') - INCREMENTAL_SYNC_SKEW_MS).toISOString(),
    );
    expect(computeIncrementalCursor(null)).toBeNull();
  });

  it('resuelve fusión bidireccional LWW incluyendo borrados lógicos (deletedAt)', () => {
    const localNewer = makeEntry(1, '2026-12-15T12:05:00.000Z', { progress: 8 });
    const remoteOlder = makeEntry(1, '2026-12-15T12:00:00.000Z', { progress: 4 });

    const localOlder = makeEntry(2, '2026-12-15T10:00:00.000Z', { progress: 2 });
    const remoteDeletedNewer = makeEntry(2, '2026-12-15T11:30:00.000Z', {
      deletedAt: '2026-12-15T11:30:00.000Z',
    });

    const localDeletedNewer = makeEntry(3, '2026-12-15T14:00:00.000Z', {
      deletedAt: '2026-12-15T14:00:00.000Z',
    });
    const remoteActiveOlder = makeEntry(3, '2026-12-15T13:00:00.000Z');

    const localAlreadySyncedUntouched = makeEntry(4, '2026-12-10T00:00:00.000Z', {
      syncStatus: 'synced',
    });

    const fullMerge = mergeLibraryEntriesLWW(
      [localNewer, localOlder, localDeletedNewer],
      [remoteOlder, remoteDeletedNewer, remoteActiveOlder],
      { isIncremental: false },
    );

    expect(fullMerge.toPushRemote.map((e) => e.id)).toEqual(['ANIME:1', 'ANIME:3']);
    expect(fullMerge.toPushRemote[1]?.deletedAt).toBe('2026-12-15T14:00:00.000Z');
    expect(fullMerge.toWriteLocal.map((e) => e.id)).toEqual(['ANIME:2']);
    expect(fullMerge.toWriteLocal[0]?.deletedAt).toBe('2026-12-15T11:30:00.000Z');
    expect(fullMerge.toWriteLocal[0]?.syncStatus).toBe('synced');

    // En modo incremental, un título ya 'synced' que no vino de Firestore no se re-sube
    const incrementalMerge = mergeLibraryEntriesLWW([localAlreadySyncedUntouched], [], {
      isIncremental: true,
    });
    expect(incrementalMerge.toPushRemote).toEqual([]);
  });

  it('ejecuta sincronización inicial completa, luego incremental con cursor y recupera pending al volver online', async () => {
    const localRepo = new LocalLibraryRepository(async () => null);
    const remoteEntriesMap = new Map<string, LibraryEntry>();
    let remotePrefs: { preferences: UserPreferences; updatedAt: string } | null = null;
    let remoteCollections: RemoteCollectionsDoc | null = null;

    const fetchEntriesMock = vi.fn<CloudSyncRepository['fetchEntries']>(
      async (_uid, options = {}) => {
        const all = Array.from(remoteEntriesMap.values());
        if (!options.updatedAfter) {
          return all;
        }
        const cursorMs = Date.parse(options.updatedAfter);
        return all.filter((item) => Date.parse(item.updatedAt) > cursorMs);
      },
    );

    const cloudRepo: CloudSyncRepository = {
      fetchEntries: fetchEntriesMock,
      upsertEntries: vi.fn(async (_uid, entries) => {
        for (const entry of entries) {
          remoteEntriesMap.set(entry.id, { ...entry, syncStatus: 'synced' });
        }
      }),
      fetchPreferences: vi.fn(async () => remotePrefs),
      upsertPreferences: vi.fn(async (_uid, doc) => {
        remotePrefs = doc;
      }),
      fetchCollections: vi.fn(async () => remoteCollections),
      upsertCollections: vi.fn(async (_uid, doc) => {
        remoteCollections = doc;
      }),
    };

    await localRepo.bulkUpsert(
      [makeEntry(10, '2026-12-15T12:00:00.000Z', { progress: 5, syncStatus: 'local' })],
      { preserveUpdatedAt: true },
    );

    // 1. Primera sincronización completa (cursor === null)
    const firstSync = await runCloudSync({
      uid: 'user-1',
      localRepo,
      cloudRepo,
      localPreferences: { preferences: makePreferences(), updatedAt: '2026-12-15T12:00:00.000Z' },
      nowIso: '2026-12-15T12:00:00.000Z',
    });

    expect(fetchEntriesMock).toHaveBeenCalledWith('user-1', { updatedAfter: null });
    expect(firstSync.status).toBe('synced');
    expect(remoteEntriesMap.get('ANIME:10')?.progress).toBe(5);
    expect((await localRepo.getEntry('ANIME:10'))?.syncStatus).toBe('synced');

    // 2. Cambio offline -> se marca pending sin perderse
    await localRepo.bulkUpsert(
      [makeEntry(10, '2026-12-15T12:05:00.000Z', { progress: 6, syncStatus: 'local' })],
      { preserveUpdatedAt: true },
    );
    const offlinePush = await pushLocalEntriesToCloud({
      uid: 'user-1',
      entryIds: ['ANIME:10'],
      localRepo,
      cloudRepo,
      isOnline: false,
    });
    expect(offlinePush.status).toBe('pending');
    expect((await localRepo.getEntry('ANIME:10'))?.syncStatus).toBe('pending');

    // 3. Al volver online -> sync incremental con margen de 2 min empuja pending y marca synced
    const secondSync = await runCloudSync({
      uid: 'user-1',
      localRepo,
      cloudRepo,
      localPreferences: { preferences: makePreferences(), updatedAt: '2026-12-15T12:00:00.000Z' },
      isOnline: true,
      nowIso: '2026-12-15T12:06:00.000Z',
    });

    expect(fetchEntriesMock).toHaveBeenLastCalledWith('user-1', {
      updatedAfter: '2026-12-15T11:58:00.000Z',
    });
    expect(secondSync.status).toBe('synced');
    expect(secondSync.pendingCount).toBe(0);
    expect(remoteEntriesMap.get('ANIME:10')?.progress).toBe(6);
    expect((await localRepo.getEntry('ANIME:10'))?.syncStatus).toBe('synced');
  });

  it('fusiona colecciones LWW por colección sin romper cuentas remotas sin settings/collections', async () => {
    const emptyMerge = mergeCollectionsLWW([], null, '2026-12-16T00:00:00.000Z');
    expect(emptyMerge.shouldPushRemote).toBe(false);
    expect(emptyMerge.mergedAll).toEqual([]);

    const colLocalNewer: CustomCollection = {
      id: 'col-1',
      name: 'Local Más Reciente',
      mediaKeys: ['ANIME:1'],
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-15T12:00:00.000Z',
      deletedAt: null,
      syncStatus: 'local',
    };
    const colRemoteNewer: CustomCollection = {
      id: 'col-2',
      name: 'Remoto Renombrado',
      mediaKeys: ['ANIME:2'],
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-15T14:00:00.000Z',
      deletedAt: null,
      syncStatus: 'synced',
    };
    const colLocalOlder: CustomCollection = {
      ...colRemoteNewer,
      name: 'Local Antiguo',
      updatedAt: '2026-12-10T00:00:00.000Z',
    };

    const mergeResult = mergeCollectionsLWW(
      [colLocalNewer, colLocalOlder],
      {
        collections: [
          { ...colLocalNewer, name: 'Remoto Viejo', updatedAt: '2026-12-10T00:00:00.000Z' },
          colRemoteNewer,
        ],
        updatedAt: '2026-12-15T14:00:00.000Z',
      },
      '2026-12-16T00:00:00.000Z',
    );

    expect(mergeResult.shouldPushRemote).toBe(true);
    expect(mergeResult.mergedAll.find((c) => c.id === 'col-1')?.name).toBe('Local Más Reciente');
    expect(mergeResult.mergedAll.find((c) => c.id === 'col-2')?.name).toBe('Remoto Renombrado');

    const localRepo = new LocalLibraryRepository(async () => null);
    await localRepo.bulkUpsertCollections([colLocalNewer], { preserveUpdatedAt: true });
    const remoteState: { current: RemoteCollectionsDoc | null } = { current: null };
    const cloudRepo: CloudSyncRepository = {
      fetchEntries: vi.fn(async () => []),
      upsertEntries: vi.fn(async () => {}),
      fetchPreferences: vi.fn(async () => null),
      upsertPreferences: vi.fn(async () => {}),
      fetchCollections: vi.fn(async () => remoteState.current),
      upsertCollections: vi.fn(async (_uid, doc) => {
        remoteState.current = doc;
      }),
    };

    const offlinePush = await pushLocalCollectionsToCloud({
      uid: 'u1',
      localRepo,
      cloudRepo,
      isOnline: false,
    });
    expect(offlinePush.status).toBe('pending');

    const onlinePush = await pushLocalCollectionsToCloud({
      uid: 'u1',
      localRepo,
      cloudRepo,
      isOnline: true,
    });
    expect(onlinePush.status).toBe('synced');
    expect(remoteState.current?.collections[0]?.id).toBe('col-1');
  });
});
