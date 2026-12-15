import type { MediaCategory } from '@/types/media';

/**
 * MÓDULO TEMPORAL DE DEMOSTRACIÓN (HITO 0).
 * Contiene datos de vista previa para los componentes de catálogo/streaming.
 * Se retirará progresivamente al conectar AniList GraphQL y Jikan v4 en los Hitos 1–6.
 */

export interface PreviewHeroSlide {
  id: string;
  category: MediaCategory;
  eyebrow: string;
  title: string;
  meta: string;
  synopsis: string;
  ctaLabel: string;
  ctaTo: string;
  artStyle: string;
}

export interface PreviewContinueItem {
  id: string;
  category: MediaCategory;
  seriesTitle: string;
  episodeLabel: string;
  episodeTitle: string;
  currentProgress: number;
  totalCount: number;
  unitLabel: string;
  remainingText: string;
  artStyle: string;
}

export interface PreviewPosterItem {
  id: string;
  category: MediaCategory;
  title: string;
  subtitle: string;
  score: number;
  artStyle: string;
}

export interface PreviewSplitItem {
  id: string;
  category: MediaCategory;
  title: string;
  studio: string;
  airingLabel: string;
  countdown: string;
  sourceLabel: string;
  score: number;
  rank: number;
  synopsis: string;
  genres: readonly string[];
  artStyle: string;
}

export interface PreviewRankingItem {
  id: string;
  rank: number;
  category: MediaCategory;
  title: string;
  genres: readonly string[];
  score: number;
  popularityLabel: string;
  formatLabel: string;
  countLabel: string;
  seasonLabel: string;
  statusLabel: string;
  artStyle: string;
}

export interface PreviewEpisodeItem {
  number: number;
  seriesTitle: string;
  title: string;
  airedAt: string;
  duration: string;
  synopsis: string;
  isFiller?: boolean;
  artStyle: string;
}

export const HERO_SLIDES: readonly PreviewHeroSlide[] = [
  {
    id: 'hero-1',
    category: 'ANIME',
    eyebrow: 'Destacado de temporada · Fantasía',
    title: 'Sousou no Frieren',
    meta: '28 episodios · Primavera / Otoño · 91% valoración',
    synopsis:
      'Tras derrotar al Rey Demonio, la maga elfa Frieren emprende un viaje sereno hacia el norte para comprender el valor fugaz del tiempo humano y los recuerdos compartidos.',
    ctaLabel: 'Explorar en catálogo',
    ctaTo: '/descubrir',
    artStyle:
      'radial-gradient(circle at 74% 28%, rgba(56, 189, 248, 0.45), transparent 48%), radial-gradient(circle at 58% 68%, rgba(45, 212, 167, 0.36), transparent 52%), linear-gradient(125deg, #071117 15%, #0c2b3d 55%, #0e4a47 100%)',
  },
  {
    id: 'hero-2',
    category: 'DONGHUA',
    eyebrow: 'Estreno semanal · Xuanhuan & Aventura',
    title: 'Lord of Mysteries',
    meta: '13 episodios · Emisión semanal · Degradación limpia sin malId',
    synopsis:
      'Entre niebla gris, reliquias antiguas y rituales arcanos, Klein Moretti descifra los secretos de las veintidós sendas mientras equilibra el peligro de la cordura y el destino.',
    ctaLabel: 'Ver calendario',
    ctaTo: '/estrenos',
    artStyle:
      'radial-gradient(circle at 72% 34%, rgba(45, 212, 167, 0.48), transparent 46%), radial-gradient(circle at 82% 72%, rgba(234, 182, 86, 0.28), transparent 45%), linear-gradient(125deg, #071117 12%, #0a3435 52%, #133c55 100%)',
  },
  {
    id: 'hero-3',
    category: 'MANGA',
    eyebrow: 'Lectura destacada · Misterio & Aventura',
    title: 'Tongari Boushi no Atelier',
    meta: '82 capítulos · Publicación mensual · 89% valoración',
    synopsis:
      'En un mundo donde la magia se dibuja con tinta y precisión, Coco descubre el secreto prohibido de los glifos y busca el modo de revertir la petrificación de su hogar.',
    ctaLabel: 'Abrir biblioteca',
    ctaTo: '/biblioteca',
    artStyle:
      'radial-gradient(circle at 74% 30%, rgba(234, 182, 86, 0.38), transparent 45%), radial-gradient(circle at 54% 62%, rgba(56, 189, 248, 0.38), transparent 50%), linear-gradient(125deg, #071117 15%, #162a3d 58%, #224442 100%)',
  },
];

