import type { CSSProperties } from 'react';
import type { EpisodeSummary } from '@/types/episode';
import type {
  MediaCategory,
  MediaItem,
  MediaReleaseStatus,
  MediaSeason,
  MediaSummary,
} from '@/types/media';

const SEASON_LABELS: Record<MediaSeason, string> = {
  WINTER: 'Invierno',
  SPRING: 'Primavera',
  SUMMER: 'Verano',
  FALL: 'Otoño',
};

const COUNTRY_LABELS: Record<string, string> = {
  JP: 'Japón',
  CN: 'China',
  KR: 'Corea del Sur',
  TW: 'Taiwán',
};

const RELATION_TYPE_LABELS: Record<string, string> = {
  PREQUEL: 'Precuela',
  SEQUEL: 'Secuela',
  ADAPTATION: 'Adaptación',
  SIDE_STORY: 'Historia paralela',
  PARENT: 'Obra principal',
  SPIN_OFF: 'Spin-off',
  SOURCE: 'Material original',
  ALTERNATIVE: 'Versión alternativa',
  SUMMARY: 'Resumen',
  COMPILATION: 'Recopilación',
  CHARACTER: 'Personaje',
  CONTAINS: 'Incluye',
  OTHER: 'Otro',
};

const SAFE_HEX_COLOR_RE = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

export function parseDetailAnilistId(rawId?: string): number | null {
  if (!rawId || !/^\d+$/.test(rawId.trim())) {
    return null;
  }
  const parsed = Number.parseInt(rawId.trim(), 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

export function toMediaSummary(media: MediaItem): MediaSummary {
  return {
    key: media.key,
    anilistId: media.anilistId,
    malId: media.malId,
    category: media.category,
    format: media.format,
    releaseStatus: media.releaseStatus,
    titles: media.titles,
    coverImage: media.coverImage,
    genres: media.genres,
    averageScore: media.averageScore,
    totalEpisodes: media.totalEpisodes,
    totalChapters: media.totalChapters,
    durationMinutes: media.durationMinutes ?? null,
    nextAiring: media.nextAiring,
  };
}

export function formatSeasonLabel(season: MediaSeason | null, year: number | null): string | null {
  if (!season && !year) {
    return null;
  }
  if (season && year) {
    return `${SEASON_LABELS[season]} ${year}`;
  }
  return season ? SEASON_LABELS[season] : String(year);
}

export function formatOriginLabel(countryOfOrigin: string | null, category: MediaCategory): string {
  const code = countryOfOrigin?.trim().toUpperCase();
  if (!code) {
    return category === 'DONGHUA' ? 'China' : 'Sin especificar';
  }
  const country = COUNTRY_LABELS[code] ?? code;
  if (category === 'MANGA') {
    if (code === 'KR') return `${country} (Manhwa)`;
    if (code === 'CN') return `${country} (Manhua)`;
  }
  return country;
}

export function formatEpisodeDate(
  isoDate: string | null,
  releaseStatus?: MediaReleaseStatus | null,
): string | null {
  const unavailableLabel = releaseStatus === 'FINISHED' ? null : 'Fecha por confirmar';
  if (!isoDate) {
    return unavailableLabel;
  }

  const trimmed = isoDate.trim();
  if (/^\d{4}$/.test(trimmed)) {
    return trimmed;
  }

  const yearMonthMatch = /^(\d{4})-(\d{2})$/.exec(trimmed);
  if (yearMonthMatch) {
    const year = Number.parseInt(yearMonthMatch[1]!, 10);
    const month = Number.parseInt(yearMonthMatch[2]!, 10);
    if (month >= 1 && month <= 12) {
      return new Intl.DateTimeFormat('es-ES', {
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      }).format(new Date(Date.UTC(year, month - 1, 15)));
    }
  }

  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (dateOnlyMatch) {
    const year = Number.parseInt(dateOnlyMatch[1]!, 10);
    const month = Number.parseInt(dateOnlyMatch[2]!, 10);
    const day = Number.parseInt(dateOnlyMatch[3]!, 10);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return new Intl.DateTimeFormat('es-ES', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      }).format(new Date(Date.UTC(year, month - 1, day, 12)));
    }
  }

  const timestamp = Date.parse(trimmed);
  if (Number.isNaN(timestamp)) {
    return unavailableLabel;
  }
  return new Intl.DateTimeFormat('es-ES', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(timestamp));
}

