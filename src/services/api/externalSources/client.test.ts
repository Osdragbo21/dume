import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  fetchExternalDiagnostics,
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

  it('prioriza fuentes directas hls/mp4 por encima de embed independientemente de priority y descarta URLs inseguras', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      jsonResponse({
        slug: 'frieren',
        episode: 1,
        provider: 'tioanime',
        sources: [
          {
            server: 'TopPriorityEmbed',
            kind: 'embed',
            url: 'https://embed.test/1',
            language: 'SUB',
            priority: 1,
          },
          {
            server: 'Malicious',
            kind: 'embed',
            url: 'javascript:alert(1)',
            language: 'SUB',
            priority: 0,
          },
          {
            server: 'SecondaryMP4',
            kind: 'mp4',
            url: 'https://cdn.test/1/video.mp4',
            language: 'SUB',
            priority: 5,
          },
          {
            server: 'PrimaryHLS',
            kind: 'hls',
            url: 'https://cdn.test/1/master.m3u8',
            language: 'SUB',
            priority: 3,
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
    expect(result.sources.map((s) => s.server)).toEqual([
      'PrimaryHLS',
      'SecondaryMP4',
      'TopPriorityEmbed',
    ]);
  });

  it('valida /api/health con capacidades opcionales y /api/diagnostics incluyendo maintenance y fallback 404', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        jsonResponse({
          ok: true,
          name: 'dume-sources',
          version: '1.3.0',
          providers: [
            {
              id: 'tioanime',
              name: 'TioAnime',
              status: 'ok',
              languages: ['SUB'],
              supportsDonghua: true,
            },
            {
              id: 'latanime',
              name: 'LatAnime',
              status: 'maintenance',
              languages: ['SUB', 'DUB'],
              supportsDonghua: false,
            },
          ],
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          ok: true,
          checkedAt: '2026-12-18T12:00:00.000Z',
          providers: [
            { id: 'tioanime', name: 'TioAnime', status: 'ok', httpStatus: 200, latencyMs: 120 },
            { id: 'animeflv', name: 'AnimeFLV', status: 'blocked', httpStatus: 403, latencyMs: 85 },
            {
              id: 'jkanime',
              name: 'JKAnime',
              status: 'timeout',
              httpStatus: null,
              latencyMs: 9000,
            },
            {
              id: 'latanime',
              name: 'LatAnime',
              status: 'maintenance',
              httpStatus: 503,
              latencyMs: 40,
            },
          ],
        }),
      )
      .mockResolvedValueOnce(jsonResponse({ error: 'Not Found' }, 404));

    const health = await fetchExternalHealth('http://localhost:4000');
    expect(health.providers[0]).toEqual({
      id: 'tioanime',
      name: 'TioAnime',
      status: 'ok',
      languages: ['SUB'],
      supportsDonghua: true,
    });
    expect(health.providers[1]?.status).toBe('maintenance');

    const diagnostics = await fetchExternalDiagnostics('http://localhost:4000');
    expect(diagnostics?.providers.map((p) => `${p.id}:${p.status}`)).toEqual([
      'tioanime:ok',
      'animeflv:blocked',
      'jkanime:timeout',
      'latanime:maintenance',
    ]);

    const fallback404 = await fetchExternalDiagnostics('http://localhost:4000');
    expect(fallback404).toBeNull();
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
