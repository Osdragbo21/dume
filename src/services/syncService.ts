import type {
  CloudSyncRepository,
  RemoteCollectionsDoc,
  RemotePreferencesDoc,
} from '@/repositories/firestoreSyncRepo';
import type { LibraryRepository } from '@/repositories/types';
import type { CustomCollection, LibraryEntry, UserPreferences } from '@/types/library';

export const INCREMENTAL_SYNC_SKEW_MS = 2 * 60 * 1000;
export const SYNC_META_STORAGE_PREFIX = 'dume:sync:meta:';

export interface SyncMetadata {
  lastSyncedAt: string | null;
}

export interface MergeLibraryOptions {
  isIncremental: boolean;
}

export interface MergeLibraryResult {
  toWriteLocal: LibraryEntry[];
  toPushRemote: LibraryEntry[];
  toMarkSyncedLocal: LibraryEntry[];
}

export interface MergeCollectionsResult {
  mergedAll: CustomCollection[];
  toWriteLocal: CustomCollection[];
  shouldPushRemote: boolean;
  updatedAt: string;
}

export interface LocalPreferencesSnapshot {
  preferences: UserPreferences;
  updatedAt: string | null;
}

export type PreferencesMergeDecision =
  | { action: 'none' }
  | { action: 'apply_remote'; preferences: UserPreferences; updatedAt: string }
  | { action: 'push_local'; preferences: UserPreferences; updatedAt: string };

export interface RunCloudSyncParams {
  uid: string;
  localRepo: LibraryRepository;
  cloudRepo: CloudSyncRepository;
  localPreferences: LocalPreferencesSnapshot;
  isOnline?: boolean;
  forceFull?: boolean;
  nowIso?: string;
}

export interface RunCloudSyncResult {
  status: 'synced' | 'pending';
  lastSyncedAt: string | null;
  pendingCount: number;
  appliedLocalEntries: LibraryEntry[];
  appliedLocalCollections: CustomCollection[];
  appliedPreferences: { preferences: UserPreferences; updatedAt: string } | null;
}

function parseTimestampSafe(iso: string | null | undefined): number {
  if (!iso) {
    return 0;
  }
  const parsed = Date.parse(iso);
  return Number.isNaN(parsed) ? 0 : parsed;
}

export function isNavigatorOnline(): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.onLine !== 'boolean') {
    return true;
  }
  return navigator.onLine;
}

export function loadUserSyncMetadata(uid: string): SyncMetadata {
  if (typeof localStorage === 'undefined') {
    return { lastSyncedAt: null };
  }
  try {
    const raw = localStorage.getItem(`${SYNC_META_STORAGE_PREFIX}${uid}`);
    if (!raw) {
      return { lastSyncedAt: null };
    }
    const parsed = JSON.parse(raw) as Partial<SyncMetadata>;
    return {
      lastSyncedAt:
        typeof parsed.lastSyncedAt === 'string' && !Number.isNaN(Date.parse(parsed.lastSyncedAt))
          ? parsed.lastSyncedAt
          : null,
    };
  } catch {
    return { lastSyncedAt: null };
  }
}

export function saveUserSyncMetadata(uid: string, meta: SyncMetadata): void {
  if (typeof localStorage === 'undefined') {
    return;
  }
  try {
    localStorage.setItem(`${SYNC_META_STORAGE_PREFIX}${uid}`, JSON.stringify(meta));
  } catch {
    // Ignore storage quota / private mode failures.
  }
}

/**
 * Computes an incremental Firestore query cursor subtracting a brief skew window (2 min)
 * so minor clock drift across devices never drops recent edits.
 */
export function computeIncrementalCursor(
  lastSyncedAt: string | null,
  skewMs = INCREMENTAL_SYNC_SKEW_MS,
): string | null {
  if (!lastSyncedAt) {
    return null;
  }
  const parsedMs = Date.parse(lastSyncedAt);
  if (Number.isNaN(parsedMs)) {
    return null;
  }
  return new Date(Math.max(0, parsedMs - Math.max(0, skewMs))).toISOString();
}

