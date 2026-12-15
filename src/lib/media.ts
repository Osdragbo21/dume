import type { TrackStatus, TitleLanguage } from '@/types/library';
import type {
  MediaCategory,
  MediaFormat,
  MediaReleaseStatus,
  MediaSort,
  MediaSummary,
  MediaTitles,
} from '@/types/media';

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
}

const FORMAT_LABELS: Record<MediaFormat, string> = {
  TV: 'TV',
  TV_SHORT: 'Corto TV',
  MOVIE: 'Película',
  OVA: 'OVA',
  ONA: 'ONA',
  SPECIAL: 'Especial',
  MANGA: 'Manga',
  ONE_SHOT: 'One-shot',
  NOVEL: 'Novela',
  UNKNOWN: 'Desconocido',
};

const RELEASE_STATUS_LABELS: Record<MediaReleaseStatus, string> = {
  RELEASING: 'En emisión',
  FINISHED: 'Finalizado',
  NOT_YET_RELEASED: 'Próximamente',
  CANCELLED: 'Cancelado',
  HIATUS: 'En pausa',
};

export const DISCOVER_GENRES: ReadonlyArray<SelectOption> = [
  { value: 'Action', label: 'Acción' },
  { value: 'Adventure', label: 'Aventura' },
  { value: 'Comedy', label: 'Comedia' },
  { value: 'Drama', label: 'Drama' },
  { value: 'Fantasy', label: 'Fantasía' },
  { value: 'Horror', label: 'Terror' },
  { value: 'Mystery', label: 'Misterio' },
  { value: 'Psychological', label: 'Psicológico' },
  { value: 'Romance', label: 'Romance' },
  { value: 'Sci-Fi', label: 'Ciencia ficción' },
  { value: 'Slice of Life', label: 'Recuentos de la vida' },
  { value: 'Sports', label: 'Deportes' },
  { value: 'Supernatural', label: 'Sobrenatural' },
  { value: 'Thriller', label: 'Suspenso' },
];

export const DISCOVER_STATUS_OPTIONS: ReadonlyArray<SelectOption<MediaReleaseStatus>> = [
  { value: 'RELEASING', label: 'En emisión' },
  { value: 'FINISHED', label: 'Finalizado' },
  { value: 'NOT_YET_RELEASED', label: 'Próximamente' },
  { value: 'HIATUS', label: 'En pausa' },
];

export const DISCOVER_SORT_OPTIONS: ReadonlyArray<SelectOption<MediaSort>> = [
  { value: 'TRENDING_DESC', label: 'Tendencias' },
  { value: 'POPULARITY_DESC', label: 'Popularidad' },
  { value: 'SCORE_DESC', label: 'Mejor valorados' },
  { value: 'START_DATE_DESC', label: 'Recientes' },
];

/**
 * Resolves the display title according to user language preference with clean fallbacks.
 */
export function getPreferredTitle(titles: MediaTitles, preferred: TitleLanguage): string {
  const candidates = [titles[preferred], titles.romaji, titles.english, titles.native];
  for (const candidate of candidates) {
    const trimmed = candidate?.trim();
    if (trimmed) {
      return trimmed;
    }
  }
  return 'Sin título';
}

export function getMediaDetailPath(category: MediaCategory, anilistId: number): string {
  return `/detalle/${category.toLowerCase()}/${anilistId}`;
}

export function formatMediaFormat(format: MediaFormat): string {
  return FORMAT_LABELS[format];
}

export function formatReleaseStatus(status: MediaReleaseStatus): string {
  return RELEASE_STATUS_LABELS[status];
}

export function formatTrackStatus(status: TrackStatus, category: MediaCategory): string {
  switch (status) {
    case 'ACTIVE':
      return category === 'MANGA' ? 'Leyendo' : 'Viendo';
    case 'PLANNED':
      return 'Planificado';
    case 'COMPLETED':
      return 'Completado';
    case 'PAUSED':
      return 'En pausa';
    case 'DROPPED':
      return 'Abandonado';
  }
}

export function formatCountLabel(
  media: Pick<MediaSummary, 'category' | 'totalEpisodes' | 'totalChapters'>,
): string {
  if (media.category === 'MANGA') {
    return media.totalChapters !== null ? `${media.totalChapters} caps` : 'Capítulos por confirmar';
  }
  return media.totalEpisodes !== null ? `${media.totalEpisodes} eps` : 'Episodios por confirmar';
}
