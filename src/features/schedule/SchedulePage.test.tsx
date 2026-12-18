import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { LazyMotion, domMax } from 'framer-motion';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LocalLibraryRepository } from '@/repositories/localLibraryRepo';
import { RateLimitError } from '@/services/api/rateLimiter';
import * as mediaService from '@/services/mediaService';
import type * as MediaServiceModule from '@/services/mediaService';
import {
  configureLibraryRepository,
  resetLibraryRepository,
  useLibraryStore,
} from '@/stores/useLibraryStore';
import { usePreferencesStore } from '@/stores/usePreferencesStore';
import type { LibraryEntry } from '@/types/library';
import type { MediaCategory, PaginatedResult } from '@/types/media';
import type { AiringScheduleItem } from '@/types/schedule';
import SchedulePage from './SchedulePage';

vi.mock('@/services/mediaService', async (importOriginal) => {
  const actual = await importOriginal<typeof MediaServiceModule>();
  return {
    ...actual,
    getWeeklySchedule: vi.fn(),
    fetchAiringStatusBatch: vi.fn(),
  };
});

function makeItem(
  scheduleId: number,
  category: MediaCategory,
  title: string,
  airingDate: Date,
  streamingLinks: AiringScheduleItem['streamingLinks'] = [],
): AiringScheduleItem {
  const anilistId = scheduleId * 10;
  return {
    scheduleId,
    episode: 5,
    airingAt: Math.floor(airingDate.getTime() / 1000),
    streamingLinks,
    media: {
      key: `${category}:${anilistId}`,
      anilistId,
      malId: category === 'DONGHUA' ? null : anilistId,
      category,
      format: category === 'DONGHUA' ? 'ONA' : 'TV',
      releaseStatus: 'RELEASING',
      titles: { romaji: title, english: null, native: null },
      coverImage: {
        large: 'https://cdn.example.com/l.jpg',
        extraLarge: 'https://cdn.example.com/xl.jpg',
        accentColor: '#38bdf8',
      },
      genres: ['Fantasy', 'Action'],
      averageScore: 89,
      totalEpisodes: 12,
      totalChapters: null,
      nextAiring: null,
    },
  };
}

function makePage(items: AiringScheduleItem[]): PaginatedResult<AiringScheduleItem> {
  return {
    items,
    pageInfo: {
      total: items.length,
      currentPage: 1,
      lastPage: 1,
      hasNextPage: false,
      perPage: 50,
    },
  };
}

function renderSchedule() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <LazyMotion features={domMax} strict>
        <MemoryRouter initialEntries={['/estrenos']}>
          <Routes>
            <Route path="/estrenos" element={<SchedulePage />} />
            <Route path="/descubrir" element={<div>Descubrir</div>} />
            <Route path="/detalle/:category/:anilistId" element={<div>Detalle</div>} />
          </Routes>
        </MemoryRouter>
      </LazyMotion>
    </QueryClientProvider>,
  );
}

