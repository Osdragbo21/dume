import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { LazyMotion, domAnimation } from 'framer-motion';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RateLimitError } from '@/services/api/rateLimiter';
import * as mediaService from '@/services/mediaService';
import type * as MediaServiceModule from '@/services/mediaService';
import type { GeneralNewsFeedResult, GeneralNewsItem } from '@/types/news';
import NewsPage from './NewsPage';
import { countNewsByLanguage, filterGeneralNews } from './newsFeedHelpers';

vi.mock('@/services/mediaService', async (importOriginal) => {
  const actual = await importOriginal<typeof MediaServiceModule>();
  return {
    ...actual,
    getGeneralNewsFeed: vi.fn(),
  };
});

function makeGeneralNewsItem(overrides: Partial<GeneralNewsItem> = {}): GeneralNewsItem {
  const id = overrides.id ?? 'ramenparados:1';
  return {
    id,
    title: 'Estreno confirmado en cines',
    url: `https://ramenparados.com/${id}`,
    date: '2026-12-15T19:00:00.000Z',
    author: null,
    excerpt: 'Resumen de prueba para noticia.',
    imageUrl: 'https://ramenparados.com/img.jpg',
    sourceId: 'ramenparados',
    sourceName: 'Ramen Para Dos',
    language: 'es',
    categories: ['Anime'],
    ...overrides,
  };
}

function renderNewsPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <LazyMotion features={domAnimation}>
        <MemoryRouter initialEntries={['/noticias']}>
          <Routes>
            <Route path="/noticias" element={<NewsPage />} />
          </Routes>
        </MemoryRouter>
      </LazyMotion>
    </QueryClientProvider>,
  );
}

describe('newsFeedHelpers', () => {
  const items: GeneralNewsItem[] = [
    makeGeneralNewsItem({
      id: 'ramenparados:1',
      title: 'Japón anuncia nuevo anime de fantasía',
      excerpt: 'Estudio CloverWorks a cargo',
      language: 'es',
      sourceId: 'ramenparados',
      sourceName: 'Ramen Para Dos',
    }),
    makeGeneralNewsItem({
      id: 'ann:2',
      title: 'Winter 2027 Simulcast Lineup',
      excerpt: 'Crunchyroll confirms global streaming',
      imageUrl: null,
      language: 'en',
      sourceId: 'ann',
      sourceName: 'Anime News Network',
      url: 'https://www.animenewsnetwork.com/news/2',
    }),
  ];

  it('cuenta artículos por idioma y filtra sin distinguir acentos ni mayúsculas', () => {
    expect(countNewsByLanguage(items)).toEqual({ all: 2, es: 1, en: 1 });

    expect(
      filterGeneralNews(items, { language: 'ALL', source: 'ALL', query: 'japon' }).map((i) => i.id),
    ).toEqual(['ramenparados:1']);

    expect(
      filterGeneralNews(items, { language: 'en', source: 'ALL', query: 'crunchyroll' }).map(
        (i) => i.id,
      ),
    ).toEqual(['ann:2']);

    expect(
      filterGeneralNews(items, { language: 'ALL', source: 'ramenparados', query: '' }).map(
        (i) => i.id,
      ),
    ).toEqual(['ramenparados:1']);
  });
});

describe('NewsPage', () => {
  const getGeneralNewsMock = vi.mocked(mediaService.getGeneralNewsFeed);

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('muestra skeletons, renderiza feed bilingüe con/sin imagen, filtra y limpia búsqueda', async () => {
    const feedResult: GeneralNewsFeedResult = {
      items: [
        makeGeneralNewsItem({
          id: 'ann:10',
          title: 'Crunchyroll Announces Winter 2027 Schedule',
          url: 'https://www.animenewsnetwork.com/news/10',
          date: '2026-12-15T20:00:00.000Z',
          excerpt: 'Sekiro and Mashle join the lineup.',
          imageUrl: null,
          sourceId: 'ann',
          sourceName: 'Anime News Network',
          language: 'en',
          categories: ['Anime'],
        }),
        makeGeneralNewsItem({
          id: 'ramenparados:20',
          title: 'Netflix emitirá Hirayasumi en castellano',
          url: 'https://ramenparados.com/hirayasumi/',
          date: '2026-12-15T18:00:00.000Z',
          excerpt: 'Estreno confirmado para enero.',
          imageUrl: 'https://ramenparados.com/hirayasumi.jpg',
          sourceId: 'ramenparados',
          sourceName: 'Ramen Para Dos',
          language: 'es',
          categories: ['Anime y Manga'],
        }),
      ],
      failedSources: [],
      fetchedAt: '2026-12-15T20:05:00.000Z',
    };

    getGeneralNewsMock.mockResolvedValue(feedResult);

    renderNewsPage();

    expect(screen.getByLabelText('Cargando noticias generales')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('Crunchyroll Announces Winter 2027 Schedule')).toBeInTheDocument();
    });
    expect(screen.getByText('Netflix emitirá Hirayasumi en castellano')).toBeInTheDocument();
    expect(screen.getAllByText('Anime News Network').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Ramen Para Dos').length).toBeGreaterThanOrEqual(1);

    // La tarjeta de ANN sin miniatura no inserta placeholder <img> roto
    expect(screen.getAllByRole('img')).toHaveLength(1);

    // Enlaces externos seguros
    const annLink = screen.getByRole('link', {
      name: 'Crunchyroll Announces Winter 2027 Schedule',
    });
    expect(annLink).toHaveAttribute('target', '_blank');
    expect(annLink).toHaveAttribute('rel', 'noopener noreferrer');

    // Filtro por idioma Español
    fireEvent.click(screen.getByRole('tab', { name: /Español/i }));
    expect(screen.getByText('Netflix emitirá Hirayasumi en castellano')).toBeInTheDocument();
    expect(
      screen.queryByText('Crunchyroll Announces Winter 2027 Schedule'),
    ).not.toBeInTheDocument();

    // Buscador sin coincidencias -> estado vacío con Limpiar filtros
    const searchInput = screen.getByLabelText('Buscar noticias por titular o tema');
    fireEvent.change(searchInput, { target: { value: 'inexistente' } });

    expect(screen.getByText('No encontramos titulares con esos filtros')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Limpiar filtros' }));

    expect(screen.getByText('Crunchyroll Announces Winter 2027 Schedule')).toBeInTheDocument();
    expect(screen.getByText('Netflix emitirá Hirayasumi en castellano')).toBeInTheDocument();
  });

  it('muestra aviso discreto en degradación parcial y permite Reintentar ante error total', async () => {
    getGeneralNewsMock
      .mockRejectedValueOnce(new RateLimitError('NEWS', 'Límite alcanzado', 5000))
      .mockResolvedValueOnce({
        items: [
          makeGeneralNewsItem({
            id: 'ramenparados:99',
            title: 'Noticia tras reintento',
          }),
        ],
        failedSources: [
          {
            sourceId: 'ann',
            sourceName: 'Anime News Network',
            isRateLimit: false,
            message: 'Timeout',
          },
        ],
        fetchedAt: '2026-12-15T20:10:00.000Z',
      });

    renderNewsPage();

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Pausa temporal en las fuentes de noticias',
      );
    });

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

    await waitFor(() => {
      expect(screen.getByText('Noticia tras reintento')).toBeInTheDocument();
    });
    expect(screen.getByRole('status')).toHaveTextContent(/Anime News Network/i);
  });
});
