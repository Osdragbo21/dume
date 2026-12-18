import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LocalLibraryRepository } from '@/repositories/localLibraryRepo';
import type { LibraryRepository } from '@/repositories/types';
import type { MediaSummary } from '@/types/media';
import {
  configureLibraryRepository,
  resetLibraryRepository,
  useLibraryStore,
} from './useLibraryStore';

function makeAnimeSummary(overrides: Partial<MediaSummary> = {}): MediaSummary {
  const category = overrides.category ?? 'ANIME';
  const anilistId = overrides.anilistId ?? 100;
  return {
    key: `${category}:${anilistId}`,
    anilistId,
    malId: 1000,
    category,
    format: 'TV',
    releaseStatus: 'FINISHED',
    titles: {
      romaji: 'Sousou no Frieren',
      english: 'Frieren',
      native: '葬送のフリーレン',
    },
    coverImage: {
      large: 'https://cdn.example.com/large.jpg',
      extraLarge: 'https://cdn.example.com/xl.jpg',
      accentColor: '#38bdf8',
    },
    genres: ['Adventure', 'Fantasy'],
    averageScore: 91,
    totalEpisodes: 12,
    totalChapters: null,
    nextAiring: null,
    ...overrides,
  };
}

describe('useLibraryStore', () => {
  let repo: LocalLibraryRepository;

  beforeEach(() => {
    repo = new LocalLibraryRepository(async () => null);
    configureLibraryRepository(repo);
    useLibraryStore.setState({
      entries: {},
      collections: {},
      isHydrated: false,
      isLoading: false,
      error: null,
    });
  });

  it('hidrata las entradas activas desde el repositorio al iniciar', async () => {
    const media = makeAnimeSummary();
    await repo.upsertEntry({
      id: media.key,
      anilistId: media.anilistId,
      malId: media.malId,
      category: media.category,
      status: 'ACTIVE',
      progress: 5,
      progressVolumes: null,
      watchedEpisodes: [1, 2, 3, 4, 5],
      score: 9,
      isFavorite: true,
      preferredPlatform: null,
      notes: '',
      startedAt: '2026-10-01T00:00:00.000Z',
      completedAt: null,
      createdAt: '2026-10-01T00:00:00.000Z',
      updatedAt: '2026-10-02T00:00:00.000Z',
      deletedAt: null,
      syncStatus: 'local',
      snapshot: media,
    });

    await useLibraryStore.getState().hydrate();

    const state = useLibraryStore.getState();
    expect(state.isHydrated).toBe(true);
    expect(state.entries[media.key]?.progress).toBe(5);
  });

  it('promueve PLANNED -> ACTIVE, autocompleta al llegar al total y permite deshacer con restoreEntry', async () => {
    const media = makeAnimeSummary({ totalEpisodes: 3 });

    const created = await useLibraryStore.getState().upsertMediaEntry({
      media,
      status: 'PLANNED',
      progress: 0,
    });
    expect(created.status).toBe('PLANNED');

    const step1 = await useLibraryStore.getState().incrementProgress(media.key);
    expect(step1?.autoCompleted).toBe(false);
    expect(step1?.updated.status).toBe('ACTIVE');
    expect(step1?.updated.progress).toBe(1);
    expect(step1?.updated.startedAt).not.toBeNull();
    expect(step1?.updated.watchedEpisodes).toEqual([1]);

    await useLibraryStore.getState().incrementProgress(media.key);
    const step3 = await useLibraryStore.getState().incrementProgress(media.key);

    expect(step3?.autoCompleted).toBe(true);
    expect(step3?.updated.status).toBe('COMPLETED');
    expect(step3?.updated.progress).toBe(3);
    expect(step3?.updated.completedAt).not.toBeNull();

    // No excede el total si se vuelve a incrementar
    const clamped = await useLibraryStore.getState().incrementProgress(media.key);
    expect(clamped?.updated.progress).toBe(3);

    // Deshacer usando el estado previo devuelto por step3
    expect(step3?.previous).toBeDefined();
    if (step3) {
      await useLibraryStore.getState().restoreEntry(step3.previous);
    }

    const restored = useLibraryStore.getState().entries[media.key];
    expect(restored?.progress).toBe(2);
    expect(restored?.status).toBe('ACTIVE');
    expect(restored?.completedAt).toBeNull();
    expect(restored?.deletedAt).toBeNull();
  });

  it('autocompleta Manga al alcanzar totalChapters', async () => {
    const manga = makeAnimeSummary({
      key: 'MANGA:500',
      anilistId: 500,
      category: 'MANGA',
      format: 'MANGA',
      totalEpisodes: null,
      totalChapters: 10,
    });

    await useLibraryStore.getState().upsertMediaEntry({
      media: manga,
      status: 'ACTIVE',
      progress: 9,
    });

    const result = await useLibraryStore.getState().incrementProgress(manga.key);
    expect(result?.autoCompleted).toBe(true);
    expect(result?.updated.status).toBe('COMPLETED');
    expect(result?.updated.progress).toBe(10);
  });

  it('fija deletedAt: null al volver a agregar un título borrado o restaurarlo', async () => {
    const media = makeAnimeSummary({ anilistId: 777, key: 'ANIME:777' });
    await useLibraryStore.getState().upsertMediaEntry({ media, progress: 4 });

    const removed = await useLibraryStore.getState().removeEntry(media.key);
    expect(removed).not.toBeNull();
    expect(useLibraryStore.getState().entries[media.key]).toBeUndefined();

    // El registro en IndexedDB tiene deletedAt !== null
    const deletedInRepo = await repo.getEntry(media.key, { includeDeleted: true });
    expect(deletedInRepo?.deletedAt).not.toBeNull();

    // Si se vuelve a agregar el título, deletedAt debe quedar en null
    const reAdded = await useLibraryStore.getState().upsertMediaEntry({ media, progress: 1 });
    expect(reAdded.deletedAt).toBeNull();
    expect((await repo.getEntry(media.key))?.deletedAt).toBeNull();

    // Y si se restaura una entrada que traía deletedAt previo, también fuerza deletedAt: null
    if (deletedInRepo) {
      const restored = await useLibraryStore.getState().restoreEntry(deletedInRepo);
      expect(restored.deletedAt).toBeNull();
    }
  });

  it('revierte la actualización optimista si el repositorio falla', async () => {
    const media = makeAnimeSummary({ anilistId: 888, key: 'ANIME:888' });
    await useLibraryStore.getState().upsertMediaEntry({ media, progress: 2 });

    const failingRepo: LibraryRepository = {
      listEntries: () => repo.listEntries(),
      getEntry: (id, options) => repo.getEntry(id, options),
      upsertEntry: vi.fn().mockRejectedValue(new Error('Fallo de escritura en IndexedDB')),
      deleteEntry: () => repo.deleteEntry(media.key),
      bulkUpsert: (entries) => repo.bulkUpsert(entries),
      listCollections: (options) => repo.listCollections(options),
      upsertCollection: (collection) => repo.upsertCollection(collection),
      deleteCollection: (id, deletedAt) => repo.deleteCollection(id, deletedAt),
      bulkUpsertCollections: (collections, options) =>
        repo.bulkUpsertCollections(collections, options),
      exportBackup: (prefs) => repo.exportBackup(prefs),
      importBackup: (payload, opts) => repo.importBackup(payload, opts),
    };
    configureLibraryRepository(failingRepo);

    await expect(useLibraryStore.getState().toggleFavorite(media.key)).rejects.toThrow(
      'Fallo de escritura en IndexedDB',
    );

    expect(useLibraryStore.getState().entries[media.key]?.isFavorite).toBe(false);
    expect(useLibraryStore.getState().error).toContain('IndexedDB');

    resetLibraryRepository();
  });

  it('soporta CRUD de colecciones, impide nombres duplicados y limpia referencias al eliminar obras', async () => {
    const media = makeAnimeSummary({ anilistId: 700, key: 'ANIME:700' });
    await useLibraryStore.getState().upsertMediaEntry({ media, status: 'ACTIVE' });

    const created = await useLibraryStore.getState().createCollection({
      name: 'Top Invierno',
      accent: 'jade',
      mediaKeys: [media.key],
    });
    expect(created.mediaKeys).toEqual(['ANIME:700']);

    await expect(
      useLibraryStore.getState().createCollection({ name: '  top invierno ' }),
    ).rejects.toThrow('Ya existe una colección con ese nombre.');

    const updated = await useLibraryStore
      .getState()
      .updateCollection(created.id, { name: 'Top 2026', description: 'Imprescindibles' });
    expect(updated?.name).toBe('Top 2026');

    const prevUpdatedAt = updated?.updatedAt;
    await useLibraryStore.getState().removeEntry(media.key);
    expect(useLibraryStore.getState().collections[created.id]?.mediaKeys).toEqual([]);
    expect(useLibraryStore.getState().collections[created.id]?.updatedAt).toBeDefined();
    expect(prevUpdatedAt).toBeDefined();

    await useLibraryStore.getState().toggleMediaInCollection(created.id, 'ANIME:701');
    expect(useLibraryStore.getState().collections[created.id]?.mediaKeys).toEqual(['ANIME:701']);

    await useLibraryStore.getState().deleteCollection(created.id);
    expect(useLibraryStore.getState().collections[created.id]).toBeUndefined();
    expect(await repo.listCollections({ includeDeleted: false })).toEqual([]);
  });
});
