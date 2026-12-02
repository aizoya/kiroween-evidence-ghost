import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// The app is served under /app/; the static landing page in site/ is copied to the root of dist/
// by scripts/build-site.mjs after the app build.
export default defineConfig({
  base: '/app/',
  build: {
    outDir: 'dist/app',
    emptyOutDir: true,
  },
  plugins: [react()],
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/ui/__tests__/setup.ts'],
  },
});
