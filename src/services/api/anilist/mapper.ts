import { z } from 'zod';
import type { EpisodeSummary } from '@/types/episode';
import type {
  MediaCategory,
  MediaCharacter,
  MediaCharacterRole,
  MediaFormat,
  MediaItem,
  MediaPageInfo,
  MediaRelation,
  MediaReleaseStatus,
  MediaSeason,
  MediaStreamingEpisode,
  MediaStudio,
  MediaSummary,
  MediaTrailer,
  MediaVoiceActor,
  StreamingLink,
} from '@/types/media';
import type { AiringScheduleItem, TrackedAiringStatus } from '@/types/schedule';

const VALID_MEDIA_FORMATS: ReadonlySet<MediaFormat> = new Set([
  'TV',
  'TV_SHORT',
  'MOVIE',
  'OVA',
  'ONA',
  'SPECIAL',
  'MANGA',
  'ONE_SHOT',
  'NOVEL',
  'UNKNOWN',
]);

const VALID_RELEASE_STATUSES: ReadonlySet<MediaReleaseStatus> = new Set([
  'RELEASING',
  'FINISHED',
  'NOT_YET_RELEASED',
  'CANCELLED',
  'HIATUS',
]);

const VALID_SEASONS: ReadonlySet<MediaSeason> = new Set(['WINTER', 'SPRING', 'SUMMER', 'FALL']);

const RECOGNIZED_OFFICIAL_PLATFORMS = [
  'manga plus',
  'viz',
  'viz media',
  'k manga',
  'shonen jump',
  'webtoon',
  'tapas',
  'crunchyroll',
  'netflix',
  'prime video',
  'amazon prime video',
  'disney+',
  'bilibili',
  'hidive',
  'youtube',
] as const;

const NAMED_HTML_ENTITIES: Readonly<Record<string, string>> = {
  amp: '&',
  quot: '"',
  '#39': "'",
  apos: "'",
  lt: '<',
  gt: '>',
  nbsp: ' ',
};

const AniListTitleSchema = z.object({
  romaji: z.string().nullish(),
  english: z.string().nullish(),
  native: z.string().nullish(),
});

const AniListCoverImageSchema = z.object({
  large: z.string().nullish(),
  extraLarge: z.string().nullish(),
  color: z.string().nullish(),
});

const AniListNextAiringSchema = z.object({
  episode: z.number().int(),
  airingAt: z.number().int(),
});

export const AniListPageInfoSchema = z.object({
  total: z.number().int().nullish(),
  currentPage: z.number().int().nullish(),
  lastPage: z.number().int().nullish(),
  hasNextPage: z.boolean().nullish(),
  perPage: z.number().int().nullish(),
});

export const AniListMediaSummarySchema = z.object({
  id: z.number().int(),
  idMal: z.number().int().nullish(),
  type: z.string().nullish(),
  countryOfOrigin: z.string().nullish(),
  format: z.string().nullish(),
  status: z.string().nullish(),
  title: AniListTitleSchema.nullish(),
  coverImage: AniListCoverImageSchema.nullish(),
  genres: z.array(z.string().nullable()).nullish(),
  isAdult: z.boolean().nullish(),
  averageScore: z.number().nullish(),
  episodes: z.number().int().nullish(),
  chapters: z.number().int().nullish(),
  duration: z.number().int().nullish(),
  nextAiringEpisode: AniListNextAiringSchema.nullish(),
});

const AniListExternalLinkSchema = z.object({
  site: z.string().nullish(),
  url: z.string().nullish(),
  icon: z.string().nullish(),
  color: z.string().nullish(),
  type: z.string().nullish(),
});

const AniListStreamingEpisodeSchema = z.object({
  title: z.string().nullish(),
  thumbnail: z.string().nullish(),
  url: z.string().nullish(),
  site: z.string().nullish(),
});

const AniListRelationEdgeSchema = z.object({
  relationType: z.string().nullish(),
  node: AniListMediaSummarySchema.nullish(),
});

const AniListRecommendationNodeSchema = z.object({
  mediaRecommendation: AniListMediaSummarySchema.nullish(),
});

const AniListFuzzyDateSchema = z.object({
  year: z.number().int().nullish(),
  month: z.number().int().nullish(),
  day: z.number().int().nullish(),
});

const AniListTrailerSchema = z.object({
  id: z.string().nullish(),
  site: z.string().nullish(),
  thumbnail: z.string().nullish(),
});

