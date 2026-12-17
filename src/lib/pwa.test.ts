import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { dumePwaManifest, dumeWorkboxRuntimeCaching } from './pwaConfig';

const ROOT_DIR = resolve(__dirname, '../..');

describe('PWA manifest, icons & Workbox runtime caching', () => {
  it('define manifiesto instalable completo y sus iconos PNG existen en public/icons/', () => {
    expect(dumePwaManifest.name).toBe('Dume — Anime, Donghua y Manga');
    expect(dumePwaManifest.short_name).toBe('Dume');
    expect(dumePwaManifest.display).toBe('standalone');
    expect(dumePwaManifest.start_url).toBe('/');

    const sizes = dumePwaManifest.icons.map((icon) => `${icon.sizes}:${icon.purpose}`);
    expect(sizes).toEqual(['192x192:any', '512x512:any', '512x512:maskable']);

    for (const icon of dumePwaManifest.icons) {
      const filePath = resolve(ROOT_DIR, 'public', icon.src.replace(/^\//, ''));
      expect(existsSync(filePath)).toBe(true);
      const buffer = readFileSync(filePath);
      expect(buffer.subarray(1, 4).toString('ascii')).toBe('PNG');
    }

    const appleTouchPath = resolve(ROOT_DIR, 'public/icons/apple-touch-icon.png');
    expect(existsSync(appleTouchPath)).toBe(true);
  });

  it('incluye metadatos PWA esenciales en index.html', () => {
    const html = readFileSync(resolve(ROOT_DIR, 'index.html'), 'utf-8');
    expect(html).toContain('<meta name="theme-color" content="#071117" />');
    expect(html).toContain('<meta name="mobile-web-app-capable" content="yes" />');
    expect(html).toContain('<meta name="apple-mobile-web-app-capable" content="yes" />');
    expect(html).toContain('<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />');
  });

  it('mantiene todas las APIs externas en NetworkOnly y configura CacheFirst seguro para imágenes', () => {
    const networkOnlyUrls = [
      'https://graphql.anilist.co',
      'https://api.jikan.moe/v4/anime/1/episodes',
      'https://ramenparados.com/wp-json/wp/v2/posts',
      'https://api.rss2json.com/v1/api.json?rss_url=test',
      'https://api.mymemory.translated.net/get?q=hello&langpair=en|es',
      'https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=es&dt=t&q=hello',
      'https://firestore.googleapis.com/google.firestore.v1.Firestore/Listen/channel',
      'https://identitytoolkit.googleapis.com/v1/accounts:signInWithIdp',
      'https://securetoken.googleapis.com/v1/token',
    ];

    for (const sampleUrl of networkOnlyUrls) {
      const matched = dumeWorkboxRuntimeCaching.filter((rule) => rule.urlPattern.test(sampleUrl));
      expect(matched.length).toBeGreaterThanOrEqual(1);
      for (const rule of matched) {
        expect(rule.handler).toBe('NetworkOnly');
      }
    }

    const imageSampleUrls = [
      'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/154587.jpg',
      'https://cdn.myanimelist.net/images/anime/1/1.jpg',
      'https://ramenparados.com/wp-content/uploads/2026/12/cover.jpg',
    ];

    for (const imageUrl of imageSampleUrls) {
      const rule = dumeWorkboxRuntimeCaching.find((entry) => entry.urlPattern.test(imageUrl));
      expect(rule).toBeDefined();
      expect(rule?.handler).toBe('CacheFirst');
      expect(rule?.options?.cacheableResponse?.statuses).toEqual([0, 200]);
      expect(rule?.options?.expiration?.purgeOnQuotaError).toBe(true);
      expect(rule?.options?.expiration?.maxEntries).toBe(120);
    }
  });
});