export const PREVIEW_CONTINUE_ITEMS: readonly PreviewContinueItem[] = [
  {
    id: 'cont-1',
    category: 'ANIME',
    seriesTitle: 'Frieren: Más allá del viaje',
    episodeLabel: 'E14',
    episodeTitle: 'El privilegio de la juventud',
    currentProgress: 14,
    totalCount: 28,
    unitLabel: 'ep.',
    remainingText: '14 ep. restantes',
    artStyle:
      'radial-gradient(circle at 78% 24%, rgba(56, 189, 248, 0.42), transparent 52%), linear-gradient(140deg, #0b1f2d, #133847 60%, #104940)',
  },
  {
    id: 'cont-2',
    category: 'DONGHUA',
    seriesTitle: 'Link Click: Bridon Arc',
    episodeLabel: 'E3',
    episodeTitle: 'La fotografía olvidada en la lluvia',
    currentProgress: 3,
    totalCount: 6,
    unitLabel: 'ep.',
    remainingText: '3 ep. restantes',
    artStyle:
      'radial-gradient(circle at 25% 28%, rgba(45, 212, 167, 0.44), transparent 50%), linear-gradient(140deg, #0a1e24, #0f3f3c 58%, #164863)',
  },
  {
    id: 'cont-3',
    category: 'MANGA',
    seriesTitle: 'Dungeon Meshi',
    episodeLabel: 'Cap. 48',
    episodeTitle: 'Banquete bajo el lago cristalino',
    currentProgress: 48,
    totalCount: 97,
    unitLabel: 'cap.',
    remainingText: '49 cap. restantes',
    artStyle:
      'radial-gradient(circle at 72% 30%, rgba(234, 182, 86, 0.35), transparent 50%), linear-gradient(140deg, #10202b, #1d3c4d 58%, #214e47)',
  },
];

export const PREVIEW_TRENDING: readonly PreviewPosterItem[] = [
  {
    id: 'tr-1',
    category: 'ANIME',
    title: 'Sousou no Frieren',
    subtitle: '28 ep. · Fantasía',
    score: 91,
    artStyle:
      'radial-gradient(circle at 50% 25%, rgba(56, 189, 248, 0.48), transparent 55%), linear-gradient(165deg, #0b2436, #0d4547)',
  },
  {
    id: 'tr-2',
    category: 'DONGHUA',
    title: 'To Be Hero X',
    subtitle: '24 ep. · Acción',
    score: 86,
    artStyle:
      'radial-gradient(circle at 60% 28%, rgba(45, 212, 167, 0.48), transparent 55%), linear-gradient(165deg, #082329, #144d52)',
  },
  {
    id: 'tr-3',
    category: 'MANGA',
    title: 'Tongari Boushi no Atelier',
    subtitle: 'En publicación · Aventura',
    score: 89,
    artStyle:
      'radial-gradient(circle at 45% 28%, rgba(234, 182, 86, 0.38), transparent 55%), linear-gradient(165deg, #102536, #1d4b57)',
  },
  {
    id: 'tr-4',
    category: 'ANIME',
    title: 'Kusuriya no Hitorigoto',
    subtitle: '24 ep. · Misterio',
    score: 88,
    artStyle:
      'radial-gradient(circle at 52% 24%, rgba(45, 212, 167, 0.42), transparent 55%), linear-gradient(165deg, #0d2229, #1c4e43)',
  },
  {
    id: 'tr-5',
    category: 'DONGHUA',
    title: 'Swallowed Star',
    subtitle: 'En emisión · Ciencia ficción',
    score: 82,
    artStyle:
      'radial-gradient(circle at 55% 24%, rgba(56, 189, 248, 0.44), transparent 55%), linear-gradient(165deg, #091d2e, #123e59)',
  },
  {
    id: 'tr-6',
    category: 'MANGA',
    title: 'Vagabond',
    subtitle: '327 cap. · Drama',
    score: 92,
    artStyle:
      'radial-gradient(circle at 48% 30%, rgba(148, 214, 235, 0.35), transparent 55%), linear-gradient(165deg, #0d1d24, #203d47)',
  },
];