const AniListStudioEdgeSchema = z.object({
  isMain: z.boolean().nullish(),
  node: z
    .object({
      id: z.number().int(),
      name: z.string().nullish(),
      isAnimationStudio: z.boolean().nullish(),
    })
    .nullish(),
});

const AniListVoiceActorSchema = z.object({
  id: z.number().int(),
  name: z
    .object({
      full: z.string().nullish(),
    })
    .nullish(),
  image: z
    .object({
      medium: z.string().nullish(),
    })
    .nullish(),
  languageV2: z.string().nullish(),
});

const AniListCharacterEdgeSchema = z.object({
  role: z.string().nullish(),
  node: z
    .object({
      id: z.number().int(),
      name: z
        .object({
          full: z.string().nullish(),
        })
        .nullish(),
      image: z
        .object({
          medium: z.string().nullish(),
        })
        .nullish(),
    })
    .nullish(),
  voiceActors: z.array(AniListVoiceActorSchema.nullable()).nullish(),
});

export const AniListMediaDetailSchema = AniListMediaSummarySchema.extend({
  description: z.string().nullish(),
  bannerImage: z.string().nullish(),
  season: z.string().nullish(),
  seasonYear: z.number().int().nullish(),
  volumes: z.number().int().nullish(),
  duration: z.number().int().nullish(),
  startDate: AniListFuzzyDateSchema.nullish(),
  externalLinks: z.array(AniListExternalLinkSchema.nullable()).nullish(),
  streamingEpisodes: z.array(AniListStreamingEpisodeSchema.nullable()).nullish(),
  relations: z
    .object({
      edges: z.array(AniListRelationEdgeSchema.nullable()).nullish(),
    })
    .nullish(),
  recommendations: z
    .object({
      nodes: z.array(AniListRecommendationNodeSchema.nullable()).nullish(),
    })
    .nullish(),
  trailer: AniListTrailerSchema.nullish(),
  studios: z
    .object({
      edges: z.array(AniListStudioEdgeSchema.nullable()).nullish(),
    })
    .nullish(),
  characters: z
    .object({
      edges: z.array(AniListCharacterEdgeSchema.nullable()).nullish(),
    })
    .nullish(),
});

export const AniListAiringScheduleSchema = z.object({
  id: z.number().int(),
  episode: z.number().int(),
  airingAt: z.number().int(),
  media: AniListMediaSummarySchema.extend({
    externalLinks: z.array(AniListExternalLinkSchema.nullable()).nullish(),
  }),
});

type RawMediaSummary = z.infer<typeof AniListMediaSummarySchema>;

export function resolveAniListCategory(
  type: string | null | undefined,
  countryOfOrigin: string | null | undefined,
): MediaCategory {
  const normalizedType = type?.trim().toUpperCase();
  const normalizedCountry = countryOfOrigin?.trim().toUpperCase();

  if (normalizedType === 'MANGA') {
    return 'MANGA';
  }
  if (normalizedType === 'ANIME' && normalizedCountry === 'CN') {
    return 'DONGHUA';
  }
  return 'ANIME';
}

export function buildMediaKey(category: MediaCategory, anilistId: number): string {
  return `${category}:${anilistId}`;
}

function decodeHtmlEntities(input: string): string {
  return input.replace(
    /&(amp|quot|#39|apos|lt|gt|nbsp|#\d+|#x[0-9a-fA-F]+);/g,
    (fullMatch, entity: string) => {
      const lower = entity.toLowerCase();
      const named = NAMED_HTML_ENTITIES[lower];
      if (named !== undefined) {
        return named;
      }

      if (lower.startsWith('#x')) {
        const codePoint = Number.parseInt(lower.slice(2), 16);
        if (Number.isInteger(codePoint) && codePoint >= 0 && codePoint <= 0x10ffff) {
          return String.fromCodePoint(codePoint);
        }
        return fullMatch;
      }

      if (lower.startsWith('#')) {
        const codePoint = Number.parseInt(lower.slice(1), 10);
        if (Number.isInteger(codePoint) && codePoint >= 0 && codePoint <= 0x10ffff) {
          return String.fromCodePoint(codePoint);
        }
        return fullMatch;
      }

      return fullMatch;
    },
  );
}

export function sanitizeSynopsis(raw: string | null | undefined): string | null {
  if (raw == null) {
    return null;
  }

  let text = raw
    .replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, '')
    .replace(/<script\b[^>]*>[\s\S]*/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, '');

  text = decodeHtmlEntities(text);

  text = text
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/[ \t]*\n[ \t]*/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return text.length > 0 ? text : null;
}

