import type { MediaSummary } from './media';

export interface AiringScheduleItem {
  scheduleId: number;
  episode: number;
  airingAt: number;
  media: MediaSummary;
}

export interface WeeklyScheduleParams {
  startTimestamp: number;
  endTimestamp: number;
  page?: number;
  perPage?: number;
  mediaIds?: number[];
}
