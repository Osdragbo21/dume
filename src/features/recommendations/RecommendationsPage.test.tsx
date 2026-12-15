import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { LazyMotion, domAnimation } from 'framer-motion';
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
import type { MediaItem, MediaSummary } from '@/types/media';
import RecommendationsPage from './RecommendationsPage';
import {
  aggregatePersonalizedRecommendations,
  selectRecommendationSeeds,
} from './recommendationsEngine';

vi.mock('@/services/mediaService', async (importOriginal) => {
  const actual = await importOriginal<typeof MediaServiceModule>();
  return {
    ...actual,
    getMediaDetail: vi.fn(),
  };
});

function makeSummary(
  anilistId: number,
  category: MediaSummary['category'],
  romaji: string,
  averageScore = 84,
): MediaSummary {
  return {
    key: `${category}:${anilistId}`,
    anilistId,
    malId: anilistId + 1000,
    category,
    format: category === 'MANGA' ? 'MANGA' : 'TV',
    releaseStatus: 'FINISHED',
    titles: { romaji, english: null, native: null },
    coverImage: {
      large: `https://cdn.example.com/${anilistId}.jpg`,
      extraLarge: `https://cdn.example.com/${anilistId}-xl.jpg`,
      accentColor: null,
    },
    genres: ['Action', 'Fantasy'],
    averageScore,
    totalEpisodes: category === 'MANGA' ? null : 24,
    totalChapters: category === 'MANGA' ? 120 : null,
    nextAiring: null,
  };
}

function makeLibraryEntry(
  summary: MediaSummary,
  overrides: Partial<LibraryEntry> = {},
): LibraryEntry {
  const now = '2026-04-01T12:00:00.000Z';
  return {
    id: summary.key,
    anilistId: summary.anilistId,
    malId: summary.malId,
    category: summary.category,
    status: 'COMPLETED',
    progress: 12,
    progressVolumes: null,
    watchedEpisodes: [],
    score: 8,
    isFavorite: false,
    preferredPlatform: null,
    notes: '',
    startedAt: now,
    completedAt: now,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    syncStatus: 'local',
    snapshot: summary,
    ...overrides,
  };
}

function makeDetailFromSummary(summary: MediaSummary, recommendations: MediaSummary[]): MediaItem {
  return {
    ...summary,
    countryOfOrigin: summary.category === 'DONGHUA' ? 'CN' : 'JP',
    synopsis: 'Sinopsis de prueba.',
    bannerImage: null,
    season: 'SPRING',
    seasonYear: 2024,
    totalVolumes: null,
    streamingLinks: [],
    streamingEpisodes: [],
    relations: [],
    recommendations,
  };
}

function renderRecommendationsPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <LazyMotion features={domAnimation}>
        <MemoryRouter initialEntries={['/para-ti']}>
          <Routes>
            <Route path="/para-ti" element={<RecommendationsPage />} />
            <Route path="/descubrir" element={<div>Explorar Catálogo</div>} />
          </Routes>
        </MemoryRouter>
      </LazyMotion>
    </QueryClientProvider>,
  );
}

