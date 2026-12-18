import { describe, expect, it } from 'vitest';
import type { LibraryEntry } from '@/types/library';
import {
  computeLibraryStats,
  DEFAULT_EPISODE_DURATION_MINUTES,
  DEFAULT_MOVIE_DURATION_MINUTES,
  formatWatchTimeLabel,
} from './libraryStats';

function makeEntry(overrides: Partial<LibraryEntry> = {}): LibraryEntry {
  const category = overrides.category ?? 'ANIME';
  const anilistId = overrides.anilistId ?? 1;
  const key = `${category}:${anilistId}`;

  return {
    id: key,
    anilistId,
    malId: anilistId * 10,
    category,
    status: 'ACTIVE',
    progress: 4,
    progressVolumes: null,
    watchedEpisodes: [1, 2, 3, 4],
    score: 8,
    isFavorite: false,
    preferredPlatform: null,
    notes: '',
    startedAt: '2026-11-10T00:00:00.000Z',
    completedAt: null,
    createdAt: '2026-11-10T00:00:00.000Z',
    updatedAt: '2026-11-12T00:00:00.000Z',
    deletedAt: null,
    syncStatus: 'local',
    snapshot: {
      key,
      anilistId,
      malId: anilistId * 10,
      category,
      format: category === 'MANGA' ? 'MANGA' : 'TV',
      releaseStatus: 'FINISHED',
      titles: { romaji: `Obra ${anilistId}`, english: null, native: null },
      coverImage: { large: 'l.jpg', extraLarge: 'xl.jpg', accentColor: null },
      genres: ['Action', 'Sci-Fi'],
      averageScore: 84,
      totalEpisodes: category === 'MANGA' ? null : 12,
      totalChapters: category === 'MANGA' ? 50 : null,
      durationMinutes: null,
      nextAiring: null,
    },
    ...overrides,
  };
}

