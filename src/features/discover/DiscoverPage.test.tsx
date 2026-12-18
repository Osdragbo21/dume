import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { LazyMotion, domMax } from 'framer-motion';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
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
import type { MediaSummary, PaginatedResult } from '@/types/media';
import DiscoverPage from './DiscoverPage';

vi.mock('@/services/mediaService', async (importOriginal) => {
  const actual = await importOriginal<typeof MediaServiceModule>();
  return {
    ...actual,
    getTrendingMedia: vi.fn(),
    searchMedia: vi.fn(),
    getStudioMedia: vi.fn(),
    getMediaEpisodes: vi.fn(),
    getMediaNews: vi.fn(),
  };
});

function makeSummary(overrides: Partial<MediaSummary> = {}): MediaSummary {
  const category = overrides.category ?? 'ANIME';
  const anilistId = overrides.anilistId ?? 154587;
  return {
    key: `${category}:${anilistId}`,
    anilistId,
    malId: category === 'DONGHUA' ? null : 52991,
    category,
    format: category === 'MANGA' ? 'MANGA' : 'TV',
    releaseStatus: 'RELEASING',
    titles: {
      romaji: 'Sousou no Frieren',
      english: 'Frieren: Beyond Journey’s End',
      native: '葬送のフリーレン',
    },
    coverImage: {
      large: 'https://cdn.example.com/large.jpg',
      extraLarge: 'https://cdn.example.com/xl.jpg',
      accentColor: '#38bdf8',
    },
    genres: ['Adventure', 'Fantasy'],
    averageScore: 91,
    totalEpisodes: category === 'MANGA' ? null : 28,
    totalChapters: category === 'MANGA' ? 140 : null,
    nextAiring: null,
    ...overrides,
  };
}

function makePage(
  items: MediaSummary[],
  page = 1,
  hasNextPage = false,
): PaginatedResult<MediaSummary> {
  return {
    items,
    pageInfo: {
      total: hasNextPage ? items.length + 10 : items.length,
      currentPage: page,
      lastPage: hasNextPage ? page + 1 : page,
      hasNextPage,
      perPage: 20,
    },
  };
}

function LocationSpy() {
  const location = useLocation();
  return (
    <div data-testid="location-spy">
      {location.pathname}
      {location.search}
    </div>
  );
}

function renderDiscover(initialEntry = '/descubrir') {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <LazyMotion features={domMax} strict>
        <MemoryRouter initialEntries={[initialEntry]}>
          <Routes>
            <Route
              path="/descubrir"
              element={
                <>
                  <DiscoverPage />
                  <LocationSpy />
                </>
              }
            />
            <Route path="/detalle/:category/:anilistId" element={<div>Detalle destino</div>} />
          </Routes>
        </MemoryRouter>
      </LazyMotion>
    </QueryClientProvider>,
  );
}

