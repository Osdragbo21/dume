import { ApiError } from '@/services/api/rateLimiter';
import type { EpisodeSummary } from '@/types/episode';
import type {
  ExternalEpisodeItem,
  ExternalProviderInfo,
  ExternalSourceLanguage,
  ExternalSourceMode,
  ExternalVideoSource,
} from '@/types/externalSource';

export function buildSourceSelectionKey(source: ExternalVideoSource): string {
  return `${source.server}::${source.kind}::${source.url}`;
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

  const filteredSources = sources
    .filter((source) => source.language === effectiveLanguage)
    .sort((a, b) => a.priority - b.priority);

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
  const numbers = new Set<number>();

  if (externalEpisodes.length > 0) {
    for (const ep of externalEpisodes) {
      numbers.add(ep.number);
    }
  } else if (fallbackEpisodes.length > 0) {
    for (const ep of fallbackEpisodes) {
      numbers.add(ep.number);
    }
  } else if (totalEpisodes !== null && totalEpisodes > 0) {
    for (let i = 1; i <= totalEpisodes; i += 1) {
      numbers.add(i);
    }
  }

  numbers.add(activeEpisode);
  const sorted = Array.from(numbers).sort((a, b) => a - b);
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

export function isCloudRestrictedProvider(providerId: string): boolean {
  const normalized = providerId.trim().toLowerCase();
  return normalized === 'latanime' || normalized === 'jkanime';
}

export function resolveCloudFallbackProvider(currentProvider: string): string {
  if (isCloudRestrictedProvider(currentProvider)) {
    return 'tioanime';
  }
  return currentProvider;
}

export function resolveInitialPlayerProvider({
  savedProvider,
  preferredProvider,
  availableProviders,
  mode,
}: {
  savedProvider?: string;
  preferredProvider: string;
  availableProviders: readonly ExternalProviderInfo[];
  mode: ExternalSourceMode;
}): string {
  const isAvailable = (providerId?: string): providerId is string => {
    if (!providerId) {
      return false;
    }
    const exists = availableProviders.some((p) => p.id === providerId);
    if (!exists) {
      return false;
    }
    return !(mode === 'cloud' && isCloudRestrictedProvider(providerId));
  };

  if (isAvailable(savedProvider)) {
    return savedProvider;
  }
  if (isAvailable(preferredProvider)) {
    return preferredProvider;
  }
  if (mode === 'cloud') {
    if (availableProviders.some((p) => p.id === 'tioanime')) {
      return 'tioanime';
    }
    const cloudSafe = availableProviders.find((p) => !isCloudRestrictedProvider(p.id));
    if (cloudSafe) {
      return cloudSafe.id;
    }
  }
  return availableProviders[0]?.id ?? preferredProvider;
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
