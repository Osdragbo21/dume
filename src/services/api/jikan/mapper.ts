import { z } from 'zod';
import type { EpisodeDetail, EpisodeSummary } from '@/types/episode';
import type { StreamingLink } from '@/types/media';
import type { MediaNewsContext, NewsItem } from '@/types/news';

export interface JikanEpisodesPage {
  items: EpisodeSummary[];
  currentPage: number;
  lastPage: number;
  hasNextPage: boolean;
}

const HTML_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  rsquo: '’',
  lsquo: '‘',
  rdquo: '”',
  ldquo: '“',
  aacute: 'á',
  eacute: 'é',
  iacute: 'í',
  oacute: 'ó',
  uacute: 'ú',
  ntilde: 'ñ',
  uuml: 'ü',
  Aacute: 'Á',
  Eacute: 'É',
  Iacute: 'Í',
  Oacute: 'Ó',
  Uacute: 'Ú',
  Ntilde: 'Ñ',
  Uuml: 'Ü',
  iexcl: '¡',
  iquest: '¿',
};

function decodeHtmlEntities(text: string): string {
  return text.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (match, entity: string) => {
    if (entity.startsWith('#x') || entity.startsWith('#X')) {
      const code = Number.parseInt(entity.slice(2), 16);
      return Number.isFinite(code) && code >= 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : match;
    }

    if (entity.startsWith('#')) {
      const code = Number.parseInt(entity.slice(1), 10);
      return Number.isFinite(code) && code >= 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : match;
    }

    return HTML_ENTITIES[entity] ?? HTML_ENTITIES[entity.toLowerCase()] ?? match;
  });
}

/**
 * Strips HTML tags, embedded script/style blocks, and common HTML entities,
 * returning null when the resulting plain text is empty.
 */
export function sanitizeJikanText(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') {
    return null;
  }

  const withoutScripts = raw
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '');

  const withLineBreaks = withoutScripts
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|blockquote)>/gi, '\n');

  const withoutTags = withLineBreaks.replace(/<[^>]*>/g, '');
  const decoded = decodeHtmlEntities(withoutTags);

  const normalized = decoded
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/[ \t]*\n[ \t]*/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return normalized.length > 0 ? normalized : null;
}

/**
 * Plain-text cleanup for required string fields such as news excerpts.
 */
export function sanitizeJikanExcerpt(raw: string | null | undefined): string {
  return sanitizeJikanText(raw) ?? '';
}

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

const jikanEpisodeSummarySchema = z.object({
  mal_id: z.number().int().positive(),
  title: z.string().nullish(),
  title_japanese: z.string().nullish(),
  title_romanji: z.string().nullish(),
  aired: z.string().nullish(),
  filler: z.boolean().nullish(),
  recap: z.boolean().nullish(),
  url: z.string().nullish(),
});

type JikanEpisodeSummaryRaw = z.infer<typeof jikanEpisodeSummarySchema>;

const jikanEpisodesResponseSchema = z.object({
  data: z.array(jikanEpisodeSummarySchema),
  pagination: z.object({
    last_visible_page: z.number().int().nonnegative(),
    has_next_page: z.boolean(),
  }),
});

const jikanEpisodeDetailSchema = z.object({
  data: jikanEpisodeSummarySchema.extend({
    duration: z.number().nonnegative().nullish(),
    synopsis: z.string().nullish(),
  }),
});

const jikanNewsItemSchema = z.object({
  mal_id: z.number().int().positive(),
  url: z.string().trim().min(1),
  title: z.string().trim().min(1),
  date: z.string().trim().min(1),
  author_username: z.string().nullish(),
  images: z
    .object({
      jpg: z
        .object({
          image_url: z.string().nullish(),
        })
        .nullish(),
    })
    .nullish(),
  excerpt: z.string().nullish(),
});

type JikanNewsItemRaw = z.infer<typeof jikanNewsItemSchema>;

const jikanNewsResponseSchema = z.object({
  data: z.array(jikanNewsItemSchema),
});

const jikanStreamingLinkSchema = z.object({
  name: z.string().trim().min(1),
  url: z.string().trim().refine(isValidHttpUrl, 'Invalid streaming URL'),
});

type JikanStreamingLinkRaw = z.infer<typeof jikanStreamingLinkSchema>;

