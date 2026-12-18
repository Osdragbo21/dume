import { ApiError } from '@/services/api/rateLimiter';
import { normalizeServerSandboxKey } from '@/stores/useExternalSourceStore';
import type { EpisodeSummary } from '@/types/episode';
import type {
  ExternalEpisodeItem,
  ExternalProviderInfo,
  ExternalSourceKind,
  ExternalSourceLanguage,
  ExternalSourceMode,
  ExternalVideoSource,
} from '@/types/externalSource';
import type { MediaCategory } from '@/types/media';

export function buildSourceSelectionKey(source: ExternalVideoSource): string {
  return `${source.server}::${source.kind}::${source.url}`;
}

export function isDirectVideoSourceKind(kind: ExternalSourceKind): boolean {
  return kind === 'hls' || kind === 'mp4';
}

export function sortExternalVideoSources(
  sources: readonly ExternalVideoSource[],
): ExternalVideoSource[] {
  return [...sources].sort((a, b) => {
    const aRank = isDirectVideoSourceKind(a.kind) ? 0 : 1;
    const bRank = isDirectVideoSourceKind(b.kind) ? 0 : 1;
    if (aRank !== bRank) {
      return aRank - bRank;
    }
    return a.priority - b.priority;
  });
}

export function resolveEffectiveEmbedSandbox(
  source: Pick<ExternalVideoSource, 'server' | 'url'>,
  embedSandboxByServer: Readonly<Record<string, boolean>>,
): boolean {
  const cleanKey = normalizeServerSandboxKey(source.server, source.url);
  if (cleanKey && cleanKey in embedSandboxByServer) {
    return Boolean(embedSandboxByServer[cleanKey]);
  }
  return true;
}

export function resolveNextFallbackSource(
  filteredSources: readonly ExternalVideoSource[],
  activeSourceKey: string | null,
  failedSourceKeys: ReadonlySet<string>,
): ExternalVideoSource | null {
  if (filteredSources.length === 0) {
    return null;
  }

  const activeIndex = activeSourceKey
    ? filteredSources.findIndex((source) => buildSourceSelectionKey(source) === activeSourceKey)
    : -1;

  const startOffset = activeIndex >= 0 ? activeIndex + 1 : 0;

  for (let offset = 0; offset < filteredSources.length; offset += 1) {
    const candidate = filteredSources[(startOffset + offset) % filteredSources.length];
    if (!candidate) {
      continue;
    }
    const key = buildSourceSelectionKey(candidate);
    if (key === activeSourceKey || failedSourceKeys.has(key)) {
      continue;
    }
    return candidate;
  }

  return null;
}

export function resolveEffectiveLanguageAndSources(
  sources: readonly ExternalVideoSource[],
  preferredLanguage: ExternalSourceLanguage,
): {
  effectiveLanguage: ExternalSourceLanguage;
  availableLanguages: ExternalSourceLanguage[];
  filteredSources: ExternalVideoSource[];
} {
  const hasSub = sources.some((source) => source.language === 'SUB');
  const hasDub = sources.some((source) => source.language === 'DUB');
  const availableLanguages: ExternalSourceLanguage[] = [];
  if (hasSub) availableLanguages.push('SUB');
  if (hasDub) availableLanguages.push('DUB');

  let effectiveLanguage = preferredLanguage;
  if (effectiveLanguage === 'SUB' && !hasSub && hasDub) {
    effectiveLanguage = 'DUB';
  } else if (effectiveLanguage === 'DUB' && !hasDub && hasSub) {
    effectiveLanguage = 'SUB';
  }

  const filteredSources = sortExternalVideoSources(
    sources.filter((source) => source.language === effectiveLanguage),
  );

  return {
    effectiveLanguage,
    availableLanguages,
    filteredSources,
  };
}

export function computeEpisodeNeighbors(
  activeEpisode: number,
  externalEpisodes: readonly ExternalEpisodeItem[],
  fallbackEpisodes: readonly EpisodeSummary[],
  totalEpisodes: number | null,
): { prevEpisode: number | null; nextEpisode: number | null } {
  const sorted = computeAvailableEpisodeNumbers(
    activeEpisode,
    externalEpisodes,
    fallbackEpisodes,
    totalEpisodes,
  );
  const currentIndex = sorted.indexOf(activeEpisode);

  const prevEpisode = currentIndex > 0 ? sorted[currentIndex - 1]! : null;
  let nextEpisode =
    currentIndex >= 0 && currentIndex < sorted.length - 1 ? sorted[currentIndex + 1]! : null;

  if (
    nextEpisode === null &&
    externalEpisodes.length === 0 &&
    (totalEpisodes === null || activeEpisode < totalEpisodes)
  ) {
    nextEpisode = activeEpisode + 1;
  }

  return { prevEpisode, nextEpisode };
}

