import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MediaSummary, StreamingLink } from '@/types/media';
import {
  ANILIST_BATCH_SIZE,
  getEpisodeDetail,
  getMediaBatchByIds,
  getMediaEpisodes,
  getMediaNews,
  getMergedStreamingLinks,
  searchMedia,
} from './mediaService';

function createJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function makeAniListRawMedia(overrides: Record<string, unknown> = {}) {
  return {
    id: 1,
    idMal: 10,
    type: 'ANIME',
    countryOfOrigin: 'JP',
    format: 'TV',
    status: 'RELEASING',
    title: { romaji: 'Frieren', english: 'Frieren', native: '葬送のフリーレン' },
    coverImage: {
      large: 'https://cdn.example.com/large.jpg',
      extraLarge: 'https://cdn.example.com/xl.jpg',
      color: '#38bdf8',
    },
    genres: ['Adventure', 'Fantasy'],
    averageScore: 91,
    episodes: 28,
    chapters: null,
    nextAiringEpisode: null,
    ...overrides,
  };
}

describe('mediaService', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  describe('searchMedia', () => {
    it('envía countryOfOrigin: CN para DONGHUA y filtra CN en cliente para ANIME sin usar countryOfOrigin_not', async () => {
      const fetchMock = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(
          createJsonResponse({
            data: {
              Page: {
                pageInfo: {
                  total: 1,
                  currentPage: 1,
                  lastPage: 1,
                  hasNextPage: false,
                  perPage: 20,
                },
                media: [
                  makeAniListRawMedia({
                    id: 101,
                    idMal: null,
                    countryOfOrigin: 'CN',
                    title: { romaji: 'Link Click', english: 'Link Click', native: '时光代理人' },
                  }),
                ],
              },
            },
          }),
        )
        .mockResolvedValueOnce(
          createJsonResponse({
            data: {
              Page: {
                pageInfo: {
                  total: 2,
                  currentPage: 1,
                  lastPage: 1,
                  hasNextPage: false,
                  perPage: 20,
                },
                media: [
                  makeAniListRawMedia({ id: 1, countryOfOrigin: 'JP' }),
                  makeAniListRawMedia({ id: 2, countryOfOrigin: 'CN' }),
                ],
              },
            },
          }),
        );

      vi.stubGlobal('fetch', fetchMock);

      const donghuaResult = await searchMedia({ category: 'DONGHUA', search: 'Link Click' });
      expect(donghuaResult.items).toHaveLength(1);
      expect(donghuaResult.items[0]?.category).toBe('DONGHUA');

      const firstCallBody = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)) as {
        query: string;
        variables: Record<string, unknown>;
      };
      expect(firstCallBody.variables.type).toBe('ANIME');
      expect(firstCallBody.variables.countryOfOrigin).toBe('CN');
      expect(firstCallBody.query).not.toContain('countryOfOrigin_not');

      const animeResult = await searchMedia({ category: 'ANIME', search: 'Test' });
      expect(animeResult.items).toHaveLength(1);
      expect(animeResult.items[0]?.anilistId).toBe(1);
      expect(animeResult.items[0]?.category).toBe('ANIME');

      const secondCallBody = JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body)) as {
        query: string;
        variables: Record<string, unknown>;
      };
      expect(secondCallBody.variables.type).toBe('ANIME');
      expect(secondCallBody.variables.countryOfOrigin).toBeUndefined();
      expect(secondCallBody.query).not.toContain('countryOfOrigin_not');
    });
  });

  describe('getMediaBatchByIds', () => {
    it('deduplica IDs y divide consultas en bloques de máximo 50 títulos', async () => {
      const ids = [...Array.from({ length: 65 }, (_, index) => index + 1), 1, 2, -5, 0];

      const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (_url, init) => {
        const parsed = JSON.parse(String(init?.body)) as {
          variables: { ids: number[] };
        };
        return createJsonResponse({
          data: {
            Page: {
              pageInfo: {
                total: parsed.variables.ids.length,
                currentPage: 1,
                lastPage: 1,
                hasNextPage: false,
                perPage: parsed.variables.ids.length,
              },
              media: parsed.variables.ids.map((id) => makeAniListRawMedia({ id })),
            },
          },
        });
      });

      vi.stubGlobal('fetch', fetchMock);

      const results: MediaSummary[] = await getMediaBatchByIds(ids);

      expect(ANILIST_BATCH_SIZE).toBe(50);
      expect(fetchMock).toHaveBeenCalledTimes(2);
      const firstBatch = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)) as {
        variables: { ids: number[] };
      };
      const secondBatch = JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body)) as {
        variables: { ids: number[] };
      };

      expect(firstBatch.variables.ids).toHaveLength(50);
      expect(secondBatch.variables.ids).toHaveLength(15);
      expect(results).toHaveLength(65);
    });

    it('retorna arreglo vacío sin hacer peticiones cuando no hay IDs válidos', async () => {
      const fetchMock = vi.fn<typeof fetch>();
      vi.stubGlobal('fetch', fetchMock);

      const results = await getMediaBatchByIds([0, -1, 1.5]);

      expect(results).toEqual([]);
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });

  describe('getMediaEpisodes & getEpisodeDetail', () => {
    it('usa ANILIST_FALLBACK sin llamar a Jikan cuando malId es null', async () => {
      const fetchMock = vi.fn<typeof fetch>();
      vi.stubGlobal('fetch', fetchMock);

      const result = await getMediaEpisodes({
        malId: null,
        fallbackStreamingEpisodes: [
          {
            title: 'Episode 1 - Comienzo',
            thumbnail: 'https://cdn.example.com/ep1.jpg',
            url: 'https://www.crunchyroll.com/watch/1',
            site: 'Crunchyroll',
          },
        ],
      });

      expect(fetchMock).not.toHaveBeenCalled();
      expect(result.source).toBe('ANILIST_FALLBACK');
      expect(result.fallbackReason).toBe('NO_MAL_ID');
      expect(result.items).toHaveLength(1);
      expect(result.items[0]).toMatchObject({
        number: 1,
        title: 'Comienzo',
        thumbnail: 'https://cdn.example.com/ep1.jpg',
        streamUrl: 'https://www.crunchyroll.com/watch/1',
        hasDetailedSynopsis: false,
      });
    });

    it('combina episodios de Jikan con miniaturas y enlaces de AniList cuando malId existe', async () => {
      const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
        createJsonResponse({
          data: [
            {
              mal_id: 1,
              title: 'The Journey Begins',
              title_japanese: null,
              title_romanji: null,
              aired: '2023-09-29T00:00:00+00:00',
              filler: false,
              recap: false,
              url: 'https://myanimelist.net/anime/52991/episode/1',
            },
          ],
          pagination: {
            last_visible_page: 2,
            has_next_page: true,
          },
        }),
      );
      vi.stubGlobal('fetch', fetchMock);

      const result = await getMediaEpisodes({
        malId: 52991,
        page: 1,
        fallbackStreamingEpisodes: [
          {
            title: 'Episode 1 - The Journey Begins',
            thumbnail: 'https://cdn.example.com/thumb-1.jpg',
            url: 'https://www.crunchyroll.com/watch/ep1',
            site: 'Crunchyroll',
          },
        ],
      });

      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(result.source).toBe('JIKAN');
      expect(result.hasNextPage).toBe(true);
      expect(result.lastPage).toBe(2);
      expect(result.items[0]).toMatchObject({
        number: 1,
        title: 'The Journey Begins',
        thumbnail: 'https://cdn.example.com/thumb-1.jpg',
        streamUrl: 'https://www.crunchyroll.com/watch/ep1',
        hasDetailedSynopsis: true,
      });
    });

    it('degrada limpiamente a ANILIST_FALLBACK si Jikan falla con error HTTP', async () => {
      const fetchMock = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(createJsonResponse({ message: 'Internal Server Error' }, 500));
      vi.stubGlobal('fetch', fetchMock);

      const result = await getMediaEpisodes({
        malId: 999,
        totalEpisodes: 2,
      });

      expect(result.source).toBe('ANILIST_FALLBACK');
      expect(result.fallbackReason).toBe('JIKAN_UNAVAILABLE');
      expect(result.items).toHaveLength(2);
      expect(result.items[0]?.title).toBe('Episodio 1');
      expect(result.items[1]?.title).toBe('Episodio 2');
    });

    it('retorna null en getEpisodeDetail sin consultar red cuando malId es null', async () => {
      const fetchMock = vi.fn<typeof fetch>();
      vi.stubGlobal('fetch', fetchMock);

      const detail = await getEpisodeDetail({ malId: null, episodeNumber: 1 });

      expect(detail).toBeNull();
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });

  describe('getMediaNews & getMergedStreamingLinks', () => {
    it('retorna [] en getMediaNews sin llamar a Jikan cuando malId es null', async () => {
      const fetchMock = vi.fn<typeof fetch>();
      vi.stubGlobal('fetch', fetchMock);

      const news = await getMediaNews({
        mediaKey: 'DONGHUA:123',
        mediaTitle: 'Lord of Mysteries',
        malId: null,
        category: 'DONGHUA',
      });

      expect(news).toEqual([]);
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('fusiona enlaces de AniList + Jikan sin duplicados y omite Jikan en MANGA', async () => {
      const anilistLinks: StreamingLink[] = [
        {
          site: 'Crunchyroll',
          url: 'https://www.crunchyroll.com/series/123/',
          icon: 'https://cdn.example.com/cr.png',
          color: '#f47521',
          isOfficial: true,
          source: 'ANILIST',
        },
      ];

      const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
        createJsonResponse({
          data: [
            { name: 'Crunchyroll', url: 'https://www.crunchyroll.com/series/123' },
            { name: 'Netflix', url: 'https://www.netflix.com/title/81726714' },
          ],
        }),
      );
      vi.stubGlobal('fetch', fetchMock);

      const merged = await getMergedStreamingLinks({
        anilistLinks,
        malId: 52991,
        category: 'ANIME',
      });

      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(merged).toHaveLength(2);
      expect(merged[0]?.source).toBe('ANILIST');
      expect(merged[1]).toMatchObject({
        site: 'Netflix',
        source: 'JIKAN',
      });

      const mangaLinks = await getMergedStreamingLinks({
        anilistLinks,
        malId: 123,
        category: 'MANGA',
      });
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(mangaLinks).toHaveLength(1);
    });

    it('conserva los enlaces de AniList si Jikan streaming falla', async () => {
      const anilistLinks: StreamingLink[] = [
        {
          site: 'Bilibili',
          url: 'https://www.bilibili.tv/play/1',
          icon: null,
          color: '#00a1d6',
          isOfficial: true,
          source: 'ANILIST',
        },
      ];

      const fetchMock = vi.fn<typeof fetch>().mockRejectedValueOnce(new Error('Network down'));
      vi.stubGlobal('fetch', fetchMock);

      const links = await getMergedStreamingLinks({
        anilistLinks,
        malId: 456,
        category: 'DONGHUA',
      });

      expect(links).toEqual(anilistLinks);
    });
  });
});
