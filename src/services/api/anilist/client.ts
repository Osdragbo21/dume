import { z } from 'zod';
import {
  ApiError,
  RateLimitError,
  anilistRateLimiter,
  createAbortError,
  isAbortError,
  parseRetryAfterMs,
} from '@/services/api/rateLimiter';
import type {
  MediaCategory,
  MediaItem,
  MediaSearchParams,
  MediaSummary,
  PaginatedResult,
  StudioMediaParams,
  StudioMediaResult,
  TrendingMediaParams,
} from '@/types/media';
import type {
  AiringScheduleItem,
  TrackedAiringStatus,
  WeeklyScheduleParams,
} from '@/types/schedule';
import {
  mapAniListAiringSchedule,
  mapAniListAiringStatusList,
  mapAniListMediaItem,
  mapAniListMediaSummary,
  mapAniListPageInfo,
} from './mapper';
import {
  AIRING_STATUS_BATCH_QUERY,
  BATCH_MEDIA_BY_IDS_QUERY,
  MEDIA_DETAIL_QUERY,
  SEARCH_MEDIA_QUERY,
  STUDIO_MEDIA_QUERY,
  TRENDING_MEDIA_QUERY,
  WEEKLY_SCHEDULE_QUERY,
} from './queries';

export const ANILIST_API_URL = 'https://graphql.anilist.co';

const BATCH_QUERY_MAX_IDS = 50;

const GraphQLErrorSchema = z.object({
  message: z.string(),
  status: z.number().optional(),
});

const GraphQLEnvelopeSchema = z.object({
  data: z.unknown().optional(),
  errors: z.array(GraphQLErrorSchema).optional(),
});

const AniListMediaPageResponseSchema = z.object({
  Page: z.object({
    pageInfo: z.unknown(),
    media: z.array(z.unknown().nullable()).nullish(),
  }),
});

const AniListMediaDetailResponseSchema = z.object({
  Media: z.unknown().nullable().optional(),
});

const AniListSchedulePageResponseSchema = z.object({
  Page: z.object({
    pageInfo: z.unknown(),
    airingSchedules: z.array(z.unknown().nullable()).nullish(),
  }),
});

const AniListStudioMediaResponseSchema = z.object({
  Studio: z
    .object({
      id: z.number().int(),
      name: z.string(),
      media: z
        .object({
          pageInfo: z.unknown(),
          nodes: z.array(z.unknown().nullable()).nullish(),
        })
        .nullish(),
    })
    .nullable()
    .optional(),
});

export interface AniListRequestOptions {
  query: string;
  variables?: Record<string, unknown>;
  signal?: AbortSignal;
}

function compactVariables(variables: Record<string, unknown>): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(variables)) {
    if (value !== undefined) {
      result[key] = value;
    }
  }
  return result;
}

function resolveCategoryQueryParams(
  category?: MediaCategory | 'ALL',
  countryOfOrigin?: string,
): { type?: 'ANIME' | 'MANGA'; countryOfOrigin?: string } {
  const normalizedCountry = countryOfOrigin?.trim().toUpperCase() || undefined;

  if (category === 'DONGHUA') {
    return {
      type: 'ANIME',
      countryOfOrigin: 'CN',
    };
  }

  if (category === 'ANIME') {
    return {
      type: 'ANIME',
      ...(normalizedCountry ? { countryOfOrigin: normalizedCountry } : {}),
    };
  }

  if (category === 'MANGA') {
    return {
      type: 'MANGA',
      ...(normalizedCountry ? { countryOfOrigin: normalizedCountry } : {}),
    };
  }

  return normalizedCountry ? { countryOfOrigin: normalizedCountry } : {};
}

async function readErrorMessageFromResponse(response: Response): Promise<string | null> {
  try {
    const body = (await response.json()) as unknown;
    const parsed = GraphQLEnvelopeSchema.safeParse(body);
    if (parsed.success && parsed.data.errors && parsed.data.errors.length > 0) {
      return parsed.data.errors[0]?.message ?? null;
    }
    return null;
  } catch {
    return null;
  }
}

