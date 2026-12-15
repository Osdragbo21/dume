import type { GeneralNewsItem, NewsLanguage, NewsSourceId } from '@/types/news';

export type NewsLanguageFilter = 'ALL' | NewsLanguage;
export type NewsSourceFilter = 'ALL' | NewsSourceId;

export interface GeneralNewsFilterOptions {
  language: NewsLanguageFilter;
  source: NewsSourceFilter;
  query: string;
}

export interface NewsLanguageCounts {
  all: number;
  es: number;
  en: number;
}

export function normalizeNewsSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function countNewsByLanguage(items: readonly GeneralNewsItem[]): NewsLanguageCounts {
  let es = 0;
  let en = 0;

  for (const item of items) {
    if (item.language === 'es') {
      es += 1;
    } else {
      en += 1;
    }
  }

  return {
    all: items.length,
    es,
    en,
  };
}

export function filterGeneralNews(
  items: readonly GeneralNewsItem[],
  { language, source, query }: GeneralNewsFilterOptions,
): GeneralNewsItem[] {
  const normalizedQuery = normalizeNewsSearchText(query);

  return items.filter((item) => {
    if (language !== 'ALL' && item.language !== language) {
      return false;
    }
    if (source !== 'ALL' && item.sourceId !== source) {
      return false;
    }
    if (!normalizedQuery) {
      return true;
    }

    const searchable = normalizeNewsSearchText(
      [item.title, item.excerpt, item.sourceName, item.author ?? '', ...item.categories].join(' '),
    );
    return searchable.includes(normalizedQuery);
  });
}
