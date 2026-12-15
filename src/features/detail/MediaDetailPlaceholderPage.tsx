import { ArrowLeft, Compass } from 'lucide-react';
import { Link, useParams } from 'react-router';
import { PageContainer } from '@/components/layout/AppShell';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';

export default function MediaDetailPlaceholderPage() {
  const { category, anilistId } = useParams<{ category: string; anilistId: string }>();

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title="Ficha de detalle"
        subtitle="Vista preparada para el Hito 5 con sinopsis, dónde ver/leer y episodios."
        badge={<Badge variant="accent">Próximamente · Hito 5</Badge>}
        actions={
          <Link
            to="/descubrir"
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line-strong bg-elevated px-4 text-sm font-semibold text-ink hover:bg-muted-surface transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Volver a Descubrir
          </Link>
        }
      />

      <EmptyState
        icon={<Compass className="size-6" aria-hidden="true" />}
        title={`Obra ${category?.toUpperCase() ?? 'MEDIA'} #${anilistId ?? '—'}`}
        description="La ruta /detalle/:category/:anilistId ya está enlazada desde las tarjetas. En el Hito 5 mostrará portada, enlaces oficiales, episodios y noticias."
      />
    </PageContainer>
  );
}
