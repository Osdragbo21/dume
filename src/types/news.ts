import type { MediaCategory } from './media';

export interface NewsItem {
  id: string;
  title: string;
  url: string;
  date: string;
  author: string | null;
  excerpt: string;
  imageUrl: string | null;
  relatedMediaKey: string;
  relatedMediaTitle: string;
}

export interface MediaNewsContext {
  mediaKey: string;
  mediaTitle: string;
  malId: number | null;
  category: MediaCategory;
}