/**
 * Bidirectional Last-Write-Wins merge over library entries (including soft-deleted `deletedAt` items).
 */
export function mergeLibraryEntriesLWW(
  localEntries: readonly LibraryEntry[],
  remoteEntries: readonly LibraryEntry[],
  options: MergeLibraryOptions = { isIncremental: false },
): MergeLibraryResult {
  const localById = new Map(localEntries.map((entry) => [entry.id, entry]));
  const remoteById = new Map(remoteEntries.map((entry) => [entry.id, entry]));

  const toWriteLocal: LibraryEntry[] = [];
  const toPushRemote: LibraryEntry[] = [];
  const toMarkSyncedLocal: LibraryEntry[] = [];

  for (const remote of remoteEntries) {
    const local = localById.get(remote.id);
    if (!local) {
      toWriteLocal.push({ ...remote, syncStatus: 'synced' });
      continue;
    }

    const remoteMs = parseTimestampSafe(remote.updatedAt);
    const localMs = parseTimestampSafe(local.updatedAt);

    if (remoteMs > localMs) {
      toWriteLocal.push({ ...remote, syncStatus: 'synced' });
    } else if (localMs > remoteMs) {
      toPushRemote.push({ ...local, syncStatus: 'synced' });
    } else if (local.syncStatus !== 'synced') {
      toMarkSyncedLocal.push({ ...local, syncStatus: 'synced' });
    }
  }

  for (const local of localEntries) {
    if (remoteById.has(local.id)) {
      continue;
    }

    if (!options.isIncremental || local.syncStatus !== 'synced') {
      toPushRemote.push({ ...local, syncStatus: 'synced' });
    }
  }

  return {
    toWriteLocal,
    toPushRemote,
    toMarkSyncedLocal,
  };
}

/**
 * Bidirectional per-collection Last-Write-Wins merge over custom collections,
 * safely leaving accounts without `settings/collections` untouched when local has none.
 */
export function mergeCollectionsLWW(
  localCollections: readonly CustomCollection[],
  remoteDoc: RemoteCollectionsDoc | null,
  fallbackNowIso = new Date().toISOString(),
): MergeCollectionsResult {
  const remoteCollections = remoteDoc?.collections ?? [];
  if (!remoteDoc && localCollections.length === 0) {
    return {
      mergedAll: [],
      toWriteLocal: [],
      shouldPushRemote: false,
      updatedAt: fallbackNowIso,
    };
  }

  const localById = new Map(localCollections.map((col) => [col.id, col]));
  const remoteById = new Map(remoteCollections.map((col) => [col.id, col]));

  const mergedAll: CustomCollection[] = [];
  const toWriteLocal: CustomCollection[] = [];
  let shouldPushRemote = false;

  for (const remote of remoteCollections) {
    const local = localById.get(remote.id);
    if (!local) {
      const syncedRemote: CustomCollection = { ...remote, syncStatus: 'synced' };
      mergedAll.push(syncedRemote);
      toWriteLocal.push(syncedRemote);
      continue;
    }

    const remoteMs = parseTimestampSafe(remote.updatedAt);
    const localMs = parseTimestampSafe(local.updatedAt);

    if (remoteMs > localMs) {
      const syncedRemote: CustomCollection = { ...remote, syncStatus: 'synced' };
      mergedAll.push(syncedRemote);
      toWriteLocal.push(syncedRemote);
    } else if (localMs > remoteMs) {
      const syncedLocal: CustomCollection = { ...local, syncStatus: 'synced' };
      mergedAll.push(syncedLocal);
      shouldPushRemote = true;
      if (local.syncStatus !== 'synced') {
        toWriteLocal.push(syncedLocal);
      }
    } else {
      const syncedLocal: CustomCollection = { ...local, syncStatus: 'synced' };
      mergedAll.push(syncedLocal);
      if (local.syncStatus !== 'synced') {
        toWriteLocal.push(syncedLocal);
      }
    }
  }

  for (const local of localCollections) {
    if (remoteById.has(local.id)) {
      continue;
    }
    const syncedLocal: CustomCollection = { ...local, syncStatus: 'synced' };
    mergedAll.push(syncedLocal);
    shouldPushRemote = true;
    if (local.syncStatus !== 'synced') {
      toWriteLocal.push(syncedLocal);
    }
  }

  const updatedAt = resolveMaxIsoTimestamp([
    remoteDoc?.updatedAt ?? null,
    ...mergedAll.map((col) => col.updatedAt),
    fallbackNowIso,
  ]);

  return {
    mergedAll,
    toWriteLocal,
    shouldPushRemote,
    updatedAt,
  };
}

