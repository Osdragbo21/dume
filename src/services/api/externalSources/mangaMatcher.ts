import type { ExternalMangaMatchResult, ExternalMangaSearchItem } from '@/types/externalSource';
import type { MediaItem } from '@/types/media';

const SPURIOUS_MANGA_TERMS = [
  'doujinshi',
  'anthology',
  'antologia',
  'comic anthology',
  'official anthology',
  'light novel',
  'novela',
  'novel',
  'fan colored',
  'full color',
  'colored',
] as const;

export const MIN_MANGA_MATCH_SCORE = 0.35;

export function normalizeMangaTitle(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\p{L}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

export function buildMangaSearchQueryCandidates(media: MediaItem): string[] {
  const raw = [media.titles.romaji, media.titles.english, media.titles.native];
  const seen = new Set<string>();
  const unique: string[] = [];

  for (const title of raw) {
    const trimmed = title?.trim();
    if (!trimmed) {
      continue;
    }
    const key = trimmed.toLowerCase();
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    unique.push(trimmed);
  }

  return unique;
}

function getBigrams(value: string): Set<string> {
  const bigrams = new Set<string>();
  for (let idx = 0; idx < value.length - 1; idx += 1) {
    bigrams.add(value.slice(idx, idx + 2));
  }
  return bigrams;
}

function diceSimilarity(a: string, b: string): number {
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

function jaccardSimilarity(a: string, b: string): number {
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

function computeTitlePairScore(reference: string, candidate: string): number {
  if (!reference || !candidate) {
    return 0;
  }
  if (reference === candidate) {
    return 1.25;
  }
  const dice = diceSimilarity(reference, candidate);
  const jaccard = jaccardSimilarity(reference, candidate);
  return dice * 0.6 + jaccard * 0.4;
}

export function scoreMangaCandidate(media: MediaItem, candidate: ExternalMangaSearchItem): number {
  const normalizedRefs = buildMangaSearchQueryCandidates(media)
    .map(normalizeMangaTitle)
    .filter(Boolean);
  const normalizedCandidates = [candidate.title, ...(candidate.altTitles ?? [])]
    .map(normalizeMangaTitle)
    .filter(Boolean);

  if (normalizedRefs.length === 0 || normalizedCandidates.length === 0) {
    return 0;
  }

  let bestScore = 0;
  for (const ref of normalizedRefs) {
    for (const cand of normalizedCandidates) {
      const pairScore = computeTitlePairScore(ref, cand);
      if (pairScore > bestScore) {
        bestScore = pairScore;
      }
    }
  }

  const normalizedType = normalizeMangaTitle(candidate.type);
  const origin = media.countryOfOrigin?.trim().toUpperCase();
  if (normalizedType === 'manga') {
    bestScore += 0.12;
  } else if (
    (origin === 'KR' && normalizedType === 'manhwa') ||
    (origin === 'CN' && normalizedType === 'manhua')
  ) {
    bestScore += 0.12;
  } else if (normalizedType === 'novel' || normalizedType === 'light novel') {
    bestScore -= 0.45;
  }

  const combinedRefText = normalizedRefs.join(' ');
  const combinedCandidateText = normalizeMangaTitle(
    `${candidate.title} ${(candidate.altTitles ?? []).join(' ')} ${candidate.type}`,
  );

  for (const term of SPURIOUS_MANGA_TERMS) {
    const pattern = new RegExp(`\\b${term}\\b`, 'i');
    if (pattern.test(combinedCandidateText) && !pattern.test(combinedRefText)) {
      bestScore -= 0.4;
      break;
    }
  }

  return bestScore;
}

export function rankExternalMangaMatches(
  media: MediaItem,
  results: readonly ExternalMangaSearchItem[],
): ExternalMangaMatchResult[] {
  return results
    .map((item) => ({ item, score: scoreMangaCandidate(media, item) }))
    .sort((a, b) => b.score - a.score);
}

export function selectBestExternalMangaMatch(
  media: MediaItem,
  results: readonly ExternalMangaSearchItem[],
  overrideSlug?: string | null,
): ExternalMangaSearchItem | null {
  if (results.length === 0) {
    return null;
  }

  if (overrideSlug) {
    const matchedOverride = results.find((item) => item.slug === overrideSlug);
    if (matchedOverride) {
      return matchedOverride;
    }
  }

  const ranked = rankExternalMangaMatches(media, results);
  const best = ranked[0];
  if (!best || best.score < MIN_MANGA_MATCH_SCORE) {
    return null;
  }

  return best.item;
}