function mapMediaFormat(rawFormat: string | null | undefined): MediaFormat {
  const normalized = rawFormat?.trim().toUpperCase() as MediaFormat | undefined;
  if (normalized && VALID_MEDIA_FORMATS.has(normalized)) {
    return normalized;
  }
  return 'UNKNOWN';
}

function mapReleaseStatus(rawStatus: string | null | undefined): MediaReleaseStatus {
  const normalized = rawStatus?.trim().toUpperCase() as MediaReleaseStatus | undefined;
  if (normalized && VALID_RELEASE_STATUSES.has(normalized)) {
    return normalized;
  }
  return 'NOT_YET_RELEASED';
}

function mapSeason(rawSeason: string | null | undefined): MediaSeason | null {
  const normalized = rawSeason?.trim().toUpperCase() as MediaSeason | undefined;
  if (normalized && VALID_SEASONS.has(normalized)) {
    return normalized;
  }
  return null;
}

export function formatAniListFuzzyDate(
  rawDate: z.infer<typeof AniListFuzzyDateSchema> | null | undefined,
): string | null {
  const year = rawDate?.year ?? null;
  if (!year || !Number.isInteger(year) || year <= 0) {
    return null;
  }

  const month = rawDate?.month ?? null;
  if (!month || !Number.isInteger(month) || month < 1 || month > 12) {
    return String(year);
  }

  const paddedMonth = String(month).padStart(2, '0');
  const day = rawDate?.day ?? null;
  if (!day || !Number.isInteger(day) || day < 1 || day > 31) {
    return `${year}-${paddedMonth}`;
  }

  const paddedDay = String(day).padStart(2, '0');
  return `${year}-${paddedMonth}-${paddedDay}`;
}

function isSafeHttpUrl(url: string): boolean {
  return /^https?:\/\//i.test(url.trim());
}

function normalizeUrlForDedup(url: string): string {
  return url.trim().toLowerCase().replace(/\/+$/, '');
}

function isRecognizedOfficialPlatform(site: string): boolean {
  const normalizedSite = site.trim().toLowerCase();
  return RECOGNIZED_OFFICIAL_PLATFORMS.some(
    (platform) =>
      normalizedSite === platform ||
      normalizedSite.startsWith(`${platform} `) ||
      normalizedSite.startsWith(`${platform}+`),
  );
}

function buildMediaSummaryFromParsed(parsed: RawMediaSummary): MediaSummary {
  const category = resolveAniListCategory(parsed.type, parsed.countryOfOrigin);
  const romaji =
    parsed.title?.romaji?.trim() ||
    parsed.title?.english?.trim() ||
    parsed.title?.native?.trim() ||
    'Sin título';
  const english = parsed.title?.english?.trim() || null;
  const native = parsed.title?.native?.trim() || null;

  const largeCover = parsed.coverImage?.large?.trim() || '';
  const extraLargeCover = parsed.coverImage?.extraLarge?.trim() || largeCover;

  const genres = (parsed.genres ?? []).filter(
    (genre): genre is string => typeof genre === 'string' && genre.trim().length > 0,
  );

  return {
    key: buildMediaKey(category, parsed.id),
    anilistId: parsed.id,
    malId: parsed.idMal ?? null,
    category,
    format: mapMediaFormat(parsed.format),
    releaseStatus: mapReleaseStatus(parsed.status),
    titles: {
      romaji,
      english,
      native,
    },
    coverImage: {
      large: largeCover || extraLargeCover,
      extraLarge: extraLargeCover,
      accentColor: parsed.coverImage?.color?.trim() || null,
    },
    genres,
    ...(parsed.isAdult !== undefined && parsed.isAdult !== null ? { isAdult: parsed.isAdult } : {}),
    averageScore: parsed.averageScore ?? null,
    totalEpisodes: parsed.episodes ?? null,
    totalChapters: parsed.chapters ?? null,
    durationMinutes: parsed.duration && parsed.duration > 0 ? parsed.duration : null,
    nextAiring: parsed.nextAiringEpisode
      ? {
          episode: parsed.nextAiringEpisode.episode,
          airingAt: parsed.nextAiringEpisode.airingAt,
        }
      : null,
  };
}