describe('DiscoverPage', () => {
  const getTrendingMock = vi.mocked(mediaService.getTrendingMedia);
  const searchMediaMock = vi.mocked(mediaService.searchMedia);
  const getStudioMediaMock = vi.mocked(mediaService.getStudioMedia);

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
  });

  afterEach(() => {
    resetLibraryRepository();
  });

  it('muestra skeletons al cargar, consulta tendencias ALL con AbortSignal y enlaza a /detalle', async () => {
    let resolvePending: ((value: PaginatedResult<MediaSummary>) => void) | undefined;
    getTrendingMock.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolvePending = resolve;
        }),
    );

    renderDiscover();

    expect(screen.getByLabelText('Cargando pósters')).toBeInTheDocument();

    const donghua = makeSummary({
      anilistId: 126403,
      category: 'DONGHUA',
      format: 'ONA',
      titles: { romaji: 'Shiguang Dailiren', english: 'Link Click', native: '时光代理人' },
    });

    resolvePending?.(makePage([makeSummary(), donghua]));

    await waitFor(() => {
      expect(screen.getByText('Sousou no Frieren')).toBeInTheDocument();
    });

    expect(screen.getByText('Shiguang Dailiren')).toBeInTheDocument();
    expect(getTrendingMock).toHaveBeenCalledWith(
      { category: 'ALL', page: 1, perPage: 20 },
      expect.any(AbortSignal),
    );
    expect(mediaService.getMediaEpisodes).not.toHaveBeenCalled();
    expect(mediaService.getMediaNews).not.toHaveBeenCalled();

    const detailLink = screen.getByRole('link', { name: /Shiguang Dailiren/i });
    expect(detailLink).toHaveAttribute('href', '/detalle/donghua/126403');
  });

  it('sincroniza búsqueda debounced (400 ms) y filtros con los query params de la URL', async () => {
    getTrendingMock.mockResolvedValue(makePage([makeSummary()]));
    searchMediaMock.mockResolvedValue(
      makePage([
        makeSummary({
          anilistId: 777,
          category: 'DONGHUA',
          titles: { romaji: 'Guimi Zhi Zhu', english: 'Lord of Mysteries', native: null },
        }),
      ]),
    );

    renderDiscover();

    await waitFor(() => {
      expect(screen.getByText('Sousou no Frieren')).toBeInTheDocument();
    });

    const input = screen.getByLabelText('Buscar anime, donghua o manga');
    fireEvent.change(input, { target: { value: 'Lord' } });

    expect(input).toHaveValue('Lord');
    expect(searchMediaMock).not.toHaveBeenCalled();

    await waitFor(
      () => {
        expect(searchMediaMock).toHaveBeenCalledWith(
          expect.objectContaining({
            search: 'Lord',
            category: 'ALL',
            sort: ['TRENDING_DESC'],
            page: 1,
          }),
          expect.any(AbortSignal),
        );
      },
      { timeout: 1500 },
    );

    await waitFor(() => {
      expect(screen.getByTestId('location-spy')).toHaveTextContent('/descubrir?q=Lord');
    });

    fireEvent.click(screen.getByRole('tab', { name: 'Donghua' }));
    fireEvent.change(screen.getByLabelText('Filtrar por género'), {
      target: { value: 'Mystery' },
    });

    await waitFor(() => {
      expect(searchMediaMock).toHaveBeenLastCalledWith(
        expect.objectContaining({
          search: 'Lord',
          category: 'DONGHUA',
          genre: 'Mystery',
        }),
        expect.any(AbortSignal),
      );
    });

    expect(screen.getByTestId('location-spy')).toHaveTextContent('category=DONGHUA');
    expect(screen.getByTestId('location-spy')).toHaveTextContent('genre=Mystery');
  });

  it('permite cambiar entre los 3 modos de vista (Pósters, Temporada y Ranking)', async () => {
    getTrendingMock.mockResolvedValue(makePage([makeSummary()]));

    renderDiscover();

    await waitFor(() => {
      expect(screen.getByText('Sousou no Frieren')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Temporada' }));
    expect(screen.getByTestId('location-spy')).toHaveTextContent('view=split');
    expect(screen.getByText('#1')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Ranking' }));
    expect(screen.getByTestId('location-spy')).toHaveTextContent('view=ranking');
    expect(screen.getByText('28 eps')).toBeInTheDocument();
  });

  it('añade títulos rápido a la biblioteca sin navegar, muestra Toast y permite deshacer', async () => {
    const anime = makeSummary();
    getTrendingMock.mockResolvedValue(makePage([anime]));

    renderDiscover();

    await waitFor(() => {
      expect(screen.getByText('Sousou no Frieren')).toBeInTheDocument();
    });

    const quickAddBtn = screen.getByRole('button', {
      name: 'Añadir Sousou no Frieren como Viendo',
    });
    fireEvent.click(quickAddBtn);

    await waitFor(() => {
      expect(useLibraryStore.getState().entries[anime.key]?.status).toBe('ACTIVE');
    });

    // No navegó fuera de /descubrir
    expect(screen.getByTestId('location-spy')).toHaveTextContent('/descubrir');
    expect(screen.queryByText('Detalle destino')).not.toBeInTheDocument();

    // Muestra estado actual en la tarjeta y Toast de confirmación
    expect(screen.getByText('Viendo')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('«Sousou no Frieren» añadido como Viendo');

    // Deshacer cierra el Toast de inmediato y revierte useLibraryStore
    fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }));

    await waitFor(() => {
      expect(useLibraryStore.getState().entries[anime.key]).toBeUndefined();
    });
    await waitFor(() => {
      expect(screen.queryByRole('status')).not.toBeInTheDocument();
    });
  });

  it('maneja estado vacío (Limpiar filtros), RateLimitError (Reintentar) y paginación Cargar más', async () => {
    getTrendingMock
      .mockRejectedValueOnce(new RateLimitError('ANILIST', 'Límite alcanzado', 5000))
      .mockResolvedValueOnce(makePage([makeSummary({ anilistId: 1 })], 1, true))
      .mockResolvedValueOnce(
        makePage(
          [
            makeSummary({
              anilistId: 2,
              titles: { romaji: 'Dungeon Meshi', english: null, native: null },
            }),
          ],
          2,
          false,
        ),
      );
    searchMediaMock.mockResolvedValue(makePage([]));

    renderDiscover('/descubrir?genre=Horror');

    // Estado vacío cuando la búsqueda filtrada devuelve []
    await waitFor(() => {
      expect(screen.getByText('Sin resultados para esta búsqueda')).toBeInTheDocument();
    });

    // Limpiar filtros vuelve a tendencias (que en el primer intento falla con RateLimitError)
    const clearButtons = screen.getAllByRole('button', { name: 'Limpiar filtros' });
    const emptyStateClearButton = clearButtons[clearButtons.length - 1];
    expect(emptyStateClearButton).toBeDefined();
    if (emptyStateClearButton) {
      fireEvent.click(emptyStateClearButton);
    }

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Pausa temporal por límite de AniList');
    });

    // Reintentar carga la página 1 con botón Cargar más
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

    await waitFor(() => {
      expect(screen.getByText('Sousou no Frieren')).toBeInTheDocument();
    });

    const loadMoreBtn = screen.getByRole('button', { name: 'Cargar más' });
    fireEvent.click(loadMoreBtn);

    await waitFor(() => {
      expect(screen.getByText('Dungeon Meshi')).toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: 'Cargar más' })).not.toBeInTheDocument();
  });

  it('soporta filtro por estudio en URL, chip removible y filtro Family Friendly', async () => {
    usePreferencesStore.setState({ familyFriendly: true });

    getStudioMediaMock.mockResolvedValue({
      studio: { id: 11, name: 'Madhouse' },
      items: [
        makeSummary({ anilistId: 154587, genres: ['Adventure', 'Fantasy'] }),
        makeSummary({
          anilistId: 99999,
          genres: ['Comedy', 'Ecchi'],
          titles: { romaji: 'Ecchi Filtered Title', english: null, native: null },
        }),
      ],
      pageInfo: { total: 2, currentPage: 1, lastPage: 1, hasNextPage: false, perPage: 20 },
    });
    getTrendingMock.mockResolvedValue(makePage([makeSummary({ anilistId: 500 })]));

    renderDiscover('/descubrir?studioId=11&studioName=Madhouse');

    await waitFor(() => {
      expect(getStudioMediaMock).toHaveBeenCalledWith(
        { studioId: 11, page: 1, perPage: 20 },
        expect.anything(),
      );
      expect(screen.getByText('Estudio: Madhouse')).toBeInTheDocument();
      expect(screen.getByText('Sousou no Frieren')).toBeInTheDocument();
    });

    // El filtro defensivo en cliente oculta Ecchi en resultados del estudio
    expect(screen.queryByText('Ecchi Filtered Title')).not.toBeInTheDocument();

    // Quitar el chip de estudio vuelve a tendencias con genreNotIn activo
    fireEvent.click(screen.getByRole('button', { name: 'Quitar filtro de estudio' }));

    await waitFor(() => {
      expect(getTrendingMock).toHaveBeenCalledWith(
        expect.objectContaining({
          genreNotIn: ['Hentai', 'Ecchi'],
        }),
        expect.anything(),
      );
    });
  });
});
