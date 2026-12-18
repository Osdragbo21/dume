import { getPreferredTitle } from '@/lib/media';
import { getMediaTotalCount } from '@/stores/useLibraryStore';
import type { CustomCollection, LibraryEntry, TitleLanguage, TrackStatus } from '@/types/library';
import type { MediaCategory } from '@/types/media';

export type LibraryCategoryTab = 'ALL' | MediaCategory;
export type LibraryStatusFilter = 'ALL' | TrackStatus;
export type LibrarySortOption = 'RECENT' | 'TITLE' | 'SCORE' | 'PROGRESS';

export const LIBRARY_STATUS_OPTIONS: ReadonlyArray<{
  value: LibraryStatusFilter;
  label: string;
}> = [
  { value: 'ALL', label: 'Todos' },
  { value: 'ACTIVE', label: 'Viendo / Leyendo' },
  { value: 'PLANNED', label: 'Planificado' },
  { value: 'COMPLETED', label: 'Completado' },
  { value: 'PAUSED', label: 'En pausa' },
  { value: 'DROPPED', label: 'Abandonado' },
];

export const LIBRARY_SORT_OPTIONS: ReadonlyArray<{
  value: LibrarySortOption;
  label: string;
}> = [
  { value: 'RECENT', label: 'Recientes' },
  { value: 'TITLE', label: 'Título' },
  { value: 'SCORE', label: 'Puntuación' },
  { value: 'PROGRESS', label: 'Progreso' },
];

export function countEntriesByCategory(
  entries: readonly LibraryEntry[],
): Record<LibraryCategoryTab, number> {
  const counts: Record<LibraryCategoryTab, number> = {
    ALL: entries.length,
    ANIME: 0,
    DONGHUA: 0,
    MANGA: 0,
  };

  for (const entry of entries) {
    counts[entry.category] += 1;
  }

  return counts;
}

function getProgressRatio(entry: LibraryEntry): number {
  const total = getMediaTotalCount(entry);
  if (total !== null && total > 0) {
    return entry.progress / total;
  }
  return entry.progress > 0 ? 0.01 : 0;
}

function matchesSearchQuery(entry: LibraryEntry, normalizedQuery: string): boolean {
  if (!normalizedQuery) {
    return true;
  }

  const { romaji, english, native } = entry.snapshot.titles;
  return (
    romaji.toLowerCase().includes(normalizedQuery) ||
    (english?.toLowerCase().includes(normalizedQuery) ?? false) ||
    (native?.toLowerCase().includes(normalizedQuery) ?? false)
  );
}

export interface FilterLibraryOptions {
  category: LibraryCategoryTab;
  status: LibraryStatusFilter;
  query: string;
  sort: LibrarySortOption;
  titleLanguage: TitleLanguage;
  collectionMediaKeys?: ReadonlySet<string> | null;
}

export function countActiveCollectionItems(
  collection: CustomCollection,
  entriesById: Record<string, LibraryEntry>,
): number {
  let count = 0;
  for (const mediaKey of collection.mediaKeys) {
    const entry = entriesById[mediaKey];
    if (entry && entry.deletedAt === null) {
      count += 1;
    }
  }
  return count;
}

export function filterAndSortLibraryEntries(
  entries: readonly LibraryEntry[],
  options: FilterLibraryOptions,
): LibraryEntry[] {
  const normalizedQuery = options.query.trim().toLowerCase();

  const filtered = entries.filter((entry) => {
    if (entry.deletedAt !== null) {
      return false;
    }
    if (options.collectionMediaKeys && !options.collectionMediaKeys.has(entry.id)) {
      return false;
    }
    if (options.category !== 'ALL' && entry.category !== options.category) {
      return false;
    }
    if (options.status !== 'ALL' && entry.status !== options.status) {
      return false;
    }
    return matchesSearchQuery(entry, normalizedQuery);
  });

  return filtered.sort((a, b) => {
    switch (options.sort) {
      case 'TITLE': {
        const titleA = getPreferredTitle(a.snapshot.titles, options.titleLanguage);
        const titleB = getPreferredTitle(b.snapshot.titles, options.titleLanguage);
        return titleA.localeCompare(titleB, 'es');
      }
      case 'SCORE': {
        const scoreDiff = (b.score ?? -1) - (a.score ?? -1);
        if (scoreDiff !== 0) {
          return scoreDiff;
        }
        return Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
      }
      case 'PROGRESS': {
        const ratioDiff = getProgressRatio(b) - getProgressRatio(a);
        if (ratioDiff !== 0) {
          return ratioDiff;
        }
        return b.progress - a.progress;
      }
      case 'RECENT':
      default:
        return Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
    }
  });
}

export function formatEntryProgressChip(entry: LibraryEntry): string {
  const prefix = entry.category === 'MANGA' ? 'Cap. ' : 'E';
  const total = getMediaTotalCount(entry);
  return total !== null && total > 0
    ? `${prefix}${entry.progress}/${total}`
    : `${prefix}${entry.progress}`;
}
