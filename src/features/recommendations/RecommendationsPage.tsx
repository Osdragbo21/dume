import { Sparkles } from 'lucide-react';
import { useNavigate } from 'react-router';
import { PageContainer } from '@/components/layout/AppShell';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';

export default function RecommendationsPage() {
  const navigate = useNavigate();

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title="Recomendaciones para ti"
        subtitle="Sugerencias personalizadas basadas en tus favoritos, géneros frecuentes y puntuaciones."
        badge={<Badge>Hito 7</Badge>}
      />

      <EmptyState
        icon={<Sparkles className="size-7" aria-hidden="true" />}
        title="Aún no hay recomendaciones personalizadas"
        description="Esta vista se habilitará en el Hito 7 a partir de los títulos que añadas y puntúes en tu biblioteca."
        actionLabel="Volver al inicio"
        onAction={() => navigate('/')}
      />
    </PageContainer>
  );
}
