import type { MediaSummary } from './media';

export interface AiringScheduleItem {
  scheduleId: number;
  episode: number;
  airingAt: number;
  media: MediaSummary;
}
