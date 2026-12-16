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

const GENRE_LABELS: Record<string, string> = {
  action: 'Acción',
  adventure: 'Aventura',
  comedy: 'Comedia',
  drama: 'Drama',
  ecchi: 'Ecchi',
  fantasy: 'Fantasía',
  hentai: 'Hentai',
  horror: 'Terror',
  'mahou shoujo': 'Chicas mágicas',
  mecha: 'Mecha',
  music: 'Música',
  mystery: 'Misterio',
  psychological: 'Psicológico',
  romance: 'Romance',
  'sci-fi': 'Ciencia ficción',
  'slice of life': 'Recuentos de la vida',
  sports: 'Deportes',
  supernatural: 'Sobrenatural',
  thriller: 'Suspenso',
};

const DISCOVER_GENRE_VALUES = [
  'Action',
  'Adventure',
  'Comedy',
  'Drama',
  'Fantasy',
  'Horror',
  'Mystery',
  'Psychological',
  'Romance',
  'Sci-Fi',
  'Slice of Life',
  'Sports',
  'Supernatural',
  'Thriller',
] as const;

/** Translates official AniList genre names into Spanish, keeping unknown labels intact. */
export function formatGenre(genre: string): string {
  const trimmed = genre.trim();
  if (!trimmed) {
    return genre;
  }
  return GENRE_LABELS[trimmed.toLowerCase()] ?? trimmed;
}

export const DISCOVER_GENRES: ReadonlyArray<SelectOption> = DISCOVER_GENRE_VALUES.map((value) => ({
  value,
  label: formatGenre(value),
}));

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
