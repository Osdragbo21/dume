import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { LazyMotion, domMax } from 'framer-motion';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LocalLibraryRepository } from '@/repositories/localLibraryRepo';
import * as mediaService from '@/services/mediaService';
import type * as MediaServiceModule from '@/services/mediaService';
import {
  configureLibraryRepository,
  resetLibraryRepository,
  useLibraryStore,
} from '@/stores/useLibraryStore';
import { usePreferencesStore } from '@/stores/usePreferencesStore';
import type { MediaSummary, PaginatedResult } from '@/types/media';
import SchedulePage from './SchedulePage';

vi.mock('@/services/mediaService', async (importOriginal) => {
  const actual = await importOriginal<typeof MediaServiceModule>();
  return {
    ...actual,
    getWeeklySchedule: vi.fn(),
    fetchAiringStatusBatch: vi.fn(),
    searchMedia: vi.fn(),
  };
});

function makeUpcomingSummary(overrides: Partial<MediaSummary> = {}): MediaSummary {
  const category = overrides.category ?? 'ANIME';
  const anilistId = overrides.anilistId ?? 9901;
  return {
    key: `${category}:${anilistId}`,
    anilistId,
    malId: 7701,
    category,
    format: 'TV',
    releaseStatus: 'NOT_YET_RELEASED',
    titles: {
      romaji: 'Siguiente Gran Estreno',
      english: 'Next Big Premiere',
      native: null,
    },
    coverImage: {
      large: 'https://cdn.example.com/l.jpg',
      extraLarge: 'https://cdn.example.com/xl.jpg',
      accentColor: '#38bdf8',
    },
    genres: ['Fantasy'],
    averageScore: null,
    totalEpisodes: 12,
    totalChapters: null,
    nextAiring: null,
    ...overrides,
  };
}

function makePage(items: MediaSummary[]): PaginatedResult<MediaSummary> {
  return {
    items,
    pageInfo: {
      total: items.length,
      currentPage: 1,
      lastPage: 1,
      hasNextPage: false,
      perPage: 20,
    },
  };
}

function renderScheduleUpcoming(initialEntry = '/estrenos?tab=proxima') {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <LazyMotion features={domMax} strict>
        <MemoryRouter initialEntries={[initialEntry]}>
          <Routes>
            <Route path="/estrenos" element={<SchedulePage />} />
            <Route path="/detalle/:category/:anilistId" element={<div>Detalle</div>} />
          </Routes>
        </MemoryRouter>
      </LazyMotion>
    </QueryClientProvider>,
  );
}

describe('Próxima temporada en SchedulePage', () => {
  const getWeeklyScheduleMock = vi.mocked(mediaService.getWeeklySchedule);
  const fetchAiringStatusBatchMock = vi.mocked(mediaService.fetchAiringStatusBatch);
  const searchMediaMock = vi.mocked(mediaService.searchMedia);

  beforeEach(() => {
    configureLibraryRepository(new LocalLibraryRepository(async () => null));
    useLibraryStore.setState({
      entries: {},
      isHydrated: true,
      isLoading: false,
      error: null,
    });
    usePreferencesStore.setState({
      theme: 'dark',
      titleLanguage: 'romaji',
      hideEpisodeSpoilers: true,
      defaultLibraryView: 'grid',
      familyFriendly: false,
    });
    vi.clearAllMocks();
    getWeeklyScheduleMock.mockResolvedValue({
      items: [],
      pageInfo: { total: 0, currentPage: 1, lastPage: 1, hasNextPage: false, perPage: 50 },
    });
    fetchAiringStatusBatchMock.mockResolvedValue({});
  });

  afterEach(() => {
    resetLibraryRepository();
  });

  it('muestra la pestaña Próxima temporada, permite + Planificar con Deshacer y no duplica obras ya guardadas', async () => {
    const upcomingNew = makeUpcomingSummary({
      anilistId: 9901,
      titles: { romaji: 'Estreno Nuevo', english: null, native: null },
    });
    const upcomingExisting = makeUpcomingSummary({
      anilistId: 9902,
      titles: { romaji: 'Ya En Biblioteca', english: null, native: null },
    });

    await useLibraryStore.getState().upsertMediaEntry({
      media: upcomingExisting,
      status: 'ACTIVE',
    });

    searchMediaMock.mockResolvedValue(makePage([upcomingNew, upcomingExisting]));

    renderScheduleUpcoming('/estrenos?tab=proxima');

    await waitFor(() => {
      expect(screen.getByText('Estreno Nuevo')).toBeInTheDocument();
      expect(screen.getByText('Ya En Biblioteca')).toBeInTheDocument();
    });

    expect(searchMediaMock).toHaveBeenCalledWith(
      expect.objectContaining({
        releaseStatus: 'NOT_YET_RELEASED',
        sort: ['POPULARITY_DESC'],
      }),
      expect.anything(),
    );

    // La obra ya guardada muestra su badge de estado en lugar de otro botón + Planificar
    expect(screen.getByText('Viendo')).toBeInTheDocument();
    const planButtons = screen.getAllByRole('button', { name: /Planificar /i });
    expect(planButtons).toHaveLength(1);

    fireEvent.click(planButtons[0]!);

    await waitFor(() => {
      expect(useLibraryStore.getState().entries[upcomingNew.key]?.status).toBe('PLANNED');
    });
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('Planificado');
    });

    fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }));

    await waitFor(() => {
      expect(useLibraryStore.getState().entries[upcomingNew.key]).toBeUndefined();
    });
  });
});
