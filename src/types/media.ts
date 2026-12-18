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
  'RELEASING' | 'FINISHED' | 'NOT_YET_RELEASED' | 'CANCELLED' | 'HIATUS';

export type MediaSeason = 'WINTER' | 'SPRING' | 'SUMMER' | 'FALL';

export type MediaSort =
  'TRENDING_DESC' | 'POPULARITY_DESC' | 'SCORE_DESC' | 'UPDATED_AT_DESC' | 'START_DATE_DESC';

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

export interface MediaStreamingEpisode {
  title: string;
  thumbnail: string | null;
  url: string;
  site: string;
}

export interface NextAiringInfo {
  episode: number;
  airingAt: number;
}

export interface MediaTrailer {
  id: string;
  site: 'youtube';
  thumbnail: string;
}

export interface MediaStudio {
  id: number;
  name: string;
  isMain: boolean;
  isAnimationStudio: boolean;
}

export interface MediaVoiceActor {
  id: number;
  name: string;
  image: string | null;
  language: string | null;
}

export type MediaCharacterRole = 'MAIN' | 'SUPPORTING' | 'BACKGROUND';

export interface MediaCharacter {
  id: number;
  name: string;
  image: string | null;
  role: MediaCharacterRole;
  voiceActor: MediaVoiceActor | null;
}

export interface MediaThemes {
  openings: string[];
  endings: string[];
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
  isAdult?: boolean;
  averageScore: number | null;
  season: MediaSeason | null;
  seasonYear: number | null;
  totalEpisodes: number | null;
  totalChapters: number | null;
  totalVolumes: number | null;
  durationMinutes?: number | null;
  startDate?: string | null;
  nextAiring: NextAiringInfo | null;
  streamingLinks: StreamingLink[];
  streamingEpisodes?: MediaStreamingEpisode[];
  relations?: MediaRelation[];
  recommendations?: MediaSummary[];
  trailer?: MediaTrailer | null;
  studios?: MediaStudio[];
  characters?: MediaCharacter[];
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
  | 'isAdult'
  | 'averageScore'
  | 'totalEpisodes'
  | 'totalChapters'
  | 'durationMinutes'
  | 'nextAiring'
>;

export interface MediaRelation {
  relationType: string;
  media: MediaSummary;
}

export interface MediaPageInfo {
  total: number;
  currentPage: number;
  lastPage: number;
  hasNextPage: boolean;
  perPage: number;
}

export interface PaginatedResult<T> {
  items: T[];
  pageInfo: MediaPageInfo;
}

export interface MediaSearchParams {
  search?: string;
  category?: MediaCategory | 'ALL';
  countryOfOrigin?: string;
  genre?: string;
  genreNotIn?: string[];
  releaseStatus?: MediaReleaseStatus;
  season?: MediaSeason;
  seasonYear?: number;
  format?: MediaFormat;
  sort?: MediaSort[];
  page?: number;
  perPage?: number;
}

export interface TrendingMediaParams {
  category?: MediaCategory | 'ALL';
  countryOfOrigin?: string;
  genreNotIn?: string[];
  page?: number;
  perPage?: number;
}

export interface StudioMediaParams {
  studioId: number;
  page?: number;
  perPage?: number;
}

export interface StudioMediaResult extends PaginatedResult<MediaSummary> {
  studio: {
    id: number;
    name: string;
  } | null;
}
