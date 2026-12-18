import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AiringScheduleItem } from '@/types/schedule';
import {
  formatScheduleCountdown,
  getCurrentLocalWeekRange,
  getLocalWeekdayKey,
  getNextAnimeSeason,
  groupScheduleByLocalWeekday,
} from './date';

function makeScheduleItem(scheduleId: number, date: Date): AiringScheduleItem {
  return {
    scheduleId,
    episode: 1,
    airingAt: Math.floor(date.getTime() / 1000),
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
      genres: ['Action'],
      averageScore: 80,
      totalEpisodes: 12,
      totalChapters: null,
      nextAiring: null,
    },
  };
}

describe('date local week utilities', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('calcula Lunes 00:00:00 a Domingo 23:59:59 en hora local (incluyendo borde de Domingo)', () => {
    // Miércoles 16 dic 2026 14:30 local
    const wednesday = new Date(2026, 11, 16, 14, 30, 0);
    vi.setSystemTime(wednesday);

    const wedRange = getCurrentLocalWeekRange(new Date());
    const expectedMonday = Math.floor(new Date(2026, 11, 14, 0, 0, 0, 0).getTime() / 1000);
    const expectedSunday = Math.floor(new Date(2026, 11, 20, 23, 59, 59, 999).getTime() / 1000);

    expect(wedRange.startTimestamp).toBe(expectedMonday);
    expect(wedRange.endTimestamp).toBe(expectedSunday);
    expect(wedRange.todayKey).toBe('WED');
    expect(wedRange.days.map((day) => day.key)).toEqual([
      'MON',
      'TUE',
      'WED',
      'THU',
      'FRI',
      'SAT',
      'SUN',
    ]);
    expect(wedRange.days.find((day) => day.isToday)?.key).toBe('WED');

    // Domingo 20 dic 2026 22:15 local (getDay() === 0) debe mantenerse en la misma semana
    const sunday = new Date(2026, 11, 20, 22, 15, 0);
    vi.setSystemTime(sunday);
    const sunRange = getCurrentLocalWeekRange(new Date());

    expect(sunRange.startTimestamp).toBe(expectedMonday);
    expect(sunRange.endTimestamp).toBe(expectedSunday);
    expect(sunRange.todayKey).toBe('SUN');
    expect(getLocalWeekdayKey(sunday)).toBe('SUN');
  });

  it('agrupa estrenos por día local ordenados cronológicamente', () => {
    const monLate = makeScheduleItem(1, new Date(2026, 11, 14, 21, 0, 0));
    const monEarly = makeScheduleItem(2, new Date(2026, 11, 14, 9, 30, 0));
    const sunNight = makeScheduleItem(3, new Date(2026, 11, 20, 23, 0, 0));

    const grouped = groupScheduleByLocalWeekday([monLate, sunNight, monEarly]);

    expect(grouped.MON.map((item) => item.scheduleId)).toEqual([2, 1]);
    expect(grouped.SUN.map((item) => item.scheduleId)).toEqual([3]);
    expect(grouped.TUE).toEqual([]);
  });

  it('distingue entre cuenta regresiva futura y episodio Emitido', () => {
    const now = new Date(2026, 11, 16, 12, 0, 0);
    vi.setSystemTime(now);
    const nowSec = Math.floor(now.getTime() / 1000);

    expect(formatScheduleCountdown(nowSec - 60)).toEqual({
      label: 'Emitido',
      isAired: true,
    });
    expect(formatScheduleCountdown(nowSec)).toEqual({
      label: 'Emitido',
      isAired: true,
    });
    expect(formatScheduleCountdown(nowSec + 90 * 60)).toEqual({
      label: 'En 1h 30m',
      isAired: false,
    });
  });

  it('calcula dinámicamente la próxima temporada de anime incluyendo cambio de año', () => {
    expect(getNextAnimeSeason(new Date(2026, 1, 15))).toEqual({
      season: 'SPRING',
      year: 2026,
      label: 'Primavera 2026',
    });
    expect(getNextAnimeSeason(new Date(2026, 4, 10))).toEqual({
      season: 'SUMMER',
      year: 2026,
      label: 'Verano 2026',
    });
    expect(getNextAnimeSeason(new Date(2026, 7, 20))).toEqual({
      season: 'FALL',
      year: 2026,
      label: 'Otoño 2026',
    });
    expect(getNextAnimeSeason(new Date(2026, 11, 18))).toEqual({
      season: 'WINTER',
      year: 2027,
      label: 'Invierno 2027',
    });
  });
});
