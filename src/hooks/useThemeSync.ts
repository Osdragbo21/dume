import { useEffect } from 'react';
import { applyThemeToDocument, usePreferencesStore } from '@/stores/usePreferencesStore';

/**
 * Keeps the DOM `.dark` class synchronized with the user's theme preference
 * and listens to OS color-scheme changes when `theme === 'system'`.
 */
export function useThemeSync(): void {
  const theme = usePreferencesStore((state) => state.theme);

  useEffect(() => {
    applyThemeToDocument(theme);

    if (theme !== 'system' || typeof window.matchMedia !== 'function') {
      return;
    }

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (): void => {
      applyThemeToDocument('system');
    };

    mediaQuery.addEventListener('change', handleChange);
    return () => {
      mediaQuery.removeEventListener('change', handleChange);
    };
  }, [theme]);
}
