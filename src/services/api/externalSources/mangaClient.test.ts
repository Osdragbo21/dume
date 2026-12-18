import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildMangaImageProxyUrl,
  fetchExternalMangaChapters,
  fetchExternalMangaPages,
  fetchExternalMangaSearch,
} from './mangaClient';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('mangaClient', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('construye URLs seguras para el proxy /api/manga/image y rechaza entradas inválidas', () => {
    expect(
      buildMangaImageProxyUrl(
        'https://sources.example.com/',
        'https://uploads.mangadex.org/data/hash/1.jpg',
        'mangadex',
      ),
    ).toBe(
      'https://sources.example.com/api/manga/image?url=https%3A%2F%2Fuploads.mangadex.org%2Fdata%2Fhash%2F1.jpg&provider=mangadex',
    );
    expect(
      buildMangaImageProxyUrl('https://sources.example.com', 'javascript:alert(1)', 'mangadex'),
    ).toBeNull();
    expect(
      buildMangaImageProxyUrl('ftp://bad.host', 'https://cdn.example.com/1.jpg', 'mangadex'),
    ).toBeNull();
  });

  it('valida /api/manga/search con la forma real de dume-sources y descarta coverUrl inseguros', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      jsonResponse({
        query: 'Chainsaw Man',
        provider: 'mangadex',
        results: [
          {
            slug: 'a77742b1-befd-49a4-bff5-1ad4e6b0ef7b',
            title: 'Chainsaw Man',
            coverUrl: 'https://uploads.mangadex.org/covers/a77742b1/cover.jpg.256.jpg',
            provider: 'mangadex',
            type: 'Manga',
          },
          {
            slug: 'unsafe-cover',
            title: 'Unsafe',
            coverUrl: 'ftp://inseguro.test/cover.jpg',
            provider: 'mangadex',
            type: 'Manga',
          },
        ],
      }),
    );

    const search = await fetchExternalMangaSearch(
      'http://localhost:4000',
      'Chainsaw Man',
      'mangadex',
    );
    expect(search.results).toEqual([
      {
        slug: 'a77742b1-befd-49a4-bff5-1ad4e6b0ef7b',
        title: 'Chainsaw Man',
        type: 'Manga',
        coverUrl: 'https://uploads.mangadex.org/covers/a77742b1/cover.jpg.256.jpg',
        provider: 'mangadex',
      },
      {
        slug: 'unsafe-cover',
        title: 'Unsafe',
        type: 'Manga',
        coverUrl: null,
        provider: 'mangadex',
      },
    ]);
  });

  it('valida /api/manga/chapters real de MangaDex y NovelCool (sin lang raíz y con language en cada capítulo)', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        jsonResponse({
          slug: 'a77742b1-befd-49a4-bff5-1ad4e6b0ef7b',
          provider: 'mangadex',
          chapters: [
            {
              id: 'd25a9217-7464-437c-a4fb-db924dac6096',
              number: 33.5,
              title: 'Entrevistas Tatsuki Fujimoto',
              language: 'es-la',
              volume: '4',
              pages: 27,
            },
            {
              id: '52a066fc-8de9-47df-ad11-2089d89e7e26',
              number: 1,
              title: 'Perro y Motosierra',
              language: 'es-la',
              volume: '1',
              pages: 58,
            },
            {
              id: 'ddcadf85-90c6-48c0-b175-1b11338dc55e',
              number: 232,
              language: 'es-la',
              volume: null,
              pages: 34,
            },
          ],
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          slug: 'Naruto',
          provider: 'novelcool',
          chapters: [
            {
              id: 'Cap-tulo-694-5/2722704',
              number: 694.5,
              title: 'Capítulo 694.5',
              language: 'es',
              url: 'javascript:alert(1)',
            },
            {
              id: 'Cap-tulo-0/2721446',
              number: 0,
              title: 'Capítulo 0',
              language: 'es',
              url: 'https://es.novelcool.com/chapter/Cap-tulo-0/2721446/',
            },
          ],
        }),
      );

    const mangadexChapters = await fetchExternalMangaChapters(
      'http://localhost:4000',
      'a77742b1-befd-49a4-bff5-1ad4e6b0ef7b',
      'mangadex',
      'es-la',
    );
    expect(mangadexChapters.lang).toBe('es-la');
    expect(mangadexChapters.chapters.map((c) => c.number)).toEqual([1, 33.5, 232]);
    expect(mangadexChapters.chapters[1]).toEqual({
      id: 'd25a9217-7464-437c-a4fb-db924dac6096',
      number: 33.5,
      label: '33.5',
      title: 'Entrevistas Tatsuki Fujimoto',
      lang: 'es-la',
      volume: '4',
      pages: 27,
      publishedAt: null,
    });
    expect(mangadexChapters.chapters[2]).toEqual({
      id: 'ddcadf85-90c6-48c0-b175-1b11338dc55e',
      number: 232,
      label: '232',
      title: null,
      lang: 'es-la',
      volume: null,
      pages: 34,
      publishedAt: null,
    });

    const novelcoolChapters = await fetchExternalMangaChapters(
      'http://localhost:4000',
      'Naruto',
      'novelcool',
      'es',
    );
    expect(novelcoolChapters.lang).toBe('es');
    expect(novelcoolChapters.chapters).toEqual([
      {
        id: 'Cap-tulo-0/2721446',
        number: 0,
        label: '0',
        title: 'Capítulo 0',
        lang: 'es',
        pages: null,
        publishedAt: null,
        url: 'https://es.novelcool.com/chapter/Cap-tulo-0/2721446/',
      },
      {
        id: 'Cap-tulo-694-5/2722704',
        number: 694.5,
        label: '694.5',
        title: 'Capítulo 694.5',
        lang: 'es',
        pages: null,
        publishedAt: null,
      },
    ]);
  });

  it('valida /api/manga/pages real de MangaDex y NovelCool (índices 1-based, proxy y codificación %2F)', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        jsonResponse({
          chapterId: '52a066fc-8de9-47df-ad11-2089d89e7e26',
          provider: 'mangadex',
          pages: [
            {
              index: 2,
              url: 'https://cmdxd98sb0x3yprd.mangadex.network/data/hash/2.png',
              requiresProxy: true,
            },
            {
              index: 1,
              url: 'javascript:alert(1)',
              requiresProxy: false,
            },
            {
              index: 1,
              url: 'https://cmdxd98sb0x3yprd.mangadex.network/data/hash/1.jpg',
              requiresProxy: false,
            },
          ],
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          chapterId: 'Cap-tulo-1/2721447',
          provider: 'novelcool',
          pages: [
            {
              index: 1,
              url: 'https://es3.movietop.cc/es_manga/49/113/199319/page1.webp?acc=abc&exp=1797806346',
              requiresProxy: false,
            },
            {
              index: 2,
              url: 'https://es2.movietop.cc/es_manga/49/113/199319/page2.webp?acc=def&exp=1797806346',
              requiresProxy: false,
            },
          ],
        }),
      );

    const mangadexPages = await fetchExternalMangaPages(
      'http://localhost:4000',
      '52a066fc-8de9-47df-ad11-2089d89e7e26',
      'mangadex',
    );
    expect(mangadexPages.pages).toEqual([
      {
        index: 1,
        url: 'https://cmdxd98sb0x3yprd.mangadex.network/data/hash/1.jpg',
        requiresProxy: false,
      },
      {
        index: 2,
        url: 'https://cmdxd98sb0x3yprd.mangadex.network/data/hash/2.png',
        requiresProxy: true,
      },
    ]);

    const novelcoolPages = await fetchExternalMangaPages(
      'http://localhost:4000',
      'Cap-tulo-1/2721447',
      'novelcool',
    );
    expect(fetchSpy).toHaveBeenNthCalledWith(
      2,
      'http://localhost:4000/api/manga/pages?chapterId=Cap-tulo-1%2F2721447&provider=novelcool',
      expect.any(Object),
    );
    expect(novelcoolPages.pages).toEqual([
      {
        index: 1,
        url: 'https://es3.movietop.cc/es_manga/49/113/199319/page1.webp?acc=abc&exp=1797806346',
        requiresProxy: false,
      },
      {
        index: 2,
        url: 'https://es2.movietop.cc/es_manga/49/113/199319/page2.webp?acc=def&exp=1797806346',
        requiresProxy: false,
      },
    ]);
  });
});
