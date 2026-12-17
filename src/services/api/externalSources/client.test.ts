import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  fetchExternalEpisodeSources,
  fetchExternalEpisodes,
  fetchExternalHealth,
  fetchExternalSearch,
} from './client';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('externalSources client', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('valida /api/health, /api/search y /api/episodes con Zod filtrando URLs no http/https', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        jsonResponse({
          ok: true,
          name: 'dume-sources',
          version: '1.2.0',
          providers: [
            { id: 'tioanime', name: 'TioAnime' },
            { id: 'animeflv', name: 'AnimeFLV' },
          ],
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          query: 'frieren',
          provider: 'tioanime',
          results: [
            {
              slug: 'sousou-no-frieren',
              title: 'Sousou no Frieren',
              type: 'TV',
              coverUrl: 'javascript:alert(1)',
              provider: 'tioanime',
            },
          ],
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          slug: 'sousou-no-frieren',
          provider: 'tioanime',
          episodes: [
            { number: 2, url: 'https://tioanime.test/ver/sousou-no-frieren-2' },
            { number: 1, url: 'ftp://inseguro.test/ep1' },
          ],
        }),
      );

    const health = await fetchExternalHealth('http://localhost:4000/');
    expect(health.ok).toBe(true);
    expect(health.providers).toHaveLength(2);
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      'http://localhost:4000/api/health',
      expect.objectContaining({ headers: { Accept: 'application/json' } }),
    );

    const search = await fetchExternalSearch('http://localhost:4000', 'frieren', 'tioanime');
    expect(search.results[0]?.coverUrl).toBeNull();

    const episodes = await fetchExternalEpisodes(
      'http://localhost:4000',
      'sousou-no-frieren',
      'tioanime',
    );
    expect(episodes.episodes).toEqual([
      { number: 1, url: null },
      { number: 2, url: 'https://tioanime.test/ver/sousou-no-frieren-2' },
    ]);
  });

  it('ordena las fuentes por priority ascendente y descarta URLs inseguras', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      jsonResponse({
        slug: 'frieren',
        episode: 1,
        provider: 'tioanime',
        sources: [
          {
            server: 'BackupEmbed',
            kind: 'embed',
            url: 'https://embed.test/2',
            language: 'SUB',
            priority: 3,
          },
          {
            server: 'Malicious',
            kind: 'embed',
            url: 'javascript:alert(1)',
            language: 'SUB',
            priority: 0,
          },
          {
            server: 'PrimaryHLS',
            kind: 'hls',
            url: 'https://cdn.test/1/master.m3u8',
            language: 'SUB',
            priority: 1,
          },
        ],
      }),
    );

    const result = await fetchExternalEpisodeSources(
      'http://localhost:4000',
      'frieren',
      1,
      'tioanime',
    );
    expect(result.sources.map((s) => s.server)).toEqual(['PrimaryHLS', 'BackupEmbed']);
  });

  it('maneja errores 502 del proveedor, caídas de red (status 0) y timeouts con AbortSignal', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(jsonResponse({}, 502));
    await expect(
      fetchExternalEpisodeSources('http://localhost:4000', 'frieren', 1, 'tioanime'),
    ).rejects.toMatchObject({
      provider: 'EXTERNAL_SOURCE',
      status: 502,
      retryable: true,
    });

    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(fetchExternalHealth('http://localhost:4000')).rejects.toMatchObject({
      provider: 'EXTERNAL_SOURCE',
      status: 0,
      retryable: true,
    });

    const controller = new AbortController();
    controller.abort();
    await expect(
      fetchExternalHealth('http://localhost:4000', controller.signal),
    ).rejects.toMatchObject({
      name: 'AbortError',
    });
  });

  it('rechaza payloads malformados con Zod', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(jsonResponse({ invalid: true }, 200));

    await expect(fetchExternalHealth('http://localhost:4000')).rejects.toMatchObject({
      provider: 'EXTERNAL_SOURCE',
      status: 502,
    });
  });

  it('respeta timeoutMs personalizado para modo nube vs local', async () => {
    vi.useFakeTimers();

    vi.spyOn(globalThis, 'fetch').mockImplementationOnce(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener(
            'abort',
            () => {
              const err = new Error('Timeout');
              err.name = 'AbortError';
              reject(err);
            },
            { once: true },
          );
        }),
    );

    const pending = fetchExternalHealth('https://cloud.example.com', undefined, 45_000);
    const rejection = expect(pending).rejects.toMatchObject({
      provider: 'EXTERNAL_SOURCE',
      status: 504,
      retryable: true,
    });

    await vi.advanceTimersByTimeAsync(45_000);
    await rejection;
  });
});
