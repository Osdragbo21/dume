import type { MediaSummary } from '@/types/media';

export const FAMILY_FRIENDLY_EXCLUDED_GENRES = ['Hentai', 'Ecchi'] as const;

const EXCLUDED_GENRE_SET = new Set(
  FAMILY_FRIENDLY_EXCLUDED_GENRES.map((genre) => genre.toLowerCase()),
);

/**
 * Returns true when a title does not contain adult flags or sensitive genres (Ecchi / Hentai).
 */
export function isFamilyFriendlyMedia(media: Pick<MediaSummary, 'genres' | 'isAdult'>): boolean {
  if (media.isAdult === true) {
    return false;
  }

  for (const genre of media.genres) {
    if (EXCLUDED_GENRE_SET.has(genre.trim().toLowerCase())) {
      return false;
    }
  }

  return true;
}

/**
 * Filters a media list defensively when Family Friendly mode is active.
 */
export function filterFamilyFriendlyItems<T extends Pick<MediaSummary, 'genres' | 'isAdult'>>(
  items: readonly T[],
  enabled: boolean,
): T[] {
  if (!enabled) {
    return [...items];
  }
  return items.filter((item) => isFamilyFriendlyMedia(item));
}

/**
 * Returns the AniList `genreNotIn` parameter when Family Friendly mode is active,
 * or `undefined` when inactive so GraphQL variables omit it completely.
 */
export function getFamilyFriendlyGenreNotIn(enabled: boolean): string[] | undefined {
  return enabled ? [...FAMILY_FRIENDLY_EXCLUDED_GENRES] : undefined;
}
