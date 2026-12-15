export interface EpisodeSummary {
  number: number;
  title: string;
  airedAt: string | null;
  isFiller: boolean;
  isRecap: boolean;
  thumbnail: string | null;
  streamUrl: string | null;
  hasDetailedSynopsis: boolean;
}

export interface EpisodeDetail extends EpisodeSummary {
  synopsis: string | null;
  durationSeconds: number | null;
}

export type EpisodeSource = 'JIKAN' | 'ANILIST_FALLBACK';

export interface EpisodeListResult {
  items: EpisodeSummary[];
  currentPage: number;
  lastPage: number;
  hasNextPage: boolean;
  source: EpisodeSource;
}
