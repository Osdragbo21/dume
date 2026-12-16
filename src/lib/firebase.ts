import {
  type FirebaseApp,
  type FirebaseOptions,
  getApp,
  getApps,
  initializeApp,
} from 'firebase/app';
import { type Auth, getAuth } from 'firebase/auth';
import { type Firestore, getFirestore, initializeFirestore } from 'firebase/firestore';

export interface FirebaseEnvConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
}

function readEnvValue(raw: unknown): string {
  return typeof raw === 'string' ? raw.trim() : '';
}

export function readFirebaseConfig(): FirebaseEnvConfig | null {
  const apiKey = readEnvValue(import.meta.env.VITE_FIREBASE_API_KEY);
  const authDomain = readEnvValue(import.meta.env.VITE_FIREBASE_AUTH_DOMAIN);
  const projectId = readEnvValue(import.meta.env.VITE_FIREBASE_PROJECT_ID);
  const storageBucket = readEnvValue(import.meta.env.VITE_FIREBASE_STORAGE_BUCKET);
  const messagingSenderId = readEnvValue(import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID);
  const appId = readEnvValue(import.meta.env.VITE_FIREBASE_APP_ID);

  if (!apiKey || !authDomain || !projectId || !appId) {
    return null;
  }

  return {
    apiKey,
    authDomain,
    projectId,
    storageBucket,
    messagingSenderId,
    appId,
  };
}

export function isFirebaseConfigured(): boolean {
  return readFirebaseConfig() !== null;
}

let cachedFirestore: Firestore | null = null;

export function getFirebaseApp(): FirebaseApp | null {
  const config = readFirebaseConfig();
  if (!config) {
    return null;
  }

  if (getApps().length > 0) {
    return getApp();
  }

  const options: FirebaseOptions = {
    apiKey: config.apiKey,
    authDomain: config.authDomain,
    projectId: config.projectId,
    appId: config.appId,
    ...(config.storageBucket ? { storageBucket: config.storageBucket } : {}),
    ...(config.messagingSenderId ? { messagingSenderId: config.messagingSenderId } : {}),
  };

  return initializeApp(options);
}

export function getFirebaseAuth(): Auth | null {
  const app = getFirebaseApp();
  return app ? getAuth(app) : null;
}

export function getFirebaseFirestore(): Firestore | null {
  const app = getFirebaseApp();
  if (!app) {
    return null;
  }

  if (cachedFirestore) {
    return cachedFirestore;
  }

  try {
    cachedFirestore = initializeFirestore(app, {
      ignoreUndefinedProperties: true,
    });
  } catch {
    cachedFirestore = getFirestore(app);
  }

  return cachedFirestore;
}
