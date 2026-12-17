import { z } from 'zod';
import { sanitizeHtmlToExcerpt } from '@/lib/sanitizeText';
import {
  ApiError,
  RateLimitError,
  createAbortError,
  createTimeoutSignal,
  isAbortError,
} from '@/services/api/rateLimiter';

export const GOOGLE_TRANSLATE_GTX_URL = 'https://translate.googleapis.com/translate_a/single';
export const MYMEMORY_API_URL = 'https://api.mymemory.translated.net/get';
export const TRANSLATE_TIMEOUT_MS = 8_000;
export const MAX_GTX_CHUNK_BYTES = 1_500;
export const MAX_TRANSLATE_CHUNK_BYTES = 450;

const utf8Encoder = new TextEncoder();

const googleGtxSegmentSchema = z.tuple([z.string()]).rest(z.unknown());

const googleGtxResponseSchema = z
  .tuple([z.array(z.union([googleGtxSegmentSchema, z.null()])).min(1)])
  .rest(z.unknown());

const myMemoryResponseSchema = z.object({
  responseData: z.object({
    translatedText: z.string(),
  }),
  responseStatus: z.coerce.number(),
  quotaFinished: z.boolean().nullish(),
  responseDetails: z.string().nullish(),
});

function utf8ByteLength(value: string): number {
  return utf8Encoder.encode(value).length;
}

/**
 * Generates a compact deterministic hash + byte length key for translation cache entries.
 */
export function hashTranslationText(text: string): string {
  const normalized = text.trim();
  let hash = 0x811c9dc5;
  for (let i = 0; i < normalized.length; i += 1) {
    hash ^= normalized.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `${(hash >>> 0).toString(16)}-${normalized.length}`;
}

function splitOversizedSegment(segment: string, maxBytes: number): string[] {
  const words = segment.split(/\s+/).filter(Boolean);
  const parts: string[] = [];
  let current = '';

  for (const word of words) {
    if (utf8ByteLength(word) > maxBytes) {
      if (current) {
        parts.push(current);
        current = '';
      }
      let slice = '';
      for (const char of word) {
        const nextSlice = slice + char;
        if (utf8ByteLength(nextSlice) > maxBytes && slice) {
          parts.push(slice);
          slice = char;
        } else {
          slice = nextSlice;
        }
      }
      if (slice) {
        current = slice;
      }
      continue;
    }

    const candidate = current ? `${current} ${word}` : word;
    if (utf8ByteLength(candidate) <= maxBytes) {
      current = candidate;
    } else {
      parts.push(current);
      current = word;
    }
  }

  if (current) {
    parts.push(current);
  }

  return parts;
}

/**
 * Splits multi-paragraph text into paragraph groups whose individual chunks
 * never exceed `maxBytes` UTF-8 bytes (preserving sentence boundaries when possible).
 */
export function splitTextIntoTranslationChunks(
  text: string,
  maxBytes = MAX_TRANSLATE_CHUNK_BYTES,
): string[][] {
  const safeMaxBytes = Math.max(64, maxBytes);
  const paragraphs = text
    .replace(/\r\n?/g, '\n')
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.replace(/\s*\n\s*/g, ' ').trim())
    .filter(Boolean);

  return paragraphs.map((paragraph) => {
    const sentences = paragraph
      .split(/(?<=[.!?…])\s+/)
      .map((sentence) => sentence.trim())
      .filter(Boolean);

    const chunks: string[] = [];
    let current = '';

    for (const sentence of sentences) {
      if (utf8ByteLength(sentence) > safeMaxBytes) {
        if (current) {
          chunks.push(current);
          current = '';
        }
        chunks.push(...splitOversizedSegment(sentence, safeMaxBytes));
        continue;
      }

      const candidate = current ? `${current} ${sentence}` : sentence;
      if (utf8ByteLength(candidate) <= safeMaxBytes) {
        current = candidate;
      } else {
        chunks.push(current);
        current = sentence;
      }
    }

    if (current) {
      chunks.push(current);
    }

    return chunks;
  });
}

