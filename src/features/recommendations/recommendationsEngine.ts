import { getPreferredTitle } from '@/lib/media';
import type { LibraryEntry, TitleLanguage, TrackStatus } from '@/types/library';
import type { MediaItem, MediaSummary } from '@/types/media';

export const MAX_RECOMMENDATION_SEEDS = 4;

const STATUS_WEIGHT: Record<TrackStatus, number> = {
  COMPLETED: 40,
  ACTIVE: 30,
  PAUSED: 10,
  PLANNED: 0,
  DROPPED: -100,
};

export interface PersonalizedRecommendation {
  media: MediaSummary;
  reason: string;
  seedTitles: string[];
  matchCount: number;
}

export interface AggregateRecommendationsInput {
  seedDetails: readonly MediaItem[];
  libraryKeys: ReadonlySet<string>;
  titleLanguage: TitleLanguage;
}

function getSeedPriorityScore(entry: LibraryEntry): number {
  const favoriteWeight = entry.isFavorite ? 1000 : 0;
  const scoreWeight = entry.score !== null ? entry.score * 20 : 0;
  return favoriteWeight + scoreWeight + STATUS_WEIGHT[entry.status];
}

/**
 * Selects up to `maxSeeds` library entries prioritizing favorites, high user scores,
 * active/completed entries, and recent activity while excluding dropped titles.
 */
export function selectRecommendationSeeds(
  entries: readonly LibraryEntry[],
  maxSeeds = MAX_RECOMMENDATION_SEEDS,
): LibraryEntry[] {
  if (maxSeeds <= 0) {
    return [];
  }

  return entries
    .filter((entry) => entry.deletedAt === null && entry.status !== 'DROPPED')
    .slice()
    .sort((a, b) => {
      const scoreDiff = getSeedPriorityScore(b) - getSeedPriorityScore(a);
      if (scoreDiff !== 0) {
        return scoreDiff;
      }
      const updatedDiff = b.updatedAt.localeCompare(a.updatedAt);
      if (updatedDiff !== 0) {
        return updatedDiff;
      }
      return a.anilistId - b.anilistId;
    })
    .slice(0, maxSeeds);
}

function formatRecommendationReason(seedTitles: readonly string[]): string {
  if (seedTitles.length === 0) {
    return 'Sugerencia personalizada';
  }
  if (seedTitles.length === 1) {
    return `Porque te gustó ${seedTitles[0]}`;
  }
  if (seedTitles.length === 2) {
    return `Porque te gustaron ${seedTitles[0]} y ${seedTitles[1]}`;
  }
  return `Porque te gustaron ${seedTitles[0]}, ${seedTitles[1]} y ${seedTitles.length - 2} más`;
}

/**
 * Merges and deduplicates recommendations from fetched seed details,
 * strictly removing any title already tracked in `libraryKeys`.
 */
export function aggregatePersonalizedRecommendations({
  seedDetails,
  libraryKeys,
  titleLanguage,
}: AggregateRecommendationsInput): PersonalizedRecommendation[] {
  const grouped = new Map<
    string,
    {
      media: MediaSummary;
      seedTitles: string[];
    }
  >();

  for (const seed of seedDetails) {
    const seedTitle = getPreferredTitle(seed.titles, titleLanguage);
    for (const candidate of seed.recommendations ?? []) {
      if (libraryKeys.has(candidate.key) || candidate.key === seed.key) {
        continue;
      }

      const existing = grouped.get(candidate.key);
      if (!existing) {
        grouped.set(candidate.key, {
          media: candidate,
          seedTitles: [seedTitle],
        });
        continue;
      }

      if (!existing.seedTitles.includes(seedTitle)) {
        existing.seedTitles.push(seedTitle);
      }
    }
  }

  return Array.from(grouped.values())
    .map((item) => ({
      media: item.media,
      seedTitles: item.seedTitles,
      matchCount: item.seedTitles.length,
      reason: formatRecommendationReason(item.seedTitles),
    }))
    .sort((a, b) => {
      const matchDiff = b.matchCount - a.matchCount;
      if (matchDiff !== 0) {
        return matchDiff;
      }
      const scoreDiff = (b.media.averageScore ?? 0) - (a.media.averageScore ?? 0);
      if (scoreDiff !== 0) {
        return scoreDiff;
      }
      return a.media.anilistId - b.media.anilistId;
    });
}
