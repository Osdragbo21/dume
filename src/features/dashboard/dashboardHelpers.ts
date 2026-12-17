import type { HeroSpotlightSlide } from '@/components/media/HeroSpotlight';
import { formatAiringCountdown, isTimestampTodayLocal } from '@/lib/date';
import {
  formatCountLabel,
  formatGenre,
  formatMediaFormat,
  formatReleaseStatus,
  formatTrackStatus,
  getMediaDetailPath,
  getPreferredTitle,
} from '@/lib/media';
import type { LibraryEntry, TitleLanguage } from '@/types/library';
import type { MediaSummary } from '@/types/media';

export function buildHeroSlides(
  trendingItems: readonly MediaSummary[],
  entries: Record<string, LibraryEntry>,
  titleLanguage: TitleLanguage,
  onAddToLibrary: (media: MediaSummary, title: string) => void,
): HeroSpotlightSlide[] {
  return trendingItems.slice(0, 5).map((item) => {
    const title = getPreferredTitle(item.titles, titleLanguage);
    const existing = entries[item.key];
    const scorePart = item.averageScore !== null ? ` · ${item.averageScore}%` : '';
    const eyebrow = item.nextAiring
      ? `Ep. ${item.nextAiring.episode} · ${formatAiringCountdown(item.nextAiring.airingAt)}`
      : `Tendencia · ${formatReleaseStatus(item.releaseStatus)}`;

    const genresText =
      item.genres.length > 0
        ? `Géneros: ${item.genres.slice(0, 4).map(formatGenre).join(' · ')}.`
        : 'Explora sinopsis, enlaces oficiales y calendario de emisión en Dume.';

    return {
      id: item.key,
      category: item.category,
      eyebrow,
      title,
      meta: `${formatMediaFormat(item.format)} · ${formatCountLabel(item)}${scorePart}`,
      synopsis: genresText,
      ctaLabel: 'Ver ficha',
      ctaTo: getMediaDetailPath(item.category, item.anilistId),
      imageUrl: item.coverImage.extraLarge || item.coverImage.large,
      isInLibrary: Boolean(existing),
      libraryStatusLabel: existing
        ? `En biblioteca · ${formatTrackStatus(existing.status, existing.category)}`
        : undefined,
      onAddToLibrary: () => onAddToLibrary(item, title),
    };
  });
}

export function selectActiveEntries(entries: Record<string, LibraryEntry>): LibraryEntry[] {
  return Object.values(entries)
    .filter((entry) => entry.status === 'ACTIVE')
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
}

export function selectTodayLibraryReleases(
  entries: Record<string, LibraryEntry>,
  now = new Date(),
): LibraryEntry[] {
  return Object.values(entries)
    .filter((entry) => {
      if (entry.status !== 'ACTIVE' && entry.status !== 'PLANNED') {
        return false;
      }
      const airingAt = entry.snapshot.nextAiring?.airingAt;
      return airingAt !== undefined && isTimestampTodayLocal(airingAt, now);
    })
    .sort((a, b) => {
      const airingA = a.snapshot.nextAiring?.airingAt ?? Number.MAX_SAFE_INTEGER;
      const airingB = b.snapshot.nextAiring?.airingAt ?? Number.MAX_SAFE_INTEGER;
      return airingA - airingB;
    });
}
