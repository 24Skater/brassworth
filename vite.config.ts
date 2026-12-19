import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react-swc';
import path from 'path';
import { readFileSync } from 'fs';
import { componentTagger } from 'lovable-tagger';
import { VitePWA } from 'vite-plugin-pwa';

// https://vitejs.dev/config/
const { version } = JSON.parse(readFileSync(path.resolve(__dirname, 'package.json'), 'utf8'));

export default defineConfig(({ mode }) => ({
  define: { __APP_VERSION__: JSON.stringify(version) },
  preview: {
    port: 8080,
    host: '::',
  },
  server: {
    host: '::',
    port: 8080,
  },
  plugins: [
    react(),
    mode === 'development' && componentTagger(),
    VitePWA({
      registerType: 'autoUpdate',
      // The service worker is off in dev. It caches aggressively by design,
      // which is exactly wrong while editing, and the E2E suite runs against
      // the dev server locally.
      devOptions: { enabled: false },
      includeAssets: ['favicon.ico'],
      manifest: {
        name: 'Brassworth',
        short_name: 'Brassworth',
        description: 'Track what you own, for as long as you own it.',
        theme_color: '#1a1a1a',
        background_color: '#1a1a1a',
        display: 'standalone',
        start_url: '/',
        scope: '/',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: '/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        // Tesseract's language data and the WASM decoder are large and
        // versioned; they are fetched on demand rather than precached, so an
        // install does not pull megabytes nobody has asked for yet.
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        // A navigation to /api/ must reach the server, not the SPA shell. The
        // OIDC sign-in endpoints are top-level navigations by definition, so
        // without this, turning OIDC on breaks sign-in for every client with a
        // service worker — and only in production, where the worker exists.
        navigateFallbackDenylist: [/^\/api\//],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        runtimeCaching: [
          {
            // Server mode only. Reads come back from cache when the network is
            // gone; writes are never cached, because a queued write is v2.2 and
            // pretending one succeeded is worse than refusing it.
            // Same origin only. A worker's fetch event also fires for the
            // cross-origin requests a page makes, so matching on path alone
            // would adopt any third-party host that happens to serve a path
            // beginning /api/ into this app's cache.
            urlPattern: ({ url, request, sameOrigin }) =>
              request.method === 'GET' &&
              sameOrigin &&
              url.pathname.startsWith('/api/') &&
              !url.pathname.startsWith('/api/auth/'),
            // Network first: a read straight after a write must see it, which a
            // stale-while-revalidate cache does not (an import showed 0 items).
            handler: 'NetworkFirst',
            options: {
              networkTimeoutSeconds: 5,
              cacheName: 'brassworth-api',
              expiration: { maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 * 7 },
              cacheableResponse: { statuses: [200] },
            },
          },
        ],
      },
    }),
  ].filter(Boolean),
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    // Enable code splitting
    rollupOptions: {
      output: {
        manualChunks: {
          // Vendor chunks
          'react-vendor': ['react', 'react-dom', 'react-router-dom'],
          'ui-vendor': [
            '@radix-ui/react-dialog',
            '@radix-ui/react-dropdown-menu',
            '@radix-ui/react-select',
            '@radix-ui/react-tabs',
            '@radix-ui/react-toast',
          ],
          'query-vendor': ['@tanstack/react-query'],
          'form-vendor': ['react-hook-form', '@hookform/resolvers', 'zod'],
          'utils-vendor': ['date-fns', 'clsx', 'tailwind-merge'],
        },
      },
    },
    // Optimize chunk size
    chunkSizeWarningLimit: 1000,
    // Enable source maps for production debugging (optional)
    sourcemap: false,
    // Minify
    minify: 'esbuild',
    // Target modern browsers for smaller bundle
    target: 'esnext',
  },
  // Optimize dependencies
  optimizeDeps: {
    include: ['react', 'react-dom', 'react-router-dom', '@tanstack/react-query'],
  },
}));
