import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn';
import type { MediaCategory } from '@/types/media';

export type BadgeVariant = 'default' | 'accent' | 'jade' | 'gold' | 'success' | 'warning' | 'danger';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  children: ReactNode;
}

const BADGE_VARIANT_CLASSES: Record<BadgeVariant, string> = {
  default: 'bg-muted-surface text-ink-secondary border-line',
  accent: 'bg-accent-soft text-accent border-accent/25',
  jade: 'bg-jade-soft text-jade border-jade/25',
  gold: 'bg-gold-soft text-gold border-gold/25',
  success: 'bg-success-soft text-success border-success/25',
  warning: 'bg-warning-soft text-warning border-warning/25',
  danger: 'bg-danger-soft text-danger border-danger/25',
};

export function Badge({ variant = 'default', className, children, ...rest }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium leading-tight tracking-tight',
        BADGE_VARIANT_CLASSES[variant],
        className,
      )}
      {...rest}
    >
      {children}
    </span>
  );
}

const CATEGORY_META: Record<MediaCategory, { label: string; classes: string }> = {
  ANIME: {
    label: 'Anime',
    classes: 'bg-cat-anime-bg text-cat-anime-fg border-transparent',
  },
  DONGHUA: {
    label: 'Donghua',
    classes: 'bg-cat-donghua-bg text-cat-donghua-fg border-transparent',
  },
  MANGA: {
    label: 'Manga',
    classes: 'bg-cat-manga-bg text-cat-manga-fg border-transparent',
  },
};

export interface CategoryBadgeProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'children'> {
  category: MediaCategory;
}

/** Sober badge identifying Anime, Donghua, or Manga categories. */
export function CategoryBadge({ category, className, ...rest }: CategoryBadgeProps) {
  const meta = CATEGORY_META[category];

  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider',
        meta.classes,
        className,
      )}
      {...rest}
    >
      {meta.label}
    </span>
  );
}