describe('SchedulePage', () => {
  const getWeeklyScheduleMock = vi.mocked(mediaService.getWeeklySchedule);
  const fetchAiringStatusBatchMock = vi.mocked(mediaService.fetchAiringStatusBatch);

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
    });
    vi.clearAllMocks();
    fetchAiringStatusBatchMock.mockResolvedValue({});
  });

  afterEach(() => {
    vi.useRealTimers();
    resetLibraryRepository();
  });

  it('muestra skeletons, maneja RateLimitError con Reintentar y selecciona Hoy por defecto', async () => {
    // Miércoles 16 dic 2026 12:00 local
    vi.setSystemTime(new Date(2026, 11, 16, 12, 0, 0));

    let rejectFirst: ((error: unknown) => void) | undefined;
    getWeeklyScheduleMock
      .mockImplementationOnce(
        () =>
          new Promise((_, reject) => {
            rejectFirst = reject;
          }),
      )
      .mockResolvedValueOnce(
        makePage([
          makeItem(1, 'ANIME', 'Estreno Miércoles', new Date(2026, 11, 16, 16, 0, 0), [
            {
              site: 'Crunchyroll',
              url: 'https://www.crunchyroll.com/watch/1',
              icon: null,
              color: null,
              isOfficial: true,
              source: 'ANILIST',
            },
          ]),
        ]),
      );

    renderSchedule();

    expect(screen.getByLabelText('Cargando calendario semanal')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Mié · Hoy/i })).toHaveAttribute(
      'aria-selected',
      'true',
    );

    rejectFirst?.(new RateLimitError('ANILIST', 'Límite', 5000));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Pausa temporal por límite de AniList');
    });

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

    await waitFor(() => {
      expect(screen.getByText('Estreno Miércoles')).toBeInTheDocument();
    });

    const platformLink = screen.getByRole('link', {
      name: 'Ver Estreno Miércoles en Crunchyroll',
    });
    expect(platformLink).toHaveAttribute('target', '_blank');
    expect(platformLink).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('filtra por Solo mi biblioteca (priorizando preferredPlatform), categoría, día, Emitido y añadir rápido', async () => {
    // Miércoles 16 dic 2026 15:00 local
    vi.setSystemTime(new Date(2026, 11, 16, 15, 0, 0));

    const airedAnime = makeItem(1, 'ANIME', 'Anime Emitido', new Date(2026, 11, 16, 10, 0, 0), [
      {
        site: 'Crunchyroll',
        url: 'https://www.crunchyroll.com/1',
        icon: null,
        color: null,
        isOfficial: true,
        source: 'ANILIST',
      },
      {
        site: 'Netflix',
        url: 'https://www.netflix.com/1',
        icon: null,
        color: null,
        isOfficial: true,
        source: 'ANILIST',
      },
    ]);
    const upcomingDonghua = makeItem(
      2,
      'DONGHUA',
      'Donghua Futuro',
      new Date(2026, 11, 16, 20, 0, 0),
    );
    const fridayAnime = makeItem(3, 'ANIME', 'Estreno Viernes', new Date(2026, 11, 18, 18, 0, 0));

    const savedEntry: LibraryEntry = {
      id: airedAnime.media.key,
      anilistId: airedAnime.media.anilistId,
      malId: airedAnime.media.malId,
      category: 'ANIME',
      status: 'ACTIVE',
      progress: 4,
      progressVolumes: null,
      watchedEpisodes: [1, 2, 3, 4],
      score: 9,
      isFavorite: false,
      preferredPlatform: 'Netflix',
      notes: '',
      startedAt: '2026-10-01T00:00:00.000Z',
      completedAt: null,
      createdAt: '2026-10-01T00:00:00.000Z',
      updatedAt: '2026-10-05T00:00:00.000Z',
      deletedAt: null,
      syncStatus: 'local',
      snapshot: airedAnime.media,
    };
    useLibraryStore.setState({ entries: { [savedEntry.id]: savedEntry } });

    getWeeklyScheduleMock.mockResolvedValue(makePage([airedAnime, upcomingDonghua, fridayAnime]));

    renderSchedule();

    await waitFor(() => {
      expect(screen.getByText('Anime Emitido')).toBeInTheDocument();
    });

    expect(screen.getByText('Donghua Futuro')).toBeInTheDocument();
    expect(screen.queryByText('Estreno Viernes')).not.toBeInTheDocument();

    // Badge Emitido + cuenta regresiva futura
    expect(screen.getAllByText('Emitido').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('En 5h 0m')).toBeInTheDocument();

    // Prioriza preferredPlatform (Netflix) en lugar de Crunchyroll
    expect(screen.getByRole('link', { name: 'Ver Anime Emitido en Netflix' })).toHaveAttribute(
      'href',
      'https://www.netflix.com/1',
    );

    // Filtro Donghua
    fireEvent.click(screen.getByRole('button', { name: 'Donghua' }));
    expect(screen.queryByText('Anime Emitido')).not.toBeInTheDocument();
    expect(screen.getByText('Donghua Futuro')).toBeInTheDocument();

    // Añadir rápido desde SchedulePage + Deshacer
    fireEvent.click(screen.getByRole('button', { name: 'Añadir Donghua Futuro como Viendo' }));
    await waitFor(() => {
      expect(useLibraryStore.getState().entries[upcomingDonghua.media.key]?.status).toBe('ACTIVE');
    });
    expect(screen.getByRole('status')).toHaveTextContent('«Donghua Futuro» añadido como Viendo');

    fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }));
    await waitFor(() => {
      expect(useLibraryStore.getState().entries[upcomingDonghua.media.key]).toBeUndefined();
    });

    // Solo mi biblioteca en Viernes (vacío contextual) -> CTA Ver todos los estrenos
    fireEvent.click(screen.getByRole('button', { name: 'Todos' }));
    fireEvent.click(screen.getByRole('button', { name: /Solo mi biblioteca/i }));
    fireEvent.click(screen.getByRole('tab', { name: /Vie 18/i }));

    expect(screen.getByText('Sin estrenos de tu biblioteca este viernes')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Ver todos los estrenos' }));
    expect(screen.getByText('Estreno Viernes')).toBeInTheDocument();
  });

  it('muestra Mi calendario con series ACTIVE/PLANNED en emisión, progreso y estado vacío contextual', async () => {
    // Miércoles 16 dic 2026 15:00 local
    vi.setSystemTime(new Date(2026, 11, 16, 15, 0, 0));
    getWeeklyScheduleMock.mockResolvedValue(makePage([]));

    const watchingAnime: LibraryEntry = {
      id: 'ANIME:501',
      anilistId: 501,
      malId: 501,
      category: 'ANIME',
      status: 'ACTIVE',
      progress: 7,
      progressVolumes: null,
      watchedEpisodes: [1, 2, 3, 4, 5, 6, 7],
      score: null,
      isFavorite: false,
      preferredPlatform: null,
      notes: '',
      startedAt: null,
      completedAt: null,
      createdAt: '2026-10-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
      deletedAt: null,
      syncStatus: 'local',
      snapshot: {
        ...makeItem(50, 'ANIME', 'Mi Serie Activa', new Date(2026, 11, 16, 17, 0, 0)).media,
        key: 'ANIME:501',
        anilistId: 501,
      },
    };
    const plannedDonghua: LibraryEntry = {
      ...watchingAnime,
      id: 'DONGHUA:502',
      anilistId: 502,
      malId: null,
      category: 'DONGHUA',
      status: 'PLANNED',
      progress: 0,
      watchedEpisodes: [],
      snapshot: {
        ...makeItem(51, 'DONGHUA', 'Donghua Planeado', new Date(2026, 11, 16, 14, 0, 0)).media,
        key: 'DONGHUA:502',
        anilistId: 502,
      },
    };

    useLibraryStore.setState({
      entries: {
        [watchingAnime.id]: watchingAnime,
        [plannedDonghua.id]: plannedDonghua,
      },
    });

    fetchAiringStatusBatchMock.mockResolvedValue({
      501: {
        anilistId: 501,
        status: 'RELEASING',
        totalEpisodes: 24,
        nextAiring: {
          episode: 8,
          airingAt: Math.floor(new Date(2026, 11, 16, 17, 30, 0).getTime() / 1000),
        },
      },
      502: {
        anilistId: 502,
        status: 'RELEASING',
        totalEpisodes: 12,
        nextAiring: {
          episode: 2,
          airingAt: Math.floor(new Date(2026, 11, 16, 14, 30, 0).getTime() / 1000),
        },
      },
    });

    renderSchedule();

    await waitFor(() => {
      expect(screen.getByRole('tab', { name: /Mi calendario/i })).toHaveTextContent('2');
    });

    fireEvent.click(screen.getByRole('tab', { name: /Mi calendario/i }));

    expect(screen.getByText('Mi Serie Activa')).toBeInTheDocument();
    expect(screen.getByText('E8')).toBeInTheDocument();
    expect(screen.getByText('Visto E7')).toBeInTheDocument();
    expect(screen.getByText('En 2h 30m')).toBeInTheDocument();

    expect(screen.getByText('Donghua Planeado')).toBeInTheDocument();
    expect(screen.getByText('E2')).toBeInTheDocument();
    expect(screen.getByText('Emitido recientemente')).toBeInTheDocument();

    // Limpiar biblioteca -> estado vacío con CTA a Todos los estrenos
    act(() => {
      useLibraryStore.setState({ entries: {} });
    });
    expect(screen.getByText('Sin próximos estrenos en tu seguimiento')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Ver todos los estrenos' }));
    expect(screen.getByRole('tab', { name: 'Todos los estrenos' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });
});
