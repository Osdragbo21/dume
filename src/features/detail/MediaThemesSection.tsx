import { ChevronDown, Music, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { useAnimeThemes } from '@/hooks/useMediaDetail';
import { cn } from '@/lib/cn';
import type { MediaCategory } from '@/types/media';

export interface MediaThemesSectionProps {
  malId: number | null;
  category: MediaCategory;
}

export function MediaThemesSection({ malId, category }: MediaThemesSectionProps) {
  const [isExpanded, setIsExpanded] = useState(false);

  const isSupported = category !== 'MANGA' && malId !== null;
  const themesQuery = useAnimeThemes(isSupported ? malId : null, isExpanded && isSupported);

  if (!isSupported) {
    return null;
  }

  const openings = themesQuery.data?.openings ?? [];
  const endings = themesQuery.data?.endings ?? [];
  const hasThemes = openings.length > 0 || endings.length > 0;

  return (
    <section
      aria-labelledby="detail-themes-heading"
      className="rounded-2xl border border-line bg-surface shadow-card"
    >
      <button
        type="button"
        id="detail-themes-heading"
        aria-expanded={isExpanded}
        onClick={() => setIsExpanded((prev) => !prev)}
        className="flex min-h-12 w-full items-center justify-between gap-3 px-5 py-4 text-left cursor-pointer rounded-2xl transition-colors hover:bg-elevated/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <span className="flex items-center gap-2 text-base font-bold text-ink">
          <Music className="size-4 text-gold" aria-hidden="true" />
          <span>Temas musicales (OP / ED)</span>
        </span>
        <ChevronDown
          className={cn(
            'size-4 shrink-0 text-ink-secondary transition-transform',
            isExpanded && 'rotate-180',
          )}
          aria-hidden="true"
        />
      </button>

      {isExpanded ? (
        <div className="space-y-4 border-t border-line px-5 py-4">
          {themesQuery.isLoading ? (
            <div aria-label="Cargando temas musicales" className="space-y-2">
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-5/6" />
            </div>
          ) : themesQuery.isError ? (
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-ink-secondary">
              <span>No pudimos cargar los temas musicales desde MyAnimeList en este momento.</span>
              <Button
                size="sm"
                variant="secondary"
                leftIcon={<RefreshCw className="size-3.5" aria-hidden="true" />}
                onClick={() => {
                  void themesQuery.refetch();
                }}
              >
                Reintentar
              </Button>
            </div>
          ) : !hasThemes ? (
            <p className="text-xs text-ink-muted">
              No hay openings ni endings registrados en MyAnimeList para esta obra.
            </p>
          ) : (
            <div className="grid gap-5 md:grid-cols-2">
              {openings.length > 0 ? (
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-accent">
                    Openings ({openings.length})
                  </h3>
                  <ul className="space-y-1.5 text-xs text-ink-secondary">
                    {openings.map((song, index) => (
                      <li
                        key={`op-${index}-${song}`}
                        className="rounded-lg border border-line bg-elevated px-3 py-2"
                      >
                        {song}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {endings.length > 0 ? (
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-jade">
                    Endings ({endings.length})
                  </h3>
                  <ul className="space-y-1.5 text-xs text-ink-secondary">
                    {endings.map((song, index) => (
                      <li
                        key={`ed-${index}-${song}`}
                        className="rounded-lg border border-line bg-elevated px-3 py-2"
                      >
                        {song}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          )}
        </div>
      ) : null}
    </section>
  );
}
