import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { LazyMotion, domMax } from 'framer-motion';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as mediaService from '@/services/mediaService';
import type * as MediaServiceModule from '@/services/mediaService';
import { resetExternalSourceStore, useExternalSourceStore } from '@/stores/useExternalSourceStore';
import type { ExternalMangaChapterItem } from '@/types/externalSource';
import type { MediaItem } from '@/types/media';
import { MangaReaderModal } from './MangaReaderModal';

vi.mock('@/services/mediaService', async (importOriginal) => {
  const actual = await importOriginal<typeof MediaServiceModule>();
  return {
    ...actual,
    searchExternalManga: vi.fn(),
    getExternalMangaChapters: vi.fn(),
    getExternalMangaPages: vi.fn(),
  };
});

function makeManga(): MediaItem {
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

const SAMPLE_CHAPTERS: ExternalMangaChapterItem[] = [
  {
    id: 'ch-12-5',
    number: 12.5,
    label: '12.5',
    title: 'Extra',
    lang: 'es-la',
    pages: 2,
    publishedAt: null,
  },
  {
    id: 'ch-13',
    number: 13,
    label: '13',
    title: 'Continuación',
    lang: 'es-la',
    pages: 2,
    publishedAt: null,
  },
];

function renderReader(onMarkChapterRead = vi.fn(), onClose = vi.fn()) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <LazyMotion features={domMax}>
        <MangaReaderModal
          isOpen={true}
          media={makeManga()}
          seriesTitle="Naruto"
          initialChapterId="ch-12-5"
          initialChapterNumber={12.5}
          initialProvider="mangadex"
          initialLang="es-la"
          initialChapters={SAMPLE_CHAPTERS}
          entry={undefined}
          onClose={onClose}
          onMarkChapterRead={onMarkChapterRead}
        />
      </LazyMotion>
    </QueryClientProvider>,
  );
}

describe('MangaReaderModal', () => {
  beforeEach(() => {
    resetExternalSourceStore();
    vi.stubEnv('VITE_EXTERNAL_LOCAL_URL', 'http://localhost:4000');
    useExternalSourceStore.getState().setMode('local');
    useExternalSourceStore
      .getState()
      .setAvailableMangaProviders([
        { id: 'mangadex', name: 'MangaDex', languages: ['es-la', 'es', 'en'] },
      ]);
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    resetExternalSourceStore();
  });

  it('usa proxy para requiresProxy: true, reintenta directo -> proxy en onError y ofrece Reintentar página si falla el proxy', async () => {
    vi.mocked(mediaService.getExternalMangaPages).mockResolvedValue({
      chapterId: 'ch-12-5',
      provider: 'mangadex',
      pages: [
        { index: 0, url: 'https://cdn.test/direct.jpg', requiresProxy: false },
        { index: 1, url: 'https://cdn.test/proxied.jpg', requiresProxy: true },
      ],
    });

    renderReader();

    const img1 = await screen.findByAltText('Página 1 de 2');
    const img2 = screen.getByAltText('Página 2 de 2');

    expect(img1).toHaveAttribute('src', 'https://cdn.test/direct.jpg');
    expect(img1).toHaveAttribute('referrerPolicy', 'no-referrer');
    expect(img2).toHaveAttribute(
      'src',
      'http://localhost:4000/api/manga/image?url=https%3A%2F%2Fcdn.test%2Fproxied.jpg&provider=mangadex',
    );

    // Primer fallo en imagen directa -> fallback automático al proxy
    fireEvent.error(img1);
    await waitFor(() => {
      expect(screen.getByAltText('Página 1 de 2')).toHaveAttribute(
        'src',
        'http://localhost:4000/api/manga/image?url=https%3A%2F%2Fcdn.test%2Fdirect.jpg&provider=mangadex',
      );
    });

    // Segundo fallo (ya usando proxy) -> muestra botón discreto "Reintentar página"
    fireEvent.error(screen.getByAltText('Página 1 de 2'));
    expect(await screen.findByRole('button', { name: 'Reintentar página' })).toBeInTheDocument();
  });

  it('alterna entre modo cascada y página única, ignora atajos dentro de select y marca capítulo leído', async () => {
    vi.mocked(mediaService.getExternalMangaPages).mockImplementation(async (_base, chapterId) => ({
      chapterId,
      provider: 'mangadex',
      pages: [
        { index: 0, url: `https://cdn.test/${chapterId}-1.jpg`, requiresProxy: false },
        { index: 1, url: `https://cdn.test/${chapterId}-2.jpg`, requiresProxy: false },
      ],
    }));

    const onMarkRead = vi.fn();
    renderReader(onMarkRead);

    await screen.findByAltText('Página 1 de 2');
    expect(screen.getByText('Fin del capítulo 12.5')).toBeInTheDocument();

    // Marcar desde tarjeta final de cascada
    const markButtons = screen.getAllByRole('button', { name: 'Marcar Cap. 12.5 como leído' });
    fireEvent.click(markButtons[markButtons.length - 1]!);
    expect(onMarkRead).toHaveBeenCalledWith(12.5);

    // Ignorar atajo M cuando el foco está en <select>
    const chapterSelect = screen.getByLabelText('Seleccionar capítulo');
    fireEvent.keyDown(chapterSelect, { key: 'm' });
    expect(useExternalSourceStore.getState().mangaReadingMode).toBe('cascade');

    // Cambiar a modo página única con tecla M fuera de inputs
    fireEvent.keyDown(window, { key: 'm' });
    await waitFor(() => {
      expect(screen.getByText('Página 1 / 2')).toBeInTheDocument();
    });

    // Avanzar página con ArrowRight
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    await waitFor(() => {
      expect(screen.getByText('Página 2 / 2')).toBeInTheDocument();
    });

    // Cambiar a capítulo 13 reinicia a Página 1 / 2
    fireEvent.change(chapterSelect, { target: { value: 'ch-13' } });
    await waitFor(() => {
      expect(screen.getByText('Página 1 / 2')).toBeInTheDocument();
      expect(screen.getByAltText('Página 1 de 2')).toHaveAttribute(
        'src',
        'https://cdn.test/ch-13-1.jpg',
      );
    });
  });
});
