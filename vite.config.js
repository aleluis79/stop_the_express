import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: {
    host: '127.0.0.1',
    port: 5173,
  },
  preview: {
    host: '127.0.0.1',
    port: 4174,
  },
  build: {
    // Three.js + addons + the game code live in one deliberately simple bundle for an offline-friendly arcade build.
    chunkSizeWarningLimit: 1200,
  },
});
