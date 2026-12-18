import type { MediaSeason } from '@/types/media';
import type { AiringScheduleItem } from '@/types/schedule';

export type WeekdayKey = 'MON' | 'TUE' | 'WED' | 'THU' | 'FRI' | 'SAT' | 'SUN';

export const WEEKDAY_ORDER: readonly WeekdayKey[] = [
  'MON',
  'TUE',
  'WED',
  'THU',
  'FRI',
  'SAT',
  'SUN',
];

const WEEKDAY_META: Record<WeekdayKey, { shortLabel: string; fullLabel: string }> = {
  MON: { shortLabel: 'Lun', fullLabel: 'Lunes' },
  TUE: { shortLabel: 'Mar', fullLabel: 'Martes' },
  WED: { shortLabel: 'Mié', fullLabel: 'Miércoles' },
  THU: { shortLabel: 'Jue', fullLabel: 'Jueves' },
  FRI: { shortLabel: 'Vie', fullLabel: 'Viernes' },
  SAT: { shortLabel: 'Sáb', fullLabel: 'Sábado' },
  SUN: { shortLabel: 'Dom', fullLabel: 'Domingo' },
};

export interface WeekdayDescriptor {
  key: WeekdayKey;
  shortLabel: string;
  fullLabel: string;
  dayNumber: number;
  dateLabel: string;
  isToday: boolean;
}

export interface LocalWeekRange {
  startTimestamp: number;
  endTimestamp: number;
  todayKey: WeekdayKey;
  days: WeekdayDescriptor[];
}

/**
 * Formats an airing Unix timestamp (in seconds) into a concise Spanish countdown.
 */
export function formatAiringCountdown(airingAtSeconds: number, nowMs = Date.now()): string {
  const deltaSeconds = Math.floor(airingAtSeconds - nowMs / 1000);
  if (deltaSeconds <= 0) {
    return 'En emisión ahora';
  }

  const totalMinutes = Math.floor(deltaSeconds / 60);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  if (days > 0) {
    return `En ${days}d ${hours}h`;
  }
  if (hours > 0) {
    return `En ${hours}h ${minutes}m`;
  }
  return `En ${Math.max(1, minutes)}m`;
}

/**
 * Formats a schedule countdown, returning `{ label: 'Emitido', isAired: true }`
 * once the episode airing timestamp has passed.
 */
export function formatScheduleCountdown(
  airingAtSeconds: number,
  nowMs = Date.now(),
): { label: string; isAired: boolean } {
  if (airingAtSeconds * 1000 <= nowMs) {
    return { label: 'Emitido', isAired: true };
  }
  return {
    label: formatAiringCountdown(airingAtSeconds, nowMs),
    isAired: false,
  };
}

/**
 * Checks whether a Unix timestamp (seconds) falls on today's date in the user's local timezone.
 */
export function isTimestampTodayLocal(airingAtSeconds: number, now = new Date()): boolean {
  const target = new Date(airingAtSeconds * 1000);
  return (
    target.getFullYear() === now.getFullYear() &&
    target.getMonth() === now.getMonth() &&
    target.getDate() === now.getDate()
  );
}

/**
 * Formats a Unix timestamp (seconds) as local 24h time (e.g. "14:30").
 */
export function formatLocalTime(airingAtSeconds: number): string {
  return new Intl.DateTimeFormat('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(airingAtSeconds * 1000));
}

/**
 * Returns a local calendar-day identifier (YYYY-M-D) stable across 60-second clock ticks.
 */
export function getLocalDayStamp(date = new Date()): string {
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
}

/**
 * Maps a Date or Unix timestamp (seconds) to its Monday-first local weekday key.
 */
export function getLocalWeekdayKey(value: Date | number): WeekdayKey {
  const date = typeof value === 'number' ? new Date(value * 1000) : value;
  const mondayFirstIndex = (date.getDay() + 6) % 7;
  return WEEKDAY_ORDER[mondayFirstIndex] ?? 'MON';
}

/**
 * Computes Monday 00:00:00 through Sunday 23:59:59 in the user's local timezone
 * as Unix timestamps (seconds), along with descriptors for all 7 days.
 */
export function getCurrentLocalWeekRange(now = new Date()): LocalWeekRange {
  const mondayOffset = (now.getDay() + 6) % 7;
  const monday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - mondayOffset,
    0,
    0,
    0,
    0,
  );
  const sunday = new Date(
    monday.getFullYear(),
    monday.getMonth(),
    monday.getDate() + 6,
    23,
    59,
    59,
    999,
  );

  const todayKey = getLocalWeekdayKey(now);
  const dateFormatter = new Intl.DateTimeFormat('es-ES', {
    day: 'numeric',
    month: 'short',
  });

  const days: WeekdayDescriptor[] = WEEKDAY_ORDER.map((key, index) => {
    const dayDate = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + index);
    const meta = WEEKDAY_META[key];
    return {
      key,
      shortLabel: meta.shortLabel,
      fullLabel: meta.fullLabel,
      dayNumber: dayDate.getDate(),
      dateLabel: dateFormatter.format(dayDate),
      isToday: key === todayKey,
    };
  });

  return {
    startTimestamp: Math.floor(monday.getTime() / 1000),
    endTimestamp: Math.floor(sunday.getTime() / 1000),
    todayKey,
    days,
  };
}

/**
 * Groups schedule items by their local weekday (Monday-Sunday) sorted chronologically.
 */
export function groupScheduleByLocalWeekday(
  items: readonly AiringScheduleItem[],
): Record<WeekdayKey, AiringScheduleItem[]> {
  const grouped: Record<WeekdayKey, AiringScheduleItem[]> = {
    MON: [],
    TUE: [],
    WED: [],
    THU: [],
    FRI: [],
    SAT: [],
    SUN: [],
  };

  for (const item of items) {
    const dayKey = getLocalWeekdayKey(item.airingAt);
    grouped[dayKey].push(item);
  }

  for (const key of WEEKDAY_ORDER) {
    grouped[key].sort((a, b) => a.airingAt - b.airingAt || a.scheduleId - b.scheduleId);
  }

  return grouped;
}

export interface NextAnimeSeasonInfo {
  season: MediaSeason;
  year: number;
  label: string;
}

/**
 * Computes the upcoming anime season relative to `now` (Winter: Jan-Mar, Spring: Apr-Jun,
 * Summer: Jul-Sep, Fall: Oct-Dec).
 */
export function getNextAnimeSeason(now = new Date()): NextAnimeSeasonInfo {
  const month = now.getMonth();
  const year = now.getFullYear();

  if (month <= 2) {
    return {
      season: 'SPRING',
      year,
      label: `Primavera ${year}`,
    };
  }
  if (month <= 5) {
    return {
      season: 'SUMMER',
      year,
      label: `Verano ${year}`,
    };
  }
  if (month <= 8) {
    return {
      season: 'FALL',
      year,
      label: `Otoño ${year}`,
    };
  }
  return {
    season: 'WINTER',
    year: year + 1,
    label: `Invierno ${year + 1}`,
  };
}
