import type { MediaCategory } from './media';

export type NewsLanguage = 'es' | 'en';

export type NewsSourceId = 'ramenparados' | 'ann';

export interface NewsItem {
  id: string;
  title: string;
  url: string;
  date: string;
  author: string | null;
  excerpt: string;
  imageUrl: string | null;
  relatedMediaKey?: string;
  relatedMediaTitle?: string;
  sourceId?: NewsSourceId;
  sourceName?: string;
  language?: NewsLanguage;
  categories?: string[];
}

export interface GeneralNewsItem extends NewsItem {
  sourceId: NewsSourceId;
  sourceName: string;
  language: NewsLanguage;
  categories: string[];
}

export interface GeneralNewsSourceFailure {
  sourceId: NewsSourceId;
  sourceName: string;
  isRateLimit: boolean;
  message: string;
}

export interface GeneralNewsFeedResult {
  items: GeneralNewsItem[];
  failedSources: GeneralNewsSourceFailure[];
  fetchedAt: string;
}

export interface MediaNewsContext {
  mediaKey: string;
  mediaTitle: string;
  malId: number | null;
  category: MediaCategory;
}
