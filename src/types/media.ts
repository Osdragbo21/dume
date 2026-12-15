export type MediaCategory = 'ANIME' | 'DONGHUA' | 'MANGA';

export type MediaFormat =
  | 'TV'
  | 'TV_SHORT'
  | 'MOVIE'
  | 'OVA'
  | 'ONA'
  | 'SPECIAL'
  | 'MANGA'
  | 'ONE_SHOT'
  | 'NOVEL'
  | 'UNKNOWN';

export type MediaReleaseStatus =
  | 'RELEASING'
  | 'FINISHED'
  | 'NOT_YET_RELEASED'
  | 'CANCELLED'
  | 'HIATUS';

export interface MediaTitles {
  romaji: string;
  english: string | null;
  native: string | null;
}

export interface StreamingLink {
  site: string;
  url: string;
  icon: string | null;
  color: string | null;
  isOfficial: boolean;
  source: 'ANILIST' | 'JIKAN';
}

export interface NextAiringInfo {
  episode: number;
  airingAt: number;
}

export interface MediaItem {
  key: string;
  anilistId: number;
  malId: number | null;
  category: MediaCategory;
  countryOfOrigin: string | null;
  format: MediaFormat;
  releaseStatus: MediaReleaseStatus;
  titles: MediaTitles;
  synopsis: string | null;
  coverImage: {
    large: string;
    extraLarge: string;
    accentColor: string | null;
  };
  bannerImage: string | null;
  genres: string[];
  averageScore: number | null;
  season: string | null;
  seasonYear: number | null;
  totalEpisodes: number | null;
  totalChapters: number | null;
  totalVolumes: number | null;
  nextAiring: NextAiringInfo | null;
  streamingLinks: StreamingLink[];
  relations?: MediaRelation[];
  recommendations?: MediaSummary[];
}

export type MediaSummary = Pick<
  MediaItem,
  | 'key'
  | 'anilistId'
  | 'malId'
  | 'category'
  | 'format'
  | 'releaseStatus'
  | 'titles'
  | 'coverImage'
  | 'genres'
  | 'averageScore'
  | 'totalEpisodes'
  | 'totalChapters'
  | 'nextAiring'
>;

export interface MediaRelation {
  relationType: string;
  media: MediaSummary;
}
