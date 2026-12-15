import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as mediaService from '@/services/mediaService';
import type * as MediaServiceModule from '@/services/mediaService';
import type { PaginatedResult } from '@/types/media';
import type { AiringScheduleItem } from '@/types/schedule';
import {
  MAX_SCHEDULE_PAGES,
  SCHEDULE_CLOCK_INTERVAL_MS,
  useWeeklySchedule,
} from './useWeeklySchedule';

vi.mock('@/services/mediaService', async (importOriginal) => {
  const actual = await importOriginal<typeof MediaServiceModule>();
  return {
    ...actual,
    getWeeklySchedule: vi.fn(),
  };
});

function makeScheduleItem(scheduleId: number, airingAt: number): AiringScheduleItem {
  return {
    scheduleId,
    episode: 4,
    airingAt,
    media: {
      key: `ANIME:${scheduleId}`,
      anilistId: scheduleId,
      malId: scheduleId,
      category: 'ANIME',
      format: 'TV',
      releaseStatus: 'RELEASING',
      titles: { romaji: `Serie ${scheduleId}`, english: null, native: null },
      coverImage: {
        large: 'https://cdn.example.com/l.jpg',
        extraLarge: 'https://cdn.example.com/xl.jpg',
        accentColor: null,
      },
      genres: ['Fantasy'],
      averageScore: 85,
      totalEpisodes: 12,
      totalChapters: null,
      nextAiring: null,
    },
  };
}

function makePage(
  items: AiringScheduleItem[],
  page: number,
  hasNextPage: boolean,
): PaginatedResult<AiringScheduleItem> {
  return {
    items,
    pageInfo: {
      total: items.length,
      currentPage: page,
      lastPage: hasNextPage ? page + 1 : page,
      hasNextPage,
      perPage: 50,
    },
  };
}

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  };
}

describe('useWeeklySchedule', () => {
  const getWeeklyScheduleMock = vi.mocked(mediaService.getWeeklySchedule);

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('recorre páginas de forma acotada dentro de la semana local y respeta MAX_SCHEDULE_PAGES', async () => {
    const now = new Date(2026, 11, 16, 12, 0, 0);
    const inWeekSec = Math.floor(new Date(2026, 11, 16, 18, 0, 0).getTime() / 1000);
    vi.setSystemTime(now);

    getWeeklyScheduleMock.mockImplementation(async ({ page = 1 }) =>
      makePage([makeScheduleItem(page, inWeekSec + page * 60)], page, true),
    );

    const { result } = renderHook(() => useWeeklySchedule(), { wrapper: createWrapper() });

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(getWeeklyScheduleMock).toHaveBeenCalledTimes(MAX_SCHEDULE_PAGES);
    expect(getWeeklyScheduleMock).toHaveBeenCalledWith(
      expect.objectContaining({ page: 1, perPage: 50 }),
      expect.any(AbortSignal),
    );
    expect(result.current.items).toHaveLength(MAX_SCHEDULE_PAGES);
  });

  it('actualiza nowMs cada 60s manteniendo estables startTimestamp/endTimestamp en el mismo día', async () => {
    vi.useFakeTimers();
    const startDate = new Date(2026, 11, 16, 10, 0, 0);
    vi.setSystemTime(startDate);

    getWeeklyScheduleMock.mockResolvedValue(makePage([], 1, false));

    const { result, unmount } = renderHook(() => useWeeklySchedule(), {
      wrapper: createWrapper(),
    });

    const initialRange = result.current.weekRange;
    const initialNow = result.current.nowMs;

    await act(async () => {
      await vi.advanceTimersByTimeAsync(SCHEDULE_CLOCK_INTERVAL_MS);
    });

    expect(result.current.nowMs).toBe(initialNow + SCHEDULE_CLOCK_INTERVAL_MS);
    expect(result.current.weekRange.startTimestamp).toBe(initialRange.startTimestamp);
    expect(result.current.weekRange.endTimestamp).toBe(initialRange.endTimestamp);
    expect(getWeeklyScheduleMock).toHaveBeenCalledTimes(1);

    unmount();
  });
});
