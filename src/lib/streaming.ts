import type { MediaCategory, StreamingLink } from '@/types/media';

export type StreamingRegionBadge = 'ES / LATAM' | 'Global / EN';

export interface EnhancedStreamingLink extends StreamingLink {
  localizedUrl: string;
  regionLabel: StreamingRegionBadge;
  hasSpanishAvailability: boolean;
  priority: number;
}

export interface SpanishSearchLink {
  site: string;
  url: string;
}

interface PlatformProfile {
  matchers: readonly string[];
  priority: number;
  hasSpanishAvailability: boolean;
}

const PLATFORM_PROFILES: readonly PlatformProfile[] = [
  { matchers: ['crunchyroll'], priority: 100, hasSpanishAvailability: true },
  { matchers: ['netflix'], priority: 95, hasSpanishAvailability: true },
  { matchers: ['manga plus', 'mangaplus'], priority: 94, hasSpanishAvailability: true },
  {
    matchers: ['prime video', 'amazon prime video', 'amazon'],
    priority: 90,
    hasSpanishAvailability: true,
  },
  { matchers: ['disney+', 'disney plus'], priority: 88, hasSpanishAvailability: true },
  { matchers: ['anime onegai'], priority: 86, hasSpanishAvailability: true },
  { matchers: ['max', 'hbo max'], priority: 84, hasSpanishAvailability: true },
  { matchers: ['star+'], priority: 82, hasSpanishAvailability: true },
  { matchers: ['bilibili', 'bilibili tv'], priority: 78, hasSpanishAvailability: true },
  { matchers: ['youtube'], priority: 74, hasSpanishAvailability: true },
  { matchers: ['pluto tv', 'tubi tv', 'viki'], priority: 70, hasSpanishAvailability: true },
  { matchers: ['hidive'], priority: 40, hasSpanishAvailability: false },
  { matchers: ['hulu'], priority: 35, hasSpanishAvailability: false },
  { matchers: ['funimation'], priority: 30, hasSpanishAvailability: false },
  {
    matchers: ['viz', 'kodansha', 'kmanga', 'yen press'],
    priority: 25,
    hasSpanishAvailability: false,
  },
];

const CRUNCHYROLL_LOCALE_RE = /^\/(?:es|es-es|es-419|en|pt|pt-br|fr|de|it|ru|ar)(?:\/|$)/i;

function resolvePlatformProfile(site: string): PlatformProfile | null {
  const normalized = site.trim().toLowerCase();
  for (const profile of PLATFORM_PROFILES) {
    if (
      profile.matchers.some(
        (matcher) =>
          normalized === matcher ||
          normalized.startsWith(`${matcher} `) ||
          normalized.startsWith(`${matcher}+`),
      )
    ) {
      return profile;
    }
  }
  return null;
}

/**
 * Deterministically localizes supported streaming URLs to Spanish routes without altering IDs.
 */
export function localizeStreamingUrl(rawUrl: string, site: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return rawUrl;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return trimmed;
  }

  const host = parsed.hostname.toLowerCase();
  const siteLower = site.trim().toLowerCase();

  if (
    (host.endsWith('crunchyroll.com') || siteLower.includes('crunchyroll')) &&
    (parsed.pathname.startsWith('/series/') || parsed.pathname.startsWith('/watch/')) &&
    !CRUNCHYROLL_LOCALE_RE.test(parsed.pathname)
  ) {
    parsed.pathname = `/es${parsed.pathname}`;
    return parsed.toString();
  }

  return trimmed;
}

/**
 * Sorts streaming/reading links prioritizing platforms with strong Spanish / LATAM availability,
 * attaches region labels, and localizes supported URLs.
 */
export function enrichAndSortStreamingLinks(
  links: readonly StreamingLink[],
): EnhancedStreamingLink[] {
  return links
    .map((link, originalIndex) => {
      const profile = resolvePlatformProfile(link.site);
      const hasSpanishAvailability = profile?.hasSpanishAvailability ?? false;
      const priority = profile?.priority ?? 10;

      return {
        ...link,
        localizedUrl: localizeStreamingUrl(link.url, link.site),
        regionLabel: hasSpanishAvailability ? ('ES / LATAM' as const) : ('Global / EN' as const),
        hasSpanishAvailability,
        priority,
        originalIndex,
      };
    })
    .sort((a, b) => {
      if (a.hasSpanishAvailability !== b.hasSpanishAvailability) {
        return a.hasSpanishAvailability ? -1 : 1;
      }
      const priorityDiff = b.priority - a.priority;
      if (priorityDiff !== 0) {
        return priorityDiff;
      }
      return a.originalIndex - b.originalIndex;
    })
    .map((entry) => ({
      site: entry.site,
      url: entry.url,
      icon: entry.icon,
      color: entry.color,
      isOfficial: entry.isOfficial,
      source: entry.source,
      localizedUrl: entry.localizedUrl,
      regionLabel: entry.regionLabel,
      hasSpanishAvailability: entry.hasSpanishAvailability,
      priority: entry.priority,
    }));
}

/**
 * Generates safe external search shortcuts in Spanish when AniList provides no official ES links.
 */
export function buildSpanishSearchLinks(
  title: string,
  category: MediaCategory,
): SpanishSearchLink[] {
  const trimmed = title.trim();
  if (!trimmed) {
    return [];
  }

  const encoded = encodeURIComponent(trimmed);

  if (category === 'MANGA') {
    return [
      {
        site: 'MANGA Plus',
        url: `https://mangaplus.shueisha.co.jp/search_result?keyword=${encoded}`,
      },
      {
        site: 'Amazon ES',
        url: `https://www.amazon.es/s?k=${encoded}+manga`,
      },
    ];
  }

  return [
    {
      site: 'Crunchyroll ES',
      url: `https://www.crunchyroll.com/es/search?q=${encoded}`,
    },
    {
      site: 'Netflix',
      url: `https://www.netflix.com/search?q=${encoded}`,
    },
    {
      site: 'Prime Video',
      url: `https://www.primevideo.com/search/ref=atv_nb_sr?phrase=${encoded}`,
    },
    {
      site: 'YouTube',
      url: `https://www.youtube.com/results?search_query=${encoded}`,
    },
  ];
}
