import { resolve } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';
import { dumePwaManifest, dumeWorkboxRuntimeCaching } from './src/lib/pwaConfig';

function getVendorChunkName(id: string): string | undefined {
  const normalized = id.replace(/\\/g, '/');
  if (!normalized.includes('/node_modules/')) {
    return undefined;
  }

  if (
    normalized.includes('/node_modules/firebase/') ||
    normalized.includes('/node_modules/@firebase/')
  ) {
    return 'vendor-firebase';
  }
  if (normalized.includes('/node_modules/hls.js/')) {
    return 'vendor-hls';
  }
  if (
    normalized.includes('/node_modules/framer-motion/') ||
    normalized.includes('/node_modules/motion-dom/') ||
    normalized.includes('/node_modules/motion-utils/')
  ) {
    return 'vendor-motion';
  }
  if (
    normalized.includes('/node_modules/@tanstack/') ||
    normalized.includes('/node_modules/idb/') ||
    normalized.includes('/node_modules/zustand/')
  ) {
    return 'vendor-state';
  }
  if (normalized.includes('/node_modules/zod/')) {
    return 'vendor-zod';
  }
  if (normalized.includes('/node_modules/lucide-react/')) {
    return 'vendor-icons';
  }
  if (
    normalized.includes('/node_modules/react-router/') ||
    normalized.includes('/node_modules/react-dom/') ||
    normalized.includes('/node_modules/react/') ||
    normalized.includes('/node_modules/scheduler/')
  ) {
    return 'vendor-react';
  }

  return undefined;
}

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: [
        'icons/favicon.svg',
        'icons/apple-touch-icon.png',
        'icons/pwa-192x192.png',
        'icons/pwa-512x512.png',
        'icons/pwa-maskable-512x512.png',
      ],
      manifest: dumePwaManifest,
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        navigateFallback: 'index.html',
        navigateFallbackDenylist: [/^\/__\/auth/],
        cleanupOutdatedCaches: true,
        runtimeCaching: dumeWorkboxRuntimeCaching,
      },
    }),
  ],
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: getVendorChunkName,
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setup.ts',
    testTimeout: 15000,
  },
});
