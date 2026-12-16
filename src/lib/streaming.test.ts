import { describe, expect, it } from 'vitest';
import type { StreamingLink } from '@/types/media';
import {
  buildSpanishSearchLinks,
  enrichAndSortStreamingLinks,
  localizeStreamingUrl,
} from './streaming';

describe('streaming spanish helpers', () => {
  it('localiza URLs de Crunchyroll a /es/ de forma segura e idempotente', () => {
    expect(
      localizeStreamingUrl('https://www.crunchyroll.com/series/GG5H5XQX4/frieren', 'Crunchyroll'),
    ).toBe('https://www.crunchyroll.com/es/series/GG5H5XQX4/frieren');

    expect(
      localizeStreamingUrl(
        'https://www.crunchyroll.com/es/series/GG5H5XQX4/frieren',
        'Crunchyroll',
      ),
    ).toBe('https://www.crunchyroll.com/es/series/GG5H5XQX4/frieren');

    expect(localizeStreamingUrl('https://www.netflix.com/title/81726714', 'Netflix')).toBe(
      'https://www.netflix.com/title/81726714',
    );
  });

  it('ordena primero plataformas ES / LATAM antes que Global / EN', () => {
    const links: StreamingLink[] = [
      {
        site: 'HIDIVE',
        url: 'https://www.hidive.com/tv/test',
        icon: null,
        color: null,
        isOfficial: true,
        source: 'ANILIST',
      },
      {
        site: 'Netflix',
        url: 'https://www.netflix.com/title/123',
        icon: null,
        color: null,
        isOfficial: true,
        source: 'ANILIST',
      },
      {
        site: 'Crunchyroll',
        url: 'https://www.crunchyroll.com/series/GY190DKQR',
        icon: null,
        color: null,
        isOfficial: true,
        source: 'ANILIST',
      },
    ];

    const sorted = enrichAndSortStreamingLinks(links);
    expect(sorted.map((item) => item.site)).toEqual(['Crunchyroll', 'Netflix', 'HIDIVE']);
    expect(sorted[0]?.regionLabel).toBe('ES / LATAM');
    expect(sorted[0]?.localizedUrl).toBe('https://www.crunchyroll.com/es/series/GY190DKQR');
    expect(sorted[2]?.regionLabel).toBe('Global / EN');
    expect(sorted[2]?.hasSpanishAvailability).toBe(false);
  });

  it('construye enlaces seguros de Buscar en español para Anime y Manga', () => {
    const animeLinks = buildSpanishSearchLinks('Sousou no Frieren', 'ANIME');
    expect(animeLinks.map((l) => l.site)).toEqual([
      'Crunchyroll ES',
      'Netflix',
      'Prime Video',
      'YouTube',
    ]);
    expect(animeLinks[0]?.url).toContain('crunchyroll.com/es/search?q=Sousou%20no%20Frieren');

    const mangaLinks = buildSpanishSearchLinks('Solo Leveling', 'MANGA');
    expect(mangaLinks.map((l) => l.site)).toEqual(['MANGA Plus', 'Amazon ES']);
  });
});