export function mergePreferencesLWW(
  local: LocalPreferencesSnapshot,
  remote: RemotePreferencesDoc | null,
  fallbackNowIso = new Date().toISOString(),
): PreferencesMergeDecision {
  if (!remote) {
    return {
      action: 'push_local',
      preferences: local.preferences,
      updatedAt: local.updatedAt ?? fallbackNowIso,
    };
  }

  if (!local.updatedAt) {
    return {
      action: 'apply_remote',
      preferences: remote.preferences,
      updatedAt: remote.updatedAt,
    };
  }

  const remoteMs = parseTimestampSafe(remote.updatedAt);
  const localMs = parseTimestampSafe(local.updatedAt);

  if (remoteMs > localMs) {
    return {
      action: 'apply_remote',
      preferences: remote.preferences,
      updatedAt: remote.updatedAt,
    };
  }

  if (localMs > remoteMs) {
    return {
      action: 'push_local',
      preferences: local.preferences,
      updatedAt: local.updatedAt,
    };
  }

  return { action: 'none' };
}

function resolveMaxIsoTimestamp(candidates: ReadonlyArray<string | null | undefined>): string {
  let maxMs = 0;
  let maxIso = new Date().toISOString();

  for (const candidate of candidates) {
    const ms = parseTimestampSafe(candidate);
    if (ms > maxMs) {
      maxMs = ms;
      maxIso = candidate as string;
    }
  }

  return maxIso;
}

export async function countPendingEntries(localRepo: LibraryRepository): Promise<number> {
  const [allEntries, allCollections] = await Promise.all([
    localRepo.listEntries({ includeDeleted: true }),
    localRepo.listCollections({ includeDeleted: true }),
  ]);
  const pendingEntries = allEntries.filter((entry) => entry.syncStatus !== 'synced').length;
  const pendingCollections = allCollections.filter((col) => col.syncStatus !== 'synced').length;
  return pendingEntries + pendingCollections;
}

/**
 * Executes a full or incremental Last-Write-Wins cloud sync for library entries,
 * custom collections, and preferences. Never reads or uploads `query_cache`.
 */
