import {
  GoogleAuthProvider,
  type User as FirebaseUser,
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth';
import { getFirebaseAuth, isFirebaseConfigured } from '@/lib/firebase';

export interface AuthUser {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
}

export type GoogleSignInOutcome =
  { status: 'signed_in'; user: AuthUser } | { status: 'cancelled' } | { status: 'redirected' };

export interface AuthServiceAdapter {
  isConfigured: () => boolean;
  subscribeToAuthState: (onChange: (user: AuthUser | null) => void) => () => void;
  signInWithGoogle: () => Promise<GoogleSignInOutcome>;
  signOutUser: () => Promise<void>;
}

const POPUP_CANCEL_CODES = new Set(['auth/popup-closed-by-user', 'auth/cancelled-popup-request']);

const POPUP_FALLBACK_CODES = new Set([
  'auth/popup-blocked',
  'auth/operation-not-supported-in-this-environment',
]);

function extractFirebaseAuthCode(error: unknown): string {
  if (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof (error as { code: unknown }).code === 'string'
  ) {
    return (error as { code: string }).code;
  }
  return '';
}

export function mapFirebaseUser(user: FirebaseUser | null): AuthUser | null {
  if (!user) {
    return null;
  }

  return {
    uid: user.uid,
    displayName: user.displayName?.trim() || null,
    email: user.email?.trim() || null,
    photoURL: user.photoURL?.trim() || null,
  };
}

function formatAuthErrorMessage(error: unknown): string {
  const code = extractFirebaseAuthCode(error);
  if (code === 'auth/network-request-failed') {
    return 'No pudimos conectar con Google por un problema de red.';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'Este dominio no está autorizado aún en la consola de Firebase Authentication.';
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return 'No se pudo completar el inicio de sesión con Google.';
}

export const firebaseAuthService: AuthServiceAdapter = {
  isConfigured: isFirebaseConfigured,

  subscribeToAuthState: (onChange) => {
    const auth = getFirebaseAuth();
    if (!auth) {
      onChange(null);
      return () => undefined;
    }

    // Resolve any pending mobile redirect result in background without blocking initial render.
    void getRedirectResult(auth).catch(() => undefined);

    return onAuthStateChanged(auth, (firebaseUser) => {
      onChange(mapFirebaseUser(firebaseUser));
    });
  },

  signInWithGoogle: async () => {
    const auth = getFirebaseAuth();
    if (!auth) {
      throw new Error('Firebase no está configurado en este entorno.');
    }

    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });

    try {
      const credential = await signInWithPopup(auth, provider);
      const user = mapFirebaseUser(credential.user);
      if (!user) {
        return { status: 'cancelled' };
      }
      return { status: 'signed_in', user };
    } catch (error) {
      const code = extractFirebaseAuthCode(error);
      if (POPUP_CANCEL_CODES.has(code)) {
        return { status: 'cancelled' };
      }
      if (POPUP_FALLBACK_CODES.has(code)) {
        await signInWithRedirect(auth, provider);
        return { status: 'redirected' };
      }
      throw new Error(formatAuthErrorMessage(error));
    }
  },

  signOutUser: async () => {
    const auth = getFirebaseAuth();
    if (!auth) {
      return;
    }
    await signOut(auth);
  },
};
