import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { LazyMotion, domMax } from 'framer-motion';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as mediaService from '@/services/mediaService';
import type * as MediaServiceModule from '@/services/mediaService';
import { resetExternalSourceStore, useExternalSourceStore } from '@/stores/useExternalSourceStore';
import type { MediaItem } from '@/types/media';
import { MediaChaptersTab } from './MediaChaptersTab';

vi.mock('@/services/mediaService', async (importOriginal) => {
  const actual = await importOriginal<typeof MediaServiceModule>();
  return {
    ...actual,
    searchExternalManga: vi.fn(),
    getExternalMangaChapters: vi.fn(),
    getExternalMangaPages: vi.fn(),
  };
});

function makeNarutoManga(): MediaItem {
  return {
    key: 'MANGA:30011',
    anilistId: 30011,
    malId: 11,
    category: 'MANGA',
    countryOfOrigin: 'JP',
    format: 'MANGA',
    releaseStatus: 'FINISHED',
    titles: { romaji: 'Naruto', english: 'Naruto', native: null },
    synopsis: null,
    coverImage: { large: '', extraLarge: '', accentColor: null },
    bannerImage: null,
    genres: ['Action'],
    averageScore: 81,
    season: null,
    seasonYear: null,
    totalEpisodes: null,
    totalChapters: 700,
    totalVolumes: 72,
    nextAiring: null,
    streamingLinks: [],
  };
}

function renderChaptersTab() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <LazyMotion features={domMax}>
        <MediaChaptersTab
          media={makeNarutoManga()}
          seriesTitle="Naruto"
          entry={undefined}
          onMarkChapterRead={vi.fn()}
        />
      </LazyMotion>
    </QueryClientProvider>,
  );
}

describe('MediaChaptersTab', () => {
  beforeEach(() => {
    resetExternalSourceStore();
    vi.stubEnv('VITE_EXTERNAL_LOCAL_URL', 'http://localhost:4000');
    useExternalSourceStore.getState().setMode('local');
    useExternalSourceStore.getState().setAvailableMangaProviders([
      { id: 'mangadex', name: 'MangaDex', status: 'ok', languages: ['es-la', 'es', 'en'] },
      { id: 'novelcool', name: 'NovelCool', status: 'ok', languages: ['es-la', 'es'] },
    ]);
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    resetExternalSourceStore();
  });

  it('muestra fallback a NovelCool e inglés cuando MangaDex devuelve 0 capítulos en español y aísla el vínculo por proveedor', async () => {
    // Guardamos un vínculo manual previo SOLO para mangadex (UUID)
    useExternalSourceStore.getState().setMangaLinkedOverride('MANGA:30011', 'mangadex', {
      slug: 'uuid-mangadex-naruto',
      title: 'Naruto (MangaDex)',
    });

    vi.mocked(mediaService.searchExternalManga).mockResolvedValue({
      query: 'Naruto',
      provider: 'novelcool',
      results: [
        {
          slug: 'naruto-novelcool-slug',
          title: 'Naruto',
          type: 'Manga',
          coverUrl: null,
          provider: 'novelcool',
        },
      ],
    });

    vi.mocked(mediaService.getExternalMangaChapters).mockImplementation(
      async (_base, slug, provider, lang) => {
        if (provider === 'mangadex') {
          return { slug, provider, lang, chapters: [] };
        }
        return {
          slug,
          provider,
          lang,
          chapters: [
            {
              id: 'nc-ch-1',
              number: 1,
              label: '1',
              title: 'Uzumaki Naruto',
              lang,
              pages: 50,
              publishedAt: null,
            },
          ],
        };
      },
    );

    renderChaptersTab();

    await waitFor(() => {
      expect(screen.getByText('Sin capítulos en Español (LAT)')).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: 'Probar en inglés (en)' })).toBeInTheDocument();

    const novelCoolBtn = screen.getByRole('button', { name: 'Probar en NovelCool' });
    fireEvent.click(novelCoolBtn);

    await waitFor(() => {
      expect(screen.getByText(/Uzumaki Naruto/)).toBeInTheDocument();
    });

    // Verifica que NovelCool NO recibió el UUID de MangaDex
    expect(mediaService.searchExternalManga).toHaveBeenCalledWith(
      'http://localhost:4000',
      'Naruto',
      'novelcool',
      expect.any(AbortSignal),
      10_000,
    );
    expect(mediaService.getExternalMangaChapters).toHaveBeenLastCalledWith(
      'http://localhost:4000',
      'naruto-novelcool-slug',
      'novelcool',
      'es-la',
      expect.any(AbortSignal),
      10_000,
    );
  });
});
