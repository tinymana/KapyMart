/// <reference types="vitest/config" />
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };

// `base: './'` keeps every asset URL relative so the build works from any
// GitHub Pages sub-path (e.g. https://tinymana.github.io/KapyMart/).
export default defineConfig({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  build: {
    // The game lives at /play/; scripts/assemble-site.mjs puts the website (site/) at the root.
    outDir: 'dist/play',
    emptyOutDir: true,
    assetsInlineLimit: 0,
  },
  server: {
    port: 5173,
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    testTimeout: 15000,
  },
});
