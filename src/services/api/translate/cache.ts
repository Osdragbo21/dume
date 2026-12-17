export const TRANSLATION_CACHE_STORAGE_KEY = 'dume:translation-cache:v1';
export const TRANSLATION_CACHE_TTL_MS = 1000 * 60 * 60 * 24 * 30;
export const MAX_TRANSLATION_CACHE_ENTRIES = 120;

export interface TranslationCacheEntry {
  text: string;
  updatedAt: number;
  expiresAt: number;
}

type TranslationCacheMap = Record<string, TranslationCacheEntry>;

function readCacheMap(nowMs: number): TranslationCacheMap {
  if (typeof window === 'undefined') {
    return {};
  }

  try {
    const raw = window.localStorage.getItem(TRANSLATION_CACHE_STORAGE_KEY);
    if (!raw) {
      return {};
    }

    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }

    const clean: TranslationCacheMap = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (!value || typeof value !== 'object') {
        continue;
      }
      const entry = value as Partial<TranslationCacheEntry>;
      if (
        typeof entry.text === 'string' &&
        entry.text.trim().length > 0 &&
        typeof entry.updatedAt === 'number' &&
        typeof entry.expiresAt === 'number' &&
        entry.expiresAt > nowMs
      ) {
        clean[key] = {
          text: entry.text,
          updatedAt: entry.updatedAt,
          expiresAt: entry.expiresAt,
        };
      }
    }

    return clean;
  } catch {
    return {};
  }
}

function evictOldestEntries(map: TranslationCacheMap, maxEntries: number): TranslationCacheMap {
  const entries = Object.entries(map);
  if (entries.length <= maxEntries) {
    return map;
  }

  entries.sort((a, b) => b[1].updatedAt - a[1].updatedAt);
  return Object.fromEntries(entries.slice(0, maxEntries));
}

function writeCacheMapSafely(map: TranslationCacheMap): void {
  if (typeof window === 'undefined') {
    return;
  }

  try {
    window.localStorage.setItem(TRANSLATION_CACHE_STORAGE_KEY, JSON.stringify(map));
  } catch {
    try {
      const entries = Object.entries(map).sort((a, b) => b[1].updatedAt - a[1].updatedAt);
      const halfLimit = Math.max(1, Math.floor(entries.length / 2));
      const trimmed = Object.fromEntries(entries.slice(0, halfLimit));
      window.localStorage.setItem(TRANSLATION_CACHE_STORAGE_KEY, JSON.stringify(trimmed));
    } catch {
      // Ignore unrecoverable storage quota/security errors in restricted environments.
    }
  }
}

export function getCachedTranslationEntry(
  cacheKey: string,
  nowMs = Date.now(),
): TranslationCacheEntry | null {
  if (!cacheKey) {
    return null;
  }
  const map = readCacheMap(nowMs);
  return map[cacheKey] ?? null;
}

export function getCachedTranslation(cacheKey: string, nowMs = Date.now()): string | null {
  return getCachedTranslationEntry(cacheKey, nowMs)?.text ?? null;
}

export function setCachedTranslation(
  cacheKey: string,
  translatedText: string,
  nowMs = Date.now(),
): void {
  const trimmed = translatedText.trim();
  if (!cacheKey || !trimmed) {
    return;
  }

  const current = readCacheMap(nowMs);
  const next: TranslationCacheMap = {
    ...current,
    [cacheKey]: {
      text: trimmed,
      updatedAt: nowMs,
      expiresAt: nowMs + TRANSLATION_CACHE_TTL_MS,
    },
  };

  writeCacheMapSafely(evictOldestEntries(next, MAX_TRANSLATION_CACHE_ENTRIES));
}

export function clearTranslationCache(): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.removeItem(TRANSLATION_CACHE_STORAGE_KEY);
  } catch {
    // Ignore storage access errors.
  }
}
