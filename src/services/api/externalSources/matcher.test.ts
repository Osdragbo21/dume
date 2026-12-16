import { describe, expect, it } from 'vitest';
import type { ExternalSearchItem } from '@/types/externalSource';
import type { MediaItem } from '@/types/media';
import { selectBestExternalMatch } from './matcher';

function makeMedia(overrides: Partial<MediaItem> = {}): MediaItem {
  return {
    key: 'ANIME:154587',
    anilistId: 154587,
    malId: 52991,
    category: 'ANIME',
    countryOfOrigin: 'JP',
    format: 'TV',
    releaseStatus: 'FINISHED',
    titles: {
      romaji: 'Sousou no Frieren',
      english: "Frieren: Beyond Journey's End",
      native: '葬送のフリーレン',
    },
    synopsis: null,
    coverImage: {
      large: 'https://cdn.example.com/large.jpg',
      extraLarge: 'https://cdn.example.com/xl.jpg',
      accentColor: null,
    },
    bannerImage: null,
    genres: ['Fantasy'],
    averageScore: 91,
    season: 'FALL',
    seasonYear: 2023,
    totalEpisodes: 28,
    totalChapters: null,
    totalVolumes: null,
    nextAiring: null,
    streamingLinks: [],
    ...overrides,
  };
}

describe('externalSources matcher', () => {
  it('selecciona la coincidencia exacta evitando confundir temporadas posteriores o películas', () => {
    const media = makeMedia({
      titles: {
        romaji: 'Jujutsu Kaisen',
        english: 'Jujutsu Kaisen',
        native: null,
      },
      format: 'TV',
    });

    const results: ExternalSearchItem[] = [
      {
        slug: 'jujutsu-kaisen-season-2',
        title: 'Jujutsu Kaisen Season 2',
        type: 'TV',
        coverUrl: null,
        provider: 'tioanime',
      },
      {
        slug: 'jujutsu-kaisen-0-movie',
        title: 'Jujutsu Kaisen 0',
        type: 'Película',
        coverUrl: null,
        provider: 'tioanime',
      },
      {
        slug: 'jujutsu-kaisen',
        title: 'Jujutsu Kaisen',
        type: 'TV',
        coverUrl: null,
        provider: 'tioanime',
      },
    ];

    expect(selectBestExternalMatch(media, results)?.slug).toBe('jujutsu-kaisen');
  });

  it('elige la temporada 2 cuando el MediaItem corresponde a Season 2', () => {
    const media = makeMedia({
      titles: {
        romaji: 'Jujutsu Kaisen 2nd Season',
        english: 'Jujutsu Kaisen Season 2',
        native: null,
      },
      format: 'TV',
    });

    const results: ExternalSearchItem[] = [
      {
        slug: 'jujutsu-kaisen',
        title: 'Jujutsu Kaisen',
        type: 'TV',
        coverUrl: null,
        provider: 'animeflv',
      },
      {
        slug: 'jujutsu-kaisen-2nd-season',
        title: 'Jujutsu Kaisen 2nd Season',
        type: 'Anime',
        coverUrl: null,
        provider: 'animeflv',
      },
    ];

    expect(selectBestExternalMatch(media, results)?.slug).toBe('jujutsu-kaisen-2nd-season');
  });

  it('respeta overrideSlug manual cuando está presente en los resultados', () => {
    const media = makeMedia();
    const results: ExternalSearchItem[] = [
      {
        slug: 'sousou-no-frieren',
        title: 'Sousou no Frieren',
        type: 'TV',
        coverUrl: null,
        provider: 'tioanime',
      },
      {
        slug: 'frieren-latino-especial',
        title: 'Frieren Especial',
        type: 'OVA',
        coverUrl: null,
        provider: 'tioanime',
      },
    ];

    expect(selectBestExternalMatch(media, results, 'frieren-latino-especial')?.slug).toBe(
      'frieren-latino-especial',
    );
  });
});
