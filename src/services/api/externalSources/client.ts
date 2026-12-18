import { z } from 'zod';
import { EXTERNAL_SOURCE_TIMEOUTS, normalizeExternalBaseUrl } from '@/config/externalSourcePresets';
import { ApiError, createAbortError, createTimeoutSignal } from '@/services/api/rateLimiter';
import type {
  ExternalDiagnosticsResponse,
  ExternalEpisodesResponse,
  ExternalHealthResponse,
  ExternalSearchResponse,
  ExternalSourceKind,
  ExternalSourcesResponse,
} from '@/types/externalSource';

export const EXTERNAL_SOURCE_TIMEOUT_MS: number = EXTERNAL_SOURCE_TIMEOUTS.local;
export const EXTERNAL_SOURCE_CLOUD_TIMEOUT_MS: number = EXTERNAL_SOURCE_TIMEOUTS.cloud;

export function parseSafeHttpUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl) {
    return null;
  }
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    if (parsed.username || parsed.password) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

const providerInfoSchema = z.object({
  id: z.string().trim().min(1),
  name: z.string().trim().min(1),
  status: z.enum(['ok', 'degraded', 'maintenance']).optional(),
  languages: z.array(z.enum(['SUB', 'DUB'])).optional(),
  supportsDonghua: z.boolean().optional(),
});

const mangaProviderInfoSchema = z.object({
  id: z.string().trim().min(1),
  name: z.string().trim().min(1),
  status: z.enum(['ok', 'degraded', 'maintenance']).optional(),
  languages: z.array(z.string().trim().min(1)).optional(),
});

const healthResponseSchema = z.object({
  ok: z.boolean(),
  name: z.string().trim().min(1),
  version: z.string().trim().min(1),
  providers: z.array(providerInfoSchema),
  mangaProviders: z.array(mangaProviderInfoSchema).optional(),
});

const diagnosticStatusSchema = z.enum(['ok', 'blocked', 'timeout', 'maintenance', 'error']);

const providerDiagnosticSchema = z.object({
  id: z.string().trim().min(1),
  name: z.string().trim().min(1),
  status: diagnosticStatusSchema,
  httpStatus: z.coerce.number().int().nonnegative().nullable().optional().default(null),
  latencyMs: z.coerce.number().nonnegative().nullable().optional().default(null),
  message: z.string().nullable().optional(),
});

const diagnosticsResponseSchema = z.object({
  ok: z.boolean().optional().default(true),
  checkedAt: z.string().optional(),
  providers: z.array(providerDiagnosticSchema),
});

const searchItemSchema = z.object({
  slug: z.string().trim().min(1),
  title: z.string().trim().min(1),
  type: z.string().optional().default(''),
  coverUrl: z.string().nullable().optional(),
  provider: z.string().trim().min(1),
});

const searchResponseSchema = z.object({
  query: z.string(),
  provider: z.string().trim().min(1),
  results: z.array(searchItemSchema),
});

const episodeItemSchema = z.object({
  number: z.coerce.number().finite().positive(),
  url: z.string().nullable().optional(),
});

const episodesResponseSchema = z.object({
  slug: z.string().trim().min(1),
  provider: z.string().trim().min(1),
  episodes: z.array(episodeItemSchema),
});

const videoSourceSchema = z.object({
  server: z.string().trim().min(1),
  kind: z.enum(['hls', 'mp4', 'embed']),
  url: z.string(),
  language: z.enum(['SUB', 'DUB']),
  priority: z.coerce.number().finite(),
});

const sourcesResponseSchema = z.object({
  slug: z.string().trim().min(1),
  episode: z.coerce.number().finite().nonnegative(),
  provider: z.string().trim().min(1),
  sources: z.array(videoSourceSchema),
});

export async function externalSourceFetchJson(
  baseUrl: string,
  path: string,
  signal?: AbortSignal,
  timeoutMs: number = EXTERNAL_SOURCE_TIMEOUT_MS,
): Promise<unknown> {
  const normalizedBase = normalizeExternalBaseUrl(baseUrl);
  if (!normalizedBase) {
    throw new ApiError('La URL del proveedor externo no es válida.', {
      provider: 'EXTERNAL_SOURCE',
      status: 400,
      retryable: false,
    });
  }

  if (signal?.aborted) {
    throw createAbortError(signal);
  }

  const timeout = createTimeoutSignal(timeoutMs, signal);

  try {
    const response = await fetch(`${normalizedBase}${path}`, {
      headers: { Accept: 'application/json' },
      signal: timeout.signal,
    });

    if (!response.ok) {
      if (response.status === 502 || response.status === 504) {
        throw new ApiError(
          `El proveedor externo respondió con error ${response.status}. Puedes reintentar o cambiar de proveedor.`,
          {
            provider: 'EXTERNAL_SOURCE',
            status: response.status,
            retryable: true,
          },
        );
      }

      throw new ApiError(`Error del microservicio de video (${response.status}).`, {
        provider: 'EXTERNAL_SOURCE',
        status: response.status,
        retryable: response.status >= 500,
      });
    }

    return (await response.json()) as unknown;
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }
    if (signal?.aborted) {
      throw createAbortError(signal);
    }
    if (timeout.didTimeout()) {
      throw new ApiError(
        'El proveedor externo tardó demasiado en responder (tiempo de espera agotado).',
        {
          provider: 'EXTERNAL_SOURCE',
          status: 504,
          retryable: true,
          cause: error,
        },
      );
    }
    throw new ApiError(
      'No se pudo conectar con el microservicio externo. Verifica que esté encendido y la URL sea correcta.',
      {
        provider: 'EXTERNAL_SOURCE',
        status: 0,
        retryable: true,
        cause: error,
      },
    );
  } finally {
    timeout.cleanup();
  }
}

