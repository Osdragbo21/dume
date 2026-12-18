import type { MediaReleaseStatus, MediaSummary, NextAiringInfo, StreamingLink } from './media';

export interface AiringScheduleItem {
  scheduleId: number;
  episode: number;
  airingAt: number;
  media: MediaSummary;
  streamingLinks?: StreamingLink[];
}

export interface TrackedAiringStatus {
  anilistId: number;
  status: MediaReleaseStatus;
  totalEpisodes: number | null;
  nextAiring: NextAiringInfo | null;
}

export interface WeeklyScheduleParams {
  startTimestamp: number;
  endTimestamp: number;
  page?: number;
  perPage?: number;
  mediaIds?: number[];
}
