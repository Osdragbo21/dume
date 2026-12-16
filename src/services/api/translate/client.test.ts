import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, RateLimitError, isAbortError } from '@/services/api/rateLimiter';
import {
  MAX_TRANSLATE_CHUNK_BYTES,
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

describe('translate client (MyMemory)', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('divide textos largos en bloques <= 450 bytes UTF-8 conservando párrafos y reconstruye la traducción', async () => {
    const encoder = new TextEncoder();
    const paragraph1 =
      'After defeating the Demon King, the elf mage Frieren begins a long journey across the northern lands. ' +
      'She recalls her old companions and visits towns where decades pass like days for her. ' +
      'Along the way she meets Fern and Stark, forming a quiet new party through winter forests and ancient ruins.';
    const paragraph2 = 'Every memory helps her understand the value of fleeting human lives.';
    const fullText = `${paragraph1}\n\n${paragraph2}`;

    const groups = splitTextIntoTranslationChunks(fullText, MAX_TRANSLATE_CHUNK_BYTES);
    expect(groups).toHaveLength(2);
    expect(groups[0]!.length).toBeGreaterThanOrEqual(1);
    for (const group of groups) {
      for (const chunk of group) {
        expect(encoder.encode(chunk).length).toBeLessThanOrEqual(MAX_TRANSLATE_CHUNK_BYTES);
      }
    }

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      const q = url.searchParams.get('q') ?? '';
      return makeJsonResponse({
        responseData: { translatedText: `[ES] ${q}` },
        responseStatus: '200',
        quotaFinished: false,
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const translated = await translateTextEnToEs(fullText);
    expect(translated).toContain('[ES] After defeating');
    expect(translated).toContain('\n\n[ES] Every memory');
    expect(hashTranslationText(fullText)).toBe(hashTranslationText(`  ${fullText}  `));
  });

  it('detecta MYMEMORY WARNING o quotaFinished y lanza RateLimitError sin dejar respuestas corruptas', async () => {
    const fetchMock = vi.fn(async () =>
      makeJsonResponse({
        responseData: {
          translatedText: 'MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS FOR TODAY.',
        },
        responseStatus: 200,
        quotaFinished: false,
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(translateTextEnToEs('Hello world.')).rejects.toBeInstanceOf(RateLimitError);
  });

  it('aplica timeout defensivo de 8 s y soporta cancelación por AbortSignal', async () => {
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
    await vi.advanceTimersByTimeAsync(TRANSLATE_TIMEOUT_MS + 50);
    await timeoutCheck;
    expect(vi.getTimerCount()).toBe(0);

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
    expect(vi.getTimerCount()).toBe(0);
  });
});
