import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, isAbortError } from '@/services/api/rateLimiter';
import { JIKAN_REQUEST_TIMEOUT_MS, fetchAnimeThemes, fetchJikanEpisodes } from './client';

function makeAbortListeningFetchMock() {
  return vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
    return new Promise<Response>((_resolve, reject) => {
      const signal = init?.signal;
      if (signal?.aborted) {
        const err = new Error('Aborted');
        err.name = 'AbortError';
        reject(err);
        return;
      }
      signal?.addEventListener(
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
}

describe('jikan client defensive timeout', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('aborta con ApiError 504 tras el timeout defensivo y limpia timers pendientes', async () => {
    vi.useFakeTimers();
    const fetchMock = makeAbortListeningFetchMock();
    vi.stubGlobal('fetch', fetchMock);

    const requestPromise = fetchJikanEpisodes(52991, 1);
    const assertion = expect(requestPromise).rejects.toMatchObject({
      name: 'ApiError',
      provider: 'JIKAN',
      status: 504,
      retryable: true,
    });

    await vi.advanceTimersByTimeAsync(JIKAN_REQUEST_TIMEOUT_MS + 50);
    await assertion;
    expect(vi.getTimerCount()).toBe(0);
  });

  it('propaga AbortError cuando se cancela por AbortSignal externo y limpia el timeout', async () => {
    vi.useFakeTimers();
    const fetchMock = makeAbortListeningFetchMock();
    vi.stubGlobal('fetch', fetchMock);

    const controller = new AbortController();
    const requestPromise = fetchJikanEpisodes(52991, 1, controller.signal);

    await vi.advanceTimersByTimeAsync(1_000);
    controller.abort();

    try {
      await requestPromise;
      expect.fail('Debió lanzar AbortError');
    } catch (error) {
      expect(isAbortError(error)).toBe(true);
      expect(error).not.toBeInstanceOf(ApiError);
    }

    expect(vi.getTimerCount()).toBe(0);
  });

  it('fetchAnimeThemes consulta /anime/{malId}/themes bajo demanda y maneja 404 y malId null', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    expect(await fetchAnimeThemes(null)).toEqual({ openings: [], endings: [] });
    expect(fetchMock).not.toHaveBeenCalled();

    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            openings: ['1: "Yuusha" by YOASOBI', '  '],
            endings: ['1: "Anytime Anywhere" by milet'],
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const themes = await fetchAnimeThemes(52991);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toContain('/anime/52991/themes');
    expect(themes).toEqual({
      openings: ['1: "Yuusha" by YOASOBI'],
      endings: ['1: "Anytime Anywhere" by milet'],
    });

    fetchMock.mockResolvedValueOnce(new Response(null, { status: 404 }));
    expect(await fetchAnimeThemes(999999)).toEqual({ openings: [], endings: [] });
  });
});
