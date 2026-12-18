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

export interface PreferencesMutationPayload {
  preferences: UserPreferences;
  updatedAt: string;
}

type PreferencesMutationListener = (payload: PreferencesMutationPayload) => void;

const localPreferencesListeners = new Set<PreferencesMutationListener>();

export function subscribePreferencesLocalMutations(
  listener: PreferencesMutationListener,
): () => void {
  localPreferencesListeners.add(listener);
  return () => {
    localPreferencesListeners.delete(listener);
  };
}

export function extractUserPreferences(
  state: Pick<
    PreferencesState,
    | 'theme'
    | 'titleLanguage'
    | 'hideEpisodeSpoilers'
    | 'defaultLibraryView'
    | 'autoTranslateSynopsis'
    | 'familyFriendly'
  >,
): UserPreferences {
  return {
    theme: state.theme,
    titleLanguage: state.titleLanguage,
    hideEpisodeSpoilers: state.hideEpisodeSpoilers,
    defaultLibraryView: state.defaultLibraryView,
    autoTranslateSynopsis: state.autoTranslateSynopsis,
    familyFriendly: state.familyFriendly,
  };
}

function emitPreferencesLocalMutation(preferences: UserPreferences, updatedAt: string): void {
  if (localPreferencesListeners.size === 0) {
    return;
  }
  const payload = { preferences, updatedAt };
  for (const listener of localPreferencesListeners) {
    listener(payload);
  }
}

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
  familyFriendly: boolean;
  preferencesUpdatedAt: string | null;
  setTheme: (theme: ThemePreference) => void;
  cycleTheme: () => void;
  setTitleLanguage: (language: TitleLanguage) => void;
  setHideEpisodeSpoilers: (hide: boolean) => void;
  setDefaultLibraryView: (view: LibraryViewMode) => void;
  setAutoTranslateSynopsis: (enabled: boolean) => void;
  setFamilyFriendly: (enabled: boolean) => void;
  applyPreferences: (preferences: UserPreferences) => void;
  applySyncedPreferences: (preferences: UserPreferences, updatedAt: string) => void;
}

export const usePreferencesStore = create<PreferencesState>()(
  persist(
    (set, get) => {
      const commitLocalChange = (patch: Partial<UserPreferences>): void => {
        const updatedAt = new Date().toISOString();
        const nextPrefs: UserPreferences = {
          ...extractUserPreferences(get()),
          ...patch,
        };
        set({
          ...patch,
          preferencesUpdatedAt: updatedAt,
        });
        emitPreferencesLocalMutation(nextPrefs, updatedAt);
      };

      return {
        theme: 'dark',
        titleLanguage: 'romaji',
        hideEpisodeSpoilers: true,
        defaultLibraryView: 'grid',
        autoTranslateSynopsis: false,
        familyFriendly: false,
        preferencesUpdatedAt: null,

        setTheme: (theme) => {
          applyThemeToDocument(theme);
          commitLocalChange({ theme });
        },

        cycleTheme: () => {
          const current = get().theme;
          const currentIndex = THEME_CYCLE.indexOf(current);
          const nextTheme = THEME_CYCLE[(currentIndex + 1) % THEME_CYCLE.length] ?? 'dark';
          applyThemeToDocument(nextTheme);
          commitLocalChange({ theme: nextTheme });
        },

        setTitleLanguage: (titleLanguage) => commitLocalChange({ titleLanguage }),

        setHideEpisodeSpoilers: (hideEpisodeSpoilers) => commitLocalChange({ hideEpisodeSpoilers }),

        setDefaultLibraryView: (defaultLibraryView) => commitLocalChange({ defaultLibraryView }),

        setAutoTranslateSynopsis: (autoTranslateSynopsis) =>
          commitLocalChange({ autoTranslateSynopsis }),

        setFamilyFriendly: (familyFriendly) => commitLocalChange({ familyFriendly }),

        applyPreferences: (preferences) => {
          applyThemeToDocument(preferences.theme);
          commitLocalChange({
            theme: preferences.theme,
            titleLanguage: preferences.titleLanguage,
            hideEpisodeSpoilers: preferences.hideEpisodeSpoilers,
            defaultLibraryView: preferences.defaultLibraryView,
            autoTranslateSynopsis: preferences.autoTranslateSynopsis ?? false,
            familyFriendly: preferences.familyFriendly ?? false,
          });
        },

        applySyncedPreferences: (preferences, updatedAt) => {
          applyThemeToDocument(preferences.theme);
          set({
            theme: preferences.theme,
            titleLanguage: preferences.titleLanguage,
            hideEpisodeSpoilers: preferences.hideEpisodeSpoilers,
            defaultLibraryView: preferences.defaultLibraryView,
            autoTranslateSynopsis: preferences.autoTranslateSynopsis ?? false,
            familyFriendly: preferences.familyFriendly ?? false,
            preferencesUpdatedAt: updatedAt,
          });
        },
      };
    },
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
