import { describe, expect, it } from 'vitest';
import type { BackupPayload, LibraryEntry, UserPreferences } from '@/types/library';
import {
  CURRENT_BACKUP_SCHEMA_VERSION,
  parseBackupJson,
  validateBackupPayload,
} from './backupSchema';

function makePreferences(): UserPreferences {
  return {
    theme: 'dark',
    titleLanguage: 'romaji',
    hideEpisodeSpoilers: true,
    defaultLibraryView: 'grid',
    autoTranslateSynopsis: false,
    familyFriendly: false,
  };
}

function makeEntry(overrides: Partial<LibraryEntry> = {}): LibraryEntry {
  return {
    id: 'DONGHUA:101',
    anilistId: 101,
    malId: null,
    category: 'DONGHUA',
    status: 'ACTIVE',
    progress: 4,
    progressVolumes: null,
    watchedEpisodes: [1, 2, 3, 4],
    score: 9.5,
    isFavorite: true,
    preferredPlatform: 'Bilibili',
    notes: 'Excelente animación',
    startedAt: '2026-10-01T12:00:00.000Z',
    completedAt: null,
    createdAt: '2026-10-01T12:00:00.000Z',
    updatedAt: '2026-10-05T15:30:00.000Z',
    deletedAt: null,
    syncStatus: 'local',
    snapshot: {
      key: 'DONGHUA:101',
      anilistId: 101,
      malId: null,
      category: 'DONGHUA',
      format: 'ONA',
      releaseStatus: 'RELEASING',
      titles: {
        romaji: 'Shiguang Dailiren',
        english: 'Link Click',
        native: '时光代理人',
      },
      coverImage: {
        large: 'https://cdn.example.com/large.jpg',
        extraLarge: 'https://cdn.example.com/xl.jpg',
        accentColor: '#2dd4a7',
      },
      genres: ['Drama', 'Mystery'],
      averageScore: 87,
      totalEpisodes: 12,
      totalChapters: null,
      nextAiring: null,
    },
    ...overrides,
  };
}

function makeValidPayload(overrides: Partial<BackupPayload> = {}): BackupPayload {
  return {
    schemaVersion: CURRENT_BACKUP_SCHEMA_VERSION,
    exportedAt: '2026-12-01T00:00:00.000Z',
    entries: [makeEntry()],
    preferences: makePreferences(),
    ...overrides,
  };
}

describe('backupSchema', () => {
  it('acepta un BackupPayload válido con schemaVersion 1', () => {
    const payload = makeValidPayload();
    const result = parseBackupJson(JSON.stringify(payload));

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data).toEqual({ ...payload, collections: [] });
    }
  });

  it('devuelve error en español cuando el JSON está corrupto', () => {
    const result = parseBackupJson('{ "schemaVersion": 1, ');

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain('corrupto');
      expect(result.issues.length).toBeGreaterThan(0);
    }
  });

  it('rechaza un respaldo sin schemaVersion con mensaje claro en español', () => {
    const result = validateBackupPayload({
      exportedAt: '2026-12-01T00:00:00.000Z',
      entries: [],
      preferences: makePreferences(),
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain('schemaVersion');
    }
  });

  it('rechaza una versión incompatible de schemaVersion con mensaje en español', () => {
    const result = validateBackupPayload({
      ...makeValidPayload(),
      schemaVersion: 2,
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain('Versión de respaldo incompatible');
      expect(result.error).toContain('2');
    }
  });

  it('valida inconsistencias en entradas (id, puntuación, progreso negativo y fechas)', () => {
    const invalidEntry = makeEntry({
      id: 'ANIME:999',
      progress: -2,
      score: 7.3,
      updatedAt: 'fecha-invalida',
    });

    const result = validateBackupPayload({
      ...makeValidPayload(),
      entries: [invalidEntry],
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain('datos inválidos');
      expect(result.issues.some((issue) => issue.includes('progress'))).toBe(true);
      expect(result.issues.some((issue) => issue.includes('score'))).toBe(true);
      expect(result.issues.some((issue) => issue.includes('id'))).toBe(true);
    }
  });

  it('acepta respaldos previos sin autoTranslateSynopsis fijando false por defecto', () => {
    const legacyJson = JSON.stringify({
      schemaVersion: 1,
      exportedAt: '2026-11-01T00:00:00.000Z',
      entries: [makeEntry()],
      preferences: {
        theme: 'dark',
        titleLanguage: 'romaji',
        hideEpisodeSpoilers: true,
        defaultLibraryView: 'grid',
      },
    });

    const result = parseBackupJson(legacyJson);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.preferences.autoTranslateSynopsis).toBe(false);
      expect(result.data.preferences.familyFriendly).toBe(false);
      expect(result.data.collections).toEqual([]);
    }
  });

  it('valida colecciones en respaldos JSON y rechaza nombres vacíos o > 40 caracteres', () => {
    const validWithCollections = parseBackupJson(
      JSON.stringify(
        makeValidPayload({
          collections: [
            {
              id: 'col-1',
              name: '  Maratón Invierno  ',
              description: 'Series cortas',
              accent: 'jade',
              mediaKeys: ['DONGHUA:101', 'DONGHUA:101'],
              createdAt: '2026-11-01T00:00:00.000Z',
              updatedAt: '2026-11-02T00:00:00.000Z',
              deletedAt: null,
              syncStatus: 'local',
            },
          ],
        }),
      ),
    );

    expect(validWithCollections.ok).toBe(true);
    if (validWithCollections.ok) {
      expect(validWithCollections.data.collections?.[0]?.name).toBe('Maratón Invierno');
      expect(validWithCollections.data.collections?.[0]?.mediaKeys).toEqual(['DONGHUA:101']);
    }

    const tooLongResult = validateBackupPayload(
      makeValidPayload({
        collections: [
          {
            id: 'col-bad',
            name: 'Nombre excesivamente largo para una colección personalizada en Dume',
            mediaKeys: [],
            createdAt: '2026-11-01T00:00:00.000Z',
            updatedAt: '2026-11-02T00:00:00.000Z',
            deletedAt: null,
            syncStatus: 'local',
          },
        ],
      }),
    );

    expect(tooLongResult.ok).toBe(false);
    if (!tooLongResult.ok) {
      expect(tooLongResult.issues.some((issue) => issue.includes('collections'))).toBe(true);
    }
  });
});
