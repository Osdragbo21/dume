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
import type { LibraryEntry } from '@/types/library';
import type { MediaSummary, PaginatedResult } from '@/types/media';
import DashboardPage from './DashboardPage';

vi.mock('@/services/mediaService', async (importOriginal) => {
  const actual = await importOriginal<typeof MediaServiceModule>();
  return {
    ...actual,
    getTrendingMedia: vi.fn(),
  };
});

function makeSummary(overrides: Partial<MediaSummary> = {}): MediaSummary {
  const category = overrides.category ?? 'ANIME';
  const anilistId = overrides.anilistId ?? 101;
  return {
    key: `${category}:${anilistId}`,
    anilistId,
    malId: category === 'DONGHUA' ? null : 500,
    category,
    format: 'TV',
    releaseStatus: 'RELEASING',
    titles: {
      romaji: `Tendencia ${anilistId}`,
      english: null,
      native: null,
    },
    coverImage: {
      large: 'https://cdn.example.com/large.jpg',
      extraLarge: 'https://cdn.example.com/xl.jpg',
      accentColor: '#38bdf8',
    },
    genres: ['Action', 'Adventure'],
    averageScore: 88,
    totalEpisodes: 12,
    totalChapters: null,
    nextAiring: null,
    ...overrides,
  };
}

function makeTrendingPage(items: MediaSummary[]): PaginatedResult<MediaSummary> {
  return {
    items,
    pageInfo: {
      total: items.length,
      currentPage: 1,
      lastPage: 1,
      hasNextPage: false,
      perPage: 16,
    },
  };
}

function makeLibraryEntry(
  anilistId: number,
  nextAiringSeconds: number | null,
  title: string,
): LibraryEntry {
  const key = `ANIME:${anilistId}`;
  return {
    id: key,
    anilistId,
    malId: anilistId,
    category: 'ANIME',
    status: 'ACTIVE',
    progress: 5,
    progressVolumes: null,
    watchedEpisodes: [1, 2, 3, 4, 5],
    score: null,
    isFavorite: false,
    preferredPlatform: null,
    notes: '',
    startedAt: '2026-10-01T00:00:00.000Z',
    completedAt: null,
    createdAt: '2026-10-01T00:00:00.000Z',
    updatedAt: '2026-10-05T00:00:00.000Z',
    deletedAt: null,
    syncStatus: 'local',
    snapshot: makeSummary({
      anilistId,
      titles: { romaji: title, english: null, native: null },
      nextAiring: nextAiringSeconds !== null ? { episode: 6, airingAt: nextAiringSeconds } : null,
    }),
  };
}

function renderDashboard() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <LazyMotion features={domMax} strict>
        <MemoryRouter initialEntries={['/']}>
          <Routes>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/descubrir" element={<div>Descubrir</div>} />
            <Route path="/biblioteca" element={<div>Biblioteca</div>} />
            <Route path="/estrenos" element={<div>Estrenos</div>} />
            <Route path="/detalle/:category/:anilistId" element={<div>Detalle</div>} />
          </Routes>
        </MemoryRouter>
      </LazyMotion>
    </QueryClientProvider>,
  );
}

describe('DashboardPage', () => {
  const getTrendingMock = vi.mocked(mediaService.getTrendingMedia);
  let repo: LocalLibraryRepository;

  beforeEach(() => {
    repo = new LocalLibraryRepository(async () => null);
    configureLibraryRepository(repo);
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
  });

  afterEach(() => {
    resetLibraryRepository();
  });

  it('muestra Hero y Tendencias reales desde AniList y estado vacío en Continuar cuando la biblioteca está vacía', async () => {
    const heroMedia = makeSummary({
      anilistId: 154587,
      titles: { romaji: 'Sousou no Frieren', english: 'Frieren', native: null },
    });
    getTrendingMock.mockResolvedValue(makeTrendingPage([heroMedia]));

    renderDashboard();

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'Sousou no Frieren', level: 1 }),
      ).toBeInTheDocument();
    });

    expect(screen.getByText('Géneros: Acción · Aventura.')).toBeInTheDocument();
    expect(screen.getByText('Aún no tienes series activas')).toBeInTheDocument();
    expect(
      screen.getByText('Sin estrenos programados para hoy en tu biblioteca'),
    ).toBeInTheDocument();
    expect(screen.getByText('Tendencias esta temporada')).toBeInTheDocument();

    // Añadir directo desde el Hero
    fireEvent.click(
      screen.getByRole('button', { name: 'Añadir Sousou no Frieren a mi biblioteca' }),
    );

    await waitFor(() => {
      expect(useLibraryStore.getState().entries['ANIME:154587']?.status).toBe('ACTIVE');
    });
    expect(screen.getByRole('status')).toHaveTextContent('«Sousou no Frieren» añadido como Viendo');
  });

  it('muestra Continuar viendo (+1 + deshacer) y filtra Estrenos de hoy en hora local', async () => {
    getTrendingMock.mockResolvedValue(makeTrendingPage([makeSummary()]));

    const now = new Date();
    const todayNoon = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0);
    const todaySeconds = Math.floor(todayNoon.getTime() / 1000);
    const twoDaysLaterSeconds = todaySeconds + 60 * 60 * 48;

    const airingToday = makeLibraryEntry(201, todaySeconds, 'Estreno de Hoy');
    const airingLater = makeLibraryEntry(202, twoDaysLaterSeconds, 'Estreno Futuro');

    await repo.bulkUpsert([airingToday, airingLater]);
    useLibraryStore.setState({
      entries: {
        [airingToday.id]: airingToday,
        [airingLater.id]: airingLater,
      },
    });

    renderDashboard();

    await waitFor(() => {
      expect(screen.getByText('Continuar viendo y leyendo')).toBeInTheDocument();
    });

    // Ambos títulos aparecen en Continuar, pero solo el de hoy aparece en Estrenos de hoy
    expect(screen.getAllByText('Estreno de Hoy').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('Estreno Futuro')).toHaveLength(1);

    // +1 inmediato en ContinueCard
    fireEvent.click(screen.getByRole('button', { name: 'Sumar +1 progreso a Estreno de Hoy' }));

    await waitFor(() => {
      expect(useLibraryStore.getState().entries['ANIME:201']?.progress).toBe(6);
    });
    expect(screen.getByRole('status')).toHaveTextContent('«Estreno de Hoy» actualizado a Ep. 6');

    fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }));

    await waitFor(() => {
      expect(useLibraryStore.getState().entries['ANIME:201']?.progress).toBe(5);
    });
  });
});
