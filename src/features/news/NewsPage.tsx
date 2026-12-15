import { AlertTriangle, Newspaper, RefreshCw, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { PageContainer } from '@/components/layout/AppShell';
import { PageHeader } from '@/components/layout/PageHeader';
import { NewsCard, NewsCardSkeleton } from '@/components/media/NewsCard';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Tabs, type TabItem } from '@/components/ui/Tabs';
import { useGeneralNewsFeed } from '@/hooks/useGeneralNewsFeed';
import { cn } from '@/lib/cn';
import { RateLimitError } from '@/services/api/rateLimiter';
import {
  countNewsByLanguage,
  filterGeneralNews,
  type NewsLanguageFilter,
  type NewsSourceFilter,
} from './newsFeedHelpers';

const SOURCE_OPTIONS: ReadonlyArray<{ id: NewsSourceFilter; label: string }> = [
  { id: 'ALL', label: 'Todos los medios' },
  { id: 'ramenparados', label: 'Ramen Para Dos' },
  { id: 'ann', label: 'Anime News Network' },
];

export default function NewsPage() {
  const [languageFilter, setLanguageFilter] = useState<NewsLanguageFilter>('ALL');
  const [sourceFilter, setSourceFilter] = useState<NewsSourceFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const { data, isLoading, isError, error, refetch } = useGeneralNewsFeed();

  const items = useMemo(() => data?.items ?? [], [data?.items]);
  const failedSources = data?.failedSources ?? [];
  const counts = useMemo(() => countNewsByLanguage(items), [items]);

  const languageTabs = useMemo<readonly TabItem<NewsLanguageFilter>[]>(
    () => [
      { value: 'ALL', label: 'Todas', badge: counts.all },
      { value: 'es', label: 'Español', badge: counts.es },
      { value: 'en', label: 'Internacional', badge: counts.en },
    ],
    [counts],
  );

  const filteredItems = useMemo(
    () =>
      filterGeneralNews(items, {
        language: languageFilter,
        source: sourceFilter,
        query: searchQuery,
      }),
    [items, languageFilter, sourceFilter, searchQuery],
  );

  const hasActiveFilters =
    languageFilter !== 'ALL' || sourceFilter !== 'ALL' || searchQuery.trim().length > 0;

  const resetFilters = () => {
    setLanguageFilter('ALL');
    setSourceFilter('ALL');
    setSearchQuery('');
  };

  const handleLanguageChange = (nextLang: NewsLanguageFilter) => {
    setLanguageFilter(nextLang);
    if (nextLang !== 'ALL') {
      setSourceFilter('ALL');
    }
  };

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title="Noticias"
        subtitle="Actualidad del mundo del anime, donghua y manga en español e inglés."
        badge={
          items.length > 0 ? <Badge variant="accent">{items.length} titulares</Badge> : undefined
        }
      />

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 max-w-full overflow-hidden">
          <Tabs
            items={languageTabs}
            value={languageFilter}
            onChange={handleLanguageChange}
            layoutId="general-news-language-tabs"
            ariaLabel="Filtrar noticias por idioma"
          />
        </div>

        <div className="relative w-full lg:max-w-sm">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Buscar por titular, obra o estudio…"
            aria-label="Buscar noticias por titular o tema"
            className="min-h-11 w-full rounded-xl border border-line bg-surface py-2 pr-10 pl-10 text-sm text-ink placeholder:text-ink-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-10"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Limpiar búsqueda"
              className="absolute top-1/2 right-2 inline-flex size-7 -translate-y-1/2 items-center justify-center rounded-lg text-ink-muted hover:bg-elevated hover:text-ink cursor-pointer"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>

      {!isLoading && !isError && items.length > 0 ? (
        <div
          role="group"
          aria-label="Filtrar por medio"
          className="flex flex-wrap items-center gap-2"
        >
          {SOURCE_OPTIONS.map((option) => {
            const isSelected = sourceFilter === option.id;
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => {
                  setSourceFilter(option.id);
                  if (option.id !== 'ALL') {
                    setLanguageFilter('ALL');
                  }
                }}
                className={cn(
                  'inline-flex min-h-9 items-center rounded-full border px-3.5 text-xs font-semibold cursor-pointer transition-colors',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                  isSelected
                    ? 'border-accent/45 bg-accent-soft text-accent'
                    : 'border-line bg-surface text-ink-secondary hover:border-line-strong hover:text-ink',
                )}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      ) : null}

      {failedSources.length > 0 && !isError ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-warning/35 bg-warning-soft/50 px-4 py-3 text-xs text-ink sm:text-sm"
        >
          <span>
            No pudimos actualizar {failedSources.map((s) => s.sourceName).join(', ')}; mostramos los
            titulares disponibles de las demás fuentes.
          </span>
          <Button
            size="sm"
            variant="secondary"
            leftIcon={<RefreshCw className="size-3.5" aria-hidden="true" />}
            onClick={() => {
              void refetch();
            }}
          >
            Reintentar
          </Button>
        </div>
      ) : null}

      {isLoading ? (
        <div
          aria-label="Cargando noticias generales"
          className="grid grid-cols-1 gap-4 lg:grid-cols-2"
        >
          {Array.from({ length: 6 }, (_, index) => (
            <NewsCardSkeleton key={index} />
          ))}
        </div>
      ) : isError ? (
        <section
          role="alert"
          className="flex flex-col items-center rounded-2xl border border-danger/35 bg-surface px-6 py-12 text-center shadow-card"
        >
          <div className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-danger-soft text-danger">
            <AlertTriangle className="size-6" aria-hidden="true" />
          </div>
          <h2 className="text-lg font-bold text-ink">
            {error instanceof RateLimitError
              ? 'Pausa temporal en las fuentes de noticias'
              : 'No pudimos cargar las noticias'}
          </h2>
          <p className="mt-1.5 max-w-md text-sm text-ink-secondary">
            {error instanceof RateLimitError
              ? 'Una de las fuentes alcanzó su límite temporal de consultas. Espera unos segundos y reintenta.'
              : 'Ocurrió un problema de red o tiempo de espera al consultar las fuentes editoriales.'}
          </p>
          <div className="mt-6">
            <Button
              variant="primary"
              leftIcon={<RefreshCw className="size-4" aria-hidden="true" />}
              onClick={() => {
                void refetch();
              }}
            >
              Reintentar
            </Button>
          </div>
        </section>
      ) : filteredItems.length === 0 ? (
        <EmptyState
          icon={<Newspaper className="size-7" aria-hidden="true" />}
          title="No encontramos titulares con esos filtros"
          description={
            hasActiveFilters
              ? 'Prueba limpiando el buscador o cambiando el filtro de idioma o medio.'
              : 'No hay noticias recientes disponibles en este momento.'
          }
          actionLabel={hasActiveFilters ? 'Limpiar filtros' : 'Reintentar'}
          onAction={hasActiveFilters ? resetFilters : () => void refetch()}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {filteredItems.map((item) => (
            <NewsCard key={item.id} item={item} showSeriesBadge={false} />
          ))}
        </div>
      )}
    </PageContainer>
  );
}
