import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, RateLimitError, isAbortError } from '@/services/api/rateLimiter';
import {
  MAX_TRANSLATION_CACHE_ENTRIES,
  TRANSLATION_CACHE_TTL_MS,
  clearTranslationCache,
  getCachedTranslation,
  setCachedTranslation,
} from './cache';
import {
  GOOGLE_TRANSLATE_GTX_URL,
  MAX_TRANSLATE_CHUNK_BYTES,
  MYMEMORY_API_URL,
  TRANSLATE_TIMEOUT_MS,
  hashTranslationText,
  splitTextIntoTranslationChunks,
  translateTextEnToEs,
} from './client';

function makeJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('translate client (Google GTX -> MyMemory fallback) & cache', () => {
  beforeEach(() => {
    clearTranslationCache();
  });

  afterEach(() => {
    clearTranslationCache();
    vi.restoreAllMocks();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('usa Google Translate GTX primero tolerando campos extra/null y conserva párrafos', async () => {
    const paragraph1 = 'After defeating the Demon King, Frieren travels north.';
    const paragraph2 = 'She seeks to understand human hearts.';
    const fullText = `${paragraph1}\n\n${paragraph2}`;

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      expect(url.origin + url.pathname).toBe(GOOGLE_TRANSLATE_GTX_URL);
      const q = url.searchParams.get('q') ?? '';
      return makeJsonResponse([[[`[ES] ${q}`, q, null, null, 10], null], null, 'en', null, null]);
    });
    vi.stubGlobal('fetch', fetchMock);

    const translated = await translateTextEnToEs(fullText);
    expect(translated).toBe(
      '[ES] After defeating the Demon King, Frieren travels north.\n\n[ES] She seeks to understand human hearts.',
    );
    expect(hashTranslationText(fullText)).toBe(hashTranslationText(`  ${fullText}  `));
  });

  it('cae a MyMemory si Google GTX falla, respetando chunking <= 450 bytes y RateLimitError', async () => {
    const encoder = new TextEncoder();
    const paragraph1 =
      'After defeating the Demon King, the elf mage Frieren begins a long journey across the northern lands. ' +
      'She recalls her old companions and visits towns where decades pass like days for her. ' +
      'Along the way she meets Fern and Stark, forming a quiet new party through winter forests and ancient ruins.';
    const paragraph2 = 'Every memory helps her understand the value of fleeting human lives.';
    const fullText = `${paragraph1}\n\n${paragraph2}`;

    const groups = splitTextIntoTranslationChunks(fullText, MAX_TRANSLATE_CHUNK_BYTES);
    expect(groups).toHaveLength(2);
    for (const group of groups) {
      for (const chunk of group) {
        expect(encoder.encode(chunk).length).toBeLessThanOrEqual(MAX_TRANSLATE_CHUNK_BYTES);
      }
    }

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      if (url.origin + url.pathname === GOOGLE_TRANSLATE_GTX_URL) {
        return makeJsonResponse({ error: 'blocked' }, 503);
      }
      expect(url.origin + url.pathname).toBe(MYMEMORY_API_URL);
      const q = url.searchParams.get('q') ?? '';
      return makeJsonResponse({
        responseData: { translatedText: `[MM] ${q}` },
        responseStatus: '200',
        quotaFinished: false,
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const translated = await translateTextEnToEs(fullText);
    expect(translated).toContain('[MM] After defeating');
    expect(translated).toContain('\n\n[MM] Every memory');

    const rateLimitMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      if (url.origin + url.pathname === GOOGLE_TRANSLATE_GTX_URL) {
        throw new Error('Network error');
      }
      return makeJsonResponse({
        responseData: {
          translatedText: 'MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS FOR TODAY.',
        },
        responseStatus: 200,
        quotaFinished: false,
      });
    });
    vi.stubGlobal('fetch', rateLimitMock);

    await expect(translateTextEnToEs('Hello world.')).rejects.toBeInstanceOf(RateLimitError);
  });

  it('aplica timeout defensivo de 8 s y aborta sin activar fallback', async () => {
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

    const timedOutPromise = translateTextEnToEs('Short synopsis.');
    const timeoutCheck = expect(timedOutPromise).rejects.toMatchObject({
      name: 'ApiError',
      provider: 'TRANSLATE',
      status: 504,
    });
    await vi.advanceTimersByTimeAsync(TRANSLATE_TIMEOUT_MS * 2 + 100);
    await timeoutCheck;
    expect(vi.getTimerCount()).toBe(0);

    fetchMock.mockClear();
    const controller = new AbortController();
    const abortedPromise = translateTextEnToEs('Another synopsis.', controller.signal);
    await vi.advanceTimersByTimeAsync(500);
    controller.abort();

    try {
      await abortedPromise;
      expect.fail('Debió abortar');
    } catch (error) {
      expect(isAbortError(error)).toBe(true);
      expect(error).not.toBeInstanceOf(ApiError);
    }
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('persiste traducciones en cache local con TTL, evicción acotada y tolerancia a QuotaExceededError', () => {
    const baseTime = 1_700_000_000_000;
    setCachedTranslation('ANIME:1:hash', 'Sinopsis guardada', baseTime);
    expect(getCachedTranslation('ANIME:1:hash', baseTime + 1_000)).toBe('Sinopsis guardada');
    expect(
      getCachedTranslation('ANIME:1:hash', baseTime + TRANSLATION_CACHE_TTL_MS + 1),
    ).toBeNull();

    for (let i = 0; i < MAX_TRANSLATION_CACHE_ENTRIES + 5; i += 1) {
      setCachedTranslation(`ANIME:${i}:hash`, `Texto ${i}`, baseTime + i * 10);
    }
    expect(getCachedTranslation('ANIME:0:hash', baseTime + 2_000)).toBeNull();
    expect(
      getCachedTranslation(`ANIME:${MAX_TRANSLATION_CACHE_ENTRIES + 4}:hash`, baseTime + 2_000),
    ).toBe(`Texto ${MAX_TRANSLATION_CACHE_ENTRIES + 4}`);

    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('QuotaExceededError', 'QuotaExceededError');
    });
    expect(() => setCachedTranslation('ANIME:safe:hash', 'Sinopsis segura')).not.toThrow();
  });
});
