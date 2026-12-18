import { Building2 } from 'lucide-react';
import { Link } from 'react-router';
import { cn } from '@/lib/cn';
import type { MediaStudio } from '@/types/media';

export interface MediaStudiosChipsProps {
  studios: readonly MediaStudio[];
}

export function MediaStudiosChips({ studios }: MediaStudiosChipsProps) {
  if (studios.length === 0) {
    return null;
  }

  return (
    <section aria-label="Estudios de producción" className="space-y-2.5">
      <div className="flex items-center gap-2">
        <Building2 className="size-4 text-accent" aria-hidden="true" />
        <h2 className="text-sm font-bold text-ink">Estudios</h2>
      </div>

      <div className="flex flex-wrap gap-2">
        {studios.map((studio) => (
          <Link
            key={studio.id}
            to={`/descubrir?studioId=${studio.id}&studioName=${encodeURIComponent(studio.name)}`}
            className={cn(
              'inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
              studio.isMain
                ? 'border-accent/40 bg-accent-soft/60 text-accent hover:bg-accent-soft'
                : 'border-line bg-elevated text-ink-secondary hover:border-line-strong hover:text-ink',
            )}
          >
            <span>{studio.name}</span>
            {studio.isMain ? (
              <span className="rounded-full bg-surface/80 px-1.5 py-0.5 text-[10px] font-semibold text-ink-secondary">
                Principal
              </span>
            ) : null}
          </Link>
        ))}
      </div>
    </section>
  );
}
