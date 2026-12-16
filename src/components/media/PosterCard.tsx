import { Star } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { CategoryBadge } from '@/components/ui/Badge';
import { cn } from '@/lib/cn';
import type { MediaCategory } from '@/types/media';

export interface PosterCardProps {
  title: string;
  subtitle: string;
  category: MediaCategory;
  score?: number | null;
  imageUrl?: string | null;
  artStyle?: string;
  to?: string;
  onClick?: () => void;
  footerSlot?: ReactNode;
  className?: string;
}

/**
 * Clean borderless 2:3 poster card where cover art is the centerpiece.
 */
export function PosterCard({
  title,
  subtitle,
  category,
  score,
  imageUrl,
  artStyle,
  to,
  onClick,
  footerSlot,
  className,
}: PosterCardProps) {
  const coverFrameClass = cn(
    'relative block aspect-[2/3] w-full overflow-hidden rounded-xl bg-surface text-left shadow-card cursor-pointer',
    'ring-1 ring-line transition-[transform,box-shadow] duration-200 group-hover:-translate-y-1 group-hover:ring-accent/55 group-hover:shadow-elevated',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas',
  );

  const coverContent = (
    <>
      {imageUrl ? (
        <img
          src={imageUrl}
          alt={title}
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
      ) : (
        <div
          aria-hidden="true"
          className="h-full w-full transition-transform duration-300 group-hover:scale-[1.03]"
          style={{ background: artStyle }}
        />
      )}

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-canvas/70 to-transparent"
      />

      <div className="absolute inset-x-2.5 top-2.5 flex items-center justify-between gap-1.5">
        <CategoryBadge category={category} className="backdrop-blur-md" />
        {score !== undefined && score !== null ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-overlay/85 px-2 py-0.5 text-[11px] font-semibold text-gold backdrop-blur-md">
            <Star className="size-3 fill-current" aria-hidden="true" />
            {score}%
          </span>
        ) : null}
      </div>
    </>
  );

  return (
    <article
      className={cn('group flex w-40 shrink-0 snap-start flex-col gap-2.5 sm:w-48', className)}
    >
      {to ? (
        <Link to={to} className="flex flex-col gap-2.5 focus-visible:outline-none">
          <span className={coverFrameClass}>{coverContent}</span>
          <div className="space-y-0.5 px-0.5">
            <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-ink transition-colors group-hover:text-accent">
              {title}
            </h3>
            <p className="line-clamp-1 text-xs text-ink-muted">{subtitle}</p>
          </div>
        </Link>
      ) : (
        <>
          <button type="button" onClick={onClick} className={coverFrameClass}>
            {coverContent}
          </button>

          <div className="space-y-0.5 px-0.5">
            <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-ink transition-colors group-hover:text-accent">
              {title}
            </h3>
            <p className="line-clamp-1 text-xs text-ink-muted">{subtitle}</p>
          </div>
        </>
      )}

      {footerSlot ? <div className="px-0.5 pt-0.5">{footerSlot}</div> : null}
    </article>
  );
}
