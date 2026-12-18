import { formatGenre } from '@/lib/media';
import type { LibraryEntry, TrackStatus } from '@/types/library';
import type { MediaCategory } from '@/types/media';

export const DEFAULT_EPISODE_DURATION_MINUTES = 24;
export const DEFAULT_MOVIE_DURATION_MINUTES = 90;

export interface WatchTimeStats {
  totalMinutes: number;
  totalHours: number;
  days: number;
  remainingHours: number;
  hasEstimatedDuration: boolean;
  estimatedEntriesCount: number;
}

export interface CategoryBreakdownItem {
  category: MediaCategory;
  count: number;
  percentage: number;
}

export interface GenreStatItem {
  label: string;
  count: number;
  percentage: number;
}

export interface ScoreDistributionItem {
  score: number;
  count: number;
  percentage: number;
}

export interface MonthlyActivityItem {
  key: string;
  label: string;
  completedCount: number;
  activityCount: number;
}

export interface LibraryStats {
  totalEntries: number;
  statusCounts: Record<TrackStatus, number>;
  totalEpisodesWatched: number;
  totalChaptersRead: number;
  scoredCount: number;
  averageScore: number | null;
  favoritesCount: number;
  watchTime: WatchTimeStats;
  categoryBreakdown: CategoryBreakdownItem[];
  topGenres: GenreStatItem[];
  scoreDistribution: ScoreDistributionItem[];
  monthlyActivity: MonthlyActivityItem[];
  hasMonthlyActivity: boolean;
}

function roundOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