export function parseWithSchema<T>(schema: z.ZodType<T>, raw: unknown, endpointName: string): T {
  const result = schema.safeParse(raw);
  if (!result.success) {
    throw new ApiError(`Respuesta inesperada en ${endpointName} del proveedor externo.`, {
      provider: 'EXTERNAL_SOURCE',
      status: 502,
      retryable: false,
      cause: result.error,
    });
  }
  return result.data;
}

export async function fetchExternalHealth(
  baseUrl: string,
  signal?: AbortSignal,
  timeoutMs: number = EXTERNAL_SOURCE_TIMEOUT_MS,
): Promise<ExternalHealthResponse> {
  const raw = await externalSourceFetchJson(baseUrl, '/api/health', signal, timeoutMs);
  const parsed = parseWithSchema(healthResponseSchema, raw, '/api/health');

  if (!parsed.ok) {
    throw new ApiError('El microservicio reportó un estado no operativo.', {
      provider: 'EXTERNAL_SOURCE',
      status: 503,
      retryable: true,
    });
  }

  return parsed;
}

export async function fetchExternalDiagnostics(
  baseUrl: string,
  signal?: AbortSignal,
  timeoutMs: number = EXTERNAL_SOURCE_TIMEOUT_MS,
): Promise<ExternalDiagnosticsResponse | null> {
  try {
    const raw = await externalSourceFetchJson(baseUrl, '/api/diagnostics', signal, timeoutMs);
    return parseWithSchema(diagnosticsResponseSchema, raw, '/api/diagnostics');
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      return null;
    }
    throw error;
  }
}

export async function fetchExternalSearch(
  baseUrl: string,
  query: string,
  provider: string,
  signal?: AbortSignal,
  timeoutMs: number = EXTERNAL_SOURCE_TIMEOUT_MS,
): Promise<ExternalSearchResponse> {
  const trimmedQuery = query.trim();
  const safeProvider = encodeURIComponent(provider.trim());
  const safeQuery = encodeURIComponent(trimmedQuery);
  const raw = await externalSourceFetchJson(
    baseUrl,
    `/api/search?q=${safeQuery}&provider=${safeProvider}`,
    signal,
    timeoutMs,
  );
  const parsed = parseWithSchema(searchResponseSchema, raw, '/api/search');

  return {
    query: parsed.query,
    provider: parsed.provider,
    results: parsed.results.map((item) => ({
      slug: item.slug,
      title: item.title,
      type: item.type,
      coverUrl: parseSafeHttpUrl(item.coverUrl),
      provider: item.provider,
    })),
  };
}

export async function fetchExternalEpisodes(
  baseUrl: string,
  slug: string,
  provider: string,
  signal?: AbortSignal,
  timeoutMs: number = EXTERNAL_SOURCE_TIMEOUT_MS,
): Promise<ExternalEpisodesResponse> {
  const safeSlug = encodeURIComponent(slug.trim());
  const safeProvider = encodeURIComponent(provider.trim());
  const raw = await externalSourceFetchJson(
    baseUrl,
    `/api/episodes/${safeSlug}?provider=${safeProvider}`,
    signal,
    timeoutMs,
  );
  const parsed = parseWithSchema(episodesResponseSchema, raw, '/api/episodes');

  return {
    slug: parsed.slug,
    provider: parsed.provider,
    episodes: [...parsed.episodes]
      .sort((a, b) => a.number - b.number)
      .map((ep) => ({
        number: ep.number,
        url: parseSafeHttpUrl(ep.url),
      })),
  };
}

function getSourceKindRank(kind: ExternalSourceKind): number {
  return kind === 'hls' || kind === 'mp4' ? 0 : 1;
}

export async function fetchExternalEpisodeSources(
  baseUrl: string,
  slug: string,
  episode: number,
  provider: string,
  signal?: AbortSignal,
  timeoutMs: number = EXTERNAL_SOURCE_TIMEOUT_MS,
): Promise<ExternalSourcesResponse> {
  const safeSlug = encodeURIComponent(slug.trim());
  const safeProvider = encodeURIComponent(provider.trim());
  const raw = await externalSourceFetchJson(
    baseUrl,
    `/api/sources/${safeSlug}/${episode}?provider=${safeProvider}`,
    signal,
    timeoutMs,
  );
  const parsed = parseWithSchema(sourcesResponseSchema, raw, '/api/sources');

  const safeSources = parsed.sources
    .map((source) => {
      const validUrl = parseSafeHttpUrl(source.url);
      if (!validUrl) {
        return null;
      }
      return {
        server: source.server,
        kind: source.kind,
        url: validUrl,
        language: source.language,
        priority: source.priority,
      };
    })
    .filter((source): source is NonNullable<typeof source> => source !== null)
    .sort((a, b) => {
      const kindDiff = getSourceKindRank(a.kind) - getSourceKindRank(b.kind);
      return kindDiff !== 0 ? kindDiff : a.priority - b.priority;
    });

  return {
    slug: parsed.slug,
    episode: parsed.episode,
    provider: parsed.provider,
    sources: safeSources,
  };
}
