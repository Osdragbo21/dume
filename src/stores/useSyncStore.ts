import { create } from 'zustand';
import { type CloudSyncRepository, firestoreSyncRepo } from '@/repositories/firestoreSyncRepo';
import {
  countPendingEntries,
  isNavigatorOnline,
  loadUserSyncMetadata,
  pushLocalCollectionsToCloud,
  pushLocalEntriesToCloud,
  runCloudSync,
} from '@/services/syncService';
import { useAuthStore } from '@/stores/useAuthStore';
import { getActiveLibraryRepository, useLibraryStore } from '@/stores/useLibraryStore';
import { extractUserPreferences, usePreferencesStore } from '@/stores/usePreferencesStore';
import type { UserPreferences } from '@/types/library';

export type CloudSyncStatus = 'idle' | 'syncing' | 'synced' | 'pending' | 'error';

export interface SyncState {
  status: CloudSyncStatus;
  lastSyncedAt: string | null;
  pendingCount: number;
  error: string | null;
  isApplyingRemote: boolean;
  syncNow: (options?: { forceFull?: boolean }) => Promise<void>;
  pushEntryIds: (entryIds: string[]) => Promise<void>;
  pushCollections: () => Promise<void>;
  pushPreferences: (preferences: UserPreferences, updatedAt: string) => Promise<void>;
  refreshPendingCount: () => Promise<void>;
  resetSyncState: () => void;
}

let activeCloudRepo: CloudSyncRepository = firestoreSyncRepo;
let activeSyncPromise: Promise<void> | null = null;

export function configureCloudSyncRepository(repository: CloudSyncRepository): void {
  activeCloudRepo = repository;
}

export function resetCloudSyncRepository(): void {
  activeCloudRepo = firestoreSyncRepo;
}

export const useSyncStore = create<SyncState>()((set, get) => ({
  status: 'idle',
  lastSyncedAt: null,
  pendingCount: 0,
  error: null,
  isApplyingRemote: false,

  syncNow: async (options = {}) => {
    const user = useAuthStore.getState().user;
    if (!user) {
      return;
    }

    if (activeSyncPromise) {
      return activeSyncPromise;
    }

    const meta = loadUserSyncMetadata(user.uid);
    set({
      status: 'syncing',
      lastSyncedAt: get().lastSyncedAt ?? meta.lastSyncedAt,
      error: null,
    });

    activeSyncPromise = (async () => {
      try {
        const prefState = usePreferencesStore.getState();
        const result = await runCloudSync({
          uid: user.uid,
          localRepo: getActiveLibraryRepository(),
          cloudRepo: activeCloudRepo,
          localPreferences: {
            preferences: extractUserPreferences(prefState),
            updatedAt: prefState.preferencesUpdatedAt,
          },
          forceFull: options.forceFull,
        });

        set({ isApplyingRemote: true });
        try {
          if (result.appliedLocalEntries.length > 0) {
            useLibraryStore.getState().applySyncedEntries(result.appliedLocalEntries);
          }
          if (result.appliedLocalCollections.length > 0) {
            useLibraryStore.getState().applySyncedCollections(result.appliedLocalCollections);
          }
          if (result.appliedPreferences) {
            usePreferencesStore
              .getState()
              .applySyncedPreferences(
                result.appliedPreferences.preferences,
                result.appliedPreferences.updatedAt,
              );
          }
        } finally {
          set({ isApplyingRemote: false });
        }

        set({
          status: result.status,
          lastSyncedAt: result.lastSyncedAt,
          pendingCount: result.pendingCount,
          error: null,
        });
      } catch (error) {
        const pendingCount = await countPendingEntries(getActiveLibraryRepository()).catch(() => 0);
        set({
          status: isNavigatorOnline() ? 'error' : 'pending',
          pendingCount,
          error:
            isNavigatorOnline() && error instanceof Error && error.message
              ? error.message
              : isNavigatorOnline()
                ? 'No se pudo sincronizar con Cloud Firestore.'
                : null,
        });
      } finally {
        activeSyncPromise = null;
      }
    })();

    return activeSyncPromise;
  },

  pushEntryIds: async (entryIds) => {
    const user = useAuthStore.getState().user;
    if (!user || get().isApplyingRemote || entryIds.length === 0) {
      return;
    }

    const result = await pushLocalEntriesToCloud({
      uid: user.uid,
      entryIds,
      localRepo: getActiveLibraryRepository(),
      cloudRepo: activeCloudRepo,
    });

    set({ isApplyingRemote: true });
    try {
      if (result.updatedEntries.length > 0) {
        useLibraryStore.getState().applySyncedEntries(result.updatedEntries);
      }
    } finally {
      set({ isApplyingRemote: false });
    }

    set((state) => ({
      status: result.status,
      pendingCount: result.pendingCount,
      lastSyncedAt: result.status === 'synced' ? new Date().toISOString() : state.lastSyncedAt,
      error: null,
    }));
  },

  pushCollections: async () => {
    const user = useAuthStore.getState().user;
    if (!user || get().isApplyingRemote) {
      return;
    }

    const result = await pushLocalCollectionsToCloud({
      uid: user.uid,
      localRepo: getActiveLibraryRepository(),
      cloudRepo: activeCloudRepo,
    });

    set({ isApplyingRemote: true });
    try {
      if (result.updatedCollections.length > 0) {
        useLibraryStore.getState().applySyncedCollections(result.updatedCollections);
      }
    } finally {
      set({ isApplyingRemote: false });
    }

    set((state) => ({
      status: result.status,
      pendingCount: result.pendingCount,
      lastSyncedAt: result.status === 'synced' ? new Date().toISOString() : state.lastSyncedAt,
      error: null,
    }));
  },

  pushPreferences: async (preferences, updatedAt) => {
    const user = useAuthStore.getState().user;
    if (!user || get().isApplyingRemote) {
      return;
    }

    if (!isNavigatorOnline()) {
      set((state) => ({
        status: 'pending',
        pendingCount: Math.max(state.pendingCount, 1),
      }));
      return;
    }

    try {
      await activeCloudRepo.upsertPreferences(user.uid, { preferences, updatedAt });
      set((state) => ({
        status: state.pendingCount > 0 ? 'pending' : 'synced',
        lastSyncedAt: state.pendingCount > 0 ? state.lastSyncedAt : updatedAt,
        error: null,
      }));
    } catch {
      set({
        status: 'pending',
      });
    }
  },

  refreshPendingCount: async () => {
    const pendingCount = await countPendingEntries(getActiveLibraryRepository()).catch(() => 0);
    set((state) => ({
      pendingCount,
      status:
        pendingCount > 0 && state.status !== 'syncing' && useAuthStore.getState().user
          ? 'pending'
          : state.status,
    }));
  },

  resetSyncState: () => {
    activeSyncPromise = null;
    set({
      status: 'idle',
      lastSyncedAt: null,
      pendingCount: 0,
      error: null,
      isApplyingRemote: false,
    });
  },
}));
