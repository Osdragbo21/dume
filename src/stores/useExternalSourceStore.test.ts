import { beforeEach, describe, expect, it } from 'vitest';
import {
  buildSlugOverrideKey,
  isMixedContentRisk,
  normalizeExternalBaseUrl,
  resetExternalSourceStore,
  useExternalSourceStore,
} from './useExternalSourceStore';

describe('useExternalSourceStore', () => {
  beforeEach(() => {
    resetExternalSourceStore();
  });

  it('normaliza URLs válidas y rechaza protocolos inseguros o credenciales', () => {
    expect(normalizeExternalBaseUrl('  http://localhost:4000///  ')).toBe('http://localhost:4000');
    expect(normalizeExternalBaseUrl('https://sources.example.com/api/')).toBe(
      'https://sources.example.com/api',
    );
    expect(normalizeExternalBaseUrl('')).toBe('');
    expect(normalizeExternalBaseUrl('ftp://localhost:4000')).toBeNull();
    expect(normalizeExternalBaseUrl('javascript:alert(1)')).toBeNull();
    expect(normalizeExternalBaseUrl('http://user:pass@localhost:4000')).toBeNull();
  });

  it('detecta riesgo de Mixed Content solo bajo HTTPS y fuera de localhost/127.0.0.1', () => {
    expect(isMixedContentRisk('http://192.168.1.50:4000', 'https:')).toBe(true);
    expect(isMixedContentRisk('http://localhost:4000', 'https:')).toBe(false);
    expect(isMixedContentRisk('http://127.0.0.1:4000', 'https:')).toBe(false);
    expect(isMixedContentRisk('https://tunnel.trycloudflare.com', 'https:')).toBe(false);
    expect(isMixedContentRisk('http://192.168.1.50:4000', 'http:')).toBe(false);
  });

  it('gestiona preferredProvider, slugOverrides por mediaKey:provider y disconnect', () => {
    const store = useExternalSourceStore.getState();

    expect(store.setBaseUrl('http://localhost:4000/')).toBe(true);
    expect(useExternalSourceStore.getState().baseUrl).toBe('http://localhost:4000');

    expect(store.setBaseUrl('ftp://bad')).toBe(false);
    expect(useExternalSourceStore.getState().baseUrl).toBe('http://localhost:4000');

    store.setPreferredProvider('animeflv');
    store.setSlugOverride('ANIME:154587', 'animeflv', 'sousou-no-frieren-latino');

    const key = buildSlugOverrideKey('ANIME:154587', 'animeflv');
    expect(useExternalSourceStore.getState().preferredProvider).toBe('animeflv');
    expect(useExternalSourceStore.getState().slugOverrides[key]).toBe('sousou-no-frieren-latino');

    store.clearSlugOverride('ANIME:154587', 'animeflv');
    expect(useExternalSourceStore.getState().slugOverrides[key]).toBeUndefined();

    store.disconnect();
    expect(useExternalSourceStore.getState().baseUrl).toBe('');
  });
});