export async function anilistRequest<TData = unknown>({
  query,
  variables,
  signal,
}: AniListRequestOptions): Promise<TData> {
  const cleanedVariables = variables ? compactVariables(variables) : undefined;

  return anilistRateLimiter.schedule(async () => {
    let response: Response;
    try {
      response = await fetch(ANILIST_API_URL, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(cleanedVariables ? { query, variables: cleanedVariables } : { query }),
        signal,
      });
    } catch (error) {
      if (isAbortError(error) || signal?.aborted) {
        throw createAbortError(signal);
      }
      throw new ApiError('Error de red al conectar con AniList.', {
        provider: 'ANILIST',
        status: null,
        retryable: true,
        cause: error,
      });
    }

    anilistRateLimiter.recordHeaders(response.headers);

    if (response.status === 429) {
      throw new RateLimitError(
        'ANILIST',
        'Límite de peticiones excedido en ANILIST.',
        parseRetryAfterMs(response.headers.get('Retry-After')),
      );
    }

    if (!response.ok) {
      const gqlErrorMessage = await readErrorMessageFromResponse(response);
      throw new ApiError(gqlErrorMessage ?? `Error de AniList (HTTP ${response.status}).`, {
        provider: 'ANILIST',
        status: response.status,
        retryable: response.status >= 500,
      });
    }

    let rawJson: unknown;
    try {
      rawJson = (await response.json()) as unknown;
    } catch (error) {
      throw new ApiError('Respuesta JSON inválida de AniList.', {
        provider: 'ANILIST',
        status: response.status,
        retryable: false,
        cause: error,
      });
    }

    const envelope = GraphQLEnvelopeSchema.safeParse(rawJson);
    if (!envelope.success) {
      throw new ApiError('Formato de respuesta inesperado de AniList.', {
        provider: 'ANILIST',
        status: response.status,
        retryable: false,
        cause: envelope.error,
      });
    }

    if (envelope.data.errors && envelope.data.errors.length > 0) {
      const firstError = envelope.data.errors[0];
      const status = firstError?.status ?? response.status;
      throw new ApiError(firstError?.message ?? 'Error en consulta GraphQL de AniList.', {
        provider: 'ANILIST',
        status,
        retryable: status >= 500,
      });
    }

    if (envelope.data.data === undefined || envelope.data.data === null) {
      throw new ApiError('AniList devolvió una respuesta sin datos.', {
        provider: 'ANILIST',
        status: response.status,
        retryable: false,
      });
    }

    return envelope.data.data as TData;
  }, signal);
}

export async function fetchAniListSearch(
  params: MediaSearchParams,
  signal?: AbortSignal,
): Promise<PaginatedResult<MediaSummary>> {
  const { type, countryOfOrigin } = resolveCategoryQueryParams(
    params.category,
    params.countryOfOrigin,
  );

  const genreNotIn =
    params.genreNotIn && params.genreNotIn.length > 0 ? params.genreNotIn : undefined;

  const rawData = await anilistRequest({
    query: SEARCH_MEDIA_QUERY,
    variables: {
      page: params.page ?? 1,
      perPage: params.perPage ?? 20,
      search: params.search?.trim() || undefined,
      type,
      countryOfOrigin,
      genre: params.genre?.trim() || undefined,
      genreNotIn,
      status: params.releaseStatus,
      season: params.season,
      seasonYear: params.seasonYear,
      format: params.format,
      sort: params.sort && params.sort.length > 0 ? params.sort : undefined,
    },
    signal,
  });

  const parsed = AniListMediaPageResponseSchema.parse(rawData);
  const pageInfo = mapAniListPageInfo(parsed.Page.pageInfo);
  const mappedItems = (parsed.Page.media ?? [])
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null)
    .map((entry) => mapAniListMediaSummary(entry));

  const items =
    params.category === 'ANIME'
      ? mappedItems.filter((item) => item.category === 'ANIME')
      : mappedItems;

  return {
    items,
    pageInfo,
  };
}

export async function fetchAniListTrending(
  params: TrendingMediaParams = {},
  signal?: AbortSignal,
): Promise<PaginatedResult<MediaSummary>> {
  const requestedPage = params.page ?? 1;
  const requestedPerPage = params.perPage ?? 20;
  const { type, countryOfOrigin } = resolveCategoryQueryParams(
    params.category,
    params.countryOfOrigin,
  );

  const shouldBufferAnime = params.category === 'ANIME' && !countryOfOrigin;
  const queryPerPage = shouldBufferAnime
    ? Math.min(50, Math.ceil(requestedPerPage * 1.5))
    : requestedPerPage;

  const genreNotIn =
    params.genreNotIn && params.genreNotIn.length > 0 ? params.genreNotIn : undefined;

  const rawData = await anilistRequest({
    query: TRENDING_MEDIA_QUERY,
    variables: {
      page: requestedPage,
      perPage: queryPerPage,
      type,
      countryOfOrigin,
      genreNotIn,
      sort: ['TRENDING_DESC'],
    },
    signal,
  });

  const parsed = AniListMediaPageResponseSchema.parse(rawData);
  const pageInfo = mapAniListPageInfo(parsed.Page.pageInfo);
  const mappedItems = (parsed.Page.media ?? [])
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null)
    .map((entry) => mapAniListMediaSummary(entry));

  const items =
    params.category === 'ANIME'
      ? mappedItems.filter((item) => item.category === 'ANIME').slice(0, requestedPerPage)
      : mappedItems;

  return {
    items,
    pageInfo: shouldBufferAnime ? { ...pageInfo, perPage: requestedPerPage } : pageInfo,
  };
}

