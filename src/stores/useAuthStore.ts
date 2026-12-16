import { create } from 'zustand';
import {
  type AuthServiceAdapter,
  type AuthUser,
  firebaseAuthService,
} from '@/services/authService';

export interface AuthState {
  user: AuthUser | null;
  isConfigured: boolean;
  isInitializing: boolean;
  isSigningIn: boolean;
  error: string | null;
  initAuthListener: () => () => void;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  clearError: () => void;
}

let activeAuthService: AuthServiceAdapter = firebaseAuthService;
let activeUnsubscribe: (() => void) | null = null;

export function configureAuthService(service: AuthServiceAdapter): void {
  activeAuthService = service;
}

export function resetAuthService(): void {
  activeAuthService = firebaseAuthService;
}

export const useAuthStore = create<AuthState>()((set) => ({
  user: null,
  isConfigured: activeAuthService.isConfigured(),
  isInitializing: activeAuthService.isConfigured(),
  isSigningIn: false,
  error: null,

  initAuthListener: () => {
    const configured = activeAuthService.isConfigured();
    if (!configured) {
      set({
        user: null,
        isConfigured: false,
        isInitializing: false,
        error: null,
      });
      return () => undefined;
    }

    if (activeUnsubscribe) {
      return activeUnsubscribe;
    }

    set({
      isConfigured: true,
      isInitializing: true,
    });

    const unsubscribe = activeAuthService.subscribeToAuthState((user) => {
      set({
        user,
        isConfigured: true,
        isInitializing: false,
      });
    });

    const cleanup = () => {
      unsubscribe();
      if (activeUnsubscribe === cleanup) {
        activeUnsubscribe = null;
      }
    };

    activeUnsubscribe = cleanup;
    return cleanup;
  },

  signInWithGoogle: async () => {
    if (!activeAuthService.isConfigured()) {
      set({ error: 'Firebase no está configurado en este entorno.' });
      return;
    }

    set({ isSigningIn: true, error: null });
    try {
      const outcome = await activeAuthService.signInWithGoogle();
      if (outcome.status === 'signed_in') {
        set({
          user: outcome.user,
          isSigningIn: false,
          isInitializing: false,
        });
        return;
      }
      set({ isSigningIn: false });
    } catch (error) {
      set({
        isSigningIn: false,
        error:
          error instanceof Error && error.message
            ? error.message
            : 'No se pudo iniciar sesión con Google.',
      });
    }
  },

  signOut: async () => {
    set({ error: null });
    try {
      await activeAuthService.signOutUser();
      set({
        user: null,
        isSigningIn: false,
      });
    } catch (error) {
      set({
        error:
          error instanceof Error && error.message
            ? error.message
            : 'No se pudo cerrar la sesión actual.',
      });
    }
  },

  clearError: () => set({ error: null }),
}));
