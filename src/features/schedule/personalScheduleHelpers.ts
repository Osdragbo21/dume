import { formatAiringCountdown, formatLocalTime, getLocalDayStamp } from '@/lib/date';
import type { LibraryEntry } from '@/types/library';
import type { NextAiringInfo } from '@/types/media';
import type { TrackedAiringStatus } from '@/types/schedule';
import type { ScheduleCategoryFilter } from './scheduleFilters';

export interface PersonalScheduleEntry {
  entry: LibraryEntry;
  nextAiring: NextAiringInfo;
}

export function buildPersonalScheduleEntries(
  entriesMap: Record<string, LibraryEntry>,
  statusById: Record<number, TrackedAiringStatus>,
  category: ScheduleCategoryFilter,
): PersonalScheduleEntry[] {
  const items: PersonalScheduleEntry[] = [];

  for (const entry of Object.values(entriesMap)) {
    if (entry.deletedAt !== null || entry.category === 'MANGA') {
      continue;
    }
    if (entry.status !== 'ACTIVE' && entry.status !== 'PLANNED') {
      continue;
    }
    if (category !== 'ALL' && entry.category !== category) {
      continue;
    }

    const liveStatus = statusById[entry.anilistId];
    const nextAiring = liveStatus ? liveStatus.nextAiring : entry.snapshot.nextAiring;
    if (!nextAiring) {
      continue;
    }

    items.push({ entry, nextAiring });
  }

  items.sort(
    (a, b) =>
      a.nextAiring.airingAt - b.nextAiring.airingAt || a.entry.anilistId - b.entry.anilistId,
  );

  return items;
}

export function formatPersonalAiringWhen(
  airingAtSeconds: number,
  nowMs = Date.now(),
): {
  dayTimeLabel: string;
  countdownLabel: string;
  isRecentlyAired: boolean;
} {
  const nowDate = new Date(nowMs);
  const tomorrowDate = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate() + 1);

  const airingDate = new Date(airingAtSeconds * 1000);
  const airingDayStamp = getLocalDayStamp(airingDate);
  const timeText = formatLocalTime(airingAtSeconds);

  let dayPrefix: string;
  if (airingDayStamp === getLocalDayStamp(nowDate)) {
    dayPrefix = 'Hoy';
  } else if (airingDayStamp === getLocalDayStamp(tomorrowDate)) {
    dayPrefix = 'Mañana';
  } else {
    dayPrefix = new Intl.DateTimeFormat('es-ES', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    }).format(airingDate);
  }

  const dayTimeLabel = `${dayPrefix} ${timeText}`;
  const isRecentlyAired = airingAtSeconds * 1000 <= nowMs;

  return {
    dayTimeLabel,
    countdownLabel: isRecentlyAired
      ? 'Emitido recientemente'
      : formatAiringCountdown(airingAtSeconds, nowMs),
    isRecentlyAired,
  };
}