describe('recommendationsEngine', () => {
  it('prioriza favoritos y mejor puntuación excluyendo DROPPED y aplicando tope de semillas', () => {
    const dropped = makeLibraryEntry(makeSummary(1, 'ANIME', 'Dropped'), {
      status: 'DROPPED',
      isFavorite: true,
      score: 10,
    });
    const planned = makeLibraryEntry(makeSummary(2, 'ANIME', 'Planned'), {
      status: 'PLANNED',
      score: null,
    });
    const activeHigh = makeLibraryEntry(makeSummary(3, 'ANIME', 'Active High'), {
      status: 'ACTIVE',
      score: 9,
    });
    const favoriteLow = makeLibraryEntry(makeSummary(4, 'MANGA', 'Fav Low'), {
      status: 'ACTIVE',
      isFavorite: true,
      score: 6,
    });
    const completedTop = makeLibraryEntry(makeSummary(5, 'DONGHUA', 'Completed Top'), {
      status: 'COMPLETED',
      score: 10,
    });
    const completedMid = makeLibraryEntry(makeSummary(6, 'ANIME', 'Completed Mid'), {
      status: 'COMPLETED',
      score: 8,
    });

    const seeds = selectRecommendationSeeds(
      [dropped, planned, activeHigh, favoriteLow, completedTop, completedMid],
      4,
    );

    expect(seeds).toHaveLength(4);
    expect(seeds.map((s) => s.id)).toEqual(['MANGA:4', 'DONGHUA:5', 'ANIME:3', 'ANIME:6']);
  });

  it('deduplica sugerencias, excluye títulos en biblioteca y construye el motivo', () => {
    const seed1 = makeSummary(10, 'ANIME', 'Frieren');
    const seed2 = makeSummary(11, 'ANIME', 'Dungeon Meshi');

    const alreadyInLibrary = makeSummary(20, 'ANIME', 'Mushishi', 90);
    const sharedRec = makeSummary(21, 'ANIME', 'Kino no Tabi', 85);
    const uniqueRec = makeSummary(22, 'MANGA', 'Witch Hat Atelier', 92);

    const results = aggregatePersonalizedRecommendations({
      seedDetails: [
        makeDetailFromSummary(seed1, [alreadyInLibrary, sharedRec]),
        makeDetailFromSummary(seed2, [sharedRec, uniqueRec]),
      ],
      libraryKeys: new Set(['ANIME:10', 'ANIME:11', 'ANIME:20']),
      titleLanguage: 'romaji',
    });

    expect(results.map((r) => r.media.key)).toEqual(['ANIME:21', 'MANGA:22']);
    expect(results[0]?.reason).toBe('Porque te gustaron Frieren y Dungeon Meshi');
    expect(results[0]?.matchCount).toBe(2);
    expect(results[1]?.reason).toBe('Porque te gustó Dungeon Meshi');
  });
});

describe('RecommendationsPage', () => {
  const getDetailMock = vi.mocked(mediaService.getMediaDetail);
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

  it('muestra estado vacío editorial cuando la biblioteca está vacía', () => {
    renderRecommendationsPage();

    expect(screen.getByText('Tu espacio «Para ti» te espera')).toBeInTheDocument();
    expect(getDetailMock).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Explorar catálogo' }));
    expect(screen.getByText('Explorar Catálogo')).toBeInTheDocument();
  });

  it('filtra por categoría, permite añadir rápido con Deshacer y maneja RateLimitError + Reintentar', async () => {
    const seedSummary = makeSummary(10, 'ANIME', 'Sousou no Frieren', 91);
    const seedEntry = makeLibraryEntry(seedSummary, { isFavorite: true, score: 10 });
    useLibraryStore.setState({ entries: { [seedEntry.id]: seedEntry } });

    const recAnime = makeSummary(101, 'ANIME', 'Violet Evergarden', 89);
    const recDonghua = makeSummary(102, 'DONGHUA', 'Link Click', 87);
    const recManga = makeSummary(103, 'MANGA', 'Atelier of Witch Hat', 88);

    getDetailMock
      .mockRejectedValueOnce(new RateLimitError('ANILIST', 'Límite alcanzado', 5000))
      .mockResolvedValueOnce(makeDetailFromSummary(seedSummary, [recAnime, recDonghua, recManga]));

    renderRecommendationsPage();

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Pausa temporal por límite de AniList');
    });

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

    await waitFor(() => {
      expect(screen.getByText('Violet Evergarden')).toBeInTheDocument();
    });
    expect(screen.getByText('Link Click')).toBeInTheDocument();
    expect(screen.getByText('Atelier of Witch Hat')).toBeInTheDocument();
    expect(screen.getAllByText('Porque te gustó Sousou no Frieren')).toHaveLength(3);

    fireEvent.click(screen.getByRole('tab', { name: /Donghua/i }));
    expect(screen.getByText('Link Click')).toBeInTheDocument();
    expect(screen.queryByText('Violet Evergarden')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Añadir Link Click como Viendo' }));

    await waitFor(() => {
      expect(useLibraryStore.getState().entries['DONGHUA:102']?.status).toBe('ACTIVE');
    });

    expect(screen.getByRole('status')).toHaveTextContent('Link Click');
    fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }));

    await waitFor(() => {
      expect(useLibraryStore.getState().entries['DONGHUA:102']).toBeUndefined();
    });
  });
});