export const PREVIEW_SEASONAL_SPLIT: readonly PreviewSplitItem[] = [
  {
    id: 'sp-1',
    category: 'ANIME',
    title: 'Sousou no Frieren Temporada 2',
    studio: 'MADHOUSE',
    airingLabel: 'Ep 8 de 16 en emisión',
    countdown: '2 días, 14 horas',
    sourceLabel: 'Secuela · Manga',
    score: 91,
    rank: 1,
    synopsis:
      'El grupo continúa su travesía por las mesetas del norte enfrentando nuevos encargos mágicos y recuerdos del pasado.',
    genres: ['Aventura', 'Fantasía'],
    artStyle:
      'radial-gradient(circle at 50% 28%, rgba(56, 189, 248, 0.5), transparent 55%), linear-gradient(160deg, #0a2433, #0f4b4a)',
  },
  {
    id: 'sp-2',
    category: 'DONGHUA',
    title: 'Lord of Mysteries',
    studio: 'B.CMAY PICTURES',
    airingLabel: 'Ep 5 de 13 en emisión',
    countdown: '1 día, 6 horas',
    sourceLabel: 'Novela web',
    score: 88,
    rank: 2,
    synopsis:
      'Misterios ocultistas en una metrópolis de vapor y niebla donde cada secuencia de pociones exige disciplina absoluta.',
    genres: ['Misterio', 'Fantasía'],
    artStyle:
      'radial-gradient(circle at 46% 30%, rgba(45, 212, 167, 0.48), transparent 55%), linear-gradient(160deg, #082026, #144d4c)',
  },
  {
    id: 'sp-3',
    category: 'ANIME',
    title: 'Kusuriya no Hitorigoto T2',
    studio: 'TOHO animation · OLM',
    airingLabel: 'Ep 12 de 24 en emisión',
    countdown: '4 días, 9 horas',
    sourceLabel: 'Novela ligera',
    score: 87,
    rank: 3,
    synopsis:
      'Maomao vuelve a descifrar intrigas médicas y venenos ocultos entre los pabellones imperiales.',
    genres: ['Drama', 'Misterio'],
    artStyle:
      'radial-gradient(circle at 58% 25%, rgba(234, 182, 86, 0.35), transparent 55%), linear-gradient(160deg, #0b232e, #184947)',
  },
  {
    id: 'sp-4',
    category: 'DONGHUA',
    title: 'Shiguang Dailiren: Yingdu Pian',
    studio: 'LAN Studio',
    airingLabel: 'Ep 4 de 6 en emisión',
    countdown: '5 días, 18 horas',
    sourceLabel: 'Original',
    score: 85,
    rank: 4,
    synopsis:
      'Cheng Xiaoshi y Lu Guang viajan a Londres siguiendo una pista fotográfica que amenaza con alterar su línea temporal.',
    genres: ['Suspenso', 'Sobrenatural'],
    artStyle:
      'radial-gradient(circle at 52% 24%, rgba(56, 189, 248, 0.45), transparent 55%), linear-gradient(160deg, #091b29, #124054)',
  },
];