export function formatEpisodeDuration(durationSeconds: number | null | undefined): string | null {
  if (durationSeconds == null || durationSeconds <= 0) {
    return null;
  }
  const minutes = Math.round(durationSeconds / 60);
  return `${Math.max(1, minutes)} min`;
}

/**
 * Produces a low-opacity ambient radial glow from AniList's cover accent color
 * without degrading foreground text contrast.
 */
export function buildAccentGlowStyle(accentColor: string | null): CSSProperties | undefined {
  const trimmed = accentColor?.trim();
  if (!trimmed || !SAFE_HEX_COLOR_RE.test(trimmed)) {
    return undefined;
  }

  return {
    backgroundImage: `radial-gradient(65% 55% at 75% 15%, color-mix(in srgb, ${trimmed} 24%, transparent), transparent 72%)`,
  };
}

export function formatRelationType(relationType: string): string {
  const normalized = relationType.trim().toUpperCase();
  return RELATION_TYPE_LABELS[normalized] ?? 'Relacionado';
}

export function formatNewsDate(isoDate: string): string {
  const timestamp = Date.parse(isoDate);
  if (Number.isNaN(timestamp)) {
    return 'Fecha no disponible';
  }
  return new Intl.DateTimeFormat('es-ES', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(timestamp));
}

export interface EpisodePageBlock {
  page: number;
  start: number;
  end: number;
  label: string;
}

export function buildEpisodePageBlocks(
  lastPage: number,
  pageSize: number,
  firstEpisodeNumber: number,
  totalEpisodes: number | null,
  knownPages?: ReadonlyMap<number, readonly EpisodeSummary[]>,
): EpisodePageBlock[] {
  const safeLastPage = Math.max(1, lastPage);
  const safePageSize = Math.max(1, pageSize);
  const safeFirst =
    Number.isInteger(firstEpisodeNumber) && firstEpisodeNumber >= 0 ? firstEpisodeNumber : 1;
  const maxByTotal =
    totalEpisodes !== null && Number.isInteger(totalEpisodes) && totalEpisodes > 0
      ? safeFirst === 0
        ? totalEpisodes - 1
        : totalEpisodes
      : null;

  const blocks: EpisodePageBlock[] = [];
  for (let page = 1; page <= safeLastPage; page += 1) {
    const cached = knownPages?.get(page);
    if (cached && cached.length > 0) {
      const start = cached[0]!.number;
      const end = cached[cached.length - 1]!.number;
      blocks.push({
        page,
        start,
        end,
        label: start === end ? `Ep. ${start}` : `${start}–${end}`,
      });
      continue;
    }

    const start = safeFirst + (page - 1) * safePageSize;
    let end = start + safePageSize - 1;
    if (page === safeLastPage && maxByTotal !== null && maxByTotal >= start) {
      end = Math.min(end, maxByTotal);
    }

    blocks.push({
      page,
      start,
      end,
      label: start === end ? `Ep. ${start}` : `${start}–${end}`,
    });
  }

  return blocks;
}

export function resolveEpisodeJumpTarget({
  targetEpisode,
  currentPage,
  lastPage,
  pageSize,
  currentItems,
  knownPages,
}: {
  targetEpisode: number;
  currentPage: number;
  lastPage: number;
  pageSize: number;
  currentItems: readonly EpisodeSummary[];
  knownPages?: ReadonlyMap<number, readonly EpisodeSummary[]>;
}): { page: number; exact: boolean } {
  if (currentItems.some((ep) => ep.number === targetEpisode)) {
    return { page: currentPage, exact: true };
  }

  if (knownPages) {
    for (const [pageNumber, items] of knownPages.entries()) {
      if (items.some((ep) => ep.number === targetEpisode)) {
        return { page: pageNumber, exact: true };
      }
    }
  }

  const safeLastPage = Math.max(1, lastPage);
  const safePageSize = Math.max(1, pageSize);
  const pageOneItems = knownPages?.get(1);
  const startBase =
    pageOneItems && pageOneItems.length > 0
      ? pageOneItems[0]!.number
      : currentItems.length > 0
        ? Math.max(0, currentItems[0]!.number - (currentPage - 1) * safePageSize)
        : 1;

  const estimatedIndex = Math.max(0, targetEpisode - startBase);
  const page = Math.min(safeLastPage, Math.max(1, Math.floor(estimatedIndex / safePageSize) + 1));

  return { page, exact: false };
}
