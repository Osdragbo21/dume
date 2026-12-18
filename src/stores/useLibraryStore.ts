import { create } from 'zustand';
import { localLibraryRepo } from '@/repositories/localLibraryRepo';
import type {
  ImportBackupOptions,
  ImportBackupResult,
  LibraryRepository,
} from '@/repositories/types';
import {
  COLLECTION_DESCRIPTION_MAX_LENGTH,
  COLLECTION_NAME_MAX_LENGTH,
  type BackupPayload,
  type CollectionAccent,
  type CustomCollection,
  type LibraryEntry,
  type SyncStatus,
  type TrackStatus,
  type UserPreferences,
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

export interface CreateCollectionInput {
  name: string;
  description?: string;
  accent?: CollectionAccent;
  mediaKeys?: string[];
}

export interface UpdateCollectionInput {
  name?: string;
  description?: string;
  accent?: CollectionAccent;
  mediaKeys?: string[];
}

export interface IncrementProgressResult {
  previous: LibraryEntry;
  updated: LibraryEntry;
  autoCompleted: boolean;
}

export interface LibraryState {
  entries: Record<string, LibraryEntry>;
  collections: Record<string, CustomCollection>;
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
  createCollection: (input: CreateCollectionInput) => Promise<CustomCollection>;
  updateCollection: (id: string, patch: UpdateCollectionInput) => Promise<CustomCollection | null>;
  deleteCollection: (id: string) => Promise<CustomCollection | null>;
  toggleMediaInCollection: (
    collectionId: string,
    mediaKey: string,
  ) => Promise<CustomCollection | null>;
  exportLibraryBackup: (preferences: UserPreferences) => Promise<BackupPayload>;
  importLibraryBackup: (
    payload: BackupPayload,
    options?: ImportBackupOptions,
  ) => Promise<ImportBackupResult>;
  syncMediaSnapshots: (summaries: MediaSummary[]) => Promise<number>;
  applySyncedEntries: (entries: LibraryEntry[]) => void;
  applySyncedCollections: (collections: CustomCollection[]) => void;
  clearError: () => void;
}

type LibraryMutationListener = (entryIds: string[]) => void;
type CollectionMutationListener = () => void;

const localMutationListeners = new Set<LibraryMutationListener>();
const collectionMutationListeners = new Set<CollectionMutationListener>();
let activeRepository: LibraryRepository = localLibraryRepo;
let hydratePromise: Promise<void> | null = null;

export function subscribeLibraryLocalMutations(listener: LibraryMutationListener): () => void {
  localMutationListeners.add(listener);
  return () => {
    localMutationListeners.delete(listener);
  };
}

export function subscribeCollectionsLocalMutations(
  listener: CollectionMutationListener,
): () => void {
  collectionMutationListeners.add(listener);
  return () => {
    collectionMutationListeners.delete(listener);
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

function emitCollectionsLocalMutation(): void {
  for (const listener of collectionMutationListeners) {
    listener();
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

export function normalizeCollectionName(name: string): string {
  return name.trim().toLowerCase();
}

export function findDuplicateCollection(
  collections: Record<string, CustomCollection>,
  name: string,
  excludeId?: string,
): CustomCollection | null {
  const normalized = normalizeCollectionName(name);
  if (!normalized) {
    return null;
  }
  for (const collection of Object.values(collections)) {
    if (
      collection.deletedAt === null &&
      collection.id !== excludeId &&
      normalizeCollectionName(collection.name) === normalized
    ) {
      return collection;
    }
  }
  return null;
}

function validateCollectionNameOrThrow(
  collections: Record<string, CustomCollection>,
  rawName: string,
  excludeId?: string,
): string {
  const trimmed = rawName.trim();
  if (!trimmed) {
    throw new Error('El nombre de la colección es obligatorio.');
  }
  if (trimmed.length > COLLECTION_NAME_MAX_LENGTH) {
    throw new Error(`El nombre no puede superar los ${COLLECTION_NAME_MAX_LENGTH} caracteres.`);
  }
  if (findDuplicateCollection(collections, trimmed, excludeId)) {
    throw new Error('Ya existe una colección con ese nombre.');
  }
  return trimmed;
}

function normalizeCollectionDescription(rawDescription: string | undefined): string | undefined {
  if (rawDescription === undefined) {
    return undefined;
  }
  const trimmed = rawDescription.trim();
  if (!trimmed) {
    return undefined;
  }
  return trimmed.slice(0, COLLECTION_DESCRIPTION_MAX_LENGTH);
}

function generateCollectionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `col-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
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

function buildActiveCollectionsRecord(list: CustomCollection[]): Record<string, CustomCollection> {
  const record: Record<string, CustomCollection> = {};
  for (const collection of list) {
    if (collection.deletedAt === null) {
      record[collection.id] = collection;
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
    (prev.durationMinutes ?? null) !== (next.durationMinutes ?? null) ||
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

  async function persistOptimisticCollection(
    nextCollection: CustomCollection,
    previousCollection: CustomCollection | null,
  ): Promise<CustomCollection> {
    set((state) => ({
      error: null,
      collections: {
        ...state.collections,
        [nextCollection.id]: nextCollection,
      },
    }));

    try {
      const persisted = await activeRepository.upsertCollection(nextCollection);
      set((state) => ({
        collections: {
          ...state.collections,
          [persisted.id]: persisted,
        },
      }));
      emitCollectionsLocalMutation();
      return persisted;
    } catch (error) {
      set((state) => {
        const rolledBack = { ...state.collections };
        if (previousCollection) {
          rolledBack[nextCollection.id] = previousCollection;
        } else {
          delete rolledBack[nextCollection.id];
        }
        return {
          collections: rolledBack,
          error: toErrorMessage(error, 'No se pudo guardar la colección en el dispositivo.'),
        };
      });
      throw error;
    }
  }

  return {
    entries: {},
    collections: {},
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
          const [list, collectionsList] = await Promise.all([
            activeRepository.listEntries({ includeDeleted: false }),
            activeRepository.listCollections({ includeDeleted: false }),
          ]);
          set({
            entries: buildActiveEntriesRecord(list),
            collections: buildActiveCollectionsRecord(collectionsList),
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

      const previousCollections = get().collections;
      const cleanupIso = new Date().toISOString();
      let collectionsChanged = false;
      const cleanedCollections: Record<string, CustomCollection> = {};

      for (const [colId, collection] of Object.entries(previousCollections)) {
        if (collection.mediaKeys.includes(id)) {
          collectionsChanged = true;
          cleanedCollections[colId] = {
            ...collection,
            mediaKeys: collection.mediaKeys.filter((key) => key !== id),
            updatedAt: cleanupIso,
            syncStatus: nextSyncStatus(collection.syncStatus),
          };
        } else {
          cleanedCollections[colId] = collection;
        }
      }

      set((state) => {
        const nextEntries = { ...state.entries };
        delete nextEntries[id];
        return {
          entries: nextEntries,
          collections: collectionsChanged ? cleanedCollections : state.collections,
          error: null,
        };
      });

      try {
        await activeRepository.deleteEntry(id, cleanupIso);
        if (collectionsChanged) {
          const persistedCollections = await activeRepository.listCollections({
            includeDeleted: false,
          });
          set({ collections: buildActiveCollectionsRecord(persistedCollections) });
          emitCollectionsLocalMutation();
        }
        emitLibraryLocalMutations([id]);
        return previous;
      } catch (error) {
        set((state) => ({
          entries: {
            ...state.entries,
            [id]: previous,
          },
          collections: collectionsChanged ? previousCollections : state.collections,
          error: toErrorMessage(error, 'No se pudo eliminar el título de la biblioteca.'),
        }));
        throw error;
      }
    },

    createCollection: async (input) => {
      const currentCollections = get().collections;
      const name = validateCollectionNameOrThrow(currentCollections, input.name);
      const now = new Date().toISOString();

      const nextCollection: CustomCollection = {
        id: generateCollectionId(),
        name,
        description: normalizeCollectionDescription(input.description),
        accent: input.accent ?? 'accent',
        mediaKeys: Array.from(
          new Set((input.mediaKeys ?? []).filter((key) => key.trim().length > 0)),
        ),
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
        syncStatus: 'local',
      };

      return persistOptimisticCollection(nextCollection, null);
    },

    updateCollection: async (id, patch) => {
      const currentCollections = get().collections;
      const existing = currentCollections[id];
      if (!existing) {
        return null;
      }

      const name =
        patch.name !== undefined
          ? validateCollectionNameOrThrow(currentCollections, patch.name, id)
          : existing.name;

      const nextCollection: CustomCollection = {
        ...existing,
        name,
        description:
          patch.description !== undefined
            ? normalizeCollectionDescription(patch.description)
            : existing.description,
        accent: patch.accent !== undefined ? patch.accent : existing.accent,
        mediaKeys:
          patch.mediaKeys !== undefined
            ? Array.from(new Set(patch.mediaKeys.filter((key) => key.trim().length > 0)))
            : existing.mediaKeys,
        updatedAt: new Date().toISOString(),
        deletedAt: null,
        syncStatus: nextSyncStatus(existing.syncStatus),
      };

      return persistOptimisticCollection(nextCollection, existing);
    },

    deleteCollection: async (id) => {
      const existing = get().collections[id];
      if (!existing) {
        return null;
      }

      set((state) => {
        const nextCollections = { ...state.collections };
        delete nextCollections[id];
        return { collections: nextCollections, error: null };
      });

      try {
        const deleted = await activeRepository.deleteCollection(id);
        emitCollectionsLocalMutation();
        return deleted;
      } catch (error) {
        set((state) => ({
          collections: {
            ...state.collections,
            [id]: existing,
          },
          error: toErrorMessage(error, 'No se pudo eliminar la colección.'),
        }));
        throw error;
      }
    },

    toggleMediaInCollection: async (collectionId, mediaKey) => {
      const existing = get().collections[collectionId];
      if (!existing || !mediaKey.trim()) {
        return null;
      }

      const existsInCollection = existing.mediaKeys.includes(mediaKey);
      const nextMediaKeys = existsInCollection
        ? existing.mediaKeys.filter((key) => key !== mediaKey)
        : Array.from(new Set([...existing.mediaKeys, mediaKey]));

      const nextCollection: CustomCollection = {
        ...existing,
        mediaKeys: nextMediaKeys,
        updatedAt: new Date().toISOString(),
        syncStatus: nextSyncStatus(existing.syncStatus),
      };

      return persistOptimisticCollection(nextCollection, existing);
    },

    exportLibraryBackup: async (preferences) => {
      return activeRepository.exportBackup(preferences);
    },

    importLibraryBackup: async (payload, options) => {
      const result = await activeRepository.importBackup(payload, options);
      const [list, collectionsList] = await Promise.all([
        activeRepository.listEntries({ includeDeleted: false }),
        activeRepository.listCollections({ includeDeleted: false }),
      ]);
      set({
        entries: buildActiveEntriesRecord(list),
        collections: buildActiveCollectionsRecord(collectionsList),
        isHydrated: true,
        error: null,
      });
      emitLibraryLocalMutations(list.map((item) => item.id));
      if (collectionsList.length > 0 || (result.collectionsUpdated ?? 0) > 0) {
        emitCollectionsLocalMutation();
      }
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

    applySyncedCollections: (collections) => {
      if (collections.length === 0) {
        return;
      }
      set((state) => {
        const nextCollections = { ...state.collections };
        for (const collection of collections) {
          if (collection.deletedAt !== null) {
            delete nextCollections[collection.id];
          } else {
            nextCollections[collection.id] = collection;
          }
        }
        return { collections: nextCollections };
      });
    },

    clearError: () => set({ error: null }),
  };
});
