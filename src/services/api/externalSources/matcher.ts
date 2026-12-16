import type { ExternalMatchResult, ExternalSearchItem } from '@/types/externalSource';
import type { MediaFormat, MediaItem } from '@/types/media';

type NormalizedExternalType = 'TV' | 'MOVIE' | 'OVA' | 'SPECIAL' | 'UNKNOWN';

const ROMAN_SEASON_MAP: Record<string, number> = {
  ii: 2,
  iii: 3,
  iv: 4,
  v: 5,
  vi: 6,
};

export function normalizeTitleForMatch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\p{L}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

export function buildSearchQueryCandidates(media: MediaItem): string[] {
  const candidates = [media.titles.romaji, media.titles.english, media.titles.native];
  const seen = new Set<string>();
  const unique: string[] = [];

  for (const candidate of candidates) {
    const trimmed = candidate?.trim();
    if (!trimmed) {
      continue;
    }
    const normalized = trimmed.toLowerCase();
    if (seen.has(normalized)) {
      continue;
    }
    seen.add(normalized);
    unique.push(trimmed);
  }

  return unique;
}

export function extractSeasonNumber(title: string): number | null {
  const normalized = normalizeTitleForMatch(title);
  if (!normalized) {
    return null;
  }

  const patterns: RegExp[] = [
    /\b(?:season|temporada|temp|part|parte|cour)\s*(\d{1,2})\b/,
    /\b(\d{1,2})(?:st|nd|rd|th)?\s*(?:season|temporada)\b/,
    /\bs(\d{1,2})\b/,
  ];

  for (const pattern of patterns) {
    const match = normalized.match(pattern);
    if (match?.[1]) {
      const parsed = Number.parseInt(match[1], 10);
      if (Number.isInteger(parsed) && parsed >= 1) {
        return parsed;
      }
    }
  }

  const words = normalized.split(' ');
  const lastWord = words[words.length - 1];
  if (lastWord && lastWord in ROMAN_SEASON_MAP) {
    return ROMAN_SEASON_MAP[lastWord]!;
  }

  return null;
}

export function normalizeExternalType(rawType: string): NormalizedExternalType {
  const normalized = normalizeTitleForMatch(rawType);
  if (!normalized) {
    return 'UNKNOWN';
  }
  if (
    normalized.includes('movie') ||
    normalized.includes('pelicula') ||
    normalized.includes('film')
  ) {
    return 'MOVIE';
  }
  if (normalized.includes('ova') || normalized.includes('oad')) {
    return 'OVA';
  }
  if (normalized.includes('special') || normalized.includes('especial')) {
    return 'SPECIAL';
  }
  if (
    normalized.includes('tv') ||
    normalized.includes('anime') ||
    normalized.includes('serie') ||
    normalized.includes('ona')
  ) {
    return 'TV';
  }
  return 'UNKNOWN';
}

function formatToExternalType(format: MediaFormat): NormalizedExternalType {
  switch (format) {
    case 'MOVIE':
      return 'MOVIE';
    case 'OVA':
      return 'OVA';
    case 'SPECIAL':
      return 'SPECIAL';
    case 'TV':
    case 'TV_SHORT':
    case 'ONA':
      return 'TV';
    default:
      return 'UNKNOWN';
  }
}

function getBigrams(value: string): Set<string> {
  const compact = value.replace(/\s+/g, ' ');
  const bigrams = new Set<string>();
  for (let index = 0; index < compact.length - 1; index += 1) {
    bigrams.add(compact.slice(index, index + 2));
  }
  return bigrams;
}

function diceBigramSimilarity(a: string, b: string): number {
  if (!a || !b) {
    return 0;
  }
  if (a === b) {
    return 1;
  }
  const bigramsA = getBigrams(a);
  const bigramsB = getBigrams(b);
  if (bigramsA.size === 0 || bigramsB.size === 0) {
    return 0;
  }

  let intersection = 0;
  for (const bg of bigramsA) {
    if (bigramsB.has(bg)) {
      intersection += 1;
    }
  }
  return (2 * intersection) / (bigramsA.size + bigramsB.size);
}

function tokenJaccardSimilarity(a: string, b: string): number {
  const tokensA = new Set(a.split(' ').filter(Boolean));
  const tokensB = new Set(b.split(' ').filter(Boolean));
  if (tokensA.size === 0 || tokensB.size === 0) {
    return 0;
  }

  let intersection = 0;
  for (const token of tokensA) {
    if (tokensB.has(token)) {
      intersection += 1;
    }
  }
  const union = tokensA.size + tokensB.size - intersection;
  return union > 0 ? intersection / union : 0;
}

function scoreTitleSimilarity(referenceTitles: string[], candidateTitle: string): number {
  const normalizedCandidate = normalizeTitleForMatch(candidateTitle);
  if (!normalizedCandidate) {
    return 0;
  }

  let best = 0;
  for (const rawRef of referenceTitles) {
    const normalizedRef = normalizeTitleForMatch(rawRef);
    if (!normalizedRef) {
      continue;
    }

    if (normalizedRef === normalizedCandidate) {
      best = Math.max(best, 100);
      continue;
    }

    const tokenScore = tokenJaccardSimilarity(normalizedRef, normalizedCandidate) * 55;
    const bigramScore = diceBigramSimilarity(normalizedRef, normalizedCandidate) * 40;
    const containmentBonus =
      normalizedCandidate.startsWith(normalizedRef) || normalizedRef.startsWith(normalizedCandidate)
        ? 10
        : normalizedCandidate.includes(normalizedRef) || normalizedRef.includes(normalizedCandidate)
          ? 6
          : 0;

    best = Math.max(best, tokenScore + bigramScore + containmentBonus);
  }

  return best;
}

export function scoreExternalMatchCandidate(
  media: MediaItem,
  candidate: ExternalSearchItem,
): number {
  const referenceTitles = buildSearchQueryCandidates(media);
  let score = scoreTitleSimilarity(referenceTitles, candidate.title);

  const expectedType = formatToExternalType(media.format);
  const candidateType = normalizeExternalType(candidate.type);
  if (expectedType !== 'UNKNOWN' && candidateType !== 'UNKNOWN') {
    if (expectedType === candidateType) {
      score += 20;
    } else if (expectedType === 'MOVIE' || candidateType === 'MOVIE') {
      score -= 45;
    } else {
      score -= 25;
    }
  }

  const expectedSeason = referenceTitles
    .map((title) => extractSeasonNumber(title))
    .find((season): season is number => season !== null);
  const candidateSeason = extractSeasonNumber(candidate.title);

  if (expectedSeason !== undefined) {
    if (candidateSeason === expectedSeason) {
      score += 25;
    } else {
      score -= 40;
    }
  } else if (candidateSeason !== null && candidateSeason > 1) {
    score -= 35;
  }

  return score;
}

/**
 * Ranks external search results by title similarity, format compatibility, and season coherence,
 * prioritizing any user-selected `overrideSlug` when present.
 */
export function selectBestExternalMatch(
  media: MediaItem,
  results: readonly ExternalSearchItem[],
  overrideSlug?: string | null,
): ExternalSearchItem | null {
  if (results.length === 0) {
    return null;
  }

  if (overrideSlug) {
    const manual = results.find((item) => item.slug === overrideSlug);
    if (manual) {
      return manual;
    }
  }

  const ranked: ExternalMatchResult[] = results.map((item) => ({
    item,
    score: scoreExternalMatchCandidate(media, item),
  }));

  ranked.sort((a, b) => b.score - a.score);
  return ranked[0]?.item ?? null;
}
