import { create } from 'zustand';
import { localLibraryRepo } from '@/repositories/localLibraryRepo';
import type {
  ImportBackupOptions,
  ImportBackupResult,
  LibraryRepository,
} from '@/repositories/types';
import type {
  BackupPayload,
  LibraryEntry,
  SyncStatus,
  TrackStatus,
  UserPreferences,
} from '@/types/library';
import type { MediaSummary } from '@/types/media';

export interface UpsertMediaEntryInput {
  media: MediaSummary;
  status?: TrackStatus;
  progress?: number;
  progressVolumes?: number | null;
  watchedEpisodes?: number[];
  score?: number | null;
  isFavorite?: boolean;
  preferredPlatform?: string | null;
  notes?: string;
  startedAt?: string | null;
  completedAt?: string | null;
}

export interface IncrementProgressResult {
  previous: LibraryEntry;
  updated: LibraryEntry;
  autoCompleted: boolean;
}

export interface LibraryState {
  entries: Record<string, LibraryEntry>;
  isHydrated: boolean;
  isLoading: boolean;
  error: string | null;
  hydrate: () => Promise<void>;
  upsertMediaEntry: (input: UpsertMediaEntryInput) => Promise<LibraryEntry>;
  restoreEntry: (previous: LibraryEntry) => Promise<LibraryEntry>;
  incrementProgress: (id: string, step?: number) => Promise<IncrementProgressResult | null>;
  updateEntryStatus: (id: string, status: TrackStatus) => Promise<LibraryEntry | null>;
  toggleFavorite: (id: string) => Promise<LibraryEntry | null>;
  removeEntry: (id: string) => Promise<LibraryEntry | null>;
  exportLibraryBackup: (preferences: UserPreferences) => Promise<BackupPayload>;
  importLibraryBackup: (
    payload: BackupPayload,
    options?: ImportBackupOptions,
  ) => Promise<ImportBackupResult>;
  syncMediaSnapshots: (summaries: MediaSummary[]) => Promise<number>;
  applySyncedEntries: (entries: LibraryEntry[]) => void;
  clearError: () => void;
}

type LibraryMutationListener = (entryIds: string[]) => void;

const localMutationListeners = new Set<LibraryMutationListener>();
let activeRepository: LibraryRepository = localLibraryRepo;
let hydratePromise: Promise<void> | null = null;

export function subscribeLibraryLocalMutations(listener: LibraryMutationListener): () => void {
  localMutationListeners.add(listener);
  return () => {
    localMutationListeners.delete(listener);
  };
}

function emitLibraryLocalMutations(entryIds: string[]): void {
  if (entryIds.length === 0 || localMutationListeners.size === 0) {
    return;
  }
  const uniqueIds = Array.from(new Set(entryIds));
  for (const listener of localMutationListeners) {
    listener(uniqueIds);
  }
}

export function getActiveLibraryRepository(): LibraryRepository {
  return activeRepository;
}

export function configureLibraryRepository(repository: LibraryRepository): void {
  activeRepository = repository;
}

export function resetLibraryRepository(): void {
  activeRepository = localLibraryRepo;
}

export function getMediaTotalCount(
  entry: Pick<LibraryEntry, 'category' | 'snapshot'>,
): number | null {
  return entry.category === 'MANGA' ? entry.snapshot.totalChapters : entry.snapshot.totalEpisodes;
}

function buildActiveEntriesRecord(list: LibraryEntry[]): Record<string, LibraryEntry> {
  const record: Record<string, LibraryEntry> = {};
  for (const entry of list) {
    if (entry.deletedAt === null) {
      record[entry.id] = entry;
    }
  }
  return record;
}

function nextSyncStatus(previous?: SyncStatus): SyncStatus {
  return previous === 'synced' ? 'pending' : 'local';
}

function mergeWatchedEpisodes(
  existing: number[],
  fromEpisode: number,
  toEpisode: number,
): number[] {
  if (toEpisode < fromEpisode) {
    return existing;
  }
  const merged = new Set(existing);
  for (let episode = fromEpisode; episode <= toEpisode; episode += 1) {
    if (episode > 0) {
      merged.add(episode);
    }
  }
  return Array.from(merged).sort((a, b) => a - b);
}

function toErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

function hasSnapshotChanged(entry: LibraryEntry, next: MediaSummary): boolean {
  const prev = entry.snapshot;
  return (
    (next.malId !== null && entry.malId !== next.malId) ||
    prev.malId !== next.malId ||
    prev.releaseStatus !== next.releaseStatus ||
    prev.totalEpisodes !== next.totalEpisodes ||
    prev.totalChapters !== next.totalChapters ||
    prev.averageScore !== next.averageScore ||
    prev.coverImage.large !== next.coverImage.large ||
    prev.coverImage.extraLarge !== next.coverImage.extraLarge ||
    prev.titles.romaji !== next.titles.romaji ||
    prev.titles.english !== next.titles.english ||
    prev.titles.native !== next.titles.native ||
    prev.nextAiring?.episode !== next.nextAiring?.episode ||
    prev.nextAiring?.airingAt !== next.nextAiring?.airingAt
  );
}

