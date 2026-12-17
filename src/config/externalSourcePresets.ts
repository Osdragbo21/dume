import type { ExternalSourceMode } from '@/types/externalSource';

export const EXTERNAL_SOURCE_TIMEOUTS = {
  local: 10_000,
  cloud: 45_000,
} as const;

export interface ExternalSourcePresets {
  cloud: string;
  local: string;
}

/**
 * Normalizes a microservice base URL.
 * Accepts only `http:` or `https:` URLs without embedded credentials and strips trailing slashes.
 * Returns `''` when empty, or `null` if invalid.
 */
export function normalizeExternalBaseUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return '';
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    if (parsed.username || parsed.password) {
      return null;
    }
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  } catch {
    return null;
  }
}

export function getExternalSourcePresets(
  env: Record<string, unknown> = import.meta.env as Record<string, unknown>,
): ExternalSourcePresets {
  const rawCloud =
    typeof env.VITE_EXTERNAL_CLOUD_URL === 'string' ? env.VITE_EXTERNAL_CLOUD_URL : '';
  const rawLocal =
    typeof env.VITE_EXTERNAL_LOCAL_URL === 'string' ? env.VITE_EXTERNAL_LOCAL_URL : '';

  return {
    cloud: normalizeExternalBaseUrl(rawCloud) ?? '',
    local: normalizeExternalBaseUrl(rawLocal) ?? '',
  };
}

export function resolveExternalSourceBaseUrl(
  mode: ExternalSourceMode,
  presets: ExternalSourcePresets = getExternalSourcePresets(),
): string {
  if (mode === 'cloud') {
    return presets.cloud;
  }
  if (mode === 'local') {
    return presets.local;
  }
  return '';
}

export function resolveExternalSourceTimeoutMs(mode: ExternalSourceMode): number {
  return mode === 'cloud' ? EXTERNAL_SOURCE_TIMEOUTS.cloud : EXTERNAL_SOURCE_TIMEOUTS.local;
}
