import { z } from 'zod';
import {
  COLLECTION_DESCRIPTION_MAX_LENGTH,
  COLLECTION_NAME_MAX_LENGTH,
  type BackupPayload,
} from '@/types/library';

export const CURRENT_BACKUP_SCHEMA_VERSION = 1 as const;

const isoDateStringSchema = z
  .string()
  .min(1, 'La fecha no puede estar vacía.')
  .refine((value) => !Number.isNaN(Date.parse(value)), {
    message: 'Debe ser una fecha ISO-8601 válida.',
  });

const mediaCategorySchema = z.enum(['ANIME', 'DONGHUA', 'MANGA'], {
  error: 'La categoría debe ser ANIME, DONGHUA o MANGA.',
});

const mediaFormatSchema = z.enum(
  ['TV', 'TV_SHORT', 'MOVIE', 'OVA', 'ONA', 'SPECIAL', 'MANGA', 'ONE_SHOT', 'NOVEL', 'UNKNOWN'],
  {
    error: 'El formato de la obra no es válido.',
  },
);

const mediaReleaseStatusSchema = z.enum(
  ['RELEASING', 'FINISHED', 'NOT_YET_RELEASED', 'CANCELLED', 'HIATUS'],
  {
    error: 'El estado de emisión no es válido.',
  },
);

const trackStatusSchema = z.enum(['ACTIVE', 'PLANNED', 'COMPLETED', 'PAUSED', 'DROPPED'], {
  error: 'El estado de seguimiento debe ser ACTIVE, PLANNED, COMPLETED, PAUSED o DROPPED.',
});

const syncStatusSchema = z.enum(['local', 'pending', 'synced'], {
  error: 'El estado de sincronización no es válido.',
});

export const userPreferencesSchema = z.object({
  theme: z.enum(['dark', 'light', 'system'], {
    error: 'El tema debe ser dark, light o system.',
  }),
  titleLanguage: z.enum(['romaji', 'english', 'native'], {
    error: 'El idioma de títulos debe ser romaji, english o native.',
  }),
  hideEpisodeSpoilers: z.boolean({
    error: 'hideEpisodeSpoilers debe ser booleano.',
  }),
  defaultLibraryView: z.enum(['grid', 'list'], {
    error: 'defaultLibraryView debe ser grid o list.',
  }),
  autoTranslateSynopsis: z
    .boolean({
      error: 'autoTranslateSynopsis debe ser booleano.',
    })
    .default(false),
  familyFriendly: z
    .boolean({
      error: 'familyFriendly debe ser booleano.',
    })
    .default(false),
});

export const mediaSummarySchema = z.object({
  key: z.string().min(1, 'La clave del resumen (snapshot.key) es obligatoria.'),
  anilistId: z.number().int().positive('snapshot.anilistId debe ser un entero positivo.'),
  malId: z.number().int().positive('snapshot.malId debe ser un entero positivo.').nullable(),
  category: mediaCategorySchema,
  format: mediaFormatSchema,
  releaseStatus: mediaReleaseStatusSchema,
  titles: z.object({
    romaji: z.string().min(1, 'El título romaji es obligatorio.'),
    english: z.string().nullable(),
    native: z.string().nullable(),
  }),
  coverImage: z.object({
    large: z.string(),
    extraLarge: z.string(),
    accentColor: z.string().nullable(),
  }),
  genres: z.array(z.string()),
  averageScore: z.number().min(0).max(100).nullable(),
  totalEpisodes: z.number().int().min(0).nullable(),
  totalChapters: z.number().int().min(0).nullable(),
  durationMinutes: z.number().int().positive().nullable().optional(),
  nextAiring: z
    .object({
      episode: z.number().int().positive(),
      airingAt: z.number().int().nonnegative(),
    })
    .nullable(),
});

export const libraryEntrySchema = z
  .object({
    id: z.string().min(1, 'El identificador de entrada es obligatorio.'),
    anilistId: z.number().int().positive('anilistId debe ser un entero positivo.'),
    malId: z.number().int().positive('malId debe ser un entero positivo.').nullable(),
    category: mediaCategorySchema,
    status: trackStatusSchema,
    progress: z.number().int().min(0, 'El progreso no puede ser negativo.'),
    progressVolumes: z.number().int().min(0, 'Los volúmenes no pueden ser negativos.').nullable(),
    watchedEpisodes: z.array(z.number().int().positive('Los episodios vistos deben ser > 0.')),
    score: z
      .number()
      .min(1, 'La puntuación mínima es 1.')
      .max(10, 'La puntuación máxima es 10.')
      .refine((value) => Math.round(value * 2) === value * 2, {
        message: 'La puntuación debe usar incrementos de 0.5.',
      })
      .nullable(),
    isFavorite: z.boolean(),
    preferredPlatform: z.string().nullable(),
    notes: z.string(),
    startedAt: isoDateStringSchema.nullable(),
    completedAt: isoDateStringSchema.nullable(),
    createdAt: isoDateStringSchema,
    updatedAt: isoDateStringSchema,
    deletedAt: isoDateStringSchema.nullable(),
    syncStatus: syncStatusSchema,
    snapshot: mediaSummarySchema,
  })
  .superRefine((entry, ctx) => {
    const expectedId = `${entry.category}:${entry.anilistId}`;
    if (entry.id !== expectedId) {
      ctx.addIssue({
        code: 'custom',
        path: ['id'],
        message: `El id "${entry.id}" no coincide con "${expectedId}".`,
      });
    }
    if (entry.snapshot.key !== entry.id) {
      ctx.addIssue({
        code: 'custom',
        path: ['snapshot', 'key'],
        message: `snapshot.key "${entry.snapshot.key}" debe coincidir con "${entry.id}".`,
      });
    }
  });

