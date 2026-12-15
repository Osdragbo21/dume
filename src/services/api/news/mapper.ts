import { z } from 'zod';
import { isValidHttpUrl, sanitizeHtmlToExcerpt } from '@/lib/sanitizeText';
import type { GeneralNewsItem } from '@/types/news';

export const RAMEN_PARA_DOS_SOURCE = {
  id: 'ramenparados',
  name: 'Ramen Para Dos',
  language: 'es',
} as const;

export const ANN_SOURCE = {
  id: 'ann',
  name: 'Anime News Network',
  language: 'en',
} as const;

const HAS_TIMEZONE_SUFFIX_RE = /(?:Z|[+-]\d{2}:?\d{2})$/i;
const SPACE_DATETIME_RE = /^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2}:\d{2}(?:\.\d+)?)(.*)$/;

/**
 * Normalizes WordPress `date_gmt` values (typically lacking trailing `'Z'`)
 * into exact UTC ISO-8601 timestamps for reliable cross-source sorting.
 */
export function normalizeWordPressUtcDate(rawDateGmt: string): string | null {
  const trimmed = rawDateGmt.trim();
  if (!trimmed) {
    return null;
  }

  const withT = trimmed.replace(SPACE_DATETIME_RE, '$1T$2$3');
  const candidate = HAS_TIMEZONE_SUFFIX_RE.test(withT) ? withT : `${withT}Z`;
  const parsedMs = Date.parse(candidate);
  if (!Number.isFinite(parsedMs)) {
    return null;
  }
  return new Date(parsedMs).toISOString();
}

/**
 * Normalizes rss2json `pubDate` values (`"YYYY-MM-DD HH:mm:ss"`) into exact UTC ISO-8601.
 */
export function normalizeRss2JsonUtcDate(rawPubDate: string): string | null {
  const trimmed = rawPubDate.trim();
  if (!trimmed) {
    return null;
  }

  const spaceMatch = SPACE_DATETIME_RE.exec(trimmed);
  const candidate = spaceMatch
    ? `${spaceMatch[1]}T${spaceMatch[2]}${
        HAS_TIMEZONE_SUFFIX_RE.test(spaceMatch[3]?.trim() ?? '')
          ? (spaceMatch[3]?.trim() ?? '')
          : 'Z'
      }`
    : HAS_TIMEZONE_SUFFIX_RE.test(trimmed)
      ? trimmed
      : `${trimmed}Z`;

  const parsedMs = Date.parse(candidate);
  if (!Number.isFinite(parsedMs)) {
    return null;
  }
  return new Date(parsedMs).toISOString();
}

const wpSizeSchema = z
  .object({
    source_url: z.string().trim().optional(),
  })
  .passthrough();

const wpFeaturedMediaSchema = z
  .object({
    source_url: z.string().trim().optional(),
    media_details: z
      .object({
        sizes: z
          .object({
            medium_large: wpSizeSchema.optional(),
            medium: wpSizeSchema.optional(),
            large: wpSizeSchema.optional(),
          })
          .passthrough()
          .optional(),
      })
      .passthrough()
      .optional(),
  })
  .passthrough();

const wpPostSchema = z.object({
  id: z.number().int().positive(),
  date_gmt: z.string().trim().min(1),
  link: z.string().trim().refine(isValidHttpUrl, 'Invalid WP post URL'),
  title: z.object({
    rendered: z.string().trim().min(1),
  }),
  excerpt: z
    .object({
      rendered: z.string(),
    })
    .optional(),
  _embedded: z
    .object({
      'wp:featuredmedia': z.array(z.unknown()).optional(),
    })
    .passthrough()
    .optional(),
});

const wpPostsArraySchema = z.array(z.unknown());

const rss2JsonItemSchema = z.object({
  title: z.string().trim().min(1),
  pubDate: z.string().trim().min(1),
  link: z.string().trim().refine(isValidHttpUrl, 'Invalid RSS item URL'),
  guid: z.string().trim().optional(),
  author: z.string().nullish(),
  thumbnail: z.string().nullish(),
  description: z.string().nullish(),
  categories: z.array(z.string()).optional(),
});

