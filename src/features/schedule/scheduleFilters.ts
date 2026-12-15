import type { SplitMediaPlatformLink } from '@/components/media/SplitMediaCard';
import { WEEKDAY_ORDER, type WeekdayKey } from '@/lib/date';
import type { AiringScheduleItem } from '@/types/schedule';

export type ScheduleCategoryFilter = 'ALL' | 'ANIME' | 'DONGHUA';

export interface FilterScheduleOptions {
  category: ScheduleCategoryFilter;
  onlyLibrary: boolean;
  libraryKeys: ReadonlySet<string>;
}

export function filterScheduleItems(
  items: readonly AiringScheduleItem[],
  options: FilterScheduleOptions,
): AiringScheduleItem[] {
  return items.filter((item) => {
    if (options.category !== 'ALL' && item.media.category !== options.category) {
      return false;
    }
    if (options.onlyLibrary && !options.libraryKeys.has(item.media.key)) {
      return false;
    }
    return true;
  });
}

export function countGroupedSchedule(
  grouped: Record<WeekdayKey, AiringScheduleItem[]>,
): Record<WeekdayKey, number> {
  const counts: Record<WeekdayKey, number> = {
    MON: 0,
    TUE: 0,
    WED: 0,
    THU: 0,
    FRI: 0,
    SAT: 0,
    SUN: 0,
  };

  for (const key of WEEKDAY_ORDER) {
    counts[key] = grouped[key].length;
  }

  return counts;
}

/**
 * Selects the best streaming link for a schedule item, prioritizing the user's preferredPlatform.
 */
export function selectPrimaryPlatformLink(
  item: AiringScheduleItem,
  preferredPlatform?: string | null,
): SplitMediaPlatformLink | null {
  const links = item.streamingLinks;
  if (!links || links.length === 0) {
    return null;
  }

  const normalizedPref = preferredPlatform?.trim().toLowerCase();
  if (normalizedPref) {
    const preferred = links.find((link) => link.site.trim().toLowerCase() === normalizedPref);
    if (preferred) {
      return { label: preferred.site, url: preferred.url };
    }
  }

  const first = links[0];
  return first ? { label: first.site, url: first.url } : null;
}
