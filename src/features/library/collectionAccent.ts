import type { CollectionAccent } from '@/types/library';

export interface CollectionAccentTheme {
  label: string;
  dotClass: string;
  chipSelectedClass: string;
}

export const COLLECTION_ACCENT_OPTIONS: readonly CollectionAccent[] = [
  'accent',
  'jade',
  'gold',
  'violet',
  'rose',
];

export const COLLECTION_ACCENT_THEMES: Record<CollectionAccent, CollectionAccentTheme> = {
  accent: {
    label: 'Cielo',
    dotClass: 'bg-accent',
    chipSelectedClass: 'border-accent/50 bg-accent-soft text-accent',
  },
  jade: {
    label: 'Jade',
    dotClass: 'bg-jade',
    chipSelectedClass: 'border-jade/50 bg-jade-soft text-jade',
  },
  gold: {
    label: 'Champán',
    dotClass: 'bg-gold',
    chipSelectedClass: 'border-gold/50 bg-gold-soft text-gold',
  },
  violet: {
    label: 'Amatista',
    dotClass: 'bg-violet-500',
    chipSelectedClass: 'border-violet-500/50 bg-violet-500/12 text-violet-700 dark:text-violet-300',
  },
  rose: {
    label: 'Coral',
    dotClass: 'bg-rose-500',
    chipSelectedClass: 'border-rose-500/50 bg-rose-500/12 text-rose-700 dark:text-rose-300',
  },
};

export function getCollectionAccentTheme(accent?: CollectionAccent): CollectionAccentTheme {
  return COLLECTION_ACCENT_THEMES[accent ?? 'accent'];
}
