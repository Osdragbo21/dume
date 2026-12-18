import type { MediaCategory, MediaSummary } from './media';

export type TrackStatus = 'ACTIVE' | 'PLANNED' | 'COMPLETED' | 'PAUSED' | 'DROPPED';

export type SyncStatus = 'local' | 'pending' | 'synced';

export type ThemePreference = 'dark' | 'light' | 'system';

export type TitleLanguage = 'romaji' | 'english' | 'native';

export type LibraryViewMode = 'grid' | 'list';

export type CollectionAccent = 'accent' | 'jade' | 'gold' | 'violet' | 'rose';

export const COLLECTION_NAME_MAX_LENGTH = 40;
export const COLLECTION_DESCRIPTION_MAX_LENGTH = 140;

export interface CustomCollection {
  id: string;
  name: string;
  description?: string;
  accent?: CollectionAccent;
  mediaKeys: string[];
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  syncStatus: SyncStatus;
}

export interface UserPreferences {
  theme: ThemePreference;
  titleLanguage: TitleLanguage;
  hideEpisodeSpoilers: boolean;
  defaultLibraryView: LibraryViewMode;
  autoTranslateSynopsis?: boolean;
  familyFriendly?: boolean;
}

export interface LibraryEntry {
  id: string;
  anilistId: number;
  malId: number | null;
  category: MediaCategory;
  status: TrackStatus;
  progress: number;
  progressVolumes: number | null;
  watchedEpisodes: number[];
  score: number | null;
  isFavorite: boolean;
  preferredPlatform: string | null;
  notes: string;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  syncStatus: SyncStatus;
  snapshot: MediaSummary;
}

export interface BackupPayload {
  schemaVersion: 1;
  exportedAt: string;
  entries: LibraryEntry[];
  collections?: CustomCollection[];
  preferences: UserPreferences;
}