const jikanStreamingResponseSchema = z.object({
  data: z.array(z.unknown()),
});

function normalizeEpisodeSummary(parsed: JikanEpisodeSummaryRaw): EpisodeSummary {
  const resolvedTitle =
    parsed.title?.trim() ||
    parsed.title_romanji?.trim() ||
    parsed.title_japanese?.trim() ||
    `Episodio ${parsed.mal_id}`;

  return {
    number: parsed.mal_id,
    title: resolvedTitle,
    airedAt: parsed.aired?.trim() || null,
    isFiller: Boolean(parsed.filler),
    isRecap: Boolean(parsed.recap),
    thumbnail: null,
    streamUrl: parsed.url?.trim() || null,
    hasDetailedSynopsis: true,
  };
}

function normalizeNewsItem(parsed: JikanNewsItemRaw, context: MediaNewsContext): NewsItem {
  return {
    id: `${context.mediaKey}:news:${parsed.mal_id}`,
    title: sanitizeJikanExcerpt(parsed.title) || parsed.title,
    url: parsed.url,
    date: parsed.date,
    author: parsed.author_username?.trim() || null,
    excerpt: sanitizeJikanExcerpt(parsed.excerpt),
    imageUrl: parsed.images?.jpg?.image_url?.trim() || null,
    relatedMediaKey: context.mediaKey,
    relatedMediaTitle: context.mediaTitle,
  };
}

function normalizeStreamingLink(parsed: JikanStreamingLinkRaw): StreamingLink {
  return {
    site: parsed.name,
    url: parsed.url,
    icon: null,
    color: null,
    isOfficial: true,
    source: 'JIKAN',
  };
}

/** Validates and maps a single Jikan v4 episode item into an EpisodeSummary. */
export function mapJikanEpisodeSummary(raw: unknown): EpisodeSummary {
  const parsed = jikanEpisodeSummarySchema.parse(raw);
  return normalizeEpisodeSummary(parsed);
}

/** Validates and maps a paginated Jikan v4 episodes response. */
export function mapJikanEpisodesResponse(raw: unknown, requestedPage = 1): JikanEpisodesPage {
  const parsed = jikanEpisodesResponseSchema.parse(raw);
  const currentPage = Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;

  return {
    items: parsed.data.map(normalizeEpisodeSummary),
    currentPage,
    lastPage: Math.max(1, parsed.pagination.last_visible_page),
    hasNextPage: parsed.pagination.has_next_page,
  };
}

/** Validates and maps a Jikan v4 single episode detail response. */
export function mapJikanEpisodeDetail(raw: unknown): EpisodeDetail {
  const parsed = jikanEpisodeDetailSchema.parse(raw);

  return {
    ...normalizeEpisodeSummary(parsed.data),
    synopsis: sanitizeJikanText(parsed.data.synopsis),
    durationSeconds: parsed.data.duration ?? null,
  };
}

/** Validates and maps a single Jikan v4 news item into a NewsItem. */
export function mapJikanNewsItem(raw: unknown, context: MediaNewsContext): NewsItem {
  const parsed = jikanNewsItemSchema.parse(raw);
  return normalizeNewsItem(parsed, context);
}

/** Validates and maps a Jikan v4 news list response into NewsItem[]. */
export function mapJikanNewsResponse(raw: unknown, context: MediaNewsContext): NewsItem[] {
  const parsed = jikanNewsResponseSchema.parse(raw);
  return parsed.data.map((item) => normalizeNewsItem(item, context));
}

/** Validates and maps a single Jikan v4 streaming link entry. */
export function mapJikanStreamingLink(raw: unknown): StreamingLink {
  const parsed = jikanStreamingLinkSchema.parse(raw);
  return normalizeStreamingLink(parsed);
}

/** Validates and maps Jikan v4 streaming links, filtering out empty names or invalid URLs. */
export function mapJikanStreamingResponse(raw: unknown): StreamingLink[] {
  const parsed = jikanStreamingResponseSchema.parse(raw);
  const links: StreamingLink[] = [];

  for (const entry of parsed.data) {
    const validated = jikanStreamingLinkSchema.safeParse(entry);
    if (validated.success) {
      links.push(normalizeStreamingLink(validated.data));
    }
  }

  return links;
}
