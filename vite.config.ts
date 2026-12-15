import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import type { Plugin } from 'vite';

/**
 * Text recognition files (Tesseract, Apache-2.0) are served from Leggo's own site under ocr/,
 * never from a CDN. They are not precached: the app downloads them the first time you import
 * photos, and the service worker keeps them for offline use.
 */
function ocrAssets(): Plugin {
  const require = createRequire(import.meta.url);
  const core = dirname(require.resolve('tesseract.js-core/package.json'));
  const files: Record<string, string> = {
    'worker.min.js': join(dirname(require.resolve('tesseract.js/package.json')), 'dist/worker.min.js'),
    'ita.traineddata.gz': join(dirname(require.resolve('@tesseract.js-data/ita/package.json')), '4.0.0_best_int/ita.traineddata.gz')
  };
  for (const v of ['tesseract-core-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js', 'tesseract-core-relaxedsimd-lstm.wasm.js']) files[v] = join(core, v);
  return {
    name: 'leggo-ocr-assets',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const m = /\/ocr\/([\w.-]+)$/.exec(req.url ?? '');
        const src = m ? files[m[1]!] : undefined;
        if (!src) return next();
        res.setHeader('Content-Type', src.endsWith('.js') ? 'text/javascript' : 'application/octet-stream');
        res.end(readFileSync(src));
      });
    },
    generateBundle() {
      for (const [name, src] of Object.entries(files)) this.emitFile({ type: 'asset', fileName: `ocr/${name}`, source: readFileSync(src) });
    }
  };
}

export default defineConfig({
  base: './',
  plugins: [
    react(),
    ocrAssets(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: null,
      includeAssets: ['icons/*.svg', 'icons/*.png', 'fonts/*.woff2'],
      manifest: {
        name: 'Leggo',
        short_name: 'Leggo',
        description: 'Read, listen and learn Italian, on your phone, offline.',
        lang: 'it',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#F7F3EA',
        theme_color: '#F7F3EA',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,json,mjs}'],
        globIgnores: ['ocr/**'],
        runtimeCaching: [{ urlPattern: /\/ocr\//, handler: 'CacheFirst', options: { cacheName: 'leggo-ocr' } }],
        navigateFallback: 'index.html',
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024
      }
    })
  ],
  worker: { format: 'es' },
  // Bundle these up front, so the dev server never reloads the page when the voice loads.
  optimizeDeps: { include: ['onnxruntime-web/wasm'] },
  build: {
    target: 'es2022',
    sourcemap: true,
    rollupOptions: { input: { main: 'index.html', proof: 'proof/index.html' } }
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    css: false
  }
});
