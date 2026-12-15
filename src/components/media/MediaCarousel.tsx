import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useRef, type ReactNode } from 'react';
import { Link } from 'react-router';
import { cn } from '@/lib/cn';

export interface MediaCarouselProps {
  title: string;
  subtitle?: string;
  viewAllTo?: string;
  viewAllLabel?: string;
  children: ReactNode;
  className?: string;
}

/**
 * Horizontal snap-scrolling catalog shelf with section header and desktop arrow controls.
 */
export function MediaCarousel({
  title,
  subtitle,
  viewAllTo,
  viewAllLabel = 'Ver todo',
  children,
  className,
}: MediaCarouselProps) {
  const railRef = useRef<HTMLDivElement>(null);

  const scrollByDirection = (direction: -1 | 1): void => {
    const node = railRef.current;
    if (!node) return;
    const distance = Math.max(node.clientWidth * 0.78, 320);
    node.scrollBy({ left: direction * distance, behavior: 'smooth' });
  };

  return (
    <section className={cn('space-y-4', className)}>
      <div className="flex items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-display text-xl font-bold tracking-tight text-ink sm:text-2xl">
            {title}
          </h2>
          {subtitle ? <p className="text-xs text-ink-secondary sm:text-sm">{subtitle}</p> : null}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {viewAllTo ? (
            <Link
              to={viewAllTo}
              className="inline-flex min-h-11 sm:min-h-9 items-center gap-1 rounded-xl px-2.5 text-xs font-semibold uppercase tracking-wider text-accent hover:bg-accent-soft transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <span>{viewAllLabel}</span>
              <ChevronRight className="size-4" aria-hidden="true" />
            </Link>
          ) : null}

          <div className="hidden lg:flex items-center gap-1">
            <button
              type="button"
              onClick={() => scrollByDirection(-1)}
              aria-label={`Desplazar ${title} hacia la izquierda`}
              className="inline-flex size-9 items-center justify-center rounded-xl border border-line bg-surface text-ink-secondary hover:border-line-strong hover:text-ink cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <ChevronLeft className="size-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => scrollByDirection(1)}
              aria-label={`Desplazar ${title} hacia la derecha`}
              className="inline-flex size-9 items-center justify-center rounded-xl border border-line bg-surface text-ink-secondary hover:border-line-strong hover:text-ink cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <ChevronRight className="size-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      <div
        ref={railRef}
        className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0"
      >
        {children}
      </div>
    </section>
  );
}
