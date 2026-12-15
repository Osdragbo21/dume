import { describe, expect, it } from 'vitest';
import {
  mapAnnRss2JsonResponse,
  mapRamenParaDosPosts,
  normalizeRss2JsonUtcDate,
  normalizeWordPressUtcDate,
} from './mapper';

describe('news date normalization', () => {
  it('normaliza date_gmt de WordPress añadiendo Z cuando falta', () => {
    expect(normalizeWordPressUtcDate('2026-12-15T19:00:19')).toBe('2026-12-15T19:00:19.000Z');
    expect(normalizeWordPressUtcDate('2026-12-15T19:00:19Z')).toBe('2026-12-15T19:00:19.000Z');
  });

  it('normaliza pubDate de rss2json a formato ISO UTC con T y Z', () => {
    expect(normalizeRss2JsonUtcDate('2026-12-15 19:38:37')).toBe('2026-12-15T19:38:37.000Z');
    expect(normalizeRss2JsonUtcDate('2026-12-15T08:02:15Z')).toBe('2026-12-15T08:02:15.000Z');
  });
});

describe('news mappers', () => {
  it('mapea posts de Ramen Para Dos validando con Zod, sanitizando HTML y extrayendo imagen', () => {
    const raw = [
      {
        id: 509022,
        date_gmt: '2026-12-15T19:00:19',
        link: 'https://ramenparados.com/lanzamientos-enero/',
        title: { rendered: 'Lanzamientos &amp; Novedades &#8217;27' },
        excerpt: {
          rendered:
            '<p>La editorial confirma <i>nuevo tomo</i>.<script>alert(1)</script>&hellip;</p>',
        },
        _embedded: {
          'wp:featuredmedia': [
            {
              source_url: 'https://ramenparados.com/wp-content/uploads/full.jpg',
              media_details: {
                sizes: {
                  medium_large: {
                    source_url: 'https://ramenparados.com/wp-content/uploads/medium-large.jpg',
                  },
                },
              },
            },
          ],
        },
      },
      {
        id: -1,
        link: 'javascript:alert(1)',
      },
    ];

    const items = mapRamenParaDosPosts(raw);
    expect(items).toHaveLength(1);
    expect(items[0]).toEqual({
      id: 'ramenparados:509022',
      title: 'Lanzamientos & Novedades ’27',
      url: 'https://ramenparados.com/lanzamientos-enero/',
      date: '2026-12-15T19:00:19.000Z',
      author: null,
      excerpt: 'La editorial confirma nuevo tomo.…',
      imageUrl: 'https://ramenparados.com/wp-content/uploads/medium-large.jpg',
      sourceId: 'ramenparados',
      sourceName: 'Ramen Para Dos',
      language: 'es',
      categories: ['Anime y Manga'],
    });
  });

  it('mapea respuesta de Anime News Network vía rss2json con fechas UTC exactas y sin miniatura', () => {
    const raw = {
      status: 'ok',
      items: [
        {
          title: 'Crunchyroll Announces Winter Schedule',
          pubDate: '2026-12-15 19:38:37',
          link: 'https://www.animenewsnetwork.com/news/2026-12-15/winter/.244816',
          guid: 'https://www.animenewsnetwork.com/cms/.244816',
          author: '',
          thumbnail: '',
          description: '<cite>Sekiro: No Defeat</cite>, <cite>Mashle</cite> and more',
          categories: ['Anime', 'News'],
        },
      ],
    };

    const items = mapAnnRss2JsonResponse(raw);
    expect(items).toHaveLength(1);
    expect(items[0]).toEqual({
      id: 'ann:https://www.animenewsnetwork.com/cms/.244816',
      title: 'Crunchyroll Announces Winter Schedule',
      url: 'https://www.animenewsnetwork.com/news/2026-12-15/winter/.244816',
      date: '2026-12-15T19:38:37.000Z',
      author: null,
      excerpt: 'Sekiro: No Defeat, Mashle and more',
      imageUrl: null,
      sourceId: 'ann',
      sourceName: 'Anime News Network',
      language: 'en',
      categories: ['Anime', 'News'],
    });
  });
});