const rss2JsonResponseSchema = z.object({
  status: z.literal('ok'),
  items: z.array(z.unknown()),
});

function extractWordPressFeaturedImage(embeddedMedia?: unknown[]): string | null {
  if (!embeddedMedia || embeddedMedia.length === 0) {
    return null;
  }

  for (const candidate of embeddedMedia) {
    const parsed = wpFeaturedMediaSchema.safeParse(candidate);
    if (!parsed.success) {
      continue;
    }

    const sizes = parsed.data.media_details?.sizes;
    const urls = [
      sizes?.medium_large?.source_url,
      sizes?.large?.source_url,
      parsed.data.source_url,
      sizes?.medium?.source_url,
    ];

    for (const url of urls) {
      if (url && isValidHttpUrl(url)) {
        return url;
      }
    }
  }

  return null;
}

/**
 * Validates and normalizes a Ramen Para Dos WordPress REST API v2 response.
 */
export function mapRamenParaDosPosts(raw: unknown): GeneralNewsItem[] {
  const entries = wpPostsArraySchema.parse(raw);
  const items: GeneralNewsItem[] = [];

  for (const entry of entries) {
    const parsed = wpPostSchema.safeParse(entry);
    if (!parsed.success) {
      continue;
    }

    const utcDate = normalizeWordPressUtcDate(parsed.data.date_gmt);
    if (!utcDate) {
      continue;
    }

    const cleanTitle = sanitizeHtmlToExcerpt(parsed.data.title.rendered);
    if (!cleanTitle) {
      continue;
    }

    const cleanExcerpt = sanitizeHtmlToExcerpt(parsed.data.excerpt?.rendered);
    const imageUrl = extractWordPressFeaturedImage(parsed.data._embedded?.['wp:featuredmedia']);

    items.push({
      id: `${RAMEN_PARA_DOS_SOURCE.id}:${parsed.data.id}`,
      title: cleanTitle,
      url: parsed.data.link,
      date: utcDate,
      author: null,
      excerpt: cleanExcerpt,
      imageUrl,
      sourceId: RAMEN_PARA_DOS_SOURCE.id,
      sourceName: RAMEN_PARA_DOS_SOURCE.name,
      language: RAMEN_PARA_DOS_SOURCE.language,
      categories: ['Anime y Manga'],
    });
  }

  return items;
}

/**
 * Validates and normalizes an Anime News Network RSS response adapted via rss2json.
 */
export function mapAnnRss2JsonResponse(raw: unknown): GeneralNewsItem[] {
  const payload = rss2JsonResponseSchema.parse(raw);
  const items: GeneralNewsItem[] = [];

  for (const entry of payload.items) {
    const parsed = rss2JsonItemSchema.safeParse(entry);
    if (!parsed.success) {
      continue;
    }

    const utcDate = normalizeRss2JsonUtcDate(parsed.data.pubDate);
    if (!utcDate) {
      continue;
    }

    const cleanTitle = sanitizeHtmlToExcerpt(parsed.data.title);
    if (!cleanTitle) {
      continue;
    }

    const cleanExcerpt = sanitizeHtmlToExcerpt(parsed.data.description);
    const trimmedThumb = parsed.data.thumbnail?.trim() ?? '';
    const imageUrl = trimmedThumb && isValidHttpUrl(trimmedThumb) ? trimmedThumb : null;
    const rawId = parsed.data.guid?.trim() || parsed.data.link;
    const categories = (parsed.data.categories ?? [])
      .map((cat) => sanitizeHtmlToExcerpt(cat))
      .filter((cat) => cat.length > 0);

    items.push({
      id: `${ANN_SOURCE.id}:${rawId}`,
      title: cleanTitle,
      url: parsed.data.link,
      date: utcDate,
      author: parsed.data.author?.trim() || null,
      excerpt: cleanExcerpt,
      imageUrl,
      sourceId: ANN_SOURCE.id,
      sourceName: ANN_SOURCE.name,
      language: ANN_SOURCE.language,
      categories,
    });
  }

  return items;
}
