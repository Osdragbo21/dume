import { Newspaper } from 'lucide-react';
import { useNavigate } from 'react-router';
import { PageContainer } from '@/components/layout/AppShell';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';

export default function NewsPage() {
  const navigate = useNavigate();

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title="Noticias"
        subtitle="Novedades editoriales agregadas de las series activas que sigues en tu biblioteca."
        badge={<Badge>Hito 7</Badge>}
      />

      <EmptyState
        icon={<Newspaper className="size-7" aria-hidden="true" />}
        title="Feed de noticias en preparación"
        description="En el Hito 7 conectaremos las noticias de Jikan v4 bajo demanda respetando estrictamente la cola anti-rate-limit."
        actionLabel="Volver al inicio"
        onAction={() => navigate('/')}
      />
    </PageContainer>
  );
}
