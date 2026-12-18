import { useEffect, useRef } from 'react';
import { useAuthStore } from '@/stores/useAuthStore';
import {
  subscribeCollectionsLocalMutations,
  subscribeLibraryLocalMutations,
  useLibraryStore,
} from '@/stores/useLibraryStore';
import { subscribePreferencesLocalMutations } from '@/stores/usePreferencesStore';
import { useSyncStore } from '@/stores/useSyncStore';

/**
 * Coordinates Firebase Auth listener, initial/incremental cloud sync, online recovery,
 * and echo-free background pushing of local library/preferences mutations.
 */
export function useCloudSync(): void {
  const user = useAuthStore((state) => state.user);
  const initAuthListener = useAuthStore((state) => state.initAuthListener);
  const isLibraryHydrated = useLibraryStore((state) => state.isHydrated);

  const syncedUidRef = useRef<string | null>(null);

  useEffect(() => {
    return initAuthListener();
  }, [initAuthListener]);

  useEffect(() => {
    if (!user) {
      syncedUidRef.current = null;
      useSyncStore.getState().resetSyncState();
      return;
    }

    if (!isLibraryHydrated) {
      return;
    }

    if (syncedUidRef.current !== user.uid) {
      syncedUidRef.current = user.uid;
      void useSyncStore.getState().syncNow();
    }
  }, [user, isLibraryHydrated]);

  useEffect(() => {
    if (!user) {
      return;
    }

    const handleOnline = () => {
      void useSyncStore.getState().syncNow();
    };

    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('online', handleOnline);
    };
  }, [user]);

  useEffect(() => {
    if (!user) {
      return;
    }

    let prefTimer: ReturnType<typeof setTimeout> | null = null;
    let collectionTimer: ReturnType<typeof setTimeout> | null = null;

    const unsubLibrary = subscribeLibraryLocalMutations((entryIds) => {
      if (useSyncStore.getState().isApplyingRemote) {
        return;
      }
      void useSyncStore.getState().pushEntryIds(entryIds);
    });

    const unsubCollections = subscribeCollectionsLocalMutations(() => {
      if (useSyncStore.getState().isApplyingRemote) {
        return;
      }
      if (collectionTimer !== null) {
        clearTimeout(collectionTimer);
      }
      collectionTimer = setTimeout(() => {
        collectionTimer = null;
        void useSyncStore.getState().pushCollections();
      }, 400);
    });

    const unsubPreferences = subscribePreferencesLocalMutations(({ preferences, updatedAt }) => {
      if (useSyncStore.getState().isApplyingRemote) {
        return;
      }
      if (prefTimer !== null) {
        clearTimeout(prefTimer);
      }
      prefTimer = setTimeout(() => {
        prefTimer = null;
        void useSyncStore.getState().pushPreferences(preferences, updatedAt);
      }, 400);
    });

    return () => {
      unsubLibrary();
      unsubCollections();
      unsubPreferences();
      if (prefTimer !== null) {
        clearTimeout(prefTimer);
      }
      if (collectionTimer !== null) {
        clearTimeout(collectionTimer);
      }
    };
  }, [user]);
}
