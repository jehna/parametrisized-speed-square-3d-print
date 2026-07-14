import { defineConfig } from 'vite';

export default defineConfig({
  // manifold-3d ships a wasm file resolved via import.meta.url;
  // esbuild pre-bundling would break that path.
  optimizeDeps: { exclude: ['manifold-3d'] },
  base: './',
});
