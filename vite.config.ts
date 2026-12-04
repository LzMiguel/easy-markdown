import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  server: { port: 5173, strictPort: true }, // tauri.conf.json devUrl
  plugins: [react()],
  base: './', // static files that work from any folder or host path
  test: { environment: 'jsdom', include: ['src/**/*.test.{ts,tsx}'], setupFiles: ['src/test/setup.ts'] },
});
