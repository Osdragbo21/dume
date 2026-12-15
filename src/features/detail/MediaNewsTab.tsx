import { AlertTriangle, Info, Newspaper, RefreshCw } from 'lucide-react';
import { NewsCard, NewsCardSkeleton } from '@/components/media/NewsCard';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { useMediaNews } from '@/hooks/useMediaDetail';
import { RateLimitError } from '@/services/api/rateLimiter';
import type { MediaItem } from '@/types/media';

export interface MediaNewsTabProps {
  media: MediaItem;
  seriesTitle: string;
}

/**
 * Lazy-loaded title news tab backed by Jikan v4 on demand (`enabled` only while mounted).
 * Degrades cleanly without network calls when `malId === null`.
 */
export function MediaNewsTab({ media, seriesTitle }: MediaNewsTabProps) {
  const newsQuery = useMediaNews({
    media,
    title: seriesTitle,
    enabled: media.malId !== null,
  });

  if (media.malId === null) {
    return (
      <div
        role="note"
        className="flex items-start gap-3 rounded-2xl border border-line bg-surface p-5 text-sm text-ink-secondary shadow-card"
      >
        <Info className="mt-0.5 size-5 shrink-0 text-accent" aria-hidden="true" />
        <div className="space-y-1">
          <p className="font-semibold text-ink">Noticias no disponibles para este título</p>
          <p>
            Esta obra no cuenta con un identificador enlazado en MyAnimeList, por lo que no se
            consultan noticias externas en Jikan.
          </p>
        </div>
      </div>
    );
  }

  if (newsQuery.isLoading) {
    return (
      <div
        aria-label="Cargando noticias de la obra"
        className="grid grid-cols-1 gap-4 xl:grid-cols-2"
      >
        {Array.from({ length: 4 }, (_, index) => (
          <NewsCardSkeleton key={index} />
        ))}
      </div>
    );
  }

  if (newsQuery.isError) {
    const isRateLimit = newsQuery.error instanceof RateLimitError;
    return (
      <section
        role="alert"
        className="flex flex-col items-center rounded-2xl border border-danger/35 bg-surface px-6 py-10 text-center shadow-card"
      >
        <div className="mb-3 flex size-12 items-center justify-center rounded-2xl bg-danger-soft text-danger">
          <AlertTriangle className="size-6" aria-hidden="true" />
        </div>
        <h2 className="text-base font-bold text-ink">
          {isRateLimit
            ? 'Pausa temporal por límite de Jikan'
            : 'No pudimos cargar las noticias de esta obra'}
        </h2>
        <p className="mt-1.5 max-w-md text-sm text-ink-secondary">
          {isRateLimit
            ? 'Jikan alcanzó temporalmente su límite de peticiones. Espera unos segundos y reintenta.'
            : 'Ocurrió un error al consultar las novedades editoriales en Jikan v4.'}
        </p>
        <div className="mt-5">
          <Button
            variant="primary"
            leftIcon={<RefreshCw className="size-4" aria-hidden="true" />}
            onClick={() => {
              void newsQuery.refetch();
            }}
          >
            Reintentar
          </Button>
        </div>
      </section>
    );
  }

  const items = newsQuery.data ?? [];
  if (items.length === 0) {
    return (
      <EmptyState
        icon={<Newspaper className="size-7" aria-hidden="true" />}
        title="Sin noticias recientes"
        description="MyAnimeList no registra noticias editoriales recientes para este título por el momento."
      />
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      {items.map((item) => (
        <NewsCard key={item.id} item={item} showSeriesBadge={false} />
      ))}
    </div>
  );
}
