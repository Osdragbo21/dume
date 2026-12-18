import type { ExternalMangaChapterItem, ExternalMangaProviderInfo } from '@/types/externalSource';

export const DEFAULT_MANGA_LANGUAGES = ['es-la', 'es', 'en'] as const;

export interface ChapterBlock {
  index: number;
  startIndex: number;
  endIndex: number;
  label: string;
}

/**
 * Converts a chapter number (including decimals like 12.5 or prologue 0) into a safe
 * positive integer compatible with `useLibraryStore` progress tracking.
 */
export function toSafeReadProgress(chapterNumber: number): number {
  if (!Number.isFinite(chapterNumber) || chapterNumber < 0) {
    return 1;
  }
  return Math.max(1, Math.floor(chapterNumber));
}

export function isChapterMarkedRead(chapterNumber: number, userProgress: number): boolean {
  if (!Number.isFinite(chapterNumber) || userProgress <= 0) {
    return false;
  }
  return Math.floor(chapterNumber) <= userProgress;
}

export function getProviderSupportedLanguages(
  provider: ExternalMangaProviderInfo | undefined,
): string[] {
  if (provider?.languages && provider.languages.length > 0) {
    return provider.languages.map((lang) => lang.trim().toLowerCase()).filter(Boolean);
  }
  return [...DEFAULT_MANGA_LANGUAGES];
}

export function formatMangaLangLabel(lang: string): string {
  switch (lang.trim().toLowerCase()) {
    case 'es-la':
      return 'Español (LAT)';
    case 'es':
      return 'Español (ES)';
    case 'en':
      return 'Inglés (EN)';
    case 'pt-br':
      return 'Portugués (BR)';
    case 'ja':
      return 'Japonés (JA)';
    default:
      return lang.trim().toUpperCase();
  }
}

export function resolveInitialMangaProvider({
  savedProvider,
  preferredProvider,
  availableMangaProviders,
}: {
  savedProvider?: string;
  preferredProvider: string;
  availableMangaProviders: readonly ExternalMangaProviderInfo[];
}): string {
  if (availableMangaProviders.length === 0) {
    return savedProvider || preferredProvider;
  }

  const activeProviders = availableMangaProviders.filter((p) => p.status !== 'maintenance');
  const pool = activeProviders.length > 0 ? activeProviders : availableMangaProviders;

  const findInPool = (candidate?: string): ExternalMangaProviderInfo | undefined => {
    if (!candidate) {
      return undefined;
    }
    const normalized = candidate.trim().toLowerCase();
    return pool.find((p) => p.id.trim().toLowerCase() === normalized);
  };

  return (
    findInPool(savedProvider)?.id ??
    findInPool(preferredProvider)?.id ??
    pool[0]?.id ??
    availableMangaProviders[0]!.id
  );
}

export function resolveNextAlternateMangaProvider(
  activeProvider: string,
  availableMangaProviders: readonly ExternalMangaProviderInfo[],
): ExternalMangaProviderInfo | null {
  const normalizedActive = activeProvider.trim().toLowerCase();
  const candidates = availableMangaProviders.filter(
    (p) => p.id.trim().toLowerCase() !== normalizedActive,
  );
  if (candidates.length === 0) {
    return null;
  }
  return candidates.find((p) => p.status !== 'maintenance') ?? candidates[0] ?? null;
}

export function resolveInitialMangaLang(
  savedLang: string | undefined,
  supportedLangs: readonly string[],
): string {
  const normalizedSupported = supportedLangs.map((l) => l.trim().toLowerCase()).filter(Boolean);
  if (normalizedSupported.length === 0) {
    return 'es-la';
  }

  const normalizedSaved = savedLang?.trim().toLowerCase();
  if (normalizedSaved && normalizedSupported.includes(normalizedSaved)) {
    return normalizedSaved;
  }

  for (const preferred of DEFAULT_MANGA_LANGUAGES) {
    if (normalizedSupported.includes(preferred)) {
      return preferred;
    }
  }

  return normalizedSupported[0]!;
}

export function buildChapterBlocks(
  chapters: readonly ExternalMangaChapterItem[],
  blockSize = 50,
): ChapterBlock[] {
  if (chapters.length === 0) {
    return [];
  }

  const safeSize = Math.max(1, blockSize);
  const blocks: ChapterBlock[] = [];

  for (let start = 0; start < chapters.length; start += safeSize) {
    const end = Math.min(chapters.length - 1, start + safeSize - 1);
    const first = chapters[start]!;
    const last = chapters[end]!;
    const label =
      first.label === last.label ? `Cap. ${first.label}` : `Cap. ${first.label}–${last.label}`;

    blocks.push({
      index: blocks.length,
      startIndex: start,
      endIndex: end,
      label,
    });
  }

  return blocks;
}

export function findChapterIndexByNumber(
  chapters: readonly ExternalMangaChapterItem[],
  targetNumber: number,
): number {
  if (chapters.length === 0 || !Number.isFinite(targetNumber)) {
    return -1;
  }

  const exactIndex = chapters.findIndex((chapter) => chapter.number === targetNumber);
  if (exactIndex >= 0) {
    return exactIndex;
  }

  let bestIndex = 0;
  let bestDistance = Math.abs(chapters[0]!.number - targetNumber);
  for (let idx = 1; idx < chapters.length; idx += 1) {
    const distance = Math.abs(chapters[idx]!.number - targetNumber);
    if (distance < bestDistance) {
      bestIndex = idx;
      bestDistance = distance;
    }
  }

  return bestIndex;
}

export function computeChapterNeighbors(
  chapters: readonly ExternalMangaChapterItem[],
  activeChapterId: string | null,
): {
  prevChapter: ExternalMangaChapterItem | null;
  nextChapter: ExternalMangaChapterItem | null;
} {
  if (!activeChapterId || chapters.length === 0) {
    return { prevChapter: null, nextChapter: null };
  }

  const index = chapters.findIndex((chapter) => chapter.id === activeChapterId);
  if (index < 0) {
    return { prevChapter: null, nextChapter: null };
  }

  return {
    prevChapter: index > 0 ? (chapters[index - 1] ?? null) : null,
    nextChapter: index < chapters.length - 1 ? (chapters[index + 1] ?? null) : null,
  };
}
