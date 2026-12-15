import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LocalLibraryRepository } from '@/repositories/localLibraryRepo';
import * as mediaService from '@/services/mediaService';
import {
  configureLibraryRepository,
  resetLibraryRepository,
  useLibraryStore,
} from '@/stores/useLibraryStore';
import type { LibraryEntry } from '@/types/library';
import type { MediaSummary } from '@/types/media';
import { useLibraryBatchSync } from './useLibraryBatchSync';

vi.mock('@/services/mediaService', () => ({
  getMediaBatchByIds: vi.fn(),
}));

function makeEntry(
  anilistId: number,
  releaseStatus: MediaSummary['releaseStatus'],
  overrides: Partial<LibraryEntry> = {},
): LibraryEntry {
  const key = `ANIME:${anilistId}`;
  return {
    id: key,
    anilistId,
    malId: anilistId * 10,
    category: 'ANIME',
    status: 'ACTIVE',
    progress: 4,
    progressVolumes: null,
    watchedEpisodes: [1, 2, 3, 4],
    score: 8.5,
    isFavorite: true,
    preferredPlatform: 'Crunchyroll',
    notes: 'Seguir viendo semanalmente',
    startedAt: '2026-10-01T00:00:00.000Z',
    completedAt: null,
    createdAt: '2026-10-01T00:00:00.000Z',
    updatedAt: '2026-10-10T00:00:00.000Z',
    deletedAt: null,
    syncStatus: 'local',
    snapshot: {
      key,
      anilistId,
      malId: anilistId * 10,
      category: 'ANIME',
      format: 'TV',
      releaseStatus,
      titles: {
        romaji: `Serie ${anilistId}`,
        english: `Series ${anilistId}`,
        native: null,
      },
      coverImage: {
        large: 'https://cdn.example.com/large.jpg',
        extraLarge: 'https://cdn.example.com/xl.jpg',
        accentColor: '#38bdf8',
      },
      genres: ['Action'],
      averageScore: 82,
      totalEpisodes: 12,
      totalChapters: null,
      nextAiring: null,
    },
    ...overrides,
  };
}

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  };
}

describe('useLibraryBatchSync', () => {
  const batchMock = vi.mocked(mediaService.getMediaBatchByIds);
  let repo: LocalLibraryRepository;

  beforeEach(() => {
    repo = new LocalLibraryRepository(async () => null);
    configureLibraryRepository(repo);
    vi.clearAllMocks();
  });

  afterEach(() => {
    resetLibraryRepository();
  });

  it('consulta id_in ordenada solo para títulos RELEASING/NOT_YET_RELEASED y actualiza snapshots sin sobrescribir progreso', async () => {
    const releasing = makeEntry(30, 'RELEASING', {
      progress: 4,
      score: 8.5,
      notes: 'Seguir viendo semanalmente',
    });
    const upcoming = makeEntry(10, 'NOT_YET_RELEASED', { status: 'PLANNED', progress: 0 });
    const finished = makeEntry(50, 'FINISHED', { status: 'COMPLETED', progress: 12 });

    await repo.bulkUpsert([releasing, upcoming, finished]);
    useLibraryStore.setState({
      entries: {
        [releasing.id]: releasing,
        [upcoming.id]: upcoming,
        [finished.id]: finished,
      },
      isHydrated: true,
      isLoading: false,
      error: null,
    });

    const updatedReleasingSummary: MediaSummary = {
      ...releasing.snapshot,
      totalEpisodes: 24,
      nextAiring: { episode: 5, airingAt: 1_800_000_000 },
    };

    batchMock.mockResolvedValueOnce([updatedReleasingSummary]);

    renderHook(() => useLibraryBatchSync(), { wrapper: createWrapper() });

    await waitFor(() => {
      expect(batchMock).toHaveBeenCalledTimes(1);
    });

    expect(batchMock).toHaveBeenCalledWith([10, 30], expect.any(AbortSignal));

    await waitFor(() => {
      expect(useLibraryStore.getState().entries['ANIME:30']?.snapshot.totalEpisodes).toBe(24);
    });

    const refreshed = useLibraryStore.getState().entries['ANIME:30'];
    expect(refreshed?.snapshot.nextAiring).toEqual({ episode: 5, airingAt: 1_800_000_000 });
    // El progreso y notas del usuario permanecen intactos
    expect(refreshed?.progress).toBe(4);
    expect(refreshed?.score).toBe(8.5);
    expect(refreshed?.notes).toBe('Seguir viendo semanalmente');
    expect(refreshed?.status).toBe('ACTIVE');

    const persisted = await repo.getEntry('ANIME:30');
    expect(persisted?.snapshot.totalEpisodes).toBe(24);
    expect(persisted?.progress).toBe(4);
  });

  it('no dispara consultas si no hay títulos en emisión o próximos', () => {
    const finished = makeEntry(50, 'FINISHED', { status: 'COMPLETED', progress: 12 });
    useLibraryStore.setState({
      entries: { [finished.id]: finished },
      isHydrated: true,
      isLoading: false,
      error: null,
    });

    renderHook(() => useLibraryBatchSync(), { wrapper: createWrapper() });

    expect(batchMock).not.toHaveBeenCalled();
  });
});
