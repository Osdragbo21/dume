import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { LazyMotion, domMax } from 'framer-motion';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LocalLibraryRepository } from '@/repositories/localLibraryRepo';
import { RateLimitError } from '@/services/api/rateLimiter';
import { clearTranslationCache } from '@/services/api/translate/cache';
import * as mediaService from '@/services/mediaService';
import type * as MediaServiceModule from '@/services/mediaService';
import { resetExternalSourceStore, useExternalSourceStore } from '@/stores/useExternalSourceStore';
import {
  configureLibraryRepository,
  resetLibraryRepository,
  useLibraryStore,
} from '@/stores/useLibraryStore';
import { usePreferencesStore } from '@/stores/usePreferencesStore';
import type { EpisodeDetail, EpisodeListResult } from '@/types/episode';
import type { MediaItem } from '@/types/media';
import MediaDetailPage from './MediaDetailPage';
import { buildEpisodePageBlocks, resolveEpisodeJumpTarget } from './detailHelpers';

vi.mock('@/services/mediaService', async (importOriginal) => {
  const actual = await importOriginal<typeof MediaServiceModule>();
  return {
    ...actual,
    getMediaDetail: vi.fn(),
    getMergedStreamingLinks: vi.fn(),
    getMediaEpisodes: vi.fn(),
    getEpisodeDetail: vi.fn(),
    getMediaNews: vi.fn(),
    getAnimeThemes: vi.fn(),
    translateTextToSpanish: vi.fn(),
  };
});

function makeAnimeItem(overrides: Partial<MediaItem> = {}): MediaItem {
  const category = overrides.category ?? 'ANIME';
  const anilistId = overrides.anilistId ?? 154587;
  return {
    key: `${category}:${anilistId}`,
    anilistId,
    malId: category === 'DONGHUA' ? null : 52991,
    category,
    countryOfOrigin: category === 'DONGHUA' ? 'CN' : 'JP',
    format: category === 'MANGA' ? 'MANGA' : 'TV',
    releaseStatus: 'RELEASING',
    titles: {
      romaji: 'Sousou no Frieren',
      english: 'Frieren: Beyond Journey’s End',
      native: '葬送のフリーレン',
    },
    synopsis: 'La historia sigue a la elfa maga Frieren tras derrotar al Rey Demonio.',
    coverImage: {
      large: 'https://cdn.example.com/large.jpg',
      extraLarge: 'https://cdn.example.com/xl.jpg',
      accentColor: '#38bdf8',
    },
    bannerImage: 'https://cdn.example.com/banner.jpg',
    genres: ['Adventure', 'Fantasy'],
    averageScore: 91,
    season: 'FALL',
    seasonYear: 2023,
    totalEpisodes: category === 'MANGA' ? null : 28,
    totalChapters: category === 'MANGA' ? 140 : null,
    totalVolumes: category === 'MANGA' ? 14 : null,
    nextAiring: null,
    streamingLinks: [
      {
        site: 'Crunchyroll',
        url: 'https://www.crunchyroll.com/series/frieren',
        icon: null,
        color: '#f47521',
        isOfficial: true,
        source: 'ANILIST',
      },
    ],
    streamingEpisodes: [],
    relations: [],
    recommendations: [],
    ...overrides,
  };
}

function makeEpisodesPage(): EpisodeListResult {
  return {
    items: [
      {
        number: 1,
        title: 'El fin de la aventura',
        airedAt: '2023-09-29T00:00:00+00:00',
        isFiller: false,
        isRecap: false,
        thumbnail: null,
        streamUrl: null,
        hasDetailedSynopsis: true,
      },
      {
        number: 2,
        title: 'No tenía que ser magia',
        airedAt: '2023-09-29T00:00:00+00:00',
        isFiller: false,
        isRecap: false,
        thumbnail: null,
        streamUrl: null,
        hasDetailedSynopsis: true,
      },
      {
        number: 3,
        title: 'Magia asesina',
        airedAt: '2023-09-29T00:00:00+00:00',
        isFiller: true,
        isRecap: false,
        thumbnail: null,
        streamUrl: null,
        hasDetailedSynopsis: true,
      },
    ],
    currentPage: 1,
    lastPage: 1,
    hasNextPage: false,
    source: 'JIKAN',
  };
}

