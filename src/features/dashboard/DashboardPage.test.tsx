import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { LazyMotion, domMax } from 'framer-motion';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LocalLibraryRepository } from '@/repositories/localLibraryRepo';
import * as mediaService from '@/services/mediaService';
import type * as MediaServiceModule from '@/services/mediaService';
import { resetExternalSourceStore, useExternalSourceStore } from '@/stores/useExternalSourceStore';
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
    searchExternalSource: vi.fn(),
    getExternalEpisodes: vi.fn(),
    getExternalEpisodeSources: vi.fn(),
    searchExternalManga: vi.fn(),
    getExternalMangaChapters: vi.fn(),
    getExternalMangaPages: vi.fn(),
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
    resetExternalSourceStore();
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
    vi.unstubAllEnvs();
    resetExternalSourceStore();
    resetLibraryRepository();
  });

  it('muestra Hero y Tendencias reales desde AniList y estado vacío en Continuar cuando la biblioteca está vacía', async () => {
    const heroMedia = makeSummary({
      anilistId: 154587,
      titles: { romaji: 'Sousou no Frieren', english: 'Frieren', native: null },
    });
    getTrendingMock.mockResolvedValue(makeTrendingPage([heroMedia]));

    renderDashboard();

    await waitFor(
      () => {
        expect(
          screen.getByRole('heading', { name: 'Sousou no Frieren', level: 1 }),
        ).toBeInTheDocument();
      },
      { timeout: 4000 },
    );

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

  it('muestra ▶ E{nextEp} solo con proveedor activo en Anime/Donghua y reproduce + marca visto sin navegar', async () => {
    getTrendingMock.mockResolvedValue(makeTrendingPage([makeSummary()]));

    const activeAnime = makeLibraryEntry(301, null, 'Frieren Dash');
    const activeManga: LibraryEntry = {
      ...makeLibraryEntry(302, null, 'Berserk Manga'),
      id: 'MANGA:302',
      category: 'MANGA',
      snapshot: makeSummary({
        anilistId: 302,
        category: 'MANGA',
        format: 'MANGA',
        titles: { romaji: 'Berserk Manga', english: null, native: null },
        totalEpisodes: null,
        totalChapters: 364,
      }),
    };

    await repo.bulkUpsert([activeAnime, activeManga]);
    useLibraryStore.setState({
      entries: {
        [activeAnime.id]: activeAnime,
        [activeManga.id]: activeManga,
      },
    });

    // Con modo 'off' no debe mostrar botón de reproducir episodio
    const { rerender } = renderDashboard();

    await waitFor(() => {
      expect(screen.getByText('Continuar viendo y leyendo')).toBeInTheDocument();
    });
    expect(
      screen.queryByRole('button', { name: 'Reproducir episodio 6 de Frieren Dash' }),
    ).not.toBeInTheDocument();

    // Activar proveedor local -> aparece ▶ E6 para Anime y NO para Manga
    vi.stubEnv('VITE_EXTERNAL_LOCAL_URL', 'http://localhost:4000');
    act(() => {
      useExternalSourceStore.getState().setMode('local');
    });
    rerender(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <LazyMotion features={domMax} strict>
          <MemoryRouter initialEntries={['/']}>
            <Routes>
              <Route path="/" element={<DashboardPage />} />
              <Route path="/detalle/:category/:anilistId" element={<div>Detalle</div>} />
            </Routes>
          </MemoryRouter>
        </LazyMotion>
      </QueryClientProvider>,
    );

    const playButton = screen.getByRole('button', {
      name: 'Reproducir episodio 6 de Frieren Dash',
    });
    expect(playButton).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Reproducir episodio .* Berserk Manga/i }),
    ).not.toBeInTheDocument();

    vi.mocked(mediaService.searchExternalSource).mockResolvedValue({
      query: 'Frieren Dash',
      provider: 'tioanime',
      results: [
        {
          slug: 'frieren-dash',
          title: 'Frieren Dash',
          type: 'TV',
          coverUrl: null,
          provider: 'tioanime',
        },
      ],
    });
    vi.mocked(mediaService.getExternalEpisodes).mockResolvedValue({
      slug: 'frieren-dash',
      provider: 'tioanime',
      episodes: [{ number: 6, url: null }],
    });
    vi.mocked(mediaService.getExternalEpisodeSources).mockResolvedValue({
      slug: 'frieren-dash',
      episode: 6,
      provider: 'tioanime',
      sources: [
        {
          server: 'DashMp4',
          kind: 'mp4',
          url: 'https://cdn.test/ep6.mp4',
          language: 'SUB',
          priority: 1,
        },
      ],
    });

    await act(async () => {
      fireEvent.click(playButton);
    });

    // Permanece en Inicio (sin navegar a Detalle) y abre EpisodePlayerModal diferido en Episodio 6
    expect(screen.queryByText('Detalle')).not.toBeInTheDocument();
    await waitFor(
      () => {
        expect(screen.getByRole('dialog')).toBeInTheDocument();
        expect(screen.getByText('Episodio 6')).toBeInTheDocument();
      },
      { timeout: 4000 },
    );

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Marcar E6 como visto' }));
    });

    await waitFor(() => {
      expect(useLibraryStore.getState().entries['ANIME:301']?.progress).toBe(6);
    });
    expect(screen.getByRole('status')).toHaveTextContent(
      '«Frieren Dash» — Episodio 6 marcado como visto',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }));
    await waitFor(() => {
      expect(useLibraryStore.getState().entries['ANIME:301']?.progress).toBe(5);
    });
  });

  it('muestra botón Cap. {nextCap} para MANGA en ContinueCard y abre MangaReaderModal diferido', async () => {
    vi.stubEnv('VITE_EXTERNAL_LOCAL_URL', 'http://localhost:4000');
    useExternalSourceStore.getState().setMode('local');
    useExternalSourceStore
      .getState()
      .setAvailableMangaProviders([
        { id: 'mangadex', name: 'MangaDex', languages: ['es-la', 'en'] },
      ]);

    const mangaEntry: LibraryEntry = {
      ...makeLibraryEntry(30011, null, 'Naruto Manga'),
      id: 'MANGA:30011',
      category: 'MANGA',
      progress: 5,
      snapshot: {
        ...makeLibraryEntry(30011, null, 'Naruto Manga').snapshot,
        key: 'MANGA:30011',
        category: 'MANGA',
        format: 'MANGA',
        totalEpisodes: null,
        totalChapters: 700,
      },
    };

    useLibraryStore.setState({ entries: { [mangaEntry.id]: mangaEntry } });
    getTrendingMock.mockResolvedValue(makeTrendingPage([]));
    vi.mocked(mediaService.searchExternalManga).mockResolvedValue({
      query: 'Naruto Manga',
      provider: 'mangadex',
      results: [
        {
          slug: 'naruto-slug',
          title: 'Naruto Manga',
          type: 'Manga',
          coverUrl: null,
          provider: 'mangadex',
        },
      ],
    });
    vi.mocked(mediaService.getExternalMangaChapters).mockResolvedValue({
      slug: 'naruto-slug',
      provider: 'mangadex',
      lang: 'es-la',
      chapters: [
        {
          id: 'ch-6',
          number: 6,
          label: '6',
          title: 'Capítulo 6',
          lang: 'es-la',
          pages: 1,
          publishedAt: null,
        },
      ],
    });
    vi.mocked(mediaService.getExternalMangaPages).mockResolvedValue({
      chapterId: 'ch-6',
      provider: 'mangadex',
      pages: [{ index: 0, url: 'https://cdn.test/naruto-6-1.jpg', requiresProxy: false }],
    });

    renderDashboard();

    const readBtn = await screen.findByRole('button', {
      name: 'Leer capítulo 6 de Naruto Manga',
    });
    fireEvent.click(readBtn);

    await waitFor(
      () => {
        expect(screen.getByRole('dialog')).toBeInTheDocument();
        expect(screen.getByAltText('Página 1 de 1')).toHaveAttribute(
          'src',
          'https://cdn.test/naruto-6-1.jpg',
        );
      },
      { timeout: 4000 },
    );

    const markReadButtons = screen.getAllByRole('button', { name: 'Marcar Cap. 6 como leído' });
    const firstMarkReadBtn = markReadButtons[0];
    if (!firstMarkReadBtn) throw new Error('Expected mark read button');
    fireEvent.click(firstMarkReadBtn);
    await waitFor(() => {
      expect(useLibraryStore.getState().entries['MANGA:30011']?.progress).toBe(6);
    });
  });
});
