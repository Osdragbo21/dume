import { beforeEach, describe, expect, it } from 'vitest';
import { PREFERENCES_STORAGE_KEY, resolveIsDark, usePreferencesStore } from './usePreferencesStore';

describe('usePreferencesStore', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.className = '';
    document.documentElement.style.colorScheme = '';
    usePreferencesStore.setState({
      theme: 'dark',
      titleLanguage: 'romaji',
      hideEpisodeSpoilers: true,
      defaultLibraryView: 'grid',
      autoTranslateSynopsis: false,
      familyFriendly: false,
    });
  });

  it('defaults to dark theme and toggles .dark class on documentElement', () => {
    expect(usePreferencesStore.getState().theme).toBe('dark');
    expect(resolveIsDark('dark')).toBe(true);

    usePreferencesStore.getState().setTheme('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(document.documentElement.style.colorScheme).toBe('light');

    usePreferencesStore.getState().setTheme('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.documentElement.style.colorScheme).toBe('dark');
  });

  it('persists JSON under dume:preferences with state.theme matching index.html anti-FOUC script', () => {
    usePreferencesStore.getState().setTheme('light');

    const raw = localStorage.getItem(PREFERENCES_STORAGE_KEY);
    expect(raw).not.toBeNull();

    const parsed = JSON.parse(raw as string) as {
      state?: { theme?: string };
      version?: number;
    };

    expect(parsed.state?.theme).toBe('light');
  });

  it('cycles through dark -> light -> system -> dark', () => {
    usePreferencesStore.getState().cycleTheme();
    expect(usePreferencesStore.getState().theme).toBe('light');

    usePreferencesStore.getState().cycleTheme();
    expect(usePreferencesStore.getState().theme).toBe('system');

    usePreferencesStore.getState().cycleTheme();
    expect(usePreferencesStore.getState().theme).toBe('dark');
  });

  it('defaults familyFriendly to false and toggles it cleanly', () => {
    expect(usePreferencesStore.getState().familyFriendly).toBe(false);

    usePreferencesStore.getState().setFamilyFriendly(true);
    expect(usePreferencesStore.getState().familyFriendly).toBe(true);

    const raw = localStorage.getItem(PREFERENCES_STORAGE_KEY);
    expect(raw).not.toBeNull();
    const parsed = JSON.parse(raw as string) as { state?: { familyFriendly?: boolean } };
    expect(parsed.state?.familyFriendly).toBe(true);
  });
});