function parseLocalMonthKey(isoDate: string | null | undefined): string | null {
  if (!isoDate) {
    return null;
  }
  const timestamp = Date.parse(isoDate);
  if (Number.isNaN(timestamp)) {
    return null;
  }
  const date = new Date(timestamp);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

function buildLastSixMonthBuckets(now: Date): MonthlyActivityItem[] {
  const formatter = new Intl.DateTimeFormat('es-ES', { month: 'short' });
  const baseDate = Number.isNaN(now.getTime()) ? new Date() : now;
  const buckets: MonthlyActivityItem[] = [];

  for (let offset = 5; offset >= 0; offset -= 1) {
    const monthDate = new Date(baseDate.getFullYear(), baseDate.getMonth() - offset, 1);
    const key = `${monthDate.getFullYear()}-${String(monthDate.getMonth() + 1).padStart(2, '0')}`;
    const rawLabel = formatter.format(monthDate).replace(/\.$/, '');
    const label = rawLabel.charAt(0).toUpperCase() + rawLabel.slice(1);
    buckets.push({
      key,
      label,
      completedCount: 0,
      activityCount: 0,
    });
  }

  return buckets;
}

export function formatWatchTimeLabel(watchTime: WatchTimeStats): string {
  if (watchTime.totalMinutes <= 0) {
    return '0 h';
  }
  if (watchTime.days >= 1) {
    const remLabel = Number.isInteger(watchTime.remainingHours)
      ? String(watchTime.remainingHours)
      : watchTime.remainingHours.toFixed(1).replace('.', ',');
    return `${watchTime.days} d ${remLabel} h`;
  }
  const hoursLabel = Number.isInteger(watchTime.totalHours)
    ? String(watchTime.totalHours)
    : watchTime.totalHours.toFixed(1).replace('.', ',');
  return `${hoursLabel} h`;
}

export function computeLibraryStats(
  entries: readonly LibraryEntry[],
  now: Date = new Date(),
): LibraryStats {
  const activeEntries = entries.filter((entry) => entry.deletedAt === null);

  const statusCounts: Record<TrackStatus, number> = {
    ACTIVE: 0,
    COMPLETED: 0,
    PLANNED: 0,
    PAUSED: 0,
    DROPPED: 0,
  };

  const categoryCounts: Record<MediaCategory, number> = {
    ANIME: 0,
    DONGHUA: 0,
    MANGA: 0,
  };

  let totalEpisodesWatched = 0;
  let totalChaptersRead = 0;
  let scoreSum = 0;
  let scoredCount = 0;
  let favoritesCount = 0;

  let totalMinutes = 0;
  let estimatedEntriesCount = 0;

  const genreCounts = new Map<string, { label: string; count: number }>();
  const scoreBuckets = new Map<number, number>();
  for (let score = 1; score <= 10; score += 1) {
    scoreBuckets.set(score, 0);
  }

  const monthlyActivity = buildLastSixMonthBuckets(now);
  const monthlyByKey = new Map(monthlyActivity.map((bucket) => [bucket.key, bucket]));

  for (const entry of activeEntries) {
    statusCounts[entry.status] += 1;
    categoryCounts[entry.category] += 1;

    if (entry.isFavorite) {
      favoritesCount += 1;
    }

    const safeProgress = Number.isFinite(entry.progress) && entry.progress > 0 ? entry.progress : 0;

    if (entry.category === 'MANGA') {
      totalChaptersRead += safeProgress;
    } else {
      totalEpisodesWatched += safeProgress;
      if (safeProgress > 0) {
        const snapshotDuration = entry.snapshot.durationMinutes;
        if (
          typeof snapshotDuration === 'number' &&
          Number.isFinite(snapshotDuration) &&
          snapshotDuration > 0
        ) {
          totalMinutes += safeProgress * snapshotDuration;
        } else {
          const fallbackMinutes =
            entry.snapshot.format === 'MOVIE'
              ? DEFAULT_MOVIE_DURATION_MINUTES
              : DEFAULT_EPISODE_DURATION_MINUTES;
          totalMinutes += safeProgress * fallbackMinutes;
          estimatedEntriesCount += 1;
        }
      }
    }

    if (
      typeof entry.score === 'number' &&
      Number.isFinite(entry.score) &&
      entry.score >= 1 &&
      entry.score <= 10
    ) {
      scoreSum += entry.score;
      scoredCount += 1;
      const bucketKey = Math.min(10, Math.max(1, Math.floor(entry.score)));
      scoreBuckets.set(bucketKey, (scoreBuckets.get(bucketKey) ?? 0) + 1);
    }

    const seenGenresForEntry = new Set<string>();
    for (const rawGenre of entry.snapshot.genres) {
      const translated = formatGenre(rawGenre).trim();
      if (!translated) {
        continue;
      }
      const normalizedKey = translated.toLowerCase();
      if (seenGenresForEntry.has(normalizedKey)) {
        continue;
      }
      seenGenresForEntry.add(normalizedKey);
      const current = genreCounts.get(normalizedKey);
      if (current) {
        current.count += 1;
      } else {
        genreCounts.set(normalizedKey, { label: translated, count: 1 });
      }
    }

    const completedMonthKey = parseLocalMonthKey(entry.completedAt);
    if (completedMonthKey) {
      const bucket = monthlyByKey.get(completedMonthKey);
      if (bucket) {
        bucket.completedCount += 1;
      }
    }

    const activityMonthKey = parseLocalMonthKey(entry.startedAt ?? entry.createdAt);
    if (activityMonthKey) {
      const bucket = monthlyByKey.get(activityMonthKey);
      if (bucket) {
        bucket.activityCount += 1;
      }
    }
  }

  const totalEntries = activeEntries.length;
  const totalHours = roundOneDecimal(totalMinutes / 60);
  const minutesPerDay = 60 * 24;
  const days = Math.floor(totalMinutes / minutesPerDay);
  const remainingHours = roundOneDecimal((totalMinutes % minutesPerDay) / 60);

  const categoryOrder: MediaCategory[] = ['ANIME', 'DONGHUA', 'MANGA'];
  const categoryBreakdown: CategoryBreakdownItem[] = categoryOrder.map((category) => ({
    category,
    count: categoryCounts[category],
    percentage: totalEntries > 0 ? Math.round((categoryCounts[category] / totalEntries) * 100) : 0,
  }));

  const sortedGenres = Array.from(genreCounts.values())
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'es'))
    .slice(0, 8);
  const maxGenreCount = sortedGenres[0]?.count ?? 0;
  const topGenres: GenreStatItem[] = sortedGenres.map((item) => ({
    label: item.label,
    count: item.count,
    percentage: maxGenreCount > 0 ? Math.round((item.count / maxGenreCount) * 100) : 0,
  }));

  const maxScoreBucketCount = Math.max(0, ...Array.from(scoreBuckets.values()));
  const scoreDistribution: ScoreDistributionItem[] = Array.from(scoreBuckets.entries()).map(
    ([score, count]) => ({
      score,
      count,
      percentage: maxScoreBucketCount > 0 ? Math.round((count / maxScoreBucketCount) * 100) : 0,
    }),
  );

  const hasMonthlyActivity = monthlyActivity.some(
    (bucket) => bucket.completedCount > 0 || bucket.activityCount > 0,
  );

  return {
    totalEntries,
    statusCounts,
    totalEpisodesWatched,
    totalChaptersRead,
    scoredCount,
    averageScore: scoredCount > 0 ? roundOneDecimal(scoreSum / scoredCount) : null,
    favoritesCount,
    watchTime: {
      totalMinutes,
      totalHours,
      days,
      remainingHours,
      hasEstimatedDuration: estimatedEntriesCount > 0,
      estimatedEntriesCount,
    },
    categoryBreakdown,
    topGenres,
    scoreDistribution,
    monthlyActivity,
    hasMonthlyActivity,
  };
}