export const PREVIEW_RANKING_ROWS: readonly PreviewRankingItem[] = [
  {
    id: 'rk-1',
    rank: 1,
    category: 'ANIME',
    title: 'Sousou no Frieren',
    genres: ['Aventura', 'Drama', 'Fantasía'],
    score: 91,
    popularityLabel: '432K usuarios',
    formatLabel: 'Serie TV',
    countLabel: '28 episodios',
    seasonLabel: 'Otoño 2023',
    statusLabel: 'Terminado',
    artStyle: 'linear-gradient(145deg, #0d3247, #115350)',
  },
  {
    id: 'rk-2',
    rank: 2,
    category: 'MANGA',
    title: 'Tongari Boushi no Atelier',
    genres: ['Aventura', 'Fantasía', 'Misterio'],
    score: 89,
    popularityLabel: '118K usuarios',
    formatLabel: 'Manga',
    countLabel: '82 capítulos',
    seasonLabel: '2016 — Actual',
    statusLabel: 'En publicación',
    artStyle: 'linear-gradient(145deg, #133042, #1f5452)',
  },
  {
    id: 'rk-3',
    rank: 3,
    category: 'DONGHUA',
    title: 'Shiguang Dailiren (Link Click)',
    genres: ['Drama', 'Misterio', 'Sobrenatural'],
    score: 88,
    popularityLabel: '196K usuarios',
    formatLabel: 'ONA · CN',
    countLabel: '11 episodios',
    seasonLabel: 'Primavera 2021',
    statusLabel: 'Terminado',
    artStyle: 'linear-gradient(145deg, #092c34, #145e53)',
  },
  {
    id: 'rk-4',
    rank: 4,
    category: 'ANIME',
    title: 'Kusuriya no Hitorigoto',
    genres: ['Drama', 'Histórico', 'Misterio'],
    score: 88,
    popularityLabel: '245K usuarios',
    formatLabel: 'Serie TV',
    countLabel: '24 episodios',
    seasonLabel: 'Otoño 2023',
    statusLabel: 'Terminado',
    artStyle: 'linear-gradient(145deg, #102b3d, #194f47)',
  },
];

export const PREVIEW_EPISODES: readonly PreviewEpisodeItem[] = [
  {
    number: 1,
    seriesTitle: 'Sousou no Frieren',
    title: 'El final de la aventura',
    airedAt: '29/09/2023',
    duration: '24m',
    synopsis:
      'Tras diez años de viaje, los héroes regresan victoriosos a la capital para presenciar la lluvia de meteoros Era.',
    artStyle:
      'radial-gradient(circle at 70% 30%, rgba(56, 189, 248, 0.4), transparent 52%), linear-gradient(135deg, #091d29, #123e4d)',
  },
  {
    number: 2,
    seriesTitle: 'Sousou no Frieren',
    title: 'No hacía falta que fuera magia',
    airedAt: '29/09/2023',
    duration: '24m',
    synopsis:
      'Frieren acepta cuidar de la joven Fern mientras descifra el grimorio encargado por Heiter antes de partir.',
    artStyle:
      'radial-gradient(circle at 30% 30%, rgba(45, 212, 167, 0.38), transparent 52%), linear-gradient(135deg, #0b2229, #144943)',
  },
  {
    number: 3,
    seriesTitle: 'Sousou no Frieren',
    title: 'Magia asesina',
    airedAt: '29/09/2023',
    duration: '24m',
    synopsis:
      'Una visita a la aldea donde sellaron a Qual revela cómo evolucionó la magia defensiva durante ochenta años.',
    artStyle:
      'radial-gradient(circle at 60% 25%, rgba(56, 189, 248, 0.44), transparent 50%), linear-gradient(135deg, #0d1d2e, #183d54)',
  },
  {
    number: 4,
    seriesTitle: 'Sousou no Frieren',
    title: 'La tierra donde descansan las almas',
    airedAt: '29/09/2023',
    duration: '24m',
    isFiller: false,
    synopsis:
      'Siguiendo los apuntes del gran mago Flamme, Frieren y Fern ponen rumbo hacia Aureole, en el extremo norte.',
    artStyle:
      'radial-gradient(circle at 45% 32%, rgba(234, 182, 86, 0.28), transparent 48%), linear-gradient(135deg, #0a1d26, #14484d)',
  },
];