describe('libraryStats (computeLibraryStats)', () => {
  it('maneja biblioteca vacía sin valores NaN y con 6 meses en cero', () => {
    const stats = computeLibraryStats([], new Date('2026-12-15T12:00:00.000Z'));

    expect(stats.totalEntries).toBe(0);
    expect(stats.totalEpisodesWatched).toBe(0);
    expect(stats.totalChaptersRead).toBe(0);
    expect(stats.averageScore).toBeNull();
    expect(stats.watchTime.totalMinutes).toBe(0);
    expect(stats.watchTime.hasEstimatedDuration).toBe(false);
    expect(formatWatchTimeLabel(stats.watchTime)).toBe('0 h');
    expect(stats.categoryBreakdown.every((item) => item.count === 0 && item.percentage === 0)).toBe(
      true,
    );
    expect(stats.topGenres).toEqual([]);
    expect(stats.monthlyActivity).toHaveLength(6);
    expect(stats.hasMonthlyActivity).toBe(false);
  });

  it('calcula horas vistas con durationMinutes real y respaldos 24m/90m, ignorando deletedAt y fechas inválidas', () => {
    const now = new Date('2026-12-15T12:00:00.000Z');
    const base = makeEntry();

    const animeRealDuration = makeEntry({
      anilistId: 1,
      category: 'ANIME',
      status: 'COMPLETED',
      progress: 10,
      score: 9.5,
      isFavorite: true,
      startedAt: '2026-10-05T10:00:00.000Z',
      completedAt: '2026-12-01T10:00:00.000Z',
      snapshot: {
        ...base.snapshot,
        key: 'ANIME:1',
        anilistId: 1,
        durationMinutes: 30, // 10 * 30 = 300 min
        genres: ['Action', 'Adventure'],
      },
    });

    const donghuaFallbackSeries = makeEntry({
      anilistId: 2,
      category: 'DONGHUA',
      status: 'ACTIVE',
      progress: 5, // 5 * 24 = 120 min (estimado)
      score: 8,
      startedAt: '2026-12-03T10:00:00.000Z',
      snapshot: {
        ...base.snapshot,
        key: 'DONGHUA:2',
        anilistId: 2,
        category: 'DONGHUA',
        format: 'ONA',
        durationMinutes: null,
        genres: ['Fantasy'],
      },
    });

    const animeFallbackMovie = makeEntry({
      anilistId: 3,
      category: 'ANIME',
      status: 'COMPLETED',
      progress: 1, // 1 * 90 = 90 min (estimado película)
      score: null,
      startedAt: 'fecha-corrupta',
      createdAt: 'fecha-corrupta',
      completedAt: 'no-es-fecha',
      snapshot: {
        ...base.snapshot,
        key: 'ANIME:3',
        anilistId: 3,
        format: 'MOVIE',
        durationMinutes: undefined,
        genres: ['Slice of Life'],
      },
    });

    const mangaEntry = makeEntry({
      anilistId: 4,
      category: 'MANGA',
      status: 'PAUSED',
      progress: 40,
      score: 10,
      startedAt: '2026-09-01T00:00:00.000Z',
      snapshot: {
        ...base.snapshot,
        key: 'MANGA:4',
        anilistId: 4,
        category: 'MANGA',
        format: 'MANGA',
        totalEpisodes: null,
        totalChapters: 120,
        genres: ['Action', 'Sci-Fi'],
      },
    });

    const softDeleted = makeEntry({
      anilistId: 99,
      category: 'ANIME',
      status: 'COMPLETED',
      progress: 100,
      score: 1,
      deletedAt: '2026-12-10T00:00:00.000Z',
    });

    const stats = computeLibraryStats(
      [animeRealDuration, donghuaFallbackSeries, animeFallbackMovie, mangaEntry, softDeleted],
      now,
    );

    expect(stats.totalEntries).toBe(4);
    expect(stats.statusCounts).toEqual({
      ACTIVE: 1,
      COMPLETED: 2,
      PLANNED: 0,
      PAUSED: 1,
      DROPPED: 0,
    });
    expect(stats.totalEpisodesWatched).toBe(16);
    expect(stats.totalChaptersRead).toBe(40);
    expect(stats.scoredCount).toBe(3);
    expect(stats.averageScore).toBe(9.2); // (9.5 + 8 + 10) / 3 = 9.166... -> 9.2
    expect(stats.favoritesCount).toBe(1);

    const expectedMinutes =
      10 * 30 + 5 * DEFAULT_EPISODE_DURATION_MINUTES + 1 * DEFAULT_MOVIE_DURATION_MINUTES;
    expect(stats.watchTime.totalMinutes).toBe(expectedMinutes); // 510 min = 8.5 h
    expect(stats.watchTime.totalHours).toBe(8.5);
    expect(stats.watchTime.hasEstimatedDuration).toBe(true);
    expect(stats.watchTime.estimatedEntriesCount).toBe(2);
    expect(formatWatchTimeLabel(stats.watchTime)).toBe('8,5 h');

    // Géneros traducidos al español
    expect(stats.topGenres[0]).toEqual({ label: 'Acción', count: 2, percentage: 100 });
    expect(stats.topGenres.some((g) => g.label === 'Recuentos de la vida')).toBe(true);

    // Distribución 1-10
    expect(stats.scoreDistribution.find((b) => b.score === 9)?.count).toBe(1);
    expect(stats.scoreDistribution.find((b) => b.score === 10)?.count).toBe(1);
    expect(stats.scoreDistribution.find((b) => b.score === 8)?.count).toBe(1);

    // Ritmo mensual sin NaN por fechas corruptas
    expect(stats.hasMonthlyActivity).toBe(true);
    expect(stats.monthlyActivity.find((m) => m.key === '2026-12')?.completedCount).toBe(1);
    expect(stats.monthlyActivity.find((m) => m.key === '2026-12')?.activityCount).toBe(1);
    expect(stats.monthlyActivity.find((m) => m.key === '2026-10')?.activityCount).toBe(1);
  });
});