export const collectionAccentSchema = z.enum(['accent', 'jade', 'gold', 'violet', 'rose'], {
  error: 'El color de acento de la colección no es válido.',
});

export const customCollectionSchema = z.object({
  id: z.string().trim().min(1, 'El identificador de la colección es obligatorio.'),
  name: z
    .string()
    .trim()
    .min(1, 'El nombre de la colección es obligatorio.')
    .max(
      COLLECTION_NAME_MAX_LENGTH,
      `El nombre de la colección no puede superar ${COLLECTION_NAME_MAX_LENGTH} caracteres.`,
    ),
  description: z
    .string()
    .trim()
    .max(
      COLLECTION_DESCRIPTION_MAX_LENGTH,
      `La descripción no puede superar ${COLLECTION_DESCRIPTION_MAX_LENGTH} caracteres.`,
    )
    .optional(),
  accent: collectionAccentSchema.optional(),
  mediaKeys: z
    .array(z.string().trim().min(1, 'Cada mediaKey debe ser una cadena no vacía.'))
    .transform((keys) => Array.from(new Set(keys))),
  createdAt: isoDateStringSchema,
  updatedAt: isoDateStringSchema,
  deletedAt: isoDateStringSchema.nullable().default(null),
  syncStatus: syncStatusSchema.default('local'),
});

export const backupPayloadSchema = z.object({
  schemaVersion: z.literal(CURRENT_BACKUP_SCHEMA_VERSION),
  exportedAt: isoDateStringSchema,
  entries: z.array(libraryEntrySchema),
  collections: z.array(customCollectionSchema).default([]),
  preferences: userPreferencesSchema,
});

export type BackupValidationResult =
  { ok: true; data: BackupPayload } | { ok: false; error: string; issues: string[] };

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function formatIssuePath(path: PropertyKey[]): string {
  if (path.length === 0) {
    return 'raíz';
  }
  return path.map((segment) => String(segment)).join('.');
}

export function validateBackupPayload(raw: unknown): BackupValidationResult {
  if (!isPlainRecord(raw)) {
    return {
      ok: false,
      error: 'El archivo de respaldo tiene un formato inválido. Se esperaba un objeto JSON.',
      issues: ['El contenido raíz debe ser un objeto JSON.'],
    };
  }

  if (raw.schemaVersion === undefined) {
    return {
      ok: false,
      error: `El respaldo no incluye el campo obligatorio schemaVersion (se esperaba la versión ${CURRENT_BACKUP_SCHEMA_VERSION}).`,
      issues: ['Falta el campo schemaVersion.'],
    };
  }

  if (raw.schemaVersion !== CURRENT_BACKUP_SCHEMA_VERSION) {
    return {
      ok: false,
      error: `Versión de respaldo incompatible: se esperaba schemaVersion ${CURRENT_BACKUP_SCHEMA_VERSION}, pero el archivo usa "${String(raw.schemaVersion)}".`,
      issues: [`schemaVersion incompatible (${String(raw.schemaVersion)}).`],
    };
  }

  const parsed = backupPayloadSchema.safeParse(raw);
  if (!parsed.success) {
    const issues = parsed.error.issues.map(
      (issue) => `${formatIssuePath(issue.path)}: ${issue.message}`,
    );
    return {
      ok: false,
      error: 'El archivo de respaldo contiene datos inválidos o incompletos y no pudo importarse.',
      issues,
    };
  }

  return {
    ok: true,
    data: parsed.data,
  };
}

export function parseBackupJson(rawText: string): BackupValidationResult {
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawText) as unknown;
  } catch {
    return {
      ok: false,
      error: 'El archivo está corrupto o no contiene JSON válido.',
      issues: ['Error de sintaxis JSON al leer el archivo.'],
    };
  }

  return validateBackupPayload(parsedJson);
}
