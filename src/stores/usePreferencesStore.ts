import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { PWA_THEME_COLOR_DARK, PWA_THEME_COLOR_LIGHT } from '@/lib/pwaConfig';
import type {
  LibraryViewMode,
  ThemePreference,
  TitleLanguage,
  UserPreferences,
} from '@/types/library';

export const PREFERENCES_STORAGE_KEY = 'dume:preferences';

const THEME_CYCLE: readonly ThemePreference[] = ['dark', 'light', 'system'];

/** Resolves whether dark mode should be active for a given theme preference. */
export function resolveIsDark(theme: ThemePreference): boolean {
  if (theme === 'dark') return true;
  if (theme === 'light') return false;
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return true;
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

/** Applies the resolved theme class, color-scheme, and PWA theme-color to the document root. */
export function applyThemeToDocument(theme: ThemePreference): void {
  if (typeof document === 'undefined') return;
  const isDark = resolveIsDark(theme);
  const root = document.documentElement;
  root.classList.toggle('dark', isDark);
  root.style.colorScheme = isDark ? 'dark' : 'light';

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', isDark ? PWA_THEME_COLOR_DARK : PWA_THEME_COLOR_LIGHT);
  }
}

export interface PreferencesState extends UserPreferences {
  autoTranslateSynopsis: boolean;
  setTheme: (theme: ThemePreference) => void;
  cycleTheme: () => void;
  setTitleLanguage: (language: TitleLanguage) => void;
  setHideEpisodeSpoilers: (hide: boolean) => void;
  setDefaultLibraryView: (view: LibraryViewMode) => void;
  setAutoTranslateSynopsis: (enabled: boolean) => void;
  applyPreferences: (preferences: UserPreferences) => void;
}

export const usePreferencesStore = create<PreferencesState>()(
  persist(
    (set, get) => ({
      theme: 'dark',
      titleLanguage: 'romaji',
      hideEpisodeSpoilers: true,
      defaultLibraryView: 'grid',
      autoTranslateSynopsis: false,

      setTheme: (theme) => {
        applyThemeToDocument(theme);
        set({ theme });
      },

      cycleTheme: () => {
        const current = get().theme;
        const currentIndex = THEME_CYCLE.indexOf(current);
        const nextTheme = THEME_CYCLE[(currentIndex + 1) % THEME_CYCLE.length] ?? 'dark';
        applyThemeToDocument(nextTheme);
        set({ theme: nextTheme });
      },

      setTitleLanguage: (titleLanguage) => set({ titleLanguage }),

      setHideEpisodeSpoilers: (hideEpisodeSpoilers) => set({ hideEpisodeSpoilers }),

      setDefaultLibraryView: (defaultLibraryView) => set({ defaultLibraryView }),

      setAutoTranslateSynopsis: (autoTranslateSynopsis) => set({ autoTranslateSynopsis }),

      applyPreferences: (preferences) => {
        applyThemeToDocument(preferences.theme);
        set({
          theme: preferences.theme,
          titleLanguage: preferences.titleLanguage,
          hideEpisodeSpoilers: preferences.hideEpisodeSpoilers,
          defaultLibraryView: preferences.defaultLibraryView,
          autoTranslateSynopsis: preferences.autoTranslateSynopsis ?? false,
        });
      },
    }),
    {
      name: PREFERENCES_STORAGE_KEY,
      onRehydrateStorage: () => (state) => {
        if (state) {
          applyThemeToDocument(state.theme);
        }
      },
    },
  ),
);
