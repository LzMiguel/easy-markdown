import { defineConfig, devices } from '@playwright/test';

// Runs the production web build with a fake Tauri backend (e2e/fake-tauri.js).
// WebView2 is Chromium, so Chromium is the browser that matters.
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  reporter: [['list']],
  use: { baseURL: 'http://127.0.0.1:4174', trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } }],
  webServer: {
    command: 'npx vite build && npx vite preview --port 4174 --strictPort --host 127.0.0.1',
    url: 'http://127.0.0.1:4174',
    timeout: 120_000,
  },
});
