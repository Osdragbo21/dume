import { useEffect } from 'react';
import { useLibraryStore } from '@/stores/useLibraryStore';

/**
 * Hydrates the reactive library store once on application startup from IndexedDB.
 */
export function useLibraryHydration(): void {
  const isHydrated = useLibraryStore((state) => state.isHydrated);
  const isLoading = useLibraryStore((state) => state.isLoading);
  const hydrate = useLibraryStore((state) => state.hydrate);

  useEffect(() => {
    if (!isHydrated && !isLoading) {
      void hydrate();
    }
  }, [hydrate, isHydrated, isLoading]);
}
