import { z } from 'zod';
import { normalizeExternalBaseUrl } from '@/config/externalSourcePresets';
import type {
  ExternalMangaChaptersResponse,
  ExternalMangaPagesResponse,
  ExternalMangaSearchResponse,
} from '@/types/externalSource';
import {
  EXTERNAL_SOURCE_TIMEOUT_MS,
  externalSourceFetchJson,
  parseSafeHttpUrl,
  parseWithSchema,
} from './client';

const mangaSearchItemSchema = z.object({
  slug: z.string().trim().min(1),
  title: z.string().trim().min(1),
  altTitles: z.array(z.string().trim().min(1)).optional(),
  type: z.string().optional().default(''),
  coverUrl: z.string().nullable().optional(),
  provider: z.string().trim().min(1),
});

const mangaSearchResponseSchema = z.object({
  query: z.string(),
  provider: z.string().trim().min(1),
  results: z.array(mangaSearchItemSchema),
});

const mangaChapterItemSchema = z.object({
  id: z.string().trim().min(1),
  number: z.coerce.number().finite().nonnegative(),
  label: z.string().trim().min(1).optional(),
  title: z.string().nullable().optional().default(null),
  language: z.string().trim().min(1).optional(),
  lang: z.string().trim().min(1).optional(),
  url: z.string().nullable().optional(),
  pages: z.coerce.number().int().nonnegative().nullable().optional().default(null),
  publishedAt: z.string().nullable().optional().default(null),
  volume: z.string().nullable().optional(),
  scanlator: z.string().nullable().optional(),
});

const mangaChaptersResponseSchema = z.object({
  slug: z.string().trim().min(1),
  provider: z.string().trim().min(1),
  lang: z.string().trim().min(1).optional(),
  chapters: z.array(mangaChapterItemSchema),
});

const mangaPageItemSchema = z.object({
  index: z.coerce.number().int().nonnegative(),
  url: z.string(),
  requiresProxy: z.boolean().optional().default(false),
  width: z.coerce.number().int().positive().nullable().optional(),
  height: z.coerce.number().int().positive().nullable().optional(),
});

const mangaPagesResponseSchema = z.object({
  chapterId: z.string().trim().min(1),
  provider: z.string().trim().min(1),
  pages: z.array(mangaPageItemSchema),
});

export function buildMangaImageProxyUrl(
  baseUrl: string,
  imageUrl: string,
  provider: string,
): string | null {
  const normalizedBase = normalizeExternalBaseUrl(baseUrl);
  const safeImageUrl = parseSafeHttpUrl(imageUrl);
  const safeProvider = provider.trim();

  if (!normalizedBase || !safeImageUrl || !safeProvider) {
    return null;
  }

  return `${normalizedBase}/api/manga/image?url=${encodeURIComponent(safeImageUrl)}&provider=${encodeURIComponent(safeProvider)}`;
}

export async function fetchExternalMangaSearch(
  baseUrl: string,
  query: string,
  provider: string,
  signal?: AbortSignal,
  timeoutMs: number = EXTERNAL_SOURCE_TIMEOUT_MS,
): Promise<ExternalMangaSearchResponse> {
  const safeQuery = encodeURIComponent(query.trim());
  const safeProvider = encodeURIComponent(provider.trim());
  const raw = await externalSourceFetchJson(
    baseUrl,
    `/api/manga/search?q=${safeQuery}&provider=${safeProvider}`,
    signal,
    timeoutMs,
  );
  const parsed = parseWithSchema(mangaSearchResponseSchema, raw, '/api/manga/search');

  return {
    query: parsed.query,
    provider: parsed.provider,
    results: parsed.results.map((item) => ({
      slug: item.slug,
      title: item.title,
      ...(item.altTitles ? { altTitles: item.altTitles } : {}),
      type: item.type,
      coverUrl: parseSafeHttpUrl(item.coverUrl),
      provider: item.provider,
    })),
  };
}

export async function fetchExternalMangaChapters(
  baseUrl: string,
  slug: string,
  provider: string,
  lang: string,
  signal?: AbortSignal,
  timeoutMs: number = EXTERNAL_SOURCE_TIMEOUT_MS,
): Promise<ExternalMangaChaptersResponse> {
  const safeSlug = encodeURIComponent(slug.trim());
  const safeProvider = encodeURIComponent(provider.trim());
  const safeLang = encodeURIComponent(lang.trim());
  const raw = await externalSourceFetchJson(
    baseUrl,
    `/api/manga/chapters?slug=${safeSlug}&provider=${safeProvider}&lang=${safeLang}`,
    signal,
    timeoutMs,
  );
  const parsed = parseWithSchema(mangaChaptersResponseSchema, raw, '/api/manga/chapters');
  const requestedLang = lang.trim().toLowerCase() || 'es-la';

  const chapters = [...parsed.chapters]
    .map((chapter) => {
      const safeUrl = parseSafeHttpUrl(chapter.url);
      return {
        id: chapter.id,
        number: chapter.number,
        label: chapter.label ?? String(chapter.number),
        title: chapter.title?.trim() || null,
        lang: (chapter.language ?? chapter.lang ?? requestedLang).toLowerCase(),
        pages: chapter.pages,
        publishedAt: chapter.publishedAt?.trim() || null,
        ...(chapter.volume !== undefined ? { volume: chapter.volume } : {}),
        ...(chapter.scanlator !== undefined ? { scanlator: chapter.scanlator } : {}),
        ...(safeUrl ? { url: safeUrl } : {}),
      };
    })
    .sort((a, b) => a.number - b.number || a.id.localeCompare(b.id));

  return {
    slug: parsed.slug,
    provider: parsed.provider,
    lang: (parsed.lang ?? chapters[0]?.lang ?? requestedLang).toLowerCase(),
    chapters,
  };
}

export async function fetchExternalMangaPages(
  baseUrl: string,
  chapterId: string,
  provider: string,
  signal?: AbortSignal,
  timeoutMs: number = EXTERNAL_SOURCE_TIMEOUT_MS,
): Promise<ExternalMangaPagesResponse> {
  const safeChapterId = encodeURIComponent(chapterId.trim());
  const safeProvider = encodeURIComponent(provider.trim());
  const raw = await externalSourceFetchJson(
    baseUrl,
    `/api/manga/pages?chapterId=${safeChapterId}&provider=${safeProvider}`,
    signal,
    timeoutMs,
  );
  const parsed = parseWithSchema(mangaPagesResponseSchema, raw, '/api/manga/pages');

  const pages = parsed.pages
    .map((page) => {
      const safeUrl = parseSafeHttpUrl(page.url);
      if (!safeUrl) {
        return null;
      }
      return {
        index: page.index,
        url: safeUrl,
        requiresProxy: page.requiresProxy,
        ...(page.width !== undefined ? { width: page.width } : {}),
        ...(page.height !== undefined ? { height: page.height } : {}),
      };
    })
    .filter((page): page is NonNullable<typeof page> => page !== null)
    .sort((a, b) => a.index - b.index);

  return {
    chapterId: parsed.chapterId,
    provider: parsed.provider,
    pages,
  };
}