export const CLOUD_STABLE_PROVIDERS = ['tioanime', 'monoschinos'] as const;

export function isCloudRestrictedProvider(providerId: string): boolean {
  const normalized = providerId.trim().toLowerCase();
  return normalized === 'latanime' || normalized === 'jkanime';
}

export function resolveCloudFallbackProvider(
  currentProvider: string,
  availableProviders?: readonly ExternalProviderInfo[],
): string {
  if (!isCloudRestrictedProvider(currentProvider)) {
    return currentProvider;
  }

  if (availableProviders && availableProviders.length > 0) {
    const activeProviders = availableProviders.filter((p) => p.status !== 'maintenance');
    const pool = activeProviders.length > 0 ? activeProviders : availableProviders;

    for (const stableId of CLOUD_STABLE_PROVIDERS) {
      const match = pool.find((p) => p.id.trim().toLowerCase() === stableId);
      if (match) {
        return match.id;
      }
    }
    const cloudSafe = pool.find((p) => !isCloudRestrictedProvider(p.id));
    if (cloudSafe) {
      return cloudSafe.id;
    }
  }

  return 'tioanime';
}

export function resolveNextAlternateProvider({
  activeProvider,
  availableProviders,
  mode,
}: {
  activeProvider: string;
  availableProviders: readonly ExternalProviderInfo[];
  mode: ExternalSourceMode;
}): ExternalProviderInfo | null {
  const normalizedActive = activeProvider.trim().toLowerCase();
  const baseCandidates = availableProviders.filter((provider) => {
    const normalizedId = provider.id.trim().toLowerCase();
    if (normalizedId === normalizedActive) {
      return false;
    }
    if (mode === 'cloud' && isCloudRestrictedProvider(normalizedId)) {
      return false;
    }
    return true;
  });

  if (baseCandidates.length === 0) {
    return null;
  }

  const activeCandidates = baseCandidates.filter((provider) => provider.status !== 'maintenance');
  const candidates = activeCandidates.length > 0 ? activeCandidates : baseCandidates;

  if (mode === 'cloud') {
    for (const stableId of CLOUD_STABLE_PROVIDERS) {
      const preferred = candidates.find((p) => p.id.trim().toLowerCase() === stableId);
      if (preferred) {
        return preferred;
      }
    }
  }

  return candidates[0] ?? null;
}

export interface EpisodeBounds {
  min: number;
  max: number | null;
  numbers: number[];
}

export function computeAvailableEpisodeNumbers(
  activeEpisode: number,
  externalEpisodes: readonly ExternalEpisodeItem[],
  fallbackEpisodes: readonly EpisodeSummary[],
  totalEpisodes: number | null,
): number[] {
  const numbers = new Set<number>();

  if (externalEpisodes.length > 0) {
    for (const ep of externalEpisodes) {
      if (Number.isInteger(ep.number) && ep.number >= 0) {
        numbers.add(ep.number);
      }
    }
  } else if (fallbackEpisodes.length > 0) {
    for (const ep of fallbackEpisodes) {
      if (Number.isInteger(ep.number) && ep.number >= 0) {
        numbers.add(ep.number);
      }
    }
  } else if (totalEpisodes !== null && totalEpisodes > 0) {
    for (let i = 1; i <= totalEpisodes; i += 1) {
      numbers.add(i);
    }
  }

  if (Number.isInteger(activeEpisode) && activeEpisode >= 0) {
    numbers.add(activeEpisode);
  }

  return Array.from(numbers).sort((a, b) => a - b);
}

export function computeEpisodeBounds(
  activeEpisode: number,
  externalEpisodes: readonly ExternalEpisodeItem[],
  fallbackEpisodes: readonly EpisodeSummary[],
  totalEpisodes: number | null,
): EpisodeBounds {
  const numbers = computeAvailableEpisodeNumbers(
    activeEpisode,
    externalEpisodes,
    fallbackEpisodes,
    totalEpisodes,
  );
  const min = numbers[0] ?? Math.min(1, activeEpisode);
  const hasBoundedList =
    externalEpisodes.length > 0 ||
    fallbackEpisodes.length > 0 ||
    (totalEpisodes !== null && totalEpisodes > 0);
  const max = hasBoundedList ? (numbers[numbers.length - 1] ?? null) : null;

  return { min, max, numbers };
}