function makeEpisodeDetail(number: number, synopsis: string): EpisodeDetail {
  return {
    number,
    title: `Episodio ${number}`,
    airedAt: '2023-09-29T00:00:00+00:00',
    isFiller: false,
    isRecap: false,
    thumbnail: null,
    streamUrl: null,
    hasDetailedSynopsis: true,
    synopsis,
    durationSeconds: 1440,
  };
}

function renderDetail(initialEntry = '/detalle/anime/154587') {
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
            <Route path="/detalle/:category/:anilistId" element={<MediaDetailPage />} />
            <Route path="/descubrir" element={<div>Catálogo Descubrir</div>} />
          </Routes>
        </MemoryRouter>
      </LazyMotion>
    </QueryClientProvider>,
  );
}

describe('MediaDetailPage', () => {
  const getDetailMock = vi.mocked(mediaService.getMediaDetail);
  const getMergedLinksMock = vi.mocked(mediaService.getMergedStreamingLinks);
  const getEpisodesMock = vi.mocked(mediaService.getMediaEpisodes);
  const getEpisodeDetailMock = vi.mocked(mediaService.getEpisodeDetail);
  const getNewsMock = vi.mocked(mediaService.getMediaNews);
  const getThemesMock = vi.mocked(mediaService.getAnimeThemes);
  const translateMock = vi.mocked(mediaService.translateTextToSpanish);

  let repo: LocalLibraryRepository;

  beforeEach(() => {
    clearTranslationCache();
    resetExternalSourceStore();
    repo = new LocalLibraryRepository(async () => null);
    configureLibraryRepository(repo);
    useLibraryStore.setState({
      entries: {},
      collections: {},
      isHydrated: true,
      isLoading: false,
      error: null,
    });
    usePreferencesStore.setState({
      theme: 'dark',
      titleLanguage: 'romaji',
      hideEpisodeSpoilers: true,
      defaultLibraryView: 'grid',
      autoTranslateSynopsis: false,
    });
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    resetExternalSourceStore();
    clearTranslationCache();
    resetLibraryRepository();
  });

  it('maneja skeleton de carga, ID inválido, 404 y RateLimitError con Reintentar', async () => {
    renderDetail('/detalle/anime/no-valido');
    expect(screen.getByText('Identificador de obra no válido')).toBeInTheDocument();
    expect(getDetailMock).not.toHaveBeenCalled();

    getDetailMock
      .mockRejectedValueOnce(new RateLimitError('ANILIST', 'Límite', 5000))
      .mockResolvedValueOnce(null);

    renderDetail('/detalle/anime/999999');

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Pausa temporal por límite de AniList');
    });

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

    await waitFor(() => {
      expect(screen.getByText('Obra no encontrada')).toBeInTheDocument();
    });
  });

  it('renderiza detalle, enlaces externos seguros e integra seguimiento con guardado en onBlur', async () => {
    const anime = makeAnimeItem();
    getDetailMock.mockResolvedValue(anime);
    getMergedLinksMock.mockResolvedValue([
      ...anime.streamingLinks,
      {
        site: 'Netflix',
        url: 'https://www.netflix.com/title/123',
        icon: null,
        color: null,
        isOfficial: true,
        source: 'JIKAN',
      },
    ]);

    renderDetail();

    expect(screen.getByLabelText('Cargando ficha de detalle')).toBeInTheDocument();

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'Sousou no Frieren', level: 1 }),
      ).toBeInTheDocument();
    });

    // Jikan episodios NO se carga en Información
    expect(getEpisodesMock).not.toHaveBeenCalled();
    expect(getEpisodeDetailMock).not.toHaveBeenCalled();

    await waitFor(() => {
      expect(screen.getByRole('link', { name: /Netflix/i })).toBeInTheDocument();
    });

    const netflixLink = screen.getByRole('link', { name: /Netflix/i });
    expect(netflixLink).toHaveAttribute('target', '_blank');
    expect(netflixLink).toHaveAttribute('rel', 'noopener noreferrer');
    // Colecciones ocultas hasta que la obra esté en biblioteca
    expect(screen.queryByLabelText('Nueva colección rápida')).not.toBeInTheDocument();

    // Añadir a biblioteca y probar +1 + plataforma + notas en onBlur + colección rápida
    fireEvent.click(screen.getByRole('button', { name: /Añadir como Viendo/i }));

    await waitFor(() => {
      expect(useLibraryStore.getState().entries[anime.key]?.status).toBe('ACTIVE');
    });

    expect(screen.getByLabelText('Nueva colección rápida')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Nueva colección rápida'), {
      target: { value: 'Favoritas' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Crear colección rápida' }));
    await waitFor(() => {
      expect(
        Object.values(useLibraryStore.getState().collections).some(
          (col) => col.name === 'Favoritas' && col.mediaKeys.includes(anime.key),
        ),
      ).toBe(true);
    });

    fireEvent.click(screen.getByRole('button', { name: 'Sumar +1 progreso' }));
    await waitFor(() => {
      expect(useLibraryStore.getState().entries[anime.key]?.progress).toBe(1);
    });

    const platformInput = screen.getByLabelText('Plataforma preferida');
    fireEvent.change(platformInput, { target: { value: 'Netflix' } });
    // Antes de onBlur no persiste todavía
    expect(useLibraryStore.getState().entries[anime.key]?.preferredPlatform).toBeNull();
    fireEvent.blur(platformInput);

    await waitFor(() => {
      expect(useLibraryStore.getState().entries[anime.key]?.preferredPlatform).toBe('Netflix');
    });

    const notesArea = screen.getByLabelText('Notas personales');
    fireEvent.change(notesArea, { target: { value: 'Gran banda sonora' } });
    expect(useLibraryStore.getState().entries[anime.key]?.notes).toBe('');
    fireEvent.blur(notesArea);

    await waitFor(() => {
      expect(useLibraryStore.getState().entries[anime.key]?.notes).toBe('Gran banda sonora');
    });
  });

  it('carga Jikan de forma perezosa por pestaña y expansión, protege spoilers y añade al marcar episodio', async () => {
    const anime = makeAnimeItem();
    getDetailMock.mockResolvedValue(anime);
    getMergedLinksMock.mockResolvedValue(anime.streamingLinks);
    getEpisodesMock.mockResolvedValue(makeEpisodesPage());
    getEpisodeDetailMock.mockImplementation(async ({ episodeNumber }) =>
      makeEpisodeDetail(episodeNumber, `Sinopsis detallada del episodio ${episodeNumber}.`),
    );

    renderDetail();

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'Sousou no Frieren', level: 1 }),
      ).toBeInTheDocument();
    });

    expect(getEpisodesMock).not.toHaveBeenCalled();

    // Abrir pestaña Episodios dispara getMediaEpisodes (sin llamar aún getEpisodeDetail)
    fireEvent.click(screen.getByRole('tab', { name: 'Episodios' }));

    await waitFor(() => {
      expect(screen.getByText(/E3 — Magia asesina/)).toBeInTheDocument();
    });
    expect(getEpisodesMock).toHaveBeenCalledTimes(1);
    expect(getEpisodeDetailMock).not.toHaveBeenCalled();

    // Marcar E2 sin estar en biblioteca -> añade automáticamente con progress = 2 y permite Deshacer
    fireEvent.click(screen.getByRole('button', { name: 'Marcar E2' }));

    await waitFor(() => {
      expect(useLibraryStore.getState().entries[anime.key]?.progress).toBe(2);
    });
    expect(useLibraryStore.getState().entries[anime.key]?.status).toBe('ACTIVE');
    expect(screen.getByRole('status')).toHaveTextContent('añadido en Ep. 2');

    // Expandir E2 (visto, <= progress) muestra sinopsis sin bloqueo anti-spoilers
    const expandButtons = screen.getAllByRole('button', { name: 'Ver sinopsis' });
    expect(expandButtons).toHaveLength(3);
    fireEvent.click(expandButtons[1]!);

    await waitFor(() => {
      expect(screen.getByText('Sinopsis detallada del episodio 2.')).toBeInTheDocument();
    });
    expect(getEpisodeDetailMock).toHaveBeenCalledTimes(1);
    expect(getEpisodeDetailMock).toHaveBeenCalledWith(
      expect.objectContaining({ malId: 52991, episodeNumber: 2 }),
      expect.any(AbortSignal),
    );

    // Expandir E3 (> progress=2 con hideEpisodeSpoilers=true) muestra escudo anti-spoilers
    fireEvent.click(screen.getAllByRole('button', { name: 'Ver sinopsis' })[1]!);

    await waitFor(() => {
      expect(screen.getByText('Resumen oculto (anti-spoilers)')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Revelar sinopsis' }));
    expect(screen.getByText('Sinopsis detallada del episodio 3.')).toBeInTheDocument();
  });

  it('degrada limpiamente en Donghua con malId: null sin consultar detalle de episodio en Jikan', async () => {
    const donghua = makeAnimeItem({
      key: 'DONGHUA:126403',
      anilistId: 126403,
      malId: null,
      category: 'DONGHUA',
      countryOfOrigin: 'CN',
      format: 'ONA',
      totalEpisodes: 2,
      titles: { romaji: 'Shiguang Dailiren', english: 'Link Click', native: '时光代理人' },
    });

    getDetailMock.mockResolvedValue(donghua);

    renderDetail('/detalle/donghua/126403');

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'Shiguang Dailiren', level: 1 }),
      ).toBeInTheDocument();
    });

    expect(getMergedLinksMock).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('tab', { name: 'Episodios' }));

    await waitFor(() => {
      expect(screen.getByRole('note')).toHaveTextContent(
        /no cuenta con ficha enlazada en MyAnimeList/i,
      );
    });
    expect(getEpisodesMock).not.toHaveBeenCalled();

    fireEvent.click(screen.getAllByRole('button', { name: 'Ver sinopsis' })[0]!);
    expect(
      screen.getByText('Sinopsis detallada no disponible para este episodio.'),
    ).toBeInTheDocument();
    expect(getEpisodeDetailMock).not.toHaveBeenCalled();
  });

  it('muestra películas al instante con duración/fecha parcial de AniList sin consultar /episodes en Jikan', async () => {
    const movie = makeAnimeItem({
      key: 'ANIME:130001',
      anilistId: 130001,
      malId: 48895,
      format: 'MOVIE',
      totalEpisodes: 1,
      durationMinutes: 120,
      startDate: '2024-03',
      titles: { romaji: 'Look Back', english: 'Look Back', native: null },
    });
    getDetailMock.mockResolvedValue(movie);
    getMergedLinksMock.mockResolvedValue(movie.streamingLinks);

    renderDetail('/detalle/anime/130001');

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Look Back', level: 1 })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('tab', { name: 'Episodios' }));

    expect(screen.getByText('E1 — Look Back')).toBeInTheDocument();
    expect(screen.getByText('120 min')).toBeInTheDocument();
    expect(screen.getByText(/mar.*2024/i)).toBeInTheDocument();
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
    expect(getEpisodesMock).not.toHaveBeenCalled();
  });

  it('omite Duración N/D y Fecha por confirmar en series FINISHED, usa banner de respaldo y abre reproductor desde el Play de miniatura', async () => {
    vi.stubEnv('VITE_EXTERNAL_LOCAL_URL', 'http://localhost:4000');
    useExternalSourceStore.getState().setMode('local');

    const finishedAnime = makeAnimeItem({
      key: 'ANIME:140002',
      anilistId: 140002,
      malId: 40002,
      releaseStatus: 'FINISHED',
      totalEpisodes: 2,
      durationMinutes: null,
      startDate: null,
      bannerImage: 'https://cdn.example.com/series-banner.jpg',
      titles: { romaji: 'Bocchi the Rock!', english: 'Bocchi the Rock!', native: null },
    });
    getDetailMock.mockResolvedValue(finishedAnime);
    getMergedLinksMock.mockResolvedValue(finishedAnime.streamingLinks);
    getEpisodesMock.mockResolvedValue({
      items: [
        {
          number: 1,
          title: 'Lonely Rolling Bocchi',
          airedAt: null,
          isFiller: false,
          isRecap: false,
          thumbnail: null,
          streamUrl: null,
          hasDetailedSynopsis: false,
        },
      ],
      currentPage: 1,
      lastPage: 1,
      hasNextPage: false,
      source: 'JIKAN',
    });

    renderDetail('/detalle/anime/140002');

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'Bocchi the Rock!', level: 1 }),
      ).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('tab', { name: 'Episodios' }));

    await waitFor(() => {
      expect(screen.getByText('E1 — Lonely Rolling Bocchi')).toBeInTheDocument();
    });

    expect(screen.queryByText('Duración N/D')).not.toBeInTheDocument();
    expect(screen.queryByText('Fecha por confirmar')).not.toBeInTheDocument();

    const thumbImg = screen.getByAltText('E1 — Lonely Rolling Bocchi');
    expect(thumbImg).toHaveAttribute('src', 'https://cdn.example.com/series-banner.jpg');

    fireEvent.click(screen.getByRole('button', { name: 'Reproducir episodio 1' }));
    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeInTheDocument();
    });
  });

  it('adapta la ficha para MANGA sin pestaña Episodios, con volúmenes y Dónde leer', async () => {
    const manga = makeAnimeItem({
      key: 'MANGA:105398',
      anilistId: 105398,
      category: 'MANGA',
      countryOfOrigin: 'KR',
      format: 'MANGA',
      titles: { romaji: 'Na Honjaman Level Up', english: 'Solo Leveling', native: null },
      streamingLinks: [
        {
          site: 'MANGA Plus',
          url: 'https://mangaplus.shueisha.co.jp/',
          icon: null,
          color: null,
          isOfficial: true,
          source: 'ANILIST',
        },
      ],
    });

    getDetailMock.mockResolvedValue(manga);

    renderDetail('/detalle/manga/105398');

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'Na Honjaman Level Up', level: 1 }),
      ).toBeInTheDocument();
    });

    expect(screen.queryByRole('tab', { name: 'Episodios' })).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Relaciones y recs/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Noticias' })).toBeInTheDocument();
    expect(screen.getByText('Dónde leer')).toBeInTheDocument();
    expect(screen.getAllByText('140 caps').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('14 vols')).toBeInTheDocument();
    expect(screen.getByText('Corea del Sur (Manhwa)')).toBeInTheDocument();
    expect(getEpisodesMock).not.toHaveBeenCalled();
    expect(getMergedLinksMock).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Añadir como Leyendo/i }));

    await waitFor(() => {
      expect(useLibraryStore.getState().entries[manga.key]?.status).toBe('ACTIVE');
    });

    const volumesInput = screen.getByLabelText('Volúmenes leídos');
    fireEvent.change(volumesInput, { target: { value: '6' } });
    fireEvent.blur(volumesInput);

    await waitFor(() => {
      expect(useLibraryStore.getState().entries[manga.key]?.progressVolumes).toBe(6);
    });
  });

  it('muestra Relaciones y recs sin peticiones extra, permite añadir rápido y reinicia tab + scroll al navegar', async () => {
    const scrollSpy = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);

    const sequelSummary = {
      key: 'ANIME:182255',
      anilistId: 182255,
      malId: 59978,
      category: 'ANIME' as const,
      format: 'TV' as const,
      releaseStatus: 'NOT_YET_RELEASED' as const,
      titles: {
        romaji: 'Sousou no Frieren 2nd Season',
        english: 'Frieren Season 2',
        native: null,
      },
      coverImage: {
        large: 'https://cdn.example.com/s2.jpg',
        extraLarge: 'https://cdn.example.com/s2-xl.jpg',
        accentColor: null,
      },
      genres: ['Adventure', 'Fantasy'],
      averageScore: null,
      totalEpisodes: 12,
      totalChapters: null,
      nextAiring: null,
    };

    const recSummary = {
      key: 'ANIME:101348',
      anilistId: 101348,
      malId: 37521,
      category: 'ANIME' as const,
      format: 'TV' as const,
      releaseStatus: 'FINISHED' as const,
      titles: { romaji: 'Vinland Saga', english: 'Vinland Saga', native: null },
      coverImage: {
        large: 'https://cdn.example.com/vinland.jpg',
        extraLarge: 'https://cdn.example.com/vinland-xl.jpg',
        accentColor: null,
      },
      genres: ['Action', 'Drama'],
      averageScore: 88,
      totalEpisodes: 24,
      totalChapters: null,
      nextAiring: null,
    };

    const anime = makeAnimeItem({
      relations: [{ relationType: 'SEQUEL', media: sequelSummary }],
      recommendations: [recSummary, recSummary],
    });
    const sequelDetail = makeAnimeItem({
      key: 'ANIME:182255',
      anilistId: 182255,
      malId: 59978,
      titles: sequelSummary.titles,
      relations: [],
      recommendations: [],
    });

    getDetailMock.mockImplementation(async (id) => {
      if (id === 182255) return sequelDetail;
      return anime;
    });
    getMergedLinksMock.mockResolvedValue(anime.streamingLinks);

    renderDetail();

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'Sousou no Frieren', level: 1 }),
      ).toBeInTheDocument();
    });

    const initialDetailCalls = getDetailMock.mock.calls.length;

    fireEvent.click(screen.getByRole('tab', { name: /Relaciones y recs/i }));

    expect(screen.getByText('Obras relacionadas')).toBeInTheDocument();
    expect(screen.getByText('Secuela')).toBeInTheDocument();
    expect(screen.getByText('Recomendaciones similares')).toBeInTheDocument();
    expect(screen.getAllByText('Vinland Saga')).toHaveLength(1);
    expect(getDetailMock).toHaveBeenCalledTimes(initialDetailCalls);
    expect(getNewsMock).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Añadir Vinland Saga como Viendo' }));

    await waitFor(() => {
      expect(useLibraryStore.getState().entries['ANIME:101348']?.status).toBe('ACTIVE');
    });
    expect(screen.getByRole('status')).toHaveTextContent('Vinland Saga');

    scrollSpy.mockClear();
    const sequelLink = screen.getByRole('link', { name: /Sousou no Frieren 2nd Season/i });
    fireEvent.click(sequelLink);

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'Sousou no Frieren 2nd Season', level: 1 }),
      ).toBeInTheDocument();
    });

    expect(screen.getByRole('tab', { name: 'Información' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(scrollSpy).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });
    scrollSpy.mockRestore();
  });

  it('carga Noticias bajo demanda en Jikan y degrada en Donghua con malId: null', async () => {
    const anime = makeAnimeItem();
    getDetailMock.mockResolvedValue(anime);
    getMergedLinksMock.mockResolvedValue(anime.streamingLinks);
    getNewsMock.mockResolvedValue([
      {
        id: 'news-1',
        title: 'Nuevo tráiler de la segunda temporada',
        url: 'https://myanimelist.net/news/1',
        date: '2026-03-10T12:00:00+00:00',
        author: 'Redacción MAL',
        excerpt: 'Se confirma el equipo de producción para el nuevo arco.',
        imageUrl: null,
        relatedMediaKey: anime.key,
        relatedMediaTitle: 'Sousou no Frieren',
      },
    ]);

    renderDetail();

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'Sousou no Frieren', level: 1 }),
      ).toBeInTheDocument();
    });

    expect(getNewsMock).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('tab', { name: 'Noticias' }));

    await waitFor(() => {
      expect(screen.getByText('Nuevo tráiler de la segunda temporada')).toBeInTheDocument();
    });
    expect(getNewsMock).toHaveBeenCalledTimes(1);

    const headlineLink = screen.getByRole('link', {
      name: 'Nuevo tráiler de la segunda temporada',
    });
    expect(headlineLink).toHaveAttribute('target', '_blank');
    expect(headlineLink).toHaveAttribute('rel', 'noopener noreferrer');

    const donghua = makeAnimeItem({
      key: 'DONGHUA:126403',
      anilistId: 126403,
      malId: null,
      category: 'DONGHUA',
      countryOfOrigin: 'CN',
      titles: { romaji: 'Shiguang Dailiren', english: 'Link Click', native: null },
    });
    getDetailMock.mockResolvedValue(donghua);
    getNewsMock.mockClear();

    renderDetail('/detalle/donghua/126403');

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'Shiguang Dailiren', level: 1 }),
      ).toBeInTheDocument();
    });

    fireEvent.click(screen.getAllByRole('tab', { name: 'Noticias' })[1]!);

    expect(screen.getByText('Noticias no disponibles para este título')).toBeInTheDocument();
    expect(getNewsMock).not.toHaveBeenCalled();
  });

  it('traduce géneros y sinopsis bajo demanda, protege anti-spoilers, distingue JIKAN_UNAVAILABLE y sugiere Buscar en español', async () => {
    const anime = makeAnimeItem({
      synopsis: 'An elf mage travels north.',
      streamingLinks: [
        {
          site: 'HIDIVE',
          url: 'https://www.hidive.com/tv/frieren',
          icon: null,
          color: null,
          isOfficial: true,
          source: 'ANILIST',
        },
      ],
    });
    getDetailMock.mockResolvedValue(anime);
    getMergedLinksMock.mockResolvedValue(anime.streamingLinks);
    translateMock.mockImplementation(async (text) => `[ES] ${text}`);
    getEpisodesMock
      .mockResolvedValueOnce({
        items: [
          {
            number: 1,
            title: 'Inicio',
            airedAt: null,
            isFiller: false,
            isRecap: false,
            thumbnail: null,
            streamUrl: null,
            hasDetailedSynopsis: false,
          },
        ],
        currentPage: 1,
        lastPage: 1,
        hasNextPage: false,
        source: 'ANILIST_FALLBACK',
        fallbackReason: 'JIKAN_UNAVAILABLE',
      })
      .mockResolvedValueOnce(makeEpisodesPage());
    getEpisodeDetailMock.mockResolvedValue(makeEpisodeDetail(3, 'Spoiler detail for episode 3.'));

    renderDetail();

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'Sousou no Frieren', level: 1 }),
      ).toBeInTheDocument();
    });

    // Géneros traducidos al español
    expect(screen.getByText('Aventura')).toBeInTheDocument();
    expect(screen.getByText('Fantasía')).toBeInTheDocument();

    // Bloque Buscar en español cuando no hay enlace oficial ES/LATAM
    expect(screen.getByText('Global / EN')).toBeInTheDocument();
    expect(screen.getByText('Buscar en español')).toBeInTheDocument();
    const crSearch = screen.getByRole('link', { name: 'Crunchyroll ES' });
    expect(crSearch).toHaveAttribute('target', '_blank');
    expect(crSearch).toHaveAttribute('rel', 'noopener noreferrer');

    // Traducción de sinopsis bajo demanda + Ver original
    fireEvent.click(screen.getByRole('button', { name: 'Traducir al español' }));
    await waitFor(() => {
      expect(screen.getByText('[ES] An elf mage travels north.')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Ver original' }));
    expect(screen.getByText('An elf mage travels north.')).toBeInTheDocument();

    // Activar traducción automática y validar JIKAN_UNAVAILABLE + Reintentar + anti-spoilers
    usePreferencesStore.setState({ autoTranslateSynopsis: true });
    fireEvent.click(screen.getByRole('tab', { name: 'Episodios' }));

    await waitFor(() => {
      expect(screen.getByText(/MyAnimeList\/Jikan no respondió a tiempo/i)).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

    await waitFor(() => {
      expect(screen.getByText(/E3 — Magia asesina/)).toBeInTheDocument();
    });

    translateMock.mockClear();
    fireEvent.click(screen.getAllByRole('button', { name: 'Ver sinopsis' })[2]!);

    await waitFor(() => {
      expect(screen.getByText('Resumen oculto (anti-spoilers)')).toBeInTheDocument();
    });
    // No traduce automáticamente mientras está oculto por anti-spoilers
    expect(translateMock).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Revelar sinopsis' }));
    await waitFor(() => {
      expect(screen.getByText('[ES] Spoiler detail for episode 3.')).toBeInTheDocument();
    });
  });

  it('navega por bloques y salta con "Ir al ep. #" resaltando la tarjeta y limpiando el highlight tras 2.5s', async () => {
    const anime = makeAnimeItem({ totalEpisodes: 6 });
    getDetailMock.mockResolvedValue(anime);
    getMergedLinksMock.mockResolvedValue(anime.streamingLinks);

    const page1: EpisodeListResult = {
      items: [1, 2, 3].map((num) => ({
        number: num,
        title: `Episodio ${num}`,
        airedAt: null,
        isFiller: false,
        isRecap: false,
        thumbnail: null,
        streamUrl: null,
        hasDetailedSynopsis: false,
      })),
      currentPage: 1,
      lastPage: 2,
      hasNextPage: true,
      source: 'JIKAN',
    };

    const page2: EpisodeListResult = {
      items: [4, 5, 6].map((num) => ({
        number: num,
        title: `Episodio ${num}`,
        airedAt: null,
        isFiller: false,
        isRecap: false,
        thumbnail: null,
        streamUrl: null,
        hasDetailedSynopsis: false,
      })),
      currentPage: 2,
      lastPage: 2,
      hasNextPage: false,
      source: 'JIKAN',
    };

    getEpisodesMock.mockImplementation(async ({ page = 1 }) => (page === 2 ? page2 : page1));

    renderDetail();

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'Sousou no Frieren', level: 1 }),
      ).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('tab', { name: 'Episodios' }));

    const blockSelect = await screen.findByLabelText('Bloque de episodios');
    expect(blockSelect).toBeInTheDocument();

    const jumpInput = screen.getByLabelText('Ir al ep. #');
    fireEvent.change(jumpInput, { target: { value: '5' } });
    fireEvent.submit(jumpInput.closest('form')!);

    await waitFor(() => {
      expect(screen.getByText('E5 — Episodio 5')).toBeInTheDocument();
    });

    const targetCard = document.getElementById('episode-card-5');
    expect(targetCard).not.toBeNull();
    expect(targetCard).toHaveAttribute('data-highlighted', 'true');

    await waitFor(
      () => {
        expect(targetCard).not.toHaveAttribute('data-highlighted');
      },
      { timeout: 3500 },
    );

    // Tolerancia a episodio 0 y numeración no contigua en helpers puros
    const nonContiguousPage1 = [0, 1, 5].map((number) => ({
      number,
      title: `Ep ${number}`,
      airedAt: null,
      isFiller: false,
      isRecap: false,
      thumbnail: null,
      streamUrl: null,
      hasDetailedSynopsis: false,
    }));
    const nonContiguousPage2 = [8, 12, 15].map((number) => ({
      number,
      title: `Ep ${number}`,
      airedAt: null,
      isFiller: false,
      isRecap: false,
      thumbnail: null,
      streamUrl: null,
      hasDetailedSynopsis: false,
    }));
    const knownPages = new Map([
      [1, nonContiguousPage1],
      [2, nonContiguousPage2],
    ]);

    expect(
      resolveEpisodeJumpTarget({
        targetEpisode: 0,
        currentPage: 2,
        lastPage: 2,
        pageSize: 3,
        currentItems: nonContiguousPage2,
        knownPages,
      }),
    ).toEqual({ page: 1, exact: true });

    expect(
      resolveEpisodeJumpTarget({
        targetEpisode: 12,
        currentPage: 1,
        lastPage: 2,
        pageSize: 3,
        currentItems: nonContiguousPage1,
        knownPages,
      }),
    ).toEqual({ page: 2, exact: true });

    expect(buildEpisodePageBlocks(2, 3, 0, 6, knownPages).map((b) => b.label)).toEqual([
      '0–5',
      '8–15',
    ]);
  });

  it('renderiza estudios clicables, fachada de tráiler, personajes/seiyuu y carga temas musicales bajo demanda', async () => {
    const enrichedAnime = makeAnimeItem({
      trailer: {
        id: 'ZEfA_g8_f1M',
        site: 'youtube',
        thumbnail: 'https://i.ytimg.com/vi/ZEfA_g8_f1M/hqdefault.jpg',
      },
      studios: [{ id: 11, name: 'Madhouse', isMain: true, isAnimationStudio: true }],
      characters: [
        {
          id: 501,
          name: 'Frieren',
          image: 'https://cdn.example.com/frieren.jpg',
          role: 'MAIN',
          voiceActor: {
            id: 2,
            name: 'Atsumi Tanezaki',
            image: 'https://cdn.example.com/jp.jpg',
            language: 'Japanese',
          },
        },
      ],
    });

    getDetailMock.mockResolvedValue(enrichedAnime);
    getMergedLinksMock.mockResolvedValue(enrichedAnime.streamingLinks);
    getThemesMock.mockResolvedValue({
      openings: ['1: "Yuusha" by YOASOBI'],
      endings: ['1: "Anytime Anywhere" by milet'],
    });

    renderDetail('/detalle/anime/154587');

    await waitFor(() => {
      expect(screen.getByText('Madhouse')).toBeInTheDocument();
    });

    // Estudio clicable enlazando a /descubrir?studioId=11
    const studioLink = screen.getByRole('link', { name: /Madhouse/i });
    expect(studioLink).toHaveAttribute('href', '/descubrir?studioId=11&studioName=Madhouse');

    // Personaje + seiyuu
    expect(screen.getByText('Frieren')).toBeInTheDocument();
    expect(screen.getByText('Atsumi Tanezaki')).toBeInTheDocument();

    // Fachada de tráiler: sin iframe antes del clic, con iframe youtube-nocookie después del clic
    expect(document.querySelector('iframe')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Ver tráiler de/i }));
    const iframe = document.querySelector('iframe');
    expect(iframe).not.toBeNull();
    expect(iframe).toHaveAttribute(
      'src',
      'https://www.youtube-nocookie.com/embed/ZEfA_g8_f1M?autoplay=1',
    );
    expect(iframe).toHaveAttribute('referrerPolicy', 'strict-origin-when-cross-origin');

    // Temas musicales NO se consultan hasta abrir el acordeón
    expect(getThemesMock).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /Temas musicales/i }));

    await waitFor(() => {
      expect(getThemesMock).toHaveBeenCalledWith(52991, expect.anything());
      expect(screen.getByText('1: "Yuusha" by YOASOBI')).toBeInTheDocument();
      expect(screen.getByText('1: "Anytime Anywhere" by milet')).toBeInTheDocument();
    });
  });
});