export async function runCloudSync({
  uid,
  localRepo,
  cloudRepo,
  localPreferences,
  isOnline = isNavigatorOnline(),
  forceFull = false,
  nowIso = new Date().toISOString(),
}: RunCloudSyncParams): Promise<RunCloudSyncResult> {
  const meta = loadUserSyncMetadata(uid);

  if (!isOnline) {
    const pendingCount = await countPendingEntries(localRepo);
    return {
      status: 'pending',
      lastSyncedAt: meta.lastSyncedAt,
      pendingCount,
      appliedLocalEntries: [],
      appliedLocalCollections: [],
      appliedPreferences: null,
    };
  }

  const cursor = forceFull ? null : computeIncrementalCursor(meta.lastSyncedAt);
  const isIncremental = cursor !== null;

  const [localEntries, remoteEntries, localCollections, remoteCollections, remotePrefs] =
    await Promise.all([
      localRepo.listEntries({ includeDeleted: true }),
      cloudRepo.fetchEntries(uid, { updatedAfter: cursor }),
      localRepo.listCollections({ includeDeleted: true }),
      cloudRepo.fetchCollections(uid),
      cloudRepo.fetchPreferences(uid),
    ]);

  const mergeResult = mergeLibraryEntriesLWW(localEntries, remoteEntries, { isIncremental });

  if (mergeResult.toPushRemote.length > 0) {
    await cloudRepo.upsertEntries(uid, mergeResult.toPushRemote);
  }

  const localUpdates = [
    ...mergeResult.toWriteLocal,
    ...mergeResult.toMarkSyncedLocal,
    ...mergeResult.toPushRemote,
  ];

  const persistedLocal =
    localUpdates.length > 0
      ? await localRepo.bulkUpsert(localUpdates, { preserveUpdatedAt: true })
      : [];

  const collectionsMerge = mergeCollectionsLWW(localCollections, remoteCollections, nowIso);
  if (collectionsMerge.shouldPushRemote) {
    await cloudRepo.upsertCollections(uid, {
      collections: collectionsMerge.mergedAll,
      updatedAt: collectionsMerge.updatedAt,
    });
  }

  const persistedCollections =
    collectionsMerge.toWriteLocal.length > 0
      ? await localRepo.bulkUpsertCollections(collectionsMerge.toWriteLocal, {
          preserveUpdatedAt: true,
        })
      : [];

  const prefsDecision = mergePreferencesLWW(localPreferences, remotePrefs, nowIso);
  let appliedPreferences: { preferences: UserPreferences; updatedAt: string } | null = null;

  if (prefsDecision.action === 'push_local') {
    await cloudRepo.upsertPreferences(uid, {
      preferences: prefsDecision.preferences,
      updatedAt: prefsDecision.updatedAt,
    });
  } else if (prefsDecision.action === 'apply_remote') {
    appliedPreferences = {
      preferences: prefsDecision.preferences,
      updatedAt: prefsDecision.updatedAt,
    };
  }

  const nextLastSyncedAt = resolveMaxIsoTimestamp([
    meta.lastSyncedAt,
    nowIso,
    ...remoteEntries.map((entry) => entry.updatedAt),
    ...mergeResult.toPushRemote.map((entry) => entry.updatedAt),
    collectionsMerge.shouldPushRemote ? collectionsMerge.updatedAt : null,
    remoteCollections?.updatedAt ?? null,
    appliedPreferences?.updatedAt ?? null,
  ]);

  saveUserSyncMetadata(uid, { lastSyncedAt: nextLastSyncedAt });

  return {
    status: 'synced',
    lastSyncedAt: nextLastSyncedAt,
    pendingCount: 0,
    appliedLocalEntries: persistedLocal,
    appliedLocalCollections: persistedCollections,
    appliedPreferences,
  };
}

export interface PushLocalEntriesParams {
  uid: string;
  entryIds: readonly string[];
  localRepo: LibraryRepository;
  cloudRepo: CloudSyncRepository;
  isOnline?: boolean;
}

