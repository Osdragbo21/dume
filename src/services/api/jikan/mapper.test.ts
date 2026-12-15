import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, RateLimitError, jikanRateLimiter } from '@/services/api/rateLimiter';
import type { MediaNewsContext } from '@/types/news';
import {
  JIKAN_BASE_URL,
  fetchJikanEpisodeDetail,
  fetchJikanEpisodes,
  fetchJikanNews,
  fetchJikanStreamingLinks,
  isValidMalId,
} from './client';
import {
  mapJikanEpisodeDetail,
  mapJikanEpisodeSummary,
  mapJikanEpisodesResponse,
  mapJikanNewsItem,
  mapJikanNewsResponse,
  mapJikanStreamingLink,
  mapJikanStreamingResponse,
  sanitizeJikanText,
} from './mapper';

function createJsonResponse(body: unknown, status = 200, headers?: HeadersInit): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      ...headers,
    },
  });
}

describe('Jikan v4 mapper', () => {
  describe('sanitizeJikanText', () => {
    it('strips HTML tags, scripts, styles, and decodes entities safely', () => {
      const dirty =
        '<script>alert("xss")</script><style>body{color:red}</style><p>Episodio <b>inicial</b> &amp; revelaci&oacute;n.<br/>L&iacute;nea &quot;dos&quot; &#39;ok&#39;.</p>';
      expect(sanitizeJikanText(dirty)).toBe('Episodio inicial & revelación.\nLínea "dos" \'ok\'.');
    });

    it('returns null when input is null, empty, or contains only tags', () => {
      expect(sanitizeJikanText(null)).toBeNull();
      expect(sanitizeJikanText(undefined)).toBeNull();
      expect(sanitizeJikanText('   <br /> <p>  </p>  ')).toBeNull();
    });
  });

  describe('mapJikanEpisodesResponse & mapJikanEpisodeSummary', () => {
    it('maps episodes with filler/recap flags, hasDetailedSynopsis, and fallback titles', () => {
      const raw = {
        data: [
          {
            mal_id: 1,
            title: '  El comienzo del viaje  ',
            title_japanese: '旅の始まり',
            title_romanji: 'Tabi no Hajimari',
            aired: '2023-09-29T00:00:00+00:00',
            filler: false,
            recap: false,
            url: 'https://myanimelist.net/anime/52991/episode/1',
          },
          {
            mal_id: 2,
            title: null,
            title_japanese: '魔法使い',
            title_romanji: 'Mahoutsukai',
            aired: null,
            filler: true,
            recap: false,
            url: null,
          },
          {
            mal_id: 3,
            title: null,
            title_japanese: '総集編',
            title_romanji: null,
            aired: null,
            filler: false,
            recap: true,
            url: null,
          },
          {
            mal_id: 4,
            title: '   ',
            title_japanese: null,
            title_romanji: null,
            aired: null,
            filler: null,
            recap: null,
            url: null,
          },
        ],
        pagination: {
          last_visible_page: 3,
          has_next_page: true,
        },
      };

      const result = mapJikanEpisodesResponse(raw, 2);

      expect(result).toEqual({
        currentPage: 2,
        lastPage: 3,
        hasNextPage: true,
        items: [
          {
            number: 1,
            title: 'El comienzo del viaje',
            airedAt: '2023-09-29T00:00:00+00:00',
            isFiller: false,
            isRecap: false,
            thumbnail: null,
            streamUrl: 'https://myanimelist.net/anime/52991/episode/1',
            hasDetailedSynopsis: true,
          },
          {
            number: 2,
            title: 'Mahoutsukai',
            airedAt: null,
            isFiller: true,
            isRecap: false,
            thumbnail: null,
            streamUrl: null,
            hasDetailedSynopsis: true,
          },
          {
            number: 3,
            title: '総集編',
            airedAt: null,
            isFiller: false,
            isRecap: true,
            thumbnail: null,
            streamUrl: null,
            hasDetailedSynopsis: true,
          },
          {
            number: 4,
            title: 'Episodio 4',
            airedAt: null,
            isFiller: false,
            isRecap: false,
            thumbnail: null,
            streamUrl: null,
            hasDetailedSynopsis: true,
          },
        ],
      });
    });

    it('rejects malformed episode payloads with Zod validation', () => {
      expect(() => mapJikanEpisodeSummary({ mal_id: -1 })).toThrow();
    });
  });

  describe('mapJikanEpisodeDetail', () => {
    it('maps sanitized synopsis, durationSeconds, and summary fields', () => {
      const raw = {
        data: {
          mal_id: 5,
          title: 'Fantasma en la niebla',
          title_japanese: null,
          title_romanji: null,
          aired: '2023-10-06T00:00:00+00:00',
          filler: false,
          recap: false,
          duration: 1440,
          synopsis:
            '<p>Frieren investiga una <i>aldea</i>.<script>bad()</script><br>Encuentra pistas &amp; aliados.</p>',
          url: 'https://myanimelist.net/anime/52991/episode/5',
        },
      };

      expect(mapJikanEpisodeDetail(raw)).toEqual({
        number: 5,
        title: 'Fantasma en la niebla',
        airedAt: '2023-10-06T00:00:00+00:00',
        isFiller: false,
        isRecap: false,
        thumbnail: null,
        streamUrl: 'https://myanimelist.net/anime/52991/episode/5',
        hasDetailedSynopsis: true,
        synopsis: 'Frieren investiga una aldea.\nEncuentra pistas & aliados.',
        durationSeconds: 1440,
      });
    });

    it('normalizes empty synopsis and null duration', () => {
      const raw = {
        data: {
          mal_id: 6,
          title: null,
          title_japanese: null,
          title_romanji: 'Heros Village',
          aired: null,
          filler: false,
          recap: false,
          duration: null,
          synopsis: '  <br/>  ',
          url: null,
        },
      };

      const mapped = mapJikanEpisodeDetail(raw);
      expect(mapped.title).toBe('Heros Village');
      expect(mapped.synopsis).toBeNull();
      expect(mapped.durationSeconds).toBeNull();
    });
  });

  describe('mapJikanNewsResponse & mapJikanNewsItem', () => {
    const context: MediaNewsContext = {
      mediaKey: 'anilist:154587',
      mediaTitle: 'Sousou no Frieren',
      malId: 52991,
      category: 'ANIME',
    };

    it('maps NewsItem[] with deterministic ids, media context, and clean excerpt', () => {
      const raw = {
        data: [
          {
            mal_id: 7001,
            url: 'https://myanimelist.net/news/7001',
            title: 'Segunda temporada confirmada &amp; tráiler',
            date: '2024-09-28T12:00:00+00:00',
            author_username: 'MAL_Editor',
            images: {
              jpg: {
                image_url: 'https://cdn.myanimelist.net/images/news/7001.jpg',
              },
            },
            excerpt: '<p>El nuevo arco adaptar&aacute; el viaje al norte.</p>',
          },
          {
            mal_id: 7002,
            url: 'https://myanimelist.net/news/7002',
            title: 'Evento especial',
            date: '2024-10-01T08:30:00+00:00',
            author_username: null,
            images: { jpg: { image_url: null } },
            excerpt: null,
          },
        ],
      };

      expect(mapJikanNewsResponse(raw, context)).toEqual([
        {
          id: 'anilist:154587:news:7001',
          title: 'Segunda temporada confirmada & tráiler',
          url: 'https://myanimelist.net/news/7001',
          date: '2024-09-28T12:00:00+00:00',
          author: 'MAL_Editor',
          excerpt: 'El nuevo arco adaptará el viaje al norte.',
          imageUrl: 'https://cdn.myanimelist.net/images/news/7001.jpg',
          relatedMediaKey: 'anilist:154587',
          relatedMediaTitle: 'Sousou no Frieren',
        },
        {
          id: 'anilist:154587:news:7002',
          title: 'Evento especial',
          url: 'https://myanimelist.net/news/7002',
          date: '2024-10-01T08:30:00+00:00',
          author: null,
          excerpt: '',
          imageUrl: null,
          relatedMediaKey: 'anilist:154587',
          relatedMediaTitle: 'Sousou no Frieren',
        },
      ]);
    });

    it('maps single news item via mapJikanNewsItem', () => {
      const single = mapJikanNewsItem(
        {
          mal_id: 99,
          url: 'https://myanimelist.net/news/99',
          title: 'Noticia individual',
          date: '2024-11-01T00:00:00+00:00',
          author_username: 'Staff',
          images: null,
          excerpt: 'Resumen breve.',
        },
        context,
      );

      expect(single.id).toBe('anilist:154587:news:99');
      expect(single.imageUrl).toBeNull();
    });
  });

  describe('mapJikanStreamingResponse & mapJikanStreamingLink', () => {
    it('maps valid streaming links and filters out empty names or invalid URLs', () => {
      const raw = {
        data: [
          { name: 'Crunchyroll', url: 'https://www.crunchyroll.com/series/frieren' },
          { name: '   ', url: 'https://example.com/empty-name' },
          { name: 'BrokenURL', url: 'not-a-valid-url' },
          { name: 'UnsafeScheme', url: 'javascript:alert(1)' },
          { name: 'Netflix', url: 'https://www.netflix.com/title/81726714' },
        ],
      };

      expect(mapJikanStreamingResponse(raw)).toEqual([
        {
          site: 'Crunchyroll',
          url: 'https://www.crunchyroll.com/series/frieren',
          icon: null,
          color: null,
          isOfficial: true,
          source: 'JIKAN',
        },
        {
          site: 'Netflix',
          url: 'https://www.netflix.com/title/81726714',
          icon: null,
          color: null,
          isOfficial: true,
          source: 'JIKAN',
        },
      ]);
    });

    it('validates single streaming link via mapJikanStreamingLink', () => {
      expect(
        mapJikanStreamingLink({
          name: 'Bilibili',
          url: 'https://www.bilibili.tv/en/play/123',
        }),
      ).toEqual({
        site: 'Bilibili',
        url: 'https://www.bilibili.tv/en/play/123',
        icon: null,
        color: null,
        isOfficial: true,
        source: 'JIKAN',
      });
    });
  });
});

