import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getExternalSourcePresets,
  normalizeExternalBaseUrl,
  resolveExternalSourceTimeoutMs,
} from '@/config/externalSourcePresets';
import {
  EXTERNAL_SOURCE_STORAGE_KEY,
  MAX_EMBED_SANDBOX_SERVERS,
  MAX_MANGA_MEDIA_PREFS,
  MAX_MEDIA_PLAYBACK_PREFS,
  buildSlugOverrideKey,
  normalizeServerSandboxKey,
  resetExternalSourceStore,
  resolveHydratedMode,
  sanitizeEmbedSandboxByServer,
  sanitizeMangaPrefsByMedia,
  sanitizeMediaPlaybackPrefs,
  useExternalSourceStore,
} from './useExternalSourceStore';

describe('useExternalSourceStore & externalSourcePresets', () => {
  beforeEach(() => {
    resetExternalSourceStore();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    resetExternalSourceStore();
  });

  it('normaliza URLs de presets y rechaza protocolos inseguros o credenciales', () => {
    expect(normalizeExternalBaseUrl('  http://localhost:4000///  ')).toBe('http://localhost:4000');
    expect(normalizeExternalBaseUrl('https://sources.example.com/api/')).toBe(
      'https://sources.example.com/api',
    );
    expect(normalizeExternalBaseUrl('')).toBe('');
    expect(normalizeExternalBaseUrl('ftp://localhost:4000')).toBeNull();
    expect(normalizeExternalBaseUrl('javascript:alert(1)')).toBeNull();
    expect(normalizeExternalBaseUrl('http://user:pass@localhost:4000')).toBeNull();

    const presets = getExternalSourcePresets({
      VITE_EXTERNAL_CLOUD_URL: 'https://dume-cloud.onrender.com/',
      VITE_EXTERNAL_LOCAL_URL: 'https://pc-local.ts.net///',
    });
    expect(presets).toEqual({
      cloud: 'https://dume-cloud.onrender.com',
      local: 'https://pc-local.ts.net',
    });
    expect(resolveExternalSourceTimeoutMs('cloud')).toBe(45_000);
    expect(resolveExternalSourceTimeoutMs('local')).toBe(10_000);
  });

  it('cambia entre mode off/cloud/local, deriva baseUrl sin persistirla y gestiona slugOverrides', () => {
    vi.stubEnv('VITE_EXTERNAL_CLOUD_URL', 'https://dume-cloud.onrender.com/');
    vi.stubEnv('VITE_EXTERNAL_LOCAL_URL', 'https://pc-local.ts.net/');

    const store = useExternalSourceStore.getState();

    expect(store.setMode('local')).toBe(true);
    expect(useExternalSourceStore.getState().mode).toBe('local');
    expect(useExternalSourceStore.getState().baseUrl).toBe('https://pc-local.ts.net');

    const persistedRaw = window.localStorage.getItem(EXTERNAL_SOURCE_STORAGE_KEY);
    expect(persistedRaw).not.toBeNull();
    const persistedJson = JSON.parse(persistedRaw!) as { state: Record<string, unknown> };
    expect(persistedJson.state.mode).toBe('local');
    expect('baseUrl' in persistedJson.state).toBe(false);

    expect(store.setMode('cloud')).toBe(true);
    expect(useExternalSourceStore.getState().mode).toBe('cloud');
    expect(useExternalSourceStore.getState().baseUrl).toBe('https://dume-cloud.onrender.com');

    store.setPreferredProvider('animeflv');
    store.setSlugOverride('ANIME:154587', 'animeflv', 'sousou-no-frieren-latino');
    const key = buildSlugOverrideKey('ANIME:154587', 'animeflv');
    expect(useExternalSourceStore.getState().slugOverrides[key]).toBe('sousou-no-frieren-latino');

    store.clearSlugOverride('ANIME:154587', 'animeflv');
    expect(useExternalSourceStore.getState().slugOverrides[key]).toBeUndefined();

    store.disconnect();
    expect(useExternalSourceStore.getState().mode).toBe('off');
    expect(useExternalSourceStore.getState().baseUrl).toBe('');
  });

  it('retorna false al intentar activar un modo sin variable de entorno y migra estado v1 legado', () => {
    vi.stubEnv('VITE_EXTERNAL_CLOUD_URL', 'https://dume-cloud.onrender.com');
    vi.stubEnv('VITE_EXTERNAL_LOCAL_URL', '');

    expect(useExternalSourceStore.getState().setMode('local')).toBe(false);
    expect(useExternalSourceStore.getState().mode).toBe('off');

    const presets = {
      cloud: 'https://dume-cloud.onrender.com',
      local: 'https://pc-local.ts.net',
    };

    expect(resolveHydratedMode({ baseUrl: 'https://dume-cloud.onrender.com/' }, presets)).toEqual({
      mode: 'cloud',
      baseUrl: 'https://dume-cloud.onrender.com',
    });

    expect(resolveHydratedMode({ baseUrl: 'https://desconocido.test' }, presets)).toEqual({
      mode: 'off',
      baseUrl: '',
    });

    expect(resolveHydratedMode({ mode: 'local' }, { cloud: presets.cloud, local: '' })).toEqual({
      mode: 'off',
      baseUrl: '',
    });
  });

  it('persiste mediaPlaybackPrefs por mediaKey con límite acotado y saneamiento al hidratar', () => {
    const store = useExternalSourceStore.getState();

    store.setMediaPlaybackPref('ANIME:154587', { provider: 'animeflv', language: 'DUB' });
    store.setMediaPlaybackPref('ANIME:154587', { provider: 'tioanime' });

    expect(useExternalSourceStore.getState().mediaPlaybackPrefs['ANIME:154587']).toEqual({
      provider: 'tioanime',
      language: 'DUB',
    });

    const persistedRaw = window.localStorage.getItem(EXTERNAL_SOURCE_STORAGE_KEY);
    const persistedJson = JSON.parse(persistedRaw!) as {
      state: { mediaPlaybackPrefs?: Record<string, unknown> };
    };
    expect(persistedJson.state.mediaPlaybackPrefs?.['ANIME:154587']).toEqual({
      provider: 'tioanime',
      language: 'DUB',
    });

    for (let i = 0; i < MAX_MEDIA_PLAYBACK_PREFS + 10; i += 1) {
      store.setMediaPlaybackPref(`ANIME:${1000 + i}`, { provider: 'tioanime' });
    }
    const keys = Object.keys(useExternalSourceStore.getState().mediaPlaybackPrefs);
    expect(keys).toHaveLength(MAX_MEDIA_PLAYBACK_PREFS);
    expect(useExternalSourceStore.getState().mediaPlaybackPrefs['ANIME:154587']).toBeUndefined();
    expect(useExternalSourceStore.getState().mediaPlaybackPrefs['ANIME:1000']).toBeUndefined();
    expect(
      useExternalSourceStore.getState().mediaPlaybackPrefs[
        `ANIME:${1000 + MAX_MEDIA_PLAYBACK_PREFS + 9}`
      ],
    ).toEqual({
      provider: 'tioanime',
    });

    // Re-tocar una clave existente la mueve al final (LRU) y no es desalojada al añadir otra
    store.setMediaPlaybackPref('ANIME:1010', { language: 'DUB' });
    store.setMediaPlaybackPref('ANIME:9999', { provider: 'animeflv' });
    expect(useExternalSourceStore.getState().mediaPlaybackPrefs['ANIME:1010']).toEqual({
      provider: 'tioanime',
      language: 'DUB',
    });
    expect(useExternalSourceStore.getState().mediaPlaybackPrefs['ANIME:1011']).toBeUndefined();

    expect(
      sanitizeMediaPlaybackPrefs({
        'ANIME:1': { provider: ' AnimeFLV ', language: 'DUB' },
        'ANIME:2': { provider: '', language: 'INVALID' },
      }),
    ).toEqual({
      'ANIME:1': { provider: 'animeflv', language: 'DUB' },
    });
  });

  it('gestiona embedSandboxByServer por servidor normalizado (con fallback a hostname), límite 50 y limpieza al reiniciar', () => {
    const store = useExternalSourceStore.getState();
    expect(store.embedSandboxByServer).toEqual({});

    expect(normalizeServerSandboxKey('  DoodStream  ')).toBe('doodstream');
    expect(normalizeServerSandboxKey('   ', 'https://www.FileMoon.sx/e/abc')).toBe('filemoon.sx');

    store.setServerEmbedSandbox('DoodStream', false);
    store.setServerEmbedSandbox('   ', false, 'https://www.ok.ru/videoembed/123');
    expect(useExternalSourceStore.getState().embedSandboxByServer).toEqual({
      doodstream: false,
      'ok.ru': false,
    });

    const persistedRaw = window.localStorage.getItem(EXTERNAL_SOURCE_STORAGE_KEY);
    expect(persistedRaw).not.toBeNull();
    const persistedJson = JSON.parse(persistedRaw!) as {
      state: Record<string, unknown>;
    };
    expect('embedSandboxEnabled' in persistedJson.state).toBe(false);
    expect(persistedJson.state.embedSandboxByServer).toEqual({
      doodstream: false,
      'ok.ru': false,
    });

    for (let i = 0; i < MAX_EMBED_SANDBOX_SERVERS + 5; i += 1) {
      store.setServerEmbedSandbox(`server-${i}`, i % 2 === 0);
    }
    expect(Object.keys(useExternalSourceStore.getState().embedSandboxByServer)).toHaveLength(
      MAX_EMBED_SANDBOX_SERVERS,
    );
    expect(useExternalSourceStore.getState().embedSandboxByServer.doodstream).toBeUndefined();

    expect(
      sanitizeEmbedSandboxByServer({
        ' YourUpload ': false,
        invalid: 'not-bool',
        '   ': true,
      }),
    ).toEqual({
      yourupload: false,
    });

    resetExternalSourceStore();
    expect(useExternalSourceStore.getState().embedSandboxByServer).toEqual({});
  });

  it('persiste preferencias de manga y aísla linkedByProvider por proveedor con límite LRU de 100', () => {
    const store = useExternalSourceStore.getState();

    expect(store.preferredMangaProvider).toBe('mangadex');
    expect(store.mangaReadingMode).toBe('cascade');
    expect(store.mangaFitMode).toBe('width');

    store.setAvailableMangaProviders([
      { id: 'mangadex', name: 'MangaDex', languages: ['es-la', 'en'] },
      { id: 'novelcool', name: 'NovelCool', languages: ['es-la', 'es'] },
    ]);
    store.setPreferredMangaProvider('novelcool');
    store.setMangaReadingMode('single');
    store.setMangaFitMode('contain');
    store.setMangaMediaPref('MANGA:30011', { provider: 'mangadex', lang: 'es-la' });
    store.setMangaLinkedOverride('MANGA:30011', 'mangadex', {
      slug: 'uuid-mangadex',
      title: 'Naruto DX',
    });
    store.setMangaLinkedOverride('MANGA:30011', 'novelcool', {
      slug: 'slug-novelcool',
      title: 'Naruto NC',
    });

    const pref = useExternalSourceStore.getState().mangaPrefsByMedia['MANGA:30011'];
    expect(pref?.linkedByProvider).toEqual({
      mangadex: { slug: 'uuid-mangadex', title: 'Naruto DX' },
      novelcool: { slug: 'slug-novelcool', title: 'Naruto NC' },
    });

    store.clearMangaLinkedOverride('MANGA:30011', 'mangadex');
    expect(
      useExternalSourceStore.getState().mangaPrefsByMedia['MANGA:30011']?.linkedByProvider,
    ).toEqual({
      novelcool: { slug: 'slug-novelcool', title: 'Naruto NC' },
    });

    for (let i = 0; i < MAX_MANGA_MEDIA_PREFS + 5; i += 1) {
      store.setMangaMediaPref(`MANGA:${5000 + i}`, { provider: 'novelcool' });
    }
    expect(Object.keys(useExternalSourceStore.getState().mangaPrefsByMedia)).toHaveLength(
      MAX_MANGA_MEDIA_PREFS,
    );

    expect(
      sanitizeMangaPrefsByMedia({
        'MANGA:1': {
          provider: ' MangaDex ',
          lang: 'ES-LA',
          linkedByProvider: {
            MangaDex: { slug: 'uuid-1', title: 'One' },
            invalid: { slug: '', title: 'Missing' },
          },
        },
      }),
    ).toEqual({
      'MANGA:1': {
        provider: 'mangadex',
        lang: 'es-la',
        linkedByProvider: {
          mangadex: { slug: 'uuid-1', title: 'One' },
        },
      },
    });
  });
});