export async function pushLocalEntriesToCloud({
  uid,
  entryIds,
  localRepo,
  cloudRepo,
  isOnline = isNavigatorOnline(),
}: PushLocalEntriesParams): Promise<{
  status: 'synced' | 'pending';
  updatedEntries: LibraryEntry[];
  pendingCount: number;
}> {
  const uniqueIds = Array.from(new Set(entryIds));
  const fetched = await Promise.all(
    uniqueIds.map((id) => localRepo.getEntry(id, { includeDeleted: true })),
  );
  const targets = fetched.filter((entry): entry is LibraryEntry => entry !== null);

  if (targets.length === 0) {
    const pendingCount = await countPendingEntries(localRepo);
    return {
      status: pendingCount > 0 ? 'pending' : 'synced',
      updatedEntries: [],
      pendingCount,
    };
  }

  if (!isOnline) {
    const pendingEntries = targets.map((entry) => ({
      ...entry,
      syncStatus: 'pending' as const,
    }));
    const updatedEntries = await localRepo.bulkUpsert(pendingEntries, { preserveUpdatedAt: true });
    const pendingCount = await countPendingEntries(localRepo);
    return { status: 'pending', updatedEntries, pendingCount };
  }

  try {
    await cloudRepo.upsertEntries(uid, targets);
    const syncedEntries = targets.map((entry) => ({
      ...entry,
      syncStatus: 'synced' as const,
    }));
    const updatedEntries = await localRepo.bulkUpsert(syncedEntries, { preserveUpdatedAt: true });
    const pendingCount = await countPendingEntries(localRepo);
    return {
      status: pendingCount > 0 ? 'pending' : 'synced',
      updatedEntries,
      pendingCount,
    };
  } catch {
    const pendingEntries = targets.map((entry) => ({
      ...entry,
      syncStatus: 'pending' as const,
    }));
    const updatedEntries = await localRepo.bulkUpsert(pendingEntries, { preserveUpdatedAt: true });
    const pendingCount = await countPendingEntries(localRepo);
    return { status: 'pending', updatedEntries, pendingCount };
  }
}

export interface PushLocalCollectionsParams {
  uid: string;
  localRepo: LibraryRepository;
  cloudRepo: CloudSyncRepository;
  isOnline?: boolean;
  nowIso?: string;
}

export async function pushLocalCollectionsToCloud({
  uid,
  localRepo,
  cloudRepo,
  isOnline = isNavigatorOnline(),
  nowIso = new Date().toISOString(),
}: PushLocalCollectionsParams): Promise<{
  status: 'synced' | 'pending';
  updatedCollections: CustomCollection[];
  pendingCount: number;
}> {
  const allCollections = await localRepo.listCollections({ includeDeleted: true });
  const unsynced = allCollections.filter((col) => col.syncStatus !== 'synced');

  if (allCollections.length === 0) {
    const pendingCount = await countPendingEntries(localRepo);
    return {
      status: pendingCount > 0 ? 'pending' : 'synced',
      updatedCollections: [],
      pendingCount,
    };
  }

  if (!isOnline) {
    const updatedCollections =
      unsynced.length > 0
        ? await localRepo.bulkUpsertCollections(
            unsynced.map((col) => ({ ...col, syncStatus: 'pending' as const })),
            { preserveUpdatedAt: true },
          )
        : [];
    const pendingCount = await countPendingEntries(localRepo);
    return { status: 'pending', updatedCollections, pendingCount };
  }

  try {
    const updatedAt = resolveMaxIsoTimestamp([
      ...allCollections.map((col) => col.updatedAt),
      nowIso,
    ]);
    const syncedPayload = allCollections.map((col) => ({
      ...col,
      syncStatus: 'synced' as const,
    }));
    await cloudRepo.upsertCollections(uid, {
      collections: syncedPayload,
      updatedAt,
    });
    const updatedCollections =
      unsynced.length > 0
        ? await localRepo.bulkUpsertCollections(
            unsynced.map((col) => ({ ...col, syncStatus: 'synced' as const })),
            { preserveUpdatedAt: true },
          )
        : [];
    const pendingCount = await countPendingEntries(localRepo);
    return {
      status: pendingCount > 0 ? 'pending' : 'synced',
      updatedCollections,
      pendingCount,
    };
  } catch {
    const updatedCollections =
      unsynced.length > 0
        ? await localRepo.bulkUpsertCollections(
            unsynced.map((col) => ({ ...col, syncStatus: 'pending' as const })),
            { preserveUpdatedAt: true },
          )
        : [];
    const pendingCount = await countPendingEntries(localRepo);
    return { status: 'pending', updatedCollections, pendingCount };
  }
}
