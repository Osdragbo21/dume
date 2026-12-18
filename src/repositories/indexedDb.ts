import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { CustomCollection, LibraryEntry, TrackStatus } from '@/types/library';
import type { MediaCategory, MediaSummary } from '@/types/media';

export const DUME_DB_NAME = 'dume-db';
export const DUME_DB_VERSION = 2;

export const DUME_STORES = {
  QUERY_CACHE: 'query_cache',
  LIBRARY_ENTRIES: 'library_entries',
  MEDIA_SNAPSHOTS: 'media_snapshots',
  CUSTOM_COLLECTIONS: 'custom_collections',
} as const;

export interface DumeDbSchema extends DBSchema {
  query_cache: {
    key: string;
    value: unknown;
  };
  library_entries: {
    key: string;
    value: LibraryEntry;
    indexes: {
      'by-category': MediaCategory;
      'by-status': TrackStatus;
      'by-updatedAt': string;
    };
  };
  media_snapshots: {
    key: string;
    value: MediaSummary;
  };
  custom_collections: {
    key: string;
    value: CustomCollection;
    indexes: {
      'by-updatedAt': string;
    };
  };
}

let dbPromise: Promise<IDBPDatabase<DumeDbSchema> | null> | null = null;

export function isIndexedDbAvailable(): boolean {
  return typeof globalThis !== 'undefined' && typeof globalThis.indexedDB !== 'undefined';
}

export async function getDumeDb(): Promise<IDBPDatabase<DumeDbSchema> | null> {
  if (!isIndexedDbAvailable()) {
    return null;
  }

  if (!dbPromise) {
    dbPromise = openDB<DumeDbSchema>(DUME_DB_NAME, DUME_DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(DUME_STORES.QUERY_CACHE)) {
          db.createObjectStore(DUME_STORES.QUERY_CACHE);
        }

        if (!db.objectStoreNames.contains(DUME_STORES.LIBRARY_ENTRIES)) {
          const libraryStore = db.createObjectStore(DUME_STORES.LIBRARY_ENTRIES, {
            keyPath: 'id',
          });
          libraryStore.createIndex('by-category', 'category');
          libraryStore.createIndex('by-status', 'status');
          libraryStore.createIndex('by-updatedAt', 'updatedAt');
        }

        if (!db.objectStoreNames.contains(DUME_STORES.MEDIA_SNAPSHOTS)) {
          db.createObjectStore(DUME_STORES.MEDIA_SNAPSHOTS, {
            keyPath: 'key',
          });
        }

        if (!db.objectStoreNames.contains(DUME_STORES.CUSTOM_COLLECTIONS)) {
          const collectionsStore = db.createObjectStore(DUME_STORES.CUSTOM_COLLECTIONS, {
            keyPath: 'id',
          });
          collectionsStore.createIndex('by-updatedAt', 'updatedAt');
        }
      },
      blocked() {
        // Another tab holds an older version; fail gracefully on timeout/next attempt.
      },
      blocking() {
        dbPromise = null;
      },
      terminated() {
        dbPromise = null;
      },
    }).catch(() => {
      dbPromise = null;
      return null;
    });
  }

  return dbPromise;
}

export function resetDumeDbConnection(): void {
  dbPromise = null;
}
