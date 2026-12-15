import { PageContainer } from '@/components/layout/AppShell';
import { Skeleton } from '@/components/ui/Skeleton';

export function MediaDetailSkeleton() {
  return (
    <div aria-label="Cargando ficha de detalle" className="space-y-8">
      <div className="relative overflow-hidden border-b border-line bg-surface/60">
        <PageContainer className="py-8 lg:pt-24">
          <Skeleton className="mb-6 h-9 w-28" />
          <div className="grid gap-6 md:grid-cols-[200px_1fr] lg:grid-cols-[230px_1fr]">
            <Skeleton rounded="xl" className="aspect-[2/3] w-44 md:w-full" />
            <div className="space-y-4 self-end">
              <div className="flex gap-2">
                <Skeleton rounded="full" className="h-6 w-20" />
                <Skeleton rounded="full" className="h-6 w-24" />
                <Skeleton rounded="full" className="h-6 w-24" />
              </div>
              <Skeleton className="h-9 w-80 max-w-full" />
              <Skeleton className="h-4 w-56 max-w-full" />
              <div className="flex gap-3 pt-2">
                <Skeleton className="h-8 w-24" rounded="full" />
                <Skeleton className="h-8 w-28" rounded="full" />
              </div>
            </div>
          </div>
        </PageContainer>
      </div>

      <PageContainer className="grid gap-8 pt-0 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-5">
          <Skeleton className="h-10 w-64" />
          <Skeleton rounded="xl" className="h-40 w-full" />
          <Skeleton rounded="xl" className="h-32 w-full" />
        </div>
        <Skeleton rounded="xl" className="h-80 w-full" />
      </PageContainer>
    </div>
  );
}
