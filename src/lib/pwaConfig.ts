export const PWA_THEME_COLOR_DARK = '#071117';
export const PWA_THEME_COLOR_LIGHT = '#f1f8fa';

export const dumePwaManifest = {
  name: 'Dume — Anime, Donghua y Manga',
  short_name: 'Dume',
  description:
    'Tu espacio editorial local-first para seguir Anime, Donghua y Manga, consultar estrenos semanales y recibir novedades.',
  lang: 'es',
  start_url: '/',
  scope: '/',
  display: 'standalone' as const,
  background_color: PWA_THEME_COLOR_DARK,
  theme_color: PWA_THEME_COLOR_DARK,
  icons: [
    {
      src: '/icons/pwa-192x192.png',
      sizes: '192x192',
      type: 'image/png',
      purpose: 'any',
    },
    {
      src: '/icons/pwa-512x512.png',
      sizes: '512x512',
      type: 'image/png',
      purpose: 'any',
    },
    {
      src: '/icons/pwa-maskable-512x512.png',
      sizes: '512x512',
      type: 'image/png',
      purpose: 'maskable',
    },
  ],
};

/**
 * Workbox runtime caching rules:
 * - All data APIs (AniList GET/POST, Jikan v4, Ramen Para Dos WP REST, rss2json) stay strictly
 *   `NetworkOnly` so rate-limit headers (`X-RateLimit-Remaining`) and TanStack Query TTLs stay intact.
 * - Remote cover/news artwork uses a bounded `CacheFirst` policy with `[0, 200]` and quota pruning.
 */
export const dumeWorkboxRuntimeCaching = [
  {
    urlPattern: /^https:\/\/graphql\.anilist\.co(?:\/.*)?$/i,
    handler: 'NetworkOnly' as const,
    method: 'POST' as const,
  },
  {
    urlPattern: /^https:\/\/graphql\.anilist\.co(?:\/.*)?$/i,
    handler: 'NetworkOnly' as const,
    method: 'GET' as const,
  },
  {
    urlPattern: /^https:\/\/api\.jikan\.moe\/.*/i,
    handler: 'NetworkOnly' as const,
    method: 'GET' as const,
  },
  {
    urlPattern: /^https:\/\/ramenparados\.com\/wp-json\/.*/i,
    handler: 'NetworkOnly' as const,
    method: 'GET' as const,
  },
  {
    urlPattern: /^https:\/\/api\.rss2json\.com\/.*/i,
    handler: 'NetworkOnly' as const,
    method: 'GET' as const,
  },
  {
    urlPattern: /^https:\/\/api\.mymemory\.translated\.net\/.*/i,
    handler: 'NetworkOnly' as const,
    method: 'GET' as const,
  },
  {
    urlPattern: /^https:\/\/translate\.googleapis\.com\/.*/i,
    handler: 'NetworkOnly' as const,
    method: 'GET' as const,
  },
  {
    urlPattern:
      /^https:\/\/(?:firestore\.googleapis\.com|identitytoolkit\.googleapis\.com|securetoken\.googleapis\.com)(?:\/.*)?$/i,
    handler: 'NetworkOnly' as const,
    method: 'POST' as const,
  },
  {
    urlPattern:
      /^https:\/\/(?:firestore\.googleapis\.com|identitytoolkit\.googleapis\.com|securetoken\.googleapis\.com)(?:\/.*)?$/i,
    handler: 'NetworkOnly' as const,
    method: 'GET' as const,
  },
  {
    urlPattern:
      /^https:\/\/(?:s4\.anilist\.co|cdn\.myanimelist\.net)\/.*|^https:\/\/ramenparados\.com\/wp-content\/uploads\/.*/i,
    handler: 'CacheFirst' as const,
    options: {
      cacheName: 'dume-media-images',
      cacheableResponse: {
        statuses: [0, 200],
      },
      expiration: {
        maxEntries: 120,
        maxAgeSeconds: 60 * 60 * 24 * 14,
        purgeOnQuotaError: true,
      },
    },
  },
  {
    urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
    handler: 'StaleWhileRevalidate' as const,
    options: {
      cacheName: 'dume-google-fonts-css',
      cacheableResponse: {
        statuses: [0, 200],
      },
      expiration: {
        maxEntries: 10,
        maxAgeSeconds: 60 * 60 * 24 * 30,
        purgeOnQuotaError: true,
      },
    },
  },
  {
    urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
    handler: 'CacheFirst' as const,
    options: {
      cacheName: 'dume-google-fonts-files',
      cacheableResponse: {
        statuses: [0, 200],
      },
      expiration: {
        maxEntries: 20,
        maxAgeSeconds: 60 * 60 * 24 * 365,
        purgeOnQuotaError: true,
      },
    },
  },
];