async function translateGoogleGtxChunk(chunk: string, signal?: AbortSignal): Promise<string> {
  if (signal?.aborted) {
    throw createAbortError(signal);
  }

  const params = new URLSearchParams({
    client: 'gtx',
    sl: 'en',
    tl: 'es',
    dt: 't',
    q: chunk,
  });
  const url = `${GOOGLE_TRANSLATE_GTX_URL}?${params.toString()}`;
  const timeout = createTimeoutSignal(TRANSLATE_TIMEOUT_MS, signal);

  try {
    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: timeout.signal,
    });

    if (response.status === 429) {
      throw new RateLimitError('TRANSLATE', 'Límite temporal en Google Translate GTX.');
    }

    if (!response.ok) {
      throw new ApiError(`Error en Google Translate GTX (${response.status}).`, {
        provider: 'TRANSLATE',
        status: response.status,
        retryable: response.status >= 500,
      });
    }

    const rawJson = (await response.json()) as unknown;
    const parsed = googleGtxResponseSchema.parse(rawJson);
    const joined = parsed[0]
      .filter((segment): segment is [string, ...unknown[]] => segment !== null)
      .map((segment) => segment[0])
      .join('')
      .trim();

    if (!joined) {
      throw new ApiError('Respuesta vacía de Google Translate GTX.', {
        provider: 'TRANSLATE',
        status: 502,
        retryable: true,
      });
    }

    const sanitized = sanitizeHtmlToExcerpt(joined);
    return sanitized || joined;
  } catch (error) {
    if (signal?.aborted) {
      throw createAbortError(signal);
    }
    if (timeout.didTimeout()) {
      throw new ApiError('Google Translate GTX tardó demasiado en responder.', {
        provider: 'TRANSLATE',
        status: 504,
        retryable: true,
        cause: error,
      });
    }
    throw error;
  } finally {
    timeout.cleanup();
  }
}

async function translateMyMemoryChunk(chunk: string, signal?: AbortSignal): Promise<string> {
  if (signal?.aborted) {
    throw createAbortError(signal);
  }

  const params = new URLSearchParams({
    q: chunk,
    langpair: 'en|es',
  });
  const url = `${MYMEMORY_API_URL}?${params.toString()}`;
  const timeout = createTimeoutSignal(TRANSLATE_TIMEOUT_MS, signal);

  try {
    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: timeout.signal,
    });

    if (response.status === 429) {
      throw new RateLimitError(
        'TRANSLATE',
        'Límite temporal alcanzado en el servicio de traducción.',
      );
    }

    if (!response.ok) {
      throw new ApiError(`Error de traducción (${response.status}).`, {
        provider: 'TRANSLATE',
        status: response.status,
        retryable: response.status >= 500,
      });
    }

    const rawJson = (await response.json()) as unknown;
    const parsed = myMemoryResponseSchema.parse(rawJson);

    if (
      parsed.quotaFinished === true ||
      parsed.responseStatus === 429 ||
      /MYMEMORY WARNING/i.test(parsed.responseData.translatedText)
    ) {
      throw new RateLimitError(
        'TRANSLATE',
        'Se alcanzó temporalmente el límite diario de traducción gratuita.',
      );
    }

    if (parsed.responseStatus !== 200) {
      throw new ApiError(
        parsed.responseDetails?.trim() ||
          `Respuesta inesperada de traducción (${parsed.responseStatus}).`,
        {
          provider: 'TRANSLATE',
          status: parsed.responseStatus,
          retryable: parsed.responseStatus >= 500,
        },
      );
    }

    const sanitized = sanitizeHtmlToExcerpt(parsed.responseData.translatedText);
    return sanitized || parsed.responseData.translatedText.trim();
  } catch (error) {
    if (signal?.aborted) {
      throw createAbortError(signal);
    }
    if (timeout.didTimeout()) {
      throw new ApiError('El servicio de traducción tardó demasiado en responder.', {
        provider: 'TRANSLATE',
        status: 504,
        retryable: true,
        cause: error,
      });
    }
    throw error;
  } finally {
    timeout.cleanup();
  }
}

async function runChunkedParagraphTranslator(
  text: string,
  maxBytes: number,
  translateChunk: (chunk: string, signal?: AbortSignal) => Promise<string>,
  signal?: AbortSignal,
): Promise<string> {
  const paragraphChunks = splitTextIntoTranslationChunks(text, maxBytes);
  const translatedParagraphs: string[] = [];

  for (const chunks of paragraphChunks) {
    const translatedChunks: string[] = [];
    for (const chunk of chunks) {
      if (signal?.aborted) {
        throw createAbortError(signal);
      }
      const translated = await translateChunk(chunk, signal);
      translatedChunks.push(translated);
    }
    translatedParagraphs.push(translatedChunks.join(' ').trim());
  }

  return translatedParagraphs.filter(Boolean).join('\n\n');
}

/**
 * Translates English synopses to Spanish using a resilient fallback chain:
 * 1) Google Translate GTX (`client=gtx`) with paragraph-preserving chunking.
 * 2) MyMemory API as fallback if the primary endpoint fails.
 */
export async function translateTextEnToEs(text: string, signal?: AbortSignal): Promise<string> {
  const trimmed = text.trim();
  if (!trimmed) {
    return '';
  }

  try {
    return await runChunkedParagraphTranslator(
      trimmed,
      MAX_GTX_CHUNK_BYTES,
      translateGoogleGtxChunk,
      signal,
    );
  } catch (error) {
    if (isAbortError(error) || signal?.aborted) {
      throw error;
    }

    return runChunkedParagraphTranslator(
      trimmed,
      MAX_TRANSLATE_CHUNK_BYTES,
      translateMyMemoryChunk,
      signal,
    );
  }
}
