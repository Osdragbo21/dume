import { describe, expect, it } from 'vitest';
import type { MediaStreamingEpisode } from '@/types/media';
import {
  buildMediaKey,
  mapAniListAiringSchedule,
  mapAniListMediaItem,
  mapAniListMediaSummary,
  mapAniListPageInfo,
  mapAniListStreamingEpisodesToFallback,
  resolveAniListCategory,
  sanitizeSynopsis,
} from './mapper';

function createBaseMediaPayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 123,
    idMal: 456,
    type: 'ANIME',
    countryOfOrigin: 'JP',
    format: 'TV',
    status: 'RELEASING',
    title: {
      romaji: 'Sousou no Frieren',
      english: 'Frieren: Beyond Journey’s End',
      native: '葬送のフリーレン',
    },
    coverImage: {
      large: 'https://cdn.example.com/large.jpg',
      extraLarge: 'https://cdn.example.com/xl.jpg',
      color: '#38BDF8',
    },
    genres: ['Adventure', 'Drama', 'Fantasy'],
    averageScore: 91,
    episodes: 28,
    chapters: null,
    nextAiringEpisode: {
      episode: 14,
      airingAt: 1700000000,
    },
    ...overrides,
  };
}

describe('AniList mapper', () => {
  describe('resolveAniListCategory & buildMediaKey', () => {
    it('clasifica ANIME (JP/KR/null), DONGHUA (ANIME + CN) y MANGA (JP/KR/CN)', () => {
      expect(resolveAniListCategory('ANIME', 'JP')).toBe('ANIME');
      expect(resolveAniListCategory('ANIME', 'KR')).toBe('ANIME');
      expect(resolveAniListCategory('ANIME', null)).toBe('ANIME');
      expect(resolveAniListCategory('ANIME', 'CN')).toBe('DONGHUA');
      expect(resolveAniListCategory('ANIME', 'cn')).toBe('DONGHUA');
      expect(resolveAniListCategory('MANGA', 'JP')).toBe('MANGA');
      expect(resolveAniListCategory('MANGA', 'KR')).toBe('MANGA');
      expect(resolveAniListCategory('MANGA', 'CN')).toBe('MANGA');
    });

    it('genera keys deterministas CATEGORY:anilistId', () => {
      expect(buildMediaKey('DONGHUA', 123)).toBe('DONGHUA:123');
      expect(buildMediaKey('ANIME', 45)).toBe('ANIME:45');
      expect(buildMediaKey('MANGA', 999)).toBe('MANGA:999');

      const donghuaSummary = mapAniListMediaSummary(
        createBaseMediaPayload({
          id: 123,
          type: 'ANIME',
          countryOfOrigin: 'CN',
        }),
      );
      expect(donghuaSummary.category).toBe('DONGHUA');
      expect(donghuaSummary.key).toBe('DONGHUA:123');
    });
  });

  describe('sanitizeSynopsis', () => {
    it('elimina scripts/styles, convierte saltos, limpia tags HTML y decodifica entidades', () => {
      const raw =
        '<script>alert("xss")</script><style>.x{color:red}</style>' +
        '<p>Primera <i>línea</i> con &amp; &quot;comillas&quot; y &#39;apóstrofe&#39; &apos;alt&apos;.</p>' +
        'Segunda<br>Tercera<br/>Cuarta<br />Quinta &lt;tag&gt; &nbsp; &#169; &#x2605;';

      const result = sanitizeSynopsis(raw);

      expect(result).toBe(
        "Primera línea con & \"comillas\" y 'apóstrofe' 'alt'.\n" +
          'Segunda\nTercera\nCuarta\nQuinta <tag> © ★',
      );
      expect(result).not.toContain('alert');
      expect(result).not.toContain('.x{color:red}');
    });

    it('devuelve null para valores vacíos, espacios o solo etiquetas', () => {
      expect(sanitizeSynopsis(null)).toBeNull();
      expect(sanitizeSynopsis(undefined)).toBeNull();
      expect(sanitizeSynopsis('')).toBeNull();
      expect(sanitizeSynopsis('   \n\t  ')).toBeNull();
      expect(sanitizeSynopsis('<br/><p>  </p><script>evil()</script>')).toBeNull();
    });
  });

  describe('mapAniListMediaSummary', () => {
    it('mapea formatos desconocidos a UNKNOWN y maneja malId null', () => {
      const summary = mapAniListMediaSummary(
        createBaseMediaPayload({
          id: 777,
          idMal: null,
          type: 'ANIME',
          countryOfOrigin: 'CN',
          format: 'MUSIC',
          status: 'UNEXPECTED_STATUS',
          nextAiringEpisode: null,
          genres: ['Action', null, ''],
        }),
      );

      expect(summary.key).toBe('DONGHUA:777');
      expect(summary.malId).toBeNull();
      expect(summary.format).toBe('UNKNOWN');
      expect(summary.releaseStatus).toBe('NOT_YET_RELEASED');
      expect(summary.genres).toEqual(['Action']);
      expect(summary.nextAiring).toBeNull();
    });

    it('mapea correctamente MANGA con capítulos y sin episodios', () => {
      const manga = mapAniListMediaSummary(
        createBaseMediaPayload({
          id: 888,
          idMal: 1001,
          type: 'MANGA',
          countryOfOrigin: 'CN',
          format: 'MANGA',
          status: 'FINISHED',
          episodes: null,
          chapters: 210,
        }),
      );

      expect(manga.category).toBe('MANGA');
      expect(manga.key).toBe('MANGA:888');
      expect(manga.format).toBe('MANGA');
      expect(manga.releaseStatus).toBe('FINISHED');
      expect(manga.totalEpisodes).toBeNull();
      expect(manga.totalChapters).toBe(210);
    });
  });

  describe('mapAniListMediaItem', () => {
    it('filtra y deduplica streamingLinks por URL normalizada', () => {
      const item = mapAniListMediaItem(
        createBaseMediaPayload({
          description: '<p>Sinopsis <b>epica</b>.</p>',
          bannerImage: 'https://cdn.example.com/banner.jpg',
          season: 'FALL',
          seasonYear: 2023,
          volumes: null,
          externalLinks: [
            {
              site: 'Crunchyroll',
              url: 'https://www.crunchyroll.com/series/abc/',
              icon: 'https://cdn.example.com/cr.png',
              color: '#F47521',
              type: 'STREAMING',
            },
            {
              site: 'Crunchyroll',
              url: '  HTTPS://WWW.CRUNCHYROLL.COM/series/abc ',
              icon: null,
              color: null,
              type: 'STREAMING',
            },
            {
              site: 'MANGA Plus',
              url: 'https://mangaplus.shueisha.co.jp/titles/100',
              icon: null,
              color: '#DC0914',
              type: 'INFO',
            },
            {
              site: 'HIDIVE',
              url: 'https://www.hidive.com/tv/abc',
              icon: null,
              color: null,
              type: 'INFO',
            },
            {
              site: 'Official Site',
              url: 'https://example.jp',
              icon: null,
              color: null,
              type: 'INFO',
            },
            {
              site: 'Twitter',
              url: 'https://twitter.com/example',
              icon: null,
              color: null,
              type: 'SOCIAL',
            },
            {
              site: 'Bilibili',
              url: 'javascript:alert(1)',
              icon: null,
              color: null,
              type: 'STREAMING',
            },
          ],
          streamingEpisodes: [],
          relations: { edges: [] },
          recommendations: { nodes: [] },
        }),
      );

      expect(item.synopsis).toBe('Sinopsis epica.');
      expect(item.season).toBe('FALL');
      expect(item.seasonYear).toBe(2023);
      expect(item.streamingLinks).toEqual([
        {
          site: 'Crunchyroll',
          url: 'https://www.crunchyroll.com/series/abc/',
          icon: 'https://cdn.example.com/cr.png',
          color: '#F47521',
          isOfficial: true,
          source: 'ANILIST',
        },
        {
          site: 'MANGA Plus',
          url: 'https://mangaplus.shueisha.co.jp/titles/100',
          icon: null,
          color: '#DC0914',
          isOfficial: true,
          source: 'ANILIST',
        },
        {
          site: 'HIDIVE',
          url: 'https://www.hidive.com/tv/abc',
          icon: null,
          color: null,
          isOfficial: true,
          source: 'ANILIST',
        },
      ]);
    });

    it('filtra nodos nulos en relations y recommendations', () => {
      const relatedMedia = createBaseMediaPayload({
        id: 200,
        type: 'MANGA',
        countryOfOrigin: 'JP',
        format: 'MANGA',
      });
      const recommendedMedia = createBaseMediaPayload({
        id: 300,
        type: 'ANIME',
        countryOfOrigin: 'CN',
        format: 'ONA',
      });

      const item = mapAniListMediaItem(
        createBaseMediaPayload({
          season: 'UNKNOWN_SEASON',
          relations: {
            edges: [
              null,
              { relationType: 'ADAPTATION', node: null },
              { relationType: 'SOURCE', node: relatedMedia },
            ],
          },
          recommendations: {
            nodes: [null, { mediaRecommendation: null }, { mediaRecommendation: recommendedMedia }],
          },
        }),
      );

      expect(item.season).toBeNull();
      expect(item.relations).toHaveLength(1);
      expect(item.relations?.[0]?.relationType).toBe('SOURCE');
      expect(item.relations?.[0]?.media.key).toBe('MANGA:200');

      expect(item.recommendations).toHaveLength(1);
      expect(item.recommendations?.[0]?.key).toBe('DONGHUA:300');
    });
  });

  describe('mapAniListPageInfo & mapAniListAiringSchedule', () => {
    it('mapea pageInfo con valores por defecto seguros', () => {
      expect(
        mapAniListPageInfo({
          total: 120,
          currentPage: 2,
          lastPage: 6,
          hasNextPage: true,
          perPage: 20,
        }),
      ).toEqual({
        total: 120,
        currentPage: 2,
        lastPage: 6,
        hasNextPage: true,
        perPage: 20,
      });

      expect(mapAniListPageInfo({})).toEqual({
        total: 0,
        currentPage: 1,
        lastPage: 1,
        hasNextPage: false,
        perPage: 20,
      });
    });

    it('mapea airingSchedule con resumen de media', () => {
      const schedule = mapAniListAiringSchedule({
        id: 55001,
        episode: 7,
        airingAt: 1700123456,
        media: createBaseMediaPayload({
          id: 910,
          type: 'ANIME',
          countryOfOrigin: 'CN',
        }),
      });

      expect(schedule.scheduleId).toBe(55001);
      expect(schedule.episode).toBe(7);
      expect(schedule.airingAt).toBe(1700123456);
      expect(schedule.media.key).toBe('DONGHUA:910');
      expect(schedule.media.category).toBe('DONGHUA');
      expect(schedule.streamingLinks).toBeUndefined();
    });

    it('incluye solo enlaces type === STREAMING al mapear airingSchedule', () => {
      const schedule = mapAniListAiringSchedule({
        id: 55002,
        episode: 3,
        airingAt: 1700123456,
        media: {
          ...createBaseMediaPayload({ id: 911, type: 'ANIME', countryOfOrigin: 'JP' }),
          externalLinks: [
            {
              site: 'Crunchyroll',
              url: 'https://www.crunchyroll.com/series/911',
              icon: null,
              color: '#f47521',
              type: 'STREAMING',
            },
            {
              site: 'Official Site',
              url: 'https://example.com',
              icon: null,
              color: null,
              type: 'INFO',
            },
            {
              site: 'Twitter',
              url: 'https://twitter.com/anime',
              icon: null,
              color: null,
              type: 'SOCIAL',
            },
          ],
        },
      });

      expect(schedule.streamingLinks).toHaveLength(1);
      expect(schedule.streamingLinks?.[0]?.site).toBe('Crunchyroll');
    });
  });

  describe('mapAniListStreamingEpisodesToFallback', () => {
    it('extrae el número de episodio del título o usa index + 1 como fallback', () => {
      const rawEpisodes: MediaStreamingEpisode[] = [
        {
          title: 'Episode 1 - The End of the Journey',
          thumbnail: 'https://cdn.example.com/ep1.jpg',
          url: 'https://www.crunchyroll.com/watch/1',
          site: 'Crunchyroll',
        },
        {
          title: 'Ep. 12 - The Real Reason',
          thumbnail: null,
          url: 'https://www.crunchyroll.com/watch/12',
          site: 'Crunchyroll',
        },
        {
          title: 'Special Recap Feature',
          thumbnail: 'https://cdn.example.com/sp.jpg',
          url: 'https://www.crunchyroll.com/watch/sp',
          site: 'Crunchyroll',
        },
        {
          title: '04: El bosque eterno',
          thumbnail: null,
          url: 'https://www.crunchyroll.com/watch/4',
          site: 'Crunchyroll',
        },
      ];

      const episodes = mapAniListStreamingEpisodesToFallback(rawEpisodes);

      expect(episodes).toEqual([
        {
          number: 1,
          title: 'The End of the Journey',
          airedAt: null,
          isFiller: false,
          isRecap: false,
          thumbnail: 'https://cdn.example.com/ep1.jpg',
          streamUrl: 'https://www.crunchyroll.com/watch/1',
          hasDetailedSynopsis: false,
        },
        {
          number: 3,
          title: 'Special Recap Feature',
          airedAt: null,
          isFiller: false,
          isRecap: false,
          thumbnail: 'https://cdn.example.com/sp.jpg',
          streamUrl: 'https://www.crunchyroll.com/watch/sp',
          hasDetailedSynopsis: false,
        },
        {
          number: 4,
          title: 'El bosque eterno',
          airedAt: null,
          isFiller: false,
          isRecap: false,
          thumbnail: null,
          streamUrl: 'https://www.crunchyroll.com/watch/4',
          hasDetailedSynopsis: false,
        },
        {
          number: 12,
          title: 'The Real Reason',
          airedAt: null,
          isFiller: false,
          isRecap: false,
          thumbnail: null,
          streamUrl: 'https://www.crunchyroll.com/watch/12',
          hasDetailedSynopsis: false,
        },
      ]);

      const descendingOrder = mapAniListStreamingEpisodesToFallback([
        {
          title: 'Ep. 48 — Batalla final',
          thumbnail: null,
          url: 'https://example.com/48',
          site: 'CR',
        },
        {
          title: 'Episode 2 - Segundo paso',
          thumbnail: null,
          url: 'https://example.com/2',
          site: 'CR',
        },
        { title: 'Episodio 1: Inicio', thumbnail: null, url: 'https://example.com/1', site: 'CR' },
      ]);
      expect(descendingOrder.map((ep) => `${ep.number}:${ep.title}`)).toEqual([
        '1:Inicio',
        '2:Segundo paso',
        '48:Batalla final',
      ]);

      expect(mapAniListStreamingEpisodesToFallback(null)).toEqual([]);
      expect(mapAniListStreamingEpisodesToFallback([])).toEqual([]);
    });
  });

  describe('ficha enriquecida (trailer, studios, characters & voiceActors)', () => {
    it('valida el trailer de YouTube, usa fallback https para miniatura y rechaza sitios o IDs inseguros', () => {
      const validWithHttpThumb = mapAniListMediaItem(
        createBaseMediaPayload({
          trailer: {
            id: 'ZEfA_g8_f1M',
            site: 'youtube',
            thumbnail: 'http://i.ytimg.com/vi/ZEfA_g8_f1M/hqdefault.jpg',
          },
        }),
      );
      expect(validWithHttpThumb.trailer).toEqual({
        id: 'ZEfA_g8_f1M',
        site: 'youtube',
        thumbnail: 'https://i.ytimg.com/vi/ZEfA_g8_f1M/hqdefault.jpg',
      });

      const invalidSite = mapAniListMediaItem(
        createBaseMediaPayload({
          trailer: { id: '12345678', site: 'dailymotion', thumbnail: 'https://example.com/a.jpg' },
        }),
      );
      expect(invalidSite.trailer).toBeNull();

      const invalidId = mapAniListMediaItem(
        createBaseMediaPayload({
          trailer: { id: 'bad/id?x=1', site: 'youtube', thumbnail: null },
        }),
      );
      expect(invalidId.trailer).toBeNull();
    });

    it('prioriza estudios principales y deduplica por id', () => {
      const item = mapAniListMediaItem(
        createBaseMediaPayload({
          studios: {
            edges: [
              { isMain: false, node: { id: 10, name: 'Aniplex', isAnimationStudio: false } },
              { isMain: true, node: { id: 11, name: 'Madhouse', isAnimationStudio: true } },
              { isMain: false, node: { id: 11, name: 'Madhouse', isAnimationStudio: true } },
            ],
          },
        }),
      );

      expect(item.studios).toEqual([
        { id: 11, name: 'Madhouse', isMain: true, isAnimationStudio: true },
        { id: 10, name: 'Aniplex', isMain: false, isAnimationStudio: false },
      ]);
    });

    it('empareja seiyuu japonés en ANIME, chino/japonés en DONGHUA y omite actores de voz en MANGA', () => {
      const characterEdge = {
        role: 'MAIN',
        node: {
          id: 501,
          name: { full: 'Frieren' },
          image: { medium: 'https://cdn.example.com/frieren.jpg' },
        },
        voiceActors: [
          {
            id: 1,
            name: { full: 'Mallorie Rodak' },
            image: { medium: 'https://cdn.example.com/en.jpg' },
            languageV2: 'English',
          },
          {
            id: 2,
            name: { full: 'Atsumi Tanezaki' },
            image: { medium: 'https://cdn.example.com/jp.jpg' },
            languageV2: 'Japanese',
          },
          {
            id: 3,
            name: { full: 'Zhang Qi' },
            image: { medium: 'https://cdn.example.com/cn.jpg' },
            languageV2: 'Chinese',
          },
        ],
      };

      const anime = mapAniListMediaItem(
        createBaseMediaPayload({
          type: 'ANIME',
          countryOfOrigin: 'JP',
          characters: { edges: [characterEdge] },
        }),
      );
      expect(anime.characters?.[0]?.voiceActor?.name).toBe('Atsumi Tanezaki');

      const donghua = mapAniListMediaItem(
        createBaseMediaPayload({
          type: 'ANIME',
          countryOfOrigin: 'CN',
          characters: { edges: [characterEdge] },
        }),
      );
      expect(donghua.characters?.[0]?.voiceActor?.name).toBe('Zhang Qi');

      const manga = mapAniListMediaItem(
        createBaseMediaPayload({
          type: 'MANGA',
          countryOfOrigin: 'JP',
          format: 'MANGA',
          characters: { edges: [characterEdge] },
        }),
      );
      expect(manga.characters?.[0]?.voiceActor).toBeNull();
    });
  });
});
