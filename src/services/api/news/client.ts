import {
  ApiError,
  RateLimitError,
  createAbortError,
  createTimeoutSignal,
  parseRetryAfterMs,
} from '@/services/api/rateLimiter';
import type {
  GeneralNewsFeedResult,
  GeneralNewsItem,
  GeneralNewsSourceFailure,
  NewsSourceId,
} from '@/types/news';
import {
  ANN_SOURCE,
  RAMEN_PARA_DOS_SOURCE,
  mapAnnRss2JsonResponse,
  mapRamenParaDosPosts,
} from './mapper';

export const NEWS_REQUEST_TIMEOUT_MS = 9_000;

export const RAMEN_PARA_DOS_API_URL =
  'https://ramenparados.com/wp-json/wp/v2/posts?per_page=15&_embed=wp:featuredmedia&_fields=id,date_gmt,link,title,excerpt,_links,_embedded';

export const ANN_RSS2JSON_API_URL =
  'https://api.rss2json.com/v1/api.json?rss_url=https%3A%2F%2Fwww.animenewsnetwork.com%2Fnews%2Frss.xml';

function normalizeUrlKey(url: string): string {
  return url.trim().toLowerCase().replace(/\/+$/, '');
}

async function fetchJsonWithTimeout(
  url: string,
  sourceName: string,
  signal?: AbortSignal,
): Promise<unknown> {
  const timeout = createTimeoutSignal(NEWS_REQUEST_TIMEOUT_MS, signal);

  try {
    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: timeout.signal,
    });

    if (response.status === 429) {
      throw new RateLimitError(
        'NEWS',
        `Límite de peticiones alcanzado en ${sourceName}.`,
        parseRetryAfterMs(response.headers.get('Retry-After')),
      );
    }

    if (!response.ok) {
      throw new ApiError(`Error al consultar ${sourceName} (${response.status}).`, {
        provider: 'NEWS',
        status: response.status,
        retryable: response.status >= 500,
      });
    }

    return (await response.json()) as unknown;
  } catch (error) {
    if (signal?.aborted) {
      throw createAbortError(signal);
    }
    if (timeout.didTimeout()) {
      throw new ApiError(`${sourceName} tardó demasiado en responder.`, {
        provider: 'NEWS',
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

async function fetchRamenParaDosNews(signal?: AbortSignal): Promise<GeneralNewsItem[]> {
  const raw = await fetchJsonWithTimeout(
    RAMEN_PARA_DOS_API_URL,
    RAMEN_PARA_DOS_SOURCE.name,
    signal,
  );
  return mapRamenParaDosPosts(raw);
}

async function fetchAnnNews(signal?: AbortSignal): Promise<GeneralNewsItem[]> {
  const raw = await fetchJsonWithTimeout(ANN_RSS2JSON_API_URL, ANN_SOURCE.name, signal);
  return mapAnnRss2JsonResponse(raw);
}

function deduplicateAndSortNews(items: readonly GeneralNewsItem[]): GeneralNewsItem[] {
  const seenIds = new Set<string>();
  const seenUrls = new Set<string>();
  const result: GeneralNewsItem[] = [];

  for (const item of items) {
    const urlKey = normalizeUrlKey(item.url);
    if (seenIds.has(item.id) || (urlKey && seenUrls.has(urlKey))) {
      continue;
    }
    seenIds.add(item.id);
    if (urlKey) {
      seenUrls.add(urlKey);
    }
    result.push(item);
  }

  return result.sort((a, b) => {
    const timeDiff = Date.parse(b.date) - Date.parse(a.date);
    if (Number.isFinite(timeDiff) && timeDiff !== 0) {
      return timeDiff;
    }
    return a.id.localeCompare(b.id);
  });
}

function buildSourceFailure(
  sourceId: NewsSourceId,
  sourceName: string,
  reason: unknown,
): GeneralNewsSourceFailure {
  return {
    sourceId,
    sourceName,
    isRateLimit: reason instanceof RateLimitError,
    message:
      reason instanceof Error && reason.message
        ? reason.message
        : `No se pudo conectar con ${sourceName}.`,
  };
}

/**
 * Fetches general anime/donghua/manga news from CORS-safe Spanish and international sources
 * in parallel with automatic partial degradation when one provider fails.
 */
export async function fetchGeneralNewsFeed(signal?: AbortSignal): Promise<GeneralNewsFeedResult> {
  if (signal?.aborted) {
    throw createAbortError(signal);
  }

  const sources: ReadonlyArray<{
    id: NewsSourceId;
    name: string;
    run: (abortSignal?: AbortSignal) => Promise<GeneralNewsItem[]>;
  }> = [
    { id: RAMEN_PARA_DOS_SOURCE.id, name: RAMEN_PARA_DOS_SOURCE.name, run: fetchRamenParaDosNews },
    { id: ANN_SOURCE.id, name: ANN_SOURCE.name, run: fetchAnnNews },
  ];

  const settled = await Promise.allSettled(sources.map((source) => source.run(signal)));

  if (signal?.aborted) {
    throw createAbortError(signal);
  }

  const collected: GeneralNewsItem[] = [];
  const failedSources: GeneralNewsSourceFailure[] = [];
  let succeededCount = 0;
  let firstError: unknown = null;

  settled.forEach((outcome, index) => {
    const source = sources[index]!;
    if (outcome.status === 'fulfilled') {
      succeededCount += 1;
      collected.push(...outcome.value);
      return;
    }

    if (firstError === null) {
      firstError = outcome.reason;
    }
    failedSources.push(buildSourceFailure(source.id, source.name, outcome.reason));
  });

  if (succeededCount === 0 && firstError !== null) {
    throw firstError;
  }

  return {
    items: deduplicateAndSortNews(collected),
    failedSources,
    fetchedAt: new Date().toISOString(),
  };
}