export function resolveJumpEpisodeNumber(rawNumber: number, bounds: EpisodeBounds): number | null {
  if (!Number.isFinite(rawNumber) || !Number.isInteger(rawNumber)) {
    return null;
  }
  if (rawNumber < 0 || (rawNumber === 0 && bounds.min > 0)) {
    return null;
  }

  if (bounds.numbers.includes(rawNumber)) {
    return rawNumber;
  }

  let clamped = Math.max(bounds.min, rawNumber);
  if (bounds.max !== null) {
    clamped = Math.min(bounds.max, clamped);
  }

  if (bounds.numbers.length > 1) {
    let nearest = bounds.numbers[0]!;
    let bestDistance = Math.abs(nearest - clamped);
    for (const candidate of bounds.numbers) {
      const distance = Math.abs(candidate - clamped);
      if (distance < bestDistance) {
        nearest = candidate;
        bestDistance = distance;
      }
    }
    return nearest;
  }

  return clamped;
}

export function resolveInitialPlayerProvider({
  savedProvider,
  preferredProvider,
  availableProviders,
  mode,
  mediaCategory,
}: {
  savedProvider?: string;
  preferredProvider: string;
  availableProviders: readonly ExternalProviderInfo[];
  mode: ExternalSourceMode;
  mediaCategory?: MediaCategory;
}): string {
  const isAllowedInMode = (provider: ExternalProviderInfo): boolean =>
    !(mode === 'cloud' && isCloudRestrictedProvider(provider.id));

  const activeProviders = availableProviders.filter((p) => p.status !== 'maintenance');
  const pool = activeProviders.length > 0 ? activeProviders : availableProviders;
  const usablePool = pool.filter(isAllowedInMode);
  const effectivePool = usablePool.length > 0 ? usablePool : pool;

  const findUsable = (providerId?: string): ExternalProviderInfo | undefined => {
    if (!providerId) {
      return undefined;
    }
    const normalized = providerId.trim().toLowerCase();
    return effectivePool.find((p) => p.id.trim().toLowerCase() === normalized);
  };

  const savedMatch = findUsable(savedProvider);
  if (savedMatch) {
    return savedMatch.id;
  }

  const preferredMatch = findUsable(preferredProvider);

  if (mediaCategory === 'DONGHUA') {
    if (preferredMatch?.supportsDonghua) {
      return preferredMatch.id;
    }
    const donghuaMatch = effectivePool.find((p) => p.supportsDonghua === true);
    if (donghuaMatch) {
      return donghuaMatch.id;
    }
  }

  if (preferredMatch) {
    return preferredMatch.id;
  }

  if (mode === 'cloud') {
    for (const stableId of CLOUD_STABLE_PROVIDERS) {
      const match = effectivePool.find((p) => p.id.trim().toLowerCase() === stableId);
      if (match) {
        return match.id;
      }
    }
  }

  return effectivePool[0]?.id ?? availableProviders[0]?.id ?? preferredProvider;
}

export function shouldOfferCloudFallback(
  error: unknown,
  mode: ExternalSourceMode,
  hasCloudPreset: boolean,
): boolean {
  if (mode !== 'local' || !hasCloudPreset) {
    return false;
  }
  return error instanceof ApiError && (error.status === 0 || error.status === 504);
}

export function describeExternalPlayerError(
  error: unknown,
  mode: ExternalSourceMode = 'local',
): {
  title: string;
  description: string;
} {
  if (error instanceof ApiError) {
    if (error.status === 0) {
      if (mode === 'cloud') {
        return {
          title: 'El servidor en la nube está despertando',
          description:
            'No pudimos completar la conexión inicial tras inactividad. Reintenta en unos segundos.',
        };
      }
      return {
        title: 'El equipo anfitrión parece apagado',
        description:
          'No pudimos contactar con el servidor de Modo Completo. Comprueba que tu equipo esté encendido o cambia a Modo Nube.',
      };
    }

    if (error.status === 504 && mode === 'cloud') {
      return {
        title: 'El servidor en la nube está despertando',
        description:
          'El servidor en la nube tardó demasiado en responder tras inactividad. Intenta de nuevo en unos segundos.',
      };
    }

    if (error.status === 502 || error.status === 504) {
      return {
        title: `El proveedor devolvió error ${error.status}`,
        description:
          'La fuente externa tardó demasiado o falló al extraer los enlaces. Puedes reintentar o cambiar al otro proveedor.',
      };
    }

    return {
      title: 'Error al consultar fuentes',
      description: error.message,
    };
  }

  return {
    title: 'No se pudieron cargar las fuentes',
    description: 'Ocurrió un error inesperado al consultar el episodio.',
  };
}
