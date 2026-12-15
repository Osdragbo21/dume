import { AlertTriangle, Compass, RefreshCw, Sparkles } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { PageContainer } from '@/components/layout/AppShell';
import { PageHeader } from '@/components/layout/PageHeader';
import { PosterCard } from '@/components/media/PosterCard';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { MediaCardSkeleton } from '@/components/ui/Skeleton';
import { Tabs, type TabItem } from '@/components/ui/Tabs';
import { Toast, type ToastMessage } from '@/components/ui/Toast';
import { QuickAddControl } from '@/features/discover/QuickAddControl';
import { usePersonalizedRecommendations } from '@/hooks/usePersonalizedRecommendations';
import {
  formatCountLabel,
  formatTrackStatus,
  getMediaDetailPath,
  getPreferredTitle,
} from '@/lib/media';
import { RateLimitError } from '@/services/api/rateLimiter';
import { useLibraryStore } from '@/stores/useLibraryStore';
import { usePreferencesStore } from '@/stores/usePreferencesStore';
import type { TrackStatus } from '@/types/library';
import type { MediaCategory, MediaSummary } from '@/types/media';

type CategoryFilter = 'ALL' | MediaCategory;

export default function RecommendationsPage() {
  const navigate = useNavigate();
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('ALL');
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const titleLanguage = usePreferencesStore((state) => state.titleLanguage);
  const upsertMediaEntry = useLibraryStore((state) => state.upsertMediaEntry);
  const removeEntry = useLibraryStore((state) => state.removeEntry);

  const {
    seeds,
    items,
    isLoading,
    isError,
    error,
    failedCount,
    hadRateLimitError,
    hasLibraryEntries,
    refetch,
  } = usePersonalizedRecommendations();

  const categoryTabs = useMemo<readonly TabItem<CategoryFilter>[]>(() => {
    let animeCount = 0;
    let donghuaCount = 0;
    let mangaCount = 0;

    for (const rec of items) {
      if (rec.media.category === 'ANIME') animeCount += 1;
      else if (rec.media.category === 'DONGHUA') donghuaCount += 1;
      else mangaCount += 1;
    }

    return [
      { value: 'ALL', label: 'Todos', badge: items.length },
      { value: 'ANIME', label: 'Anime', badge: animeCount },
      { value: 'DONGHUA', label: 'Donghua', badge: donghuaCount },
      { value: 'MANGA', label: 'Manga', badge: mangaCount },
    ];
  }, [items]);

  const filteredItems = useMemo(() => {
    if (categoryFilter === 'ALL') {
      return items;
    }
    return items.filter((rec) => rec.media.category === categoryFilter);
  }, [items, categoryFilter]);

  const handleQuickAdd = useCallback(
    async (
      media: MediaSummary,
      status: Extract<TrackStatus, 'ACTIVE' | 'PLANNED'>,
      title: string,
    ) => {
      await upsertMediaEntry({ media, status });
      const statusLabel = formatTrackStatus(status, media.category);
      setToast({
        id: `rec-add-${media.key}-${Date.now()}`,
        message: `«${title}» añadido como ${statusLabel}`,
        variant: 'success',
        actionLabel: 'Deshacer',
        onAction: () => {
          void removeEntry(media.key);
        },
      });
    },
    [upsertMediaEntry, removeEntry],
  );

  const dismissToast = useCallback(() => {
    setToast(null);
  }, []);

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title="Recomendaciones para ti"
        subtitle="Sugerencias personalizadas a partir de tus favoritos, mejores puntuaciones y series recientes."
        badge={
          items.length > 0 ? <Badge variant="jade">{items.length} sugerencias</Badge> : undefined
        }
      />

      {seeds.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2 text-xs text-ink-secondary">
          <span className="font-semibold text-ink">Basado en:</span>
          {seeds.map((seed) => (
            <Badge key={seed.id} variant={seed.isFavorite ? 'gold' : 'default'}>
              {getPreferredTitle(seed.snapshot.titles, titleLanguage)}
            </Badge>
          ))}
        </div>
      ) : null}

      {seeds.length > 0 && !isLoading && !isError ? (
        <div className="min-w-0 max-w-full overflow-hidden">
          <Tabs
            items={categoryTabs}
            value={categoryFilter}
            onChange={setCategoryFilter}
            layoutId="recommendations-category-tabs"
            ariaLabel="Filtrar recomendaciones por categoría"
          />
        </div>
      ) : null}

      {failedCount > 0 && !isError ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-warning/35 bg-warning-soft/50 px-4 py-3 text-xs text-ink sm:text-sm"
        >
          <span>
            {hadRateLimitError
              ? 'AniList limitó algunas consultas; mostramos las recomendaciones obtenidas.'
              : 'No se pudieron consultar todas tus obras semilla; resultados parciales.'}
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
          aria-label="Cargando recomendaciones personalizadas"
          className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5"
        >
          {Array.from({ length: 10 }, (_, index) => (
            <MediaCardSkeleton key={index} />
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
              ? 'Pausa temporal por límite de AniList'
              : 'No pudimos generar tus recomendaciones'}
          </h2>
          <p className="mt-1.5 max-w-md text-sm text-ink-secondary">
            {error instanceof RateLimitError
              ? 'AniList alcanzó temporalmente su límite de consultas. Espera unos segundos y vuelve a intentarlo.'
              : 'Ocurrió un error al consultar obras similares en AniList.'}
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
      ) : seeds.length === 0 ? (
        <EmptyState
          icon={<Sparkles className="size-7" aria-hidden="true" />}
          title={
            hasLibraryEntries
              ? 'Marca favoritos o completa títulos para recomendarte más'
              : 'Tu espacio «Para ti» te espera'
          }
          description="Añade obras a tu biblioteca, marca tus favoritas o puntúalas para descubrir Anime, Donghua y Manga afines a tus gustos."
          actionLabel="Explorar catálogo"
          onAction={() => navigate('/descubrir')}
        />
      ) : filteredItems.length === 0 ? (
        <EmptyState
          icon={<Compass className="size-7" aria-hidden="true" />}
          title={
            categoryFilter === 'ALL'
              ? 'Ya tienes todas nuestras sugerencias principales'
              : 'Sin sugerencias en esta categoría'
          }
          description={
            categoryFilter === 'ALL'
              ? 'Explora tendencias y novedades en el catálogo para descubrir más obras.'
              : 'Prueba otra categoría o revisa todas las recomendaciones disponibles.'
          }
          actionLabel={categoryFilter === 'ALL' ? 'Explorar tendencias' : 'Ver todas'}
          onAction={() =>
            categoryFilter === 'ALL' ? navigate('/descubrir') : setCategoryFilter('ALL')
          }
        />
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {filteredItems.map((rec) => {
            const title = getPreferredTitle(rec.media.titles, titleLanguage);
            return (
              <PosterCard
                key={rec.media.key}
                className="w-full"
                title={title}
                subtitle={formatCountLabel(rec.media)}
                category={rec.media.category}
                score={rec.media.averageScore}
                imageUrl={rec.media.coverImage.extraLarge || rec.media.coverImage.large}
                to={getMediaDetailPath(rec.media.category, rec.media.anilistId)}
                footerSlot={
                  <div className="space-y-2">
                    <p className="line-clamp-2 text-[11px] font-medium leading-snug text-accent">
                      {rec.reason}
                    </p>
                    <QuickAddControl
                      media={rec.media}
                      title={title}
                      compact
                      onQuickAdd={(media, status, mediaTitle) => {
                        void handleQuickAdd(media, status, mediaTitle);
                      }}
                    />
                  </div>
                }
              />
            );
          })}
        </div>
      )}

      <Toast toast={toast} onDismiss={dismissToast} />
    </PageContainer>
  );
}
