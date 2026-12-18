import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { LazyMotion, MotionConfig, domMax } from 'framer-motion';
import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { AppShell, PageContainer } from '@/components/layout/AppShell';
import { Skeleton } from '@/components/ui/Skeleton';
import { useCloudSync } from '@/hooks/useCloudSync';
import { useExternalMangaHydration } from '@/hooks/useExternalMangaHydration';
import { useLibraryBatchSync } from '@/hooks/useLibraryBatchSync';
import { useLibraryHydration } from '@/hooks/useLibraryHydration';
import { useThemeSync } from '@/hooks/useThemeSync';
import { queryClient, queryPersistOptions } from '@/lib/queryClient';

const DashboardPage = lazy(() => import('@/features/dashboard/DashboardPage'));
const LibraryPage = lazy(() => import('@/features/library/LibraryPage'));
const DiscoverPage = lazy(() => import('@/features/discover/DiscoverPage'));
const SchedulePage = lazy(() => import('@/features/schedule/SchedulePage'));
const RecommendationsPage = lazy(() => import('@/features/recommendations/RecommendationsPage'));
const NewsPage = lazy(() => import('@/features/news/NewsPage'));
const SettingsPage = lazy(() => import('@/features/settings/SettingsPage'));
const MediaDetailPage = lazy(() => import('@/features/detail/MediaDetailPage'));

function PageFallback() {
  return (
    <PageContainer className="space-y-6">
      <div aria-label="Cargando vista" className="space-y-6">
        <div className="space-y-2 border-b border-line pb-5">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>
        <Skeleton rounded="xl" className="h-52 w-full" />
      </div>
    </PageContainer>
  );
}

function AppRoutes() {
  useThemeSync();
  useLibraryHydration();
  useLibraryBatchSync();
  useCloudSync();
  useExternalMangaHydration();

  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route
          index
          element={
            <Suspense fallback={<PageFallback />}>
              <DashboardPage />
            </Suspense>
          }
        />
        <Route
          path="biblioteca"
          element={
            <Suspense fallback={<PageFallback />}>
              <LibraryPage />
            </Suspense>
          }
        />
        <Route
          path="descubrir"
          element={
            <Suspense fallback={<PageFallback />}>
              <DiscoverPage />
            </Suspense>
          }
        />
        <Route
          path="estrenos"
          element={
            <Suspense fallback={<PageFallback />}>
              <SchedulePage />
            </Suspense>
          }
        />
        <Route
          path="recomendaciones"
          element={
            <Suspense fallback={<PageFallback />}>
              <RecommendationsPage />
            </Suspense>
          }
        />
        <Route
          path="noticias"
          element={
            <Suspense fallback={<PageFallback />}>
              <NewsPage />
            </Suspense>
          }
        />
        <Route
          path="ajustes"
          element={
            <Suspense fallback={<PageFallback />}>
              <SettingsPage />
            </Suspense>
          }
        />
        <Route
          path="detalle/:category/:anilistId"
          element={
            <Suspense fallback={<PageFallback />}>
              <MediaDetailPage />
            </Suspense>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

export function App() {
  return (
    <PersistQueryClientProvider client={queryClient} persistOptions={queryPersistOptions}>
      <LazyMotion features={domMax} strict>
        <MotionConfig reducedMotion="user">
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </MotionConfig>
      </LazyMotion>
    </PersistQueryClientProvider>
  );
}