export const useLibraryStore = create<LibraryState>()((set, get) => {
  async function persistOptimisticEntry(
    nextEntry: LibraryEntry,
    previousEntry: LibraryEntry | null,
  ): Promise<LibraryEntry> {
    set((state) => ({
      error: null,
      entries: {
        ...state.entries,
        [nextEntry.id]: nextEntry,
      },
    }));

    try {
      const persisted = await activeRepository.upsertEntry(nextEntry);
      set((state) => ({
        entries: {
          ...state.entries,
          [persisted.id]: persisted,
        },
      }));
      emitLibraryLocalMutations([persisted.id]);
      return persisted;
    } catch (error) {
      set((state) => {
        const rolledBack = { ...state.entries };
        if (previousEntry) {
          rolledBack[nextEntry.id] = previousEntry;
        } else {
          delete rolledBack[nextEntry.id];
        }
        return {
          entries: rolledBack,
          error: toErrorMessage(error, 'No se pudo guardar el cambio en la biblioteca local.'),
        };
      });
      throw error;
    }
  }

  return {
    entries: {},
    isHydrated: false,
    isLoading: false,
    error: null,

    hydrate: async () => {
      if (hydratePromise) {
        return hydratePromise;
      }

      set({ isLoading: true, error: null });
      hydratePromise = (async () => {
        try {
          const list = await activeRepository.listEntries({ includeDeleted: false });
          set({
            entries: buildActiveEntriesRecord(list),
            isHydrated: true,
            isLoading: false,
          });
        } catch (error) {
          set({
            isLoading: false,
            error: toErrorMessage(error, 'No se pudo cargar la biblioteca desde IndexedDB.'),
          });
        } finally {
          hydratePromise = null;
        }
      })();

      return hydratePromise;
    },

    upsertMediaEntry: async (input) => {
      const id = input.media.key;
      const now = new Date().toISOString();
      const existing = get().entries[id] ?? null;
      const status = input.status ?? existing?.status ?? 'ACTIVE';
      const rawProgress = Math.max(0, input.progress ?? existing?.progress ?? 0);
      const total =
        input.media.category === 'MANGA' ? input.media.totalChapters : input.media.totalEpisodes;
      const progress = total !== null && total > 0 ? Math.min(rawProgress, total) : rawProgress;

      const startedAt =
        input.startedAt !== undefined
          ? input.startedAt
          : status === 'ACTIVE' || status === 'COMPLETED' || progress > 0
            ? (existing?.startedAt ?? now)
            : (existing?.startedAt ?? null);

      const completedAt =
        input.completedAt !== undefined
          ? input.completedAt
          : status === 'COMPLETED'
            ? (existing?.completedAt ?? now)
            : null;

      const nextEntry: LibraryEntry = {
        id,
        anilistId: input.media.anilistId,
        malId: input.media.malId,
        category: input.media.category,
        status,
        progress,
        progressVolumes: input.progressVolumes ?? existing?.progressVolumes ?? null,
        watchedEpisodes: input.watchedEpisodes ?? existing?.watchedEpisodes ?? [],
        score: input.score !== undefined ? input.score : (existing?.score ?? null),
        isFavorite: input.isFavorite ?? existing?.isFavorite ?? false,
        preferredPlatform:
          input.preferredPlatform !== undefined
            ? input.preferredPlatform
            : (existing?.preferredPlatform ?? null),
        notes: input.notes ?? existing?.notes ?? '',
        startedAt,
        completedAt,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
        deletedAt: null,
        syncStatus: nextSyncStatus(existing?.syncStatus),
        snapshot: input.media,
      };

      return persistOptimisticEntry(nextEntry, existing);
    },

    restoreEntry: async (previous) => {
      const existing = get().entries[previous.id] ?? null;
      const now = new Date().toISOString();
      const restored: LibraryEntry = {
        ...previous,
        deletedAt: null,
        updatedAt: now,
        syncStatus: nextSyncStatus(previous.syncStatus),
      };

      return persistOptimisticEntry(restored, existing);
    },

    incrementProgress: async (id, step = 1) => {
      const previous = get().entries[id];
      if (!previous || !Number.isInteger(step) || step <= 0) {
        return null;
      }

      const now = new Date().toISOString();
      const total = getMediaTotalCount(previous);
      const rawNext = previous.progress + step;
      const nextProgress = total !== null && total > 0 ? Math.min(rawNext, total) : rawNext;
      const autoCompleted = total !== null && total > 0 && nextProgress >= total;

      const nextStatus: TrackStatus = autoCompleted
        ? 'COMPLETED'
        : previous.status === 'PLANNED'
          ? 'ACTIVE'
          : previous.status;

      const watchedEpisodes =
        previous.category !== 'MANGA' && nextProgress > previous.progress
          ? mergeWatchedEpisodes(previous.watchedEpisodes, previous.progress + 1, nextProgress)
          : previous.watchedEpisodes;

      const optimisticEntry: LibraryEntry = {
        ...previous,
        progress: nextProgress,
        status: nextStatus,
        watchedEpisodes,
        startedAt: previous.startedAt ?? now,
        completedAt: autoCompleted ? (previous.completedAt ?? now) : previous.completedAt,
        deletedAt: null,
        updatedAt: now,
        syncStatus: nextSyncStatus(previous.syncStatus),
      };

      const persisted = await persistOptimisticEntry(optimisticEntry, previous);
      return {
        previous,
        updated: persisted,
        autoCompleted,
      };
    },

    updateEntryStatus: async (id, status) => {
      const previous = get().entries[id];
      if (!previous) {
        return null;
      }

      const now = new Date().toISOString();
      const total = getMediaTotalCount(previous);
      const nextProgress =
        status === 'COMPLETED' && total !== null && total > 0
          ? Math.max(previous.progress, total)
          : previous.progress;

      const nextEntry: LibraryEntry = {
        ...previous,
        status,
        progress: nextProgress,
        startedAt:
          status === 'ACTIVE' || status === 'COMPLETED'
            ? (previous.startedAt ?? now)
            : previous.startedAt,
        completedAt: status === 'COMPLETED' ? (previous.completedAt ?? now) : null,
        deletedAt: null,
        updatedAt: now,
        syncStatus: nextSyncStatus(previous.syncStatus),
      };

      return persistOptimisticEntry(nextEntry, previous);
    },

    toggleFavorite: async (id) => {
      const previous = get().entries[id];
      if (!previous) {
        return null;
      }

      const nextEntry: LibraryEntry = {
        ...previous,
        isFavorite: !previous.isFavorite,
        updatedAt: new Date().toISOString(),
        syncStatus: nextSyncStatus(previous.syncStatus),
      };

      return persistOptimisticEntry(nextEntry, previous);
    },

    removeEntry: async (id) => {
      const previous = get().entries[id];
      if (!previous) {
        return null;
      }

      set((state) => {
        const nextEntries = { ...state.entries };
        delete nextEntries[id];
        return { entries: nextEntries, error: null };
      });

      try {
        await activeRepository.deleteEntry(id);
        emitLibraryLocalMutations([id]);
        return previous;
      } catch (error) {
        set((state) => ({
          entries: {
            ...state.entries,
            [id]: previous,
          },
          error: toErrorMessage(error, 'No se pudo eliminar el título de la biblioteca.'),
        }));
        throw error;
      }
    },

    exportLibraryBackup: async (preferences) => {
      return activeRepository.exportBackup(preferences);
    },

    importLibraryBackup: async (payload, options) => {
      const result = await activeRepository.importBackup(payload, options);
      const list = await activeRepository.listEntries({ includeDeleted: false });
      set({
        entries: buildActiveEntriesRecord(list),
        isHydrated: true,
        error: null,
      });
      emitLibraryLocalMutations(list.map((item) => item.id));
      return result;
    },

    syncMediaSnapshots: async (summaries) => {
      if (summaries.length === 0) {
        return 0;
      }

      const currentEntries = get().entries;
      const summaryByKey = new Map(summaries.map((summary) => [summary.key, summary]));
      const summaryByAnilistId = new Map(summaries.map((summary) => [summary.anilistId, summary]));

      const changedEntries: LibraryEntry[] = [];
      for (const entry of Object.values(currentEntries)) {
        const matched =
          summaryByKey.get(entry.id) ?? summaryByAnilistId.get(entry.anilistId) ?? null;
        if (!matched || !hasSnapshotChanged(entry, matched)) {
          continue;
        }

        changedEntries.push({
          ...entry,
          malId: matched.malId ?? entry.malId,
          snapshot: matched,
        });
      }

      if (changedEntries.length === 0) {
        return 0;
      }

      const persisted = await activeRepository.bulkUpsert(changedEntries);
      set((state) => {
        const nextEntries = { ...state.entries };
        for (const item of persisted) {
          if (nextEntries[item.id]) {
            nextEntries[item.id] = item;
          }
        }
        return { entries: nextEntries };
      });
      emitLibraryLocalMutations(persisted.map((item) => item.id));

      return persisted.length;
    },

    applySyncedEntries: (entries) => {
      if (entries.length === 0) {
        return;
      }
      set((state) => {
        const nextEntries = { ...state.entries };
        for (const entry of entries) {
          if (entry.deletedAt !== null) {
            delete nextEntries[entry.id];
          } else {
            nextEntries[entry.id] = entry;
          }
        }
        return { entries: nextEntries };
      });
    },

    clearError: () => set({ error: null }),
  };
});
