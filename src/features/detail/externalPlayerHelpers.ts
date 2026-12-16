import { ApiError } from '@/services/api/rateLimiter';
import type { EpisodeSummary } from '@/types/episode';
import type {
  ExternalEpisodeItem,
  ExternalSourceLanguage,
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

export function describeExternalPlayerError(error: unknown): {
  title: string;
  description: string;
} {
  if (error instanceof ApiError) {
    if (error.status === 0) {
      return {
        title: 'Microservicio externo desconectado',
        description:
          'No pudimos contactar con tu servidor de video. Comprueba que dume-sources esté encendido y accesible desde este dispositivo.',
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
