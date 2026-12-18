import { describe, expect, it } from 'vitest';
import type { MediaItem } from '@/types/media';
import { buildMangaSearchQueryCandidates, selectBestExternalMangaMatch } from './mangaMatcher';

function makeMangaMedia(overrides: Partial<MediaItem> = {}): MediaItem {
  return {
    key: 'MANGA:30011',
    anilistId: 30011,
    malId: 11,
    category: 'MANGA',
    countryOfOrigin: 'JP',
    format: 'MANGA',
    releaseStatus: 'FINISHED',
    titles: {
      romaji: 'Naruto',
      english: 'Naruto',
      native: 'NARUTO -ナルト-',
    },
    synopsis: null,
    coverImage: { large: '', extraLarge: '', accentColor: null },
    bannerImage: null,
    genres: ['Action', 'Adventure'],
    averageScore: 81,
    season: null,
    seasonYear: null,
    totalEpisodes: null,
    totalChapters: 700,
    totalVolumes: 72,
    nextAiring: null,
    streamingLinks: [],
    ...overrides,
  };
}

describe('mangaMatcher', () => {
  it('genera candidatos únicos desde romaji, english y native', () => {
    expect(buildMangaSearchQueryCandidates(makeMangaMedia())).toEqual([
      'Naruto',
      'NARUTO -ナルト-',
    ]);
  });

  it('prioriza coincidencia exacta y type Manga penalizando Novela, Doujinshi, Anthology y Fan Colored', () => {
    const media = makeMangaMedia({
      titles: { romaji: 'Sousou no Frieren', english: 'Frieren', native: null },
    });

    const match = selectBestExternalMangaMatch(media, [
      {
        slug: 'frieren-novel',
        title: 'Sousou no Frieren (Light Novel)',
        type: 'Novel',
        coverUrl: null,
        provider: 'mangadex',
      },
      {
        slug: 'frieren-doujin',
        title: 'Sousou no Frieren Doujinshi',
        type: 'Manga',
        coverUrl: null,
        provider: 'mangadex',
      },
      {
        slug: 'frieren-anthology',
        title: 'Sousou no Frieren Comic Anthology',
        type: 'Manga',
        coverUrl: null,
        provider: 'mangadex',
      },
      {
        slug: 'frieren-colored',
        title: 'Sousou no Frieren (Fan Colored)',
        type: 'Manga',
        coverUrl: null,
        provider: 'mangadex',
      },
      {
        slug: 'frieren-main',
        title: 'Sousou no Frieren',
        type: 'Manga',
        coverUrl: null,
        provider: 'mangadex',
      },
    ]);

    expect(match?.slug).toBe('frieren-main');
  });

  it('respeta overrideSlug cuando existe y retorna null si ningún resultado supera el umbral', () => {
    const media = makeMangaMedia();
    const results = [
      {
        slug: 'otro-id',
        title: 'Totally Unrelated Series',
        type: 'Manga',
        coverUrl: null,
        provider: 'mangadex',
      },
    ];

    expect(selectBestExternalMangaMatch(media, results)).toBeNull();
    expect(selectBestExternalMangaMatch(media, results, 'otro-id')?.slug).toBe('otro-id');
  });
});
