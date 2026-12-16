import { Calendar, ExternalLink, Globe, User } from 'lucide-react';
import { Link } from 'react-router';
import { Badge } from '@/components/ui/Badge';
import { Skeleton } from '@/components/ui/Skeleton';
import { formatNewsDate } from '@/features/detail/detailHelpers';
import { cn } from '@/lib/cn';
import type { NewsItem } from '@/types/news';

export interface NewsCardProps {
  item: NewsItem;
  relatedTitle?: string;
  relatedTo?: string;
  showSeriesBadge?: boolean;
  className?: string;
}

/**
 * Editorial news card supporting both media-specific and general-feed articles.
 * Keeps optional related-series `<Link>` and external `<a>` links strictly independent.
 * Text-only articles (`imageUrl: null`) omit the media box for balanced card proportions.
 */
export function NewsCard({
  item,
  relatedTitle,
  relatedTo,
  showSeriesBadge = true,
  className,
}: NewsCardProps) {
  const formattedDate = formatNewsDate(item.date);
  const seriesLabel = relatedTitle ?? item.relatedMediaTitle;
  const hasImage = Boolean(item.imageUrl);
  const sourceBadgeVariant = item.language === 'es' ? 'jade' : 'accent';

  return (
    <article
      className={cn(
        'group flex flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-card sm:flex-row',
        'transition-colors hover:border-accent/45',
        !hasImage &&
          (item.language === 'es'
            ? 'border-l-2 border-l-jade/60'
            : 'border-l-2 border-l-accent/60'),
        className,
      )}
    >
      {item.imageUrl ? (
        <div className="relative aspect-[16/10] w-full shrink-0 overflow-hidden bg-muted-surface sm:aspect-auto sm:w-44">
          <img
            src={item.imageUrl}
            alt={item.title}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col justify-between gap-3 p-4">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs text-ink-muted">
            {item.sourceName ? (
              <Badge variant={sourceBadgeVariant} className="text-[11px] font-semibold">
                <Globe className="size-3 shrink-0" aria-hidden="true" />
                <span>{item.sourceName}</span>
                {item.language ? (
                  <span className="uppercase opacity-80">· {item.language}</span>
                ) : null}
              </Badge>
            ) : null}

            {showSeriesBadge && relatedTo && seriesLabel ? (
              <Link
                to={relatedTo}
                className="inline-flex max-w-full items-center rounded-full border border-accent/25 bg-accent-soft px-2.5 py-0.5 text-[11px] font-semibold text-accent transition-colors hover:border-accent/55 hover:bg-accent hover:text-on-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <span className="truncate">{seriesLabel}</span>
              </Link>
            ) : showSeriesBadge && seriesLabel ? (
              <Badge variant="accent" className="max-w-full truncate text-[11px]">
                {seriesLabel}
              </Badge>
            ) : null}

            <span className="inline-flex items-center gap-1">
              <Calendar className="size-3.5 shrink-0" aria-hidden="true" />
              <time dateTime={item.date}>{formattedDate}</time>
            </span>

            {item.author ? (
              <span className="inline-flex items-center gap-1 truncate">
                <User className="size-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.author}</span>
              </span>
            ) : null}
          </div>

          <h3 className="text-base font-bold leading-snug text-ink">
            <a
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="line-clamp-2 rounded transition-colors hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              {item.title}
            </a>
          </h3>

          {item.excerpt ? (
            <p className="line-clamp-3 text-sm leading-relaxed text-ink-secondary">
              {item.excerpt}
            </p>
          ) : null}
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {(item.categories ?? []).slice(0, 2).map((category) => (
              <Badge key={category} variant="default" className="text-[10px]">
                {category}
              </Badge>
            ))}
          </div>

          <a
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-xl border border-line-strong bg-elevated px-3 py-1.5 text-xs font-semibold text-ink transition-colors hover:border-accent/50 hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <span>Leer noticia</span>
            <ExternalLink className="size-3.5 shrink-0" aria-hidden="true" />
          </a>
        </div>
      </div>
    </article>
  );
}

export function NewsCardSkeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'flex flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-card sm:flex-row',
        className,
      )}
    >
      <Skeleton
        rounded="sm"
        className="aspect-[16/10] w-full shrink-0 rounded-none sm:h-48 sm:w-44"
      />
      <div className="flex flex-1 flex-col justify-between gap-3 p-4">
        <div className="space-y-2.5">
          <div className="flex items-center gap-2">
            <Skeleton className="h-5 w-28" rounded="full" />
            <Skeleton className="h-4 w-20" />
          </div>
          <Skeleton className="h-5 w-11/12" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-4/5" />
        </div>
        <div className="flex justify-end">
          <Skeleton className="h-9 w-28" rounded="xl" />
        </div>
      </div>
    </div>
  );
}