function mapExternalLinks(
  rawLinks: Array<z.infer<typeof AniListExternalLinkSchema> | null> | null | undefined,
  options: { streamingOnly?: boolean } = {},
): StreamingLink[] {
  if (!rawLinks || rawLinks.length === 0) {
    return [];
  }

  const seenUrls = new Set<string>();
  const links: StreamingLink[] = [];

  for (const link of rawLinks) {
    if (!link) {
      continue;
    }

    const site = link.site?.trim();
    const url = link.url?.trim();
    if (!site || !url || !isSafeHttpUrl(url)) {
      continue;
    }

    const linkType = link.type?.trim().toUpperCase();
    const isStreamingType = linkType === 'STREAMING';
    const isOfficialPlatform = options.streamingOnly ? false : isRecognizedOfficialPlatform(site);
    if (!isStreamingType && !isOfficialPlatform) {
      continue;
    }

    const normalizedUrl = normalizeUrlForDedup(url);
    if (seenUrls.has(normalizedUrl)) {
      continue;
    }
    seenUrls.add(normalizedUrl);

    links.push({
      site,
      url,
      icon: link.icon?.trim() || null,
      color: link.color?.trim() || null,
      isOfficial: true,
      source: 'ANILIST',
    });
  }

  return links;
}

function mapStreamingEpisodes(
  rawEpisodes: Array<z.infer<typeof AniListStreamingEpisodeSchema> | null> | null | undefined,
): MediaStreamingEpisode[] {
  if (!rawEpisodes || rawEpisodes.length === 0) {
    return [];
  }

  const episodes: MediaStreamingEpisode[] = [];
  for (const episode of rawEpisodes) {
    if (!episode) {
      continue;
    }
    const url = episode.url?.trim();
    if (!url || !isSafeHttpUrl(url)) {
      continue;
    }
    episodes.push({
      title: episode.title?.trim() || 'Episodio',
      thumbnail: episode.thumbnail?.trim() || null,
      url,
      site: episode.site?.trim() || 'Streaming',
    });
  }

  return episodes;
}

function extractEpisodeNumber(title: string, fallbackNumber: number): number {
  const labeledMatch = /\b(?:episode|episodio|ep\.?)\s*#?\s*(\d+)/i.exec(title);
  if (labeledMatch?.[1]) {
    const parsed = Number.parseInt(labeledMatch[1], 10);
    if (Number.isSafeInteger(parsed) && parsed > 0) {
      return parsed;
    }
  }

  const leadingMatch = /^\s*#?(\d+)\s*(?:[-–—:|.]|$)/.exec(title);
  if (leadingMatch?.[1]) {
    const parsed = Number.parseInt(leadingMatch[1], 10);
    if (Number.isSafeInteger(parsed) && parsed > 0) {
      return parsed;
    }
  }

  return fallbackNumber;
}

/**
 * Removes redundant leading episode number prefixes such as "Episode 48 - " or "Ep. 48 — "
 * because cards already display `E{number} — {title}`.
 */
