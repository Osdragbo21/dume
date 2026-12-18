import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { z } from 'zod';
import { getFirebaseFirestore } from '@/lib/firebase';
import {
  customCollectionSchema,
  libraryEntrySchema,
  userPreferencesSchema,
} from '@/repositories/backupSchema';
import type { CustomCollection, LibraryEntry, UserPreferences } from '@/types/library';

export const FIRESTORE_BATCH_LIMIT = 450;

export interface RemotePreferencesDoc {
  preferences: UserPreferences;
  updatedAt: string;
}

export interface RemoteCollectionsDoc {
  collections: CustomCollection[];
  updatedAt: string;
}

export interface FetchRemoteEntriesOptions {
  updatedAfter?: string | null;
}

export interface CloudSyncRepository {
  fetchEntries(uid: string, options?: FetchRemoteEntriesOptions): Promise<LibraryEntry[]>;
  upsertEntries(uid: string, entries: readonly LibraryEntry[]): Promise<void>;
  fetchPreferences(uid: string): Promise<RemotePreferencesDoc | null>;
  upsertPreferences(uid: string, docData: RemotePreferencesDoc): Promise<void>;
  fetchCollections(uid: string): Promise<RemoteCollectionsDoc | null>;
  upsertCollections(uid: string, docData: RemoteCollectionsDoc): Promise<void>;
}

const remotePreferencesDocSchema = z.object({
  preferences: userPreferencesSchema,
  updatedAt: z.string().min(1),
});

const remoteCollectionsDocSchema = z.object({
  collections: z.array(customCollectionSchema),
  updatedAt: z.string().min(1),
});

/**
 * Recursively strips `undefined` properties before writing to Firestore,
 * complementing `ignoreUndefinedProperties: true`.
 */
export function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }

  if (typeof value === 'object' && value !== null) {
    const clean: Record<string, unknown> = {};
    for (const [key, entryValue] of Object.entries(value as Record<string, unknown>)) {
      if (entryValue !== undefined) {
        clean[key] = stripUndefinedDeep(entryValue);
      }
    }
    return clean as T;
  }

  return value;
}

function getEntriesCollection(uid: string) {
  const db = getFirebaseFirestore();
  if (!db) {
    throw new Error('Cloud Firestore no está configurado en este entorno.');
  }
  return { db, col: collection(db, 'users', uid, 'library_entries') };
}

function getPreferencesDocRef(uid: string) {
  const db = getFirebaseFirestore();
  if (!db) {
    throw new Error('Cloud Firestore no está configurado en este entorno.');
  }
  return doc(db, 'users', uid, 'settings', 'preferences');
}

function getCollectionsDocRef(uid: string) {
  const db = getFirebaseFirestore();
  if (!db) {
    throw new Error('Cloud Firestore no está configurado en este entorno.');
  }
  return doc(db, 'users', uid, 'settings', 'collections');
}

export class FirestoreSyncRepository implements CloudSyncRepository {
  async fetchEntries(
    uid: string,
    options: FetchRemoteEntriesOptions = {},
  ): Promise<LibraryEntry[]> {
    const { col } = getEntriesCollection(uid);
    const updatedAfter = options.updatedAfter?.trim();
    const targetQuery = updatedAfter ? query(col, where('updatedAt', '>', updatedAfter)) : col;

    const snapshot = await getDocs(targetQuery);
    const entries: LibraryEntry[] = [];

    for (const documentSnapshot of snapshot.docs) {
      const parsed = libraryEntrySchema.safeParse(documentSnapshot.data());
      if (parsed.success) {
        entries.push(parsed.data);
      }
    }

    return entries;
  }

  async upsertEntries(uid: string, entries: readonly LibraryEntry[]): Promise<void> {
    if (entries.length === 0) {
      return;
    }

    const { db, col } = getEntriesCollection(uid);

    for (let offset = 0; offset < entries.length; offset += FIRESTORE_BATCH_LIMIT) {
      const chunk = entries.slice(offset, offset + FIRESTORE_BATCH_LIMIT);
      const batch = writeBatch(db);

      for (const entry of chunk) {
        const sanitized = stripUndefinedDeep<LibraryEntry>({
          ...entry,
          syncStatus: 'synced',
        });
        batch.set(doc(col, entry.id), sanitized);
      }

      await batch.commit();
    }
  }

  async fetchPreferences(uid: string): Promise<RemotePreferencesDoc | null> {
    const docRef = getPreferencesDocRef(uid);
    const snapshot = await getDoc(docRef);
    if (!snapshot.exists()) {
      return null;
    }

    const parsed = remotePreferencesDocSchema.safeParse(snapshot.data());
    if (!parsed.success) {
      return null;
    }

    return parsed.data;
  }

  async upsertPreferences(uid: string, docData: RemotePreferencesDoc): Promise<void> {
    const docRef = getPreferencesDocRef(uid);
    const sanitized = stripUndefinedDeep<RemotePreferencesDoc>(docData);
    await setDoc(docRef, sanitized);
  }

  async fetchCollections(uid: string): Promise<RemoteCollectionsDoc | null> {
    const docRef = getCollectionsDocRef(uid);
    const snapshot = await getDoc(docRef);
    if (!snapshot.exists()) {
      return null;
    }

    const parsed = remoteCollectionsDocSchema.safeParse(snapshot.data());
    if (!parsed.success) {
      return null;
    }

    return parsed.data;
  }

  async upsertCollections(uid: string, docData: RemoteCollectionsDoc): Promise<void> {
    const docRef = getCollectionsDocRef(uid);
    const sanitized = stripUndefinedDeep<RemoteCollectionsDoc>(docData);
    await setDoc(docRef, sanitized);
  }
}

export const firestoreSyncRepo = new FirestoreSyncRepository();
