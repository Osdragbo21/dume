import { afterEach, describe, expect, it, vi } from 'vitest';
import { RateLimitError, isAbortError } from '@/services/api/rateLimiter';
import {
  ANN_RSS2JSON_API_URL,
  NEWS_REQUEST_TIMEOUT_MS,
  RAMEN_PARA_DOS_API_URL,
  fetchGeneralNewsFeed,
} from './client';

function makeJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('news client', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('consulta Ramen Para Dos ligero (_fields/per_page=15) + ANN, deduplica URLs y ordena por UTC desc', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === RAMEN_PARA_DOS_API_URL) {
        return makeJsonResponse([
          {
            id: 1,
            date_gmt: '2026-12-15T18:00:00',
            link: 'https://ramenparados.com/noticia-es/',
            title: { rendered: 'Noticia en español' },
            excerpt: { rendered: '<p>Detalle ES</p>' },
          },
        ]);
      }
      if (url === ANN_RSS2JSON_API_URL) {
        return makeJsonResponse({
          status: 'ok',
          items: [
            {
              title: 'Breaking ANN News',
              pubDate: '2026-12-15 19:30:00',
              link: 'https://www.animenewsnetwork.com/news/breaking',
              guid: 'ann-1',
              description: 'Latest update',
              categories: ['Anime'],
            },
            {
              title: 'Duplicada por URL',
              pubDate: '2026-12-15 17:00:00',
              link: 'HTTPS://RAMENPARADOS.COM/NOTICIA-ES',
              guid: 'ann-dup',
              description: 'Dup',
            },
          ],
        });
      }
      throw new Error(`Unexpected URL: ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await fetchGeneralNewsFeed();

    expect(RAMEN_PARA_DOS_API_URL).toContain('per_page=15');
    expect(RAMEN_PARA_DOS_API_URL).toContain(
      '_fields=id,date_gmt,link,title,excerpt,_links,_embedded',
    );
    expect(result.failedSources).toEqual([]);
    expect(result.items.map((item) => item.id)).toEqual(['ann:ann-1', 'ramenparados:1']);
  });

  it('aplica degradación parcial cuando falla una de las dos fuentes', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === RAMEN_PARA_DOS_API_URL) {
        return makeJsonResponse([
          {
            id: 10,
            date_gmt: '2026-12-15T15:00:00',
            link: 'https://ramenparados.com/solo-es/',
            title: { rendered: 'Solo Ramen Para Dos disponible' },
            excerpt: { rendered: '<p>Contenido ES</p>' },
          },
        ]);
      }
      return makeJsonResponse({ error: 'Upstream down' }, 502);
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await fetchGeneralNewsFeed();

    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.sourceId).toBe('ramenparados');
    expect(result.failedSources).toHaveLength(1);
    expect(result.failedSources[0]?.sourceId).toBe('ann');
  });

  it('lanza error cuando todas las fuentes fallan y conserva RateLimitError', async () => {
    const fetchMock = vi.fn(async () => makeJsonResponse({}, 429));
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchGeneralNewsFeed()).rejects.toBeInstanceOf(RateLimitError);
  });

  it('cancela limpiamente por AbortSignal y limpia timers de timeout', async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener(
          'abort',
          () => {
            const err = new Error('Aborted');
            err.name = 'AbortError';
            reject(err);
          },
          { once: true },
        );
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const controller = new AbortController();
    const pending = fetchGeneralNewsFeed(controller.signal);

    await vi.advanceTimersByTimeAsync(500);
    controller.abort();

    try {
      await pending;
      expect.fail('Debió lanzar AbortError');
    } catch (error) {
      expect(isAbortError(error)).toBe(true);
    }

    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(NEWS_REQUEST_TIMEOUT_MS);
    expect(vi.getTimerCount()).toBe(0);
  });
});