export function cleanEpisodeTitle(rawTitle: string, episodeNumber: number): string {
  const trimmed = rawTitle.trim();
  if (!trimmed) {
    return `Episodio ${episodeNumber}`;
  }

  const stripped = trimmed
    .replace(/^\s*(?:episode|episodio|ep\.?|e)\s*#?\s*\d+\s*(?:[-–—:|.]\s*)?/i, '')
    .replace(/^\s*#?\d+\s*(?:[-–—:|.]\s+)/, '')
    .trim();

  return stripped.length > 0 ? stripped : `Episodio ${episodeNumber}`;
}

export function mapAniListPageInfo(raw: unknown): MediaPageInfo {
  const parsed = AniListPageInfoSchema.parse(raw);
  return {
    total: parsed.total ?? 0,
    currentPage: parsed.currentPage ?? 1,
    lastPage: parsed.lastPage ?? 1,
    hasNextPage: parsed.hasNextPage ?? false,
    perPage: parsed.perPage ?? 20,
  };
}

export function mapAniListMediaSummary(raw: unknown): MediaSummary {
  const parsed = AniListMediaSummarySchema.parse(raw);
  return buildMediaSummaryFromParsed(parsed);
}

const YOUTUBE_ID_REGEX = /^[A-Za-z0-9_-]{6,20}$/;

function mapTrailer(
  rawTrailer: z.infer<typeof AniListTrailerSchema> | null | undefined,
): MediaTrailer | null {
  if (!rawTrailer) {
    return null;
  }

  const site = rawTrailer.site?.trim().toLowerCase();
  const id = rawTrailer.id?.trim();
  if (site !== 'youtube' || !id || !YOUTUBE_ID_REGEX.test(id)) {
    return null;
  }

  const rawThumb = rawTrailer.thumbnail?.trim() ?? '';
  const thumbnail = rawThumb.startsWith('https://')
    ? rawThumb
    : `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;

  return {
    id,
    site: 'youtube',
    thumbnail,
  };
}

function mapStudios(
  rawStudios:
    { edges?: Array<z.infer<typeof AniListStudioEdgeSchema> | null> | null } | null | undefined,
): MediaStudio[] {
  const edges = rawStudios?.edges;
  if (!edges || edges.length === 0) {
    return [];
  }

  const deduped = new Map<number, { studio: MediaStudio; order: number }>();

  edges.forEach((edge, index) => {
    const node = edge?.node;
    if (!node || !Number.isInteger(node.id) || node.id <= 0) {
      return;
    }
    const name = node.name?.trim();
    if (!name) {
      return;
    }

    const isMain = Boolean(edge?.isMain);
    const isAnimationStudio = Boolean(node.isAnimationStudio);
    const existing = deduped.get(node.id);
    if (existing) {
      existing.studio = {
        ...existing.studio,
        isMain: existing.studio.isMain || isMain,
        isAnimationStudio: existing.studio.isAnimationStudio || isAnimationStudio,
      };
      return;
    }

    deduped.set(node.id, {
      order: index,
      studio: {
        id: node.id,
        name,
        isMain,
        isAnimationStudio,
      },
    });
  });

  return Array.from(deduped.values())
    .sort((a, b) => {
      if (a.studio.isMain !== b.studio.isMain) {
        return a.studio.isMain ? -1 : 1;
      }
      if (a.studio.isAnimationStudio !== b.studio.isAnimationStudio) {
        return a.studio.isAnimationStudio ? -1 : 1;
      }
      return a.order - b.order;
    })
    .map((entry) => entry.studio);
}

function mapCharacterRole(rawRole: string | null | undefined): MediaCharacterRole {
  const normalized = rawRole?.trim().toUpperCase();
  if (normalized === 'MAIN' || normalized === 'SUPPORTING' || normalized === 'BACKGROUND') {
    return normalized;
  }
  return 'SUPPORTING';
}

function toSafeMediaImageUrl(rawUrl: string | null | undefined): string | null {
  const trimmed = rawUrl?.trim();
  if (!trimmed || !isSafeHttpUrl(trimmed)) {
    return null;
  }
  return trimmed;
}

function selectVoiceActor(
  rawActors: Array<z.infer<typeof AniListVoiceActorSchema> | null> | null | undefined,
  category: MediaCategory,
): MediaVoiceActor | null {
  if (category === 'MANGA' || !rawActors || rawActors.length === 0) {
    return null;
  }

  const validActors = rawActors
    .map((actor) => {
      if (!actor || !Number.isInteger(actor.id) || actor.id <= 0) {
        return null;
      }
      const name = actor.name?.full?.trim();
      if (!name) {
        return null;
      }
      return {
        id: actor.id,
        name,
        image: toSafeMediaImageUrl(actor.image?.medium),
        language: actor.languageV2?.trim() || null,
      };
    })
    .filter((actor): actor is MediaVoiceActor => actor !== null);

  if (validActors.length === 0) {
    return null;
  }

  const isJapanese = (lang: string | null) =>
    Boolean(lang && lang.toLowerCase().includes('japanese'));
  const isChinese = (lang: string | null) =>
    Boolean(
      lang && (lang.toLowerCase().includes('chinese') || lang.toLowerCase().includes('mandarin')),
    );

  if (category === 'DONGHUA') {
    return (
      validActors.find((actor) => isChinese(actor.language)) ??
      validActors.find((actor) => isJapanese(actor.language)) ??
      validActors[0] ??
      null
    );
  }

  return validActors.find((actor) => isJapanese(actor.language)) ?? validActors[0] ?? null;
}

function mapCharacters(
  rawCharacters:
    { edges?: Array<z.infer<typeof AniListCharacterEdgeSchema> | null> | null } | null | undefined,
  category: MediaCategory,
): MediaCharacter[] {
  const edges = rawCharacters?.edges;
  if (!edges || edges.length === 0) {
    return [];
  }

  const seenIds = new Set<number>();
  const characters: MediaCharacter[] = [];

  for (const edge of edges) {
    const node = edge?.node;
    if (!node || !Number.isInteger(node.id) || node.id <= 0 || seenIds.has(node.id)) {
      continue;
    }
    const name = node.name?.full?.trim();
    if (!name) {
      continue;
    }
    seenIds.add(node.id);
    characters.push({
      id: node.id,
      name,
      image: toSafeMediaImageUrl(node.image?.medium),
      role: mapCharacterRole(edge?.role),
      voiceActor: selectVoiceActor(edge?.voiceActors, category),
    });
  }

  return characters;
}

export function mapAniListMediaItem(raw: unknown): MediaItem {
  const parsed = AniListMediaDetailSchema.parse(raw);
  const summary = buildMediaSummaryFromParsed(parsed);

  const relations: MediaRelation[] = [];
  for (const edge of parsed.relations?.edges ?? []) {
    if (!edge?.node) {
      continue;
    }
    relations.push({
      relationType: edge.relationType?.trim() || 'OTHER',
      media: buildMediaSummaryFromParsed(edge.node),
    });
  }

  const recommendations: MediaSummary[] = [];
  for (const node of parsed.recommendations?.nodes ?? []) {
    if (!node?.mediaRecommendation) {
      continue;
    }
    recommendations.push(buildMediaSummaryFromParsed(node.mediaRecommendation));
  }

  return {
    ...summary,
    countryOfOrigin: parsed.countryOfOrigin?.trim().toUpperCase() || null,
    synopsis: sanitizeSynopsis(parsed.description),
    bannerImage: parsed.bannerImage?.trim() || null,
    season: mapSeason(parsed.season),
    seasonYear: parsed.seasonYear ?? null,
    totalVolumes: parsed.volumes ?? null,
    durationMinutes: parsed.duration ?? null,
    startDate: formatAniListFuzzyDate(parsed.startDate),
    streamingLinks: mapExternalLinks(parsed.externalLinks),
    streamingEpisodes: mapStreamingEpisodes(parsed.streamingEpisodes),
    relations,
    recommendations,
    trailer: mapTrailer(parsed.trailer),
    studios: mapStudios(parsed.studios),
    characters: mapCharacters(parsed.characters, summary.category),
  };
}

export function mapAniListAiringSchedule(raw: unknown): AiringScheduleItem {
  const parsed = AniListAiringScheduleSchema.parse(raw);
  const streamingLinks = mapExternalLinks(parsed.media.externalLinks, { streamingOnly: true });

  return {
    scheduleId: parsed.id,
    episode: parsed.episode,
    airingAt: parsed.airingAt,
    media: buildMediaSummaryFromParsed(parsed.media),
    ...(streamingLinks.length > 0 ? { streamingLinks } : {}),
  };
}

const AniListAiringStatusItemSchema = z.object({
  id: z.number().int().positive(),
  status: z.string().nullish(),
  episodes: z.number().int().nullish(),
  nextAiringEpisode: AniListNextAiringSchema.nullish(),
});

export function mapAniListAiringStatusList(rawList: unknown): TrackedAiringStatus[] {
  if (!Array.isArray(rawList)) {
    return [];
  }

  const results: TrackedAiringStatus[] = [];
  for (const item of rawList) {
    if (!item || typeof item !== 'object') {
      continue;
    }
    const parsed = AniListAiringStatusItemSchema.safeParse(item);
    if (!parsed.success) {
      continue;
    }
    results.push({
      anilistId: parsed.data.id,
      status: mapReleaseStatus(parsed.data.status),
      totalEpisodes: parsed.data.episodes ?? null,
      nextAiring: parsed.data.nextAiringEpisode
        ? {
            episode: parsed.data.nextAiringEpisode.episode,
            airingAt: parsed.data.nextAiringEpisode.airingAt,
          }
        : null,
    });
  }

  return results;
}

export function mapAniListStreamingEpisodesToFallback(
  episodes: MediaStreamingEpisode[] | null | undefined,
): EpisodeSummary[] {
  if (!episodes || episodes.length === 0) {
    return [];
  }

  return episodes
    .map((episode, index) => {
      const number = extractEpisodeNumber(episode.title, index + 1);
      return {
        number,
        title: cleanEpisodeTitle(episode.title, number),
        airedAt: null,
        isFiller: false,
        isRecap: false,
        thumbnail: episode.thumbnail ?? null,
        streamUrl: episode.url || null,
        hasDetailedSynopsis: false,
      };
    })
    .sort((a, b) => a.number - b.number);
}
