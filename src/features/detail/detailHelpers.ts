import type { CSSProperties } from 'react';
import type { MediaCategory, MediaItem, MediaSeason, MediaSummary } from '@/types/media';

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

export function formatEpisodeDate(isoDate: string | null): string {
  if (!isoDate) {
    return 'Fecha por confirmar';
  }
  const timestamp = Date.parse(isoDate);
  if (Number.isNaN(timestamp)) {
    return 'Fecha por confirmar';
  }
  return new Intl.DateTimeFormat('es-ES', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(timestamp));
}

export function formatEpisodeDuration(durationSeconds: number | null): string {
  if (durationSeconds === null || durationSeconds <= 0) {
    return 'Duración N/D';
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
