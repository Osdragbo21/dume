import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { type LocalWeekRange, getCurrentLocalWeekRange, getLocalDayStamp } from '@/lib/date';
import { STALE_TIMES, mediaQueryKeys } from '@/lib/queryClient';
import { getWeeklySchedule } from '@/services/mediaService';
import type { AiringScheduleItem } from '@/types/schedule';

export const MAX_SCHEDULE_PAGES = 6;
export const SCHEDULE_PER_PAGE = 50;
export const SCHEDULE_CLOCK_INTERVAL_MS = 60_000;

function parseDayStamp(dayStamp: string): Date {
  const [yearPart, monthPart, dayPart] = dayStamp.split('-').map(Number);
  if (!yearPart || !monthPart || !dayPart) {
    return new Date();
  }
  return new Date(yearPart, monthPart - 1, dayPart, 12, 0, 0, 0);
}

/**
 * Fetches the full Monday-Sunday local schedule from AniList with bounded pagination
 * and exposes a lightweight 60-second clock to update live countdowns cleanly.
 */
export function useWeeklySchedule() {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const intervalId = setInterval(() => {
      setNowMs(Date.now());
    }, SCHEDULE_CLOCK_INTERVAL_MS);

    return () => {
      clearInterval(intervalId);
    };
  }, []);

  const dayStamp = getLocalDayStamp(new Date(nowMs));
  const weekRange = useMemo<LocalWeekRange>(
    () => getCurrentLocalWeekRange(parseDayStamp(dayStamp)),
    [dayStamp],
  );

  const query = useQuery<AiringScheduleItem[]>({
    queryKey: mediaQueryKeys.schedule({
      startTimestamp: weekRange.startTimestamp,
      endTimestamp: weekRange.endTimestamp,
    }),
    staleTime: STALE_TIMES.SCHEDULE,
    queryFn: async ({ signal }) => {
      const seenIds = new Set<number>();
      const collected: AiringScheduleItem[] = [];

      for (let page = 1; page <= MAX_SCHEDULE_PAGES; page += 1) {
        if (signal.aborted) {
          break;
        }

        const result = await getWeeklySchedule(
          {
            startTimestamp: weekRange.startTimestamp - 1,
            endTimestamp: weekRange.endTimestamp + 1,
            page,
            perPage: SCHEDULE_PER_PAGE,
          },
          signal,
        );

        for (const item of result.items) {
          if (
            item.media.category === 'MANGA' ||
            item.airingAt < weekRange.startTimestamp ||
            item.airingAt > weekRange.endTimestamp ||
            seenIds.has(item.scheduleId)
          ) {
            continue;
          }
          seenIds.add(item.scheduleId);
          collected.push(item);
        }

        if (!result.pageInfo.hasNextPage || result.items.length === 0) {
          break;
        }
      }

      collected.sort((a, b) => a.airingAt - b.airingAt || a.scheduleId - b.scheduleId);
      return collected;
    },
  });

  return {
    items: query.data ?? [],
    weekRange,
    nowMs,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  };
}