describe('Jikan v4 client', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  describe('isValidMalId', () => {
    it('returns true only for positive integers', () => {
      expect(isValidMalId(1)).toBe(true);
      expect(isValidMalId(52991)).toBe(true);
      expect(isValidMalId(null)).toBe(false);
      expect(isValidMalId(undefined)).toBe(false);
      expect(isValidMalId(0)).toBe(false);
      expect(isValidMalId(-10)).toBe(false);
      expect(isValidMalId(12.5)).toBe(false);
      expect(isValidMalId(Number.NaN)).toBe(false);
    });
  });

  describe('short-circuiting on invalid or null malId', () => {
    it('returns safe empty/null results without calling fetch or rate limiter', async () => {
      const fetchMock = vi.fn<typeof fetch>();
      vi.stubGlobal('fetch', fetchMock);
      const scheduleSpy = vi.spyOn(jikanRateLimiter, 'schedule');

      await expect(fetchJikanEpisodes(null, 2)).resolves.toEqual({
        items: [],
        currentPage: 2,
        lastPage: 1,
        hasNextPage: false,
      });
      await expect(fetchJikanEpisodes(0)).resolves.toEqual({
        items: [],
        currentPage: 1,
        lastPage: 1,
        hasNextPage: false,
      });

      await expect(fetchJikanEpisodeDetail(null, 1)).resolves.toBeNull();
      await expect(fetchJikanEpisodeDetail(0, 1)).resolves.toBeNull();
      await expect(fetchJikanEpisodeDetail(52991, 0)).resolves.toBeNull();

      await expect(
        fetchJikanNews({
          mediaKey: 'anilist:100',
          mediaTitle: 'Donghua Sin MAL',
          malId: null,
          category: 'DONGHUA',
        }),
      ).resolves.toEqual([]);
      await expect(
        fetchJikanNews({
          mediaKey: 'anilist:101',
          mediaTitle: 'Cero MAL',
          malId: 0,
          category: 'ANIME',
        }),
      ).resolves.toEqual([]);

      await expect(fetchJikanStreamingLinks(null)).resolves.toEqual([]);
      await expect(fetchJikanStreamingLinks(0)).resolves.toEqual([]);

      expect(fetchMock).not.toHaveBeenCalled();
      expect(scheduleSpy).not.toHaveBeenCalled();
    });
  });

  describe('404 graceful degradation', () => {
    it('returns empty/null values without throwing on HTTP 404', async () => {
      const fetchMock = vi
        .fn<typeof fetch>()
        .mockImplementation(() => Promise.resolve(new Response(null, { status: 404 })));
      vi.stubGlobal('fetch', fetchMock);
      vi.spyOn(jikanRateLimiter, 'schedule').mockImplementation((task) => task());

      await expect(fetchJikanEpisodes(52991, 3)).resolves.toEqual({
        items: [],
        currentPage: 3,
        lastPage: 1,
        hasNextPage: false,
      });
      await expect(fetchJikanEpisodeDetail(52991, 99)).resolves.toBeNull();
      await expect(
        fetchJikanNews({
          mediaKey: 'anilist:154587',
          mediaTitle: 'Frieren',
          malId: 52991,
          category: 'ANIME',
        }),
      ).resolves.toEqual([]);
      await expect(fetchJikanStreamingLinks(52991)).resolves.toEqual([]);

      expect(fetchMock).toHaveBeenCalledTimes(4);
    });
  });

  describe('endpoint routing and error mapping', () => {
    it('routes MANGA news to /manga/{id}/news and ANIME/DONGHUA news to /anime/{id}/news', async () => {
      const fetchMock = vi.fn<typeof fetch>().mockImplementation(() =>
        Promise.resolve(
          createJsonResponse({
            data: [
              {
                mal_id: 10,
                url: 'https://myanimelist.net/news/10',
                title: 'Noticia de prueba',
                date: '2025-01-10T00:00:00+00:00',
                author_username: 'Editor',
                images: null,
                excerpt: 'Texto',
              },
            ],
          }),
        ),
      );
      vi.stubGlobal('fetch', fetchMock);
      vi.spyOn(jikanRateLimiter, 'schedule').mockImplementation((task) => task());

      await fetchJikanNews({
        mediaKey: 'anilist:30001',
        mediaTitle: 'Manga Demo',
        malId: 123,
        category: 'MANGA',
      });
      await fetchJikanNews({
        mediaKey: 'anilist:30002',
        mediaTitle: 'Donghua Demo',
        malId: 456,
        category: 'DONGHUA',
      });
      await fetchJikanNews({
        mediaKey: 'anilist:30003',
        mediaTitle: 'Anime Demo',
        malId: 789,
        category: 'ANIME',
      });

      expect(fetchMock).toHaveBeenNthCalledWith(
        1,
        `${JIKAN_BASE_URL}/manga/123/news`,
        expect.objectContaining({ headers: { Accept: 'application/json' } }),
      );
      expect(fetchMock).toHaveBeenNthCalledWith(
        2,
        `${JIKAN_BASE_URL}/anime/456/news`,
        expect.objectContaining({ headers: { Accept: 'application/json' } }),
      );
      expect(fetchMock).toHaveBeenNthCalledWith(
        3,
        `${JIKAN_BASE_URL}/anime/789/news`,
        expect.objectContaining({ headers: { Accept: 'application/json' } }),
      );
    });

    it('throws RateLimitError on 429 and ApiError on 500+', async () => {
      const fetchMock = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(new Response(null, { status: 429, headers: { 'Retry-After': '2' } }))
        .mockResolvedValueOnce(new Response(null, { status: 503 }));
      vi.stubGlobal('fetch', fetchMock);
      vi.spyOn(jikanRateLimiter, 'schedule').mockImplementation((task) => task());

      await expect(fetchJikanStreamingLinks(52991)).rejects.toMatchObject({
        name: 'RateLimitError',
        provider: 'JIKAN',
        status: 429,
        retryAfterMs: 2000,
      });

      await expect(fetchJikanStreamingLinks(52991)).rejects.toMatchObject({
        name: 'ApiError',
        provider: 'JIKAN',
        status: 503,
        retryable: true,
      });

      expect(RateLimitError).toBeDefined();
      expect(ApiError).toBeDefined();
    });

    it('fetches and maps episodes, episode detail, and streaming links from Jikan', async () => {
      const fetchMock = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(
          createJsonResponse({
            data: [
              {
                mal_id: 1,
                title: 'Episodio 1',
                title_japanese: null,
                title_romanji: null,
                aired: '2024-01-01T00:00:00+00:00',
                filler: false,
                recap: false,
                url: 'https://myanimelist.net/anime/52991/episode/1',
              },
            ],
            pagination: { last_visible_page: 1, has_next_page: false },
          }),
        )
        .mockResolvedValueOnce(
          createJsonResponse({
            data: {
              mal_id: 1,
              title: 'Episodio 1',
              title_japanese: null,
              title_romanji: null,
              aired: '2024-01-01T00:00:00+00:00',
              filler: false,
              recap: false,
              duration: 1420,
              synopsis: 'Resumen limpio.',
              url: 'https://myanimelist.net/anime/52991/episode/1',
            },
          }),
        )
        .mockResolvedValueOnce(
          createJsonResponse({
            data: [{ name: 'Crunchyroll', url: 'https://www.crunchyroll.com/series/demo' }],
          }),
        );

      vi.stubGlobal('fetch', fetchMock);
      vi.spyOn(jikanRateLimiter, 'schedule').mockImplementation((task) => task());

      const episodes = await fetchJikanEpisodes(52991, 1);
      expect(episodes.items).toHaveLength(1);
      expect(episodes.items[0]?.title).toBe('Episodio 1');

      const detail = await fetchJikanEpisodeDetail(52991, 1);
      expect(detail?.synopsis).toBe('Resumen limpio.');
      expect(detail?.durationSeconds).toBe(1420);

      const links = await fetchJikanStreamingLinks(52991);
      expect(links).toHaveLength(1);
      expect(links[0]?.source).toBe('JIKAN');
    });
  });
});