export async function fetchAniListStudioMedia(
  params: StudioMediaParams,
  signal?: AbortSignal,
): Promise<StudioMediaResult> {
  const requestedPage = params.page ?? 1;
  const requestedPerPage = params.perPage ?? 20;

  try {
    const rawData = await anilistRequest({
      query: STUDIO_MEDIA_QUERY,
      variables: {
        studioId: params.studioId,
        page: requestedPage,
        perPage: requestedPerPage,
      },
      signal,
    });

    const parsed = AniListStudioMediaResponseSchema.parse(rawData);
    if (!parsed.Studio) {
      return {
        studio: null,
        items: [],
        pageInfo: {
          total: 0,
          currentPage: requestedPage,
          lastPage: 1,
          hasNextPage: false,
          perPage: requestedPerPage,
        },
      };
    }

    const mediaBlock = parsed.Studio.media;
    const pageInfo = mediaBlock
      ? mapAniListPageInfo(mediaBlock.pageInfo)
      : {
          total: 0,
          currentPage: requestedPage,
          lastPage: 1,
          hasNextPage: false,
          perPage: requestedPerPage,
        };

    const items = (mediaBlock?.nodes ?? [])
      .filter((entry): entry is NonNullable<typeof entry> => entry !== null)
      .map((entry) => mapAniListMediaSummary(entry));

    return {
      studio: {
        id: parsed.Studio.id,
        name: parsed.Studio.name.trim(),
      },
      items,
      pageInfo,
    };
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      return {
        studio: null,
        items: [],
        pageInfo: {
          total: 0,
          currentPage: requestedPage,
          lastPage: 1,
          hasNextPage: false,
          perPage: requestedPerPage,
        },
      };
    }
    throw error;
  }
}

export async function fetchAniListDetail(
  anilistId: number,
  signal?: AbortSignal,
): Promise<MediaItem | null> {
  try {
    const rawData = await anilistRequest({
      query: MEDIA_DETAIL_QUERY,
      variables: { id: anilistId },
      signal,
    });

    const parsed = AniListMediaDetailResponseSchema.parse(rawData);
    if (parsed.Media == null) {
      return null;
    }

    return mapAniListMediaItem(parsed.Media);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      return null;
    }
    throw error;
  }
}

export async function fetchAniListWeeklySchedule(
  params: WeeklyScheduleParams,
  signal?: AbortSignal,
): Promise<PaginatedResult<AiringScheduleItem>> {
  const validMediaIds = params.mediaIds?.filter((id) => Number.isInteger(id) && id > 0);

  const rawData = await anilistRequest({
    query: WEEKLY_SCHEDULE_QUERY,
    variables: {
      page: params.page ?? 1,
      perPage: params.perPage ?? 50,
      startTimestamp: params.startTimestamp,
      endTimestamp: params.endTimestamp,
      mediaIds: validMediaIds && validMediaIds.length > 0 ? validMediaIds : undefined,
    },
    signal,
  });

  const parsed = AniListSchedulePageResponseSchema.parse(rawData);
  const pageInfo = mapAniListPageInfo(parsed.Page.pageInfo);
  const items = (parsed.Page.airingSchedules ?? [])
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null)
    .map((entry) => mapAniListAiringSchedule(entry));

  return {
    items,
    pageInfo,
  };
}

export async function fetchAniListBatchByIds(
  ids: number[],
  signal?: AbortSignal,
): Promise<MediaSummary[]> {
  const uniqueIds = Array.from(new Set(ids.filter((id) => Number.isInteger(id) && id > 0)));
  if (uniqueIds.length === 0) {
    return [];
  }

  const results: MediaSummary[] = [];

  for (let offset = 0; offset < uniqueIds.length; offset += BATCH_QUERY_MAX_IDS) {
    const chunk = uniqueIds.slice(offset, offset + BATCH_QUERY_MAX_IDS);
    const rawData = await anilistRequest({
      query: BATCH_MEDIA_BY_IDS_QUERY,
      variables: {
        page: 1,
        perPage: chunk.length,
        ids: chunk,
      },
      signal,
    });

    const parsed = AniListMediaPageResponseSchema.parse(rawData);
    const mappedChunk = (parsed.Page.media ?? [])
      .filter((entry): entry is NonNullable<typeof entry> => entry !== null)
      .map((entry) => mapAniListMediaSummary(entry));

    results.push(...mappedChunk);
  }

  return results;
}

const AniListAiringStatusPageSchema = z.object({
  Page: z.object({
    media: z.array(z.unknown()).nullable(),
  }),
});

export async function fetchAniListAiringStatusBatch(
  ids: number[],
  signal?: AbortSignal,
): Promise<TrackedAiringStatus[]> {
  const uniqueIds = Array.from(new Set(ids.filter((id) => Number.isInteger(id) && id > 0)));
  if (uniqueIds.length === 0) {
    return [];
  }

  const results: TrackedAiringStatus[] = [];

  for (let offset = 0; offset < uniqueIds.length; offset += BATCH_QUERY_MAX_IDS) {
    const chunk = uniqueIds.slice(offset, offset + BATCH_QUERY_MAX_IDS);
    const rawData = await anilistRequest({
      query: AIRING_STATUS_BATCH_QUERY,
      variables: {
        perPage: chunk.length,
        ids: chunk,
      },
      signal,
    });

    const parsed = AniListAiringStatusPageSchema.parse(rawData);
    results.push(...mapAniListAiringStatusList(parsed.Page.media ?? []));
  }

  return results;
}
