import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthServiceAdapter, AuthUser } from '@/services/authService';
import { useLibraryStore } from '@/stores/useLibraryStore';
import { configureAuthService, resetAuthService, useAuthStore } from './useAuthStore';

const TEST_USER: AuthUser = {
  uid: 'uid-123',
  displayName: 'Frieren',
  email: 'frieren@example.com',
  photoURL: 'https://lh3.googleusercontent.com/avatar.jpg',
};

describe('useAuthStore', () => {
  beforeEach(() => {
    useAuthStore.setState({
      user: null,
      isConfigured: false,
      isInitializing: false,
      isSigningIn: false,
      error: null,
    });
  });

  afterEach(() => {
    resetAuthService();
    vi.restoreAllMocks();
  });

  it('degrada limpiamente cuando Firebase no está configurado', () => {
    const adapter: AuthServiceAdapter = {
      isConfigured: () => false,
      subscribeToAuthState: vi.fn(),
      signInWithGoogle: vi.fn(),
      signOutUser: vi.fn(),
    };
    configureAuthService(adapter);

    const unsubscribe = useAuthStore.getState().initAuthListener();
    expect(useAuthStore.getState().isConfigured).toBe(false);
    expect(useAuthStore.getState().isInitializing).toBe(false);
    expect(useAuthStore.getState().user).toBeNull();
    unsubscribe();
  });

  it('suscribe a onAuthStateChanged, maneja inicio/cancelación y preserva biblioteca al cerrar sesión', async () => {
    let emitAuth: ((user: AuthUser | null) => void) | null = null;
    const unsubscribeMock = vi.fn();

    const adapter: AuthServiceAdapter = {
      isConfigured: () => true,
      subscribeToAuthState: (cb) => {
        emitAuth = cb;
        return unsubscribeMock;
      },
      signInWithGoogle: vi
        .fn()
        .mockResolvedValueOnce({ status: 'cancelled' })
        .mockResolvedValueOnce({ status: 'signed_in', user: TEST_USER }),
      signOutUser: vi.fn().mockResolvedValue(undefined),
    };
    configureAuthService(adapter);

    const stop = useAuthStore.getState().initAuthListener();
    expect(useAuthStore.getState().isInitializing).toBe(true);

    emitAuth!(null);
    expect(useAuthStore.getState().isInitializing).toBe(false);
    expect(useAuthStore.getState().user).toBeNull();

    // Cierre limpio de popup sin error
    await useAuthStore.getState().signInWithGoogle();
    expect(useAuthStore.getState().user).toBeNull();
    expect(useAuthStore.getState().error).toBeNull();

    // Inicio exitoso con Google
    await useAuthStore.getState().signInWithGoogle();
    expect(useAuthStore.getState().user).toEqual(TEST_USER);

    // Simular entrada local existente en useLibraryStore antes de cerrar sesión
    useLibraryStore.setState({
      entries: {
        'ANIME:1': {
          id: 'ANIME:1',
          anilistId: 1,
          malId: 1,
          category: 'ANIME',
          status: 'ACTIVE',
          progress: 3,
          progressVolumes: null,
          watchedEpisodes: [1, 2, 3],
          score: null,
          isFavorite: false,
          preferredPlatform: null,
          notes: '',
          startedAt: null,
          completedAt: null,
          createdAt: '2026-10-01T00:00:00.000Z',
          updatedAt: '2026-10-01T00:00:00.000Z',
          deletedAt: null,
          syncStatus: 'synced',
          snapshot: {
            key: 'ANIME:1',
            anilistId: 1,
            malId: 1,
            category: 'ANIME',
            format: 'TV',
            releaseStatus: 'RELEASING',
            titles: { romaji: 'Cowboy Bebop', english: null, native: null },
            coverImage: { large: '', extraLarge: '', accentColor: null },
            genres: [],
            averageScore: null,
            totalEpisodes: 26,
            totalChapters: null,
            nextAiring: null,
          },
        },
      },
    });

    await useAuthStore.getState().signOut();
    expect(useAuthStore.getState().user).toBeNull();
    // La biblioteca local sigue intacta en el dispositivo
    expect(Object.keys(useLibraryStore.getState().entries)).toEqual(['ANIME:1']);

    stop();
    expect(unsubscribeMock).toHaveBeenCalledTimes(1);
  });
});
