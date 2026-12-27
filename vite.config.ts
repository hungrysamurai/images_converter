import babel from '@rolldown/plugin-babel';
import react, { reactCompilerPreset } from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), babel({ presets: [reactCompilerPreset()] })],
  // Served by nginx at /projects/images_converter/ (see wrapper repo nginx/locations.conf).
  // The standalone convert-it.ru build overrides it with --base=./
  base: '/projects/images_converter/',
  build: {
    outDir: 'build',
    emptyOutDir: true,
    rollupOptions: {
      output: {
        manualChunks: (id) => {
          if (
            id.includes('.wasm') ||
            id.includes('libheif-js') ||
            id.includes('libraw-wasm') ||
            id.includes('wasm-bundle')
          ) {
            return 'wasm-vendor';
          }
          if (id.includes('src/lib/conversion/decoders/')) {
            return 'decoders';
          }
        },
      },
    },
  },
  optimizeDeps: {
    // Pre-bundling breaks `new URL('*.wasm', import.meta.url)` inside the emscripten glue
    exclude: ['@jsquash/avif', 'libraw-wasm'],
  },
  worker: {
    format: 'es',
    rollupOptions: {
      output: {
        format: 'es',
      },
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, 'src'),
    },
  },
});
