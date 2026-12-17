import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getExternalSourcePresets,
  normalizeExternalBaseUrl,
  resolveExternalSourceTimeoutMs,
} from '@/config/externalSourcePresets';
import {
  EXTERNAL_SOURCE_STORAGE_KEY,
  buildSlugOverrideKey,
  resetExternalSourceStore,
  resolveHydratedMode,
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
});
