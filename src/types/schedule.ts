import type { MediaSummary, StreamingLink } from './media';

export interface AiringScheduleItem {
  scheduleId: number;
  episode: number;
  airingAt: number;
  media: MediaSummary;
  streamingLinks?: StreamingLink[];
}

export interface WeeklyScheduleParams {
  startTimestamp: number;
  endTimestamp: number;
  page?: number;
  perPage?: number;
  mediaIds?: number[];
}
