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
