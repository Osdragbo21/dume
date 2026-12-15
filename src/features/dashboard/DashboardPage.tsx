import { Compass, Film, Layers, Tv } from 'lucide-react';
import { useNavigate } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge, CategoryBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { MediaCardSkeleton } from '@/components/ui/Skeleton';

const QUICK_STATS = [
  { label: 'Anime en seguimiento', value: '0', category: 'ANIME' as const },
  { label: 'Donghua en seguimiento', value: '0', category: 'DONGHUA' as const },
  { label: 'Manga en seguimiento', value: '0', category: 'MANGA' as const },
];

export default function DashboardPage() {
  const navigate = useNavigate();

  return (
    <div className="space-y-8">
      <PageHeader
        title="Tu espacio en Dume"
        subtitle="Resumen personal de tus series y lecturas en curso, estrenos del día y progreso reciente."
        badge={<Badge variant="accent">Hito 0 · Base</Badge>}
        actions={
          <Button
            leftIcon={<Compass className="size-4" aria-hidden="true" />}
            onClick={() => navigate('/descubrir')}
          >
            Explorar catálogo
          </Button>
        }
      />

      <section aria-label="Resumen por categoría" className="grid gap-4 sm:grid-cols-3">
        {QUICK_STATS.map((stat) => (
          <article
            key={stat.category}
            className="flex items-center justify-between rounded-2xl border border-line bg-surface p-5 shadow-card"
          >
            <div className="space-y-2">
              <CategoryBadge category={stat.category} />
              <p className="text-sm text-ink-secondary">{stat.label}</p>
            </div>
            <span className="font-display text-3xl font-bold text-ink">{stat.value}</span>
          </article>
        ))}
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Tv className="size-4 text-accent" aria-hidden="true" />
            <h2 className="text-lg font-semibold text-ink">Continuar viendo y leyendo</h2>
          </div>
          <Badge>Vista previa</Badge>
        </div>

        <EmptyState
          icon={<Film className="size-7" aria-hidden="true" />}
          title="Tu biblioteca aún está vacía"
          description="Cuando conectemos la capa de APIs e IndexedDB en los próximos hitos, aquí aparecerán tus series activas con el botón rápido +1."
          actionLabel="Ir a Descubrir"
          onAction={() => navigate('/descubrir')}
        />
      </section>

      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <Layers className="size-4 text-accent" aria-hidden="true" />
          <h2 className="text-lg font-semibold text-ink">Esqueletos de carga (2:3)</h2>
        </div>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, idx) => (
            <MediaCardSkeleton key={idx} />
          ))}
        </div>
      </section>
    </div>
  );
}
