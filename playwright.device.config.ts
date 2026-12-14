import { defineConfig, devices } from '@playwright/test';

/**
 * The on-device voice check (workflow `device-voice`): downloads Paola in the browser, speaks
 * the first stories with it and saves each sentence for the Whisper check. It runs against the
 * dev server so the test can call the voice module directly. Slow, so it is not part of CI.
 */
export default defineConfig({
  testDir: 'e2e/device',
  timeout: 40 * 60_000,
  reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:5173' },
  webServer: { command: 'npx vite --host 127.0.0.1 --port 5173 --strictPort', url: 'http://127.0.0.1:5173/', reuseExistingServer: true, timeout: 120_000 },
  projects: [
    { name: 'chromium', use: { ...devices['Pixel 7'], browserName: 'chromium' as const } },
    { name: 'webkit', use: { ...devices['iPhone 13'], browserName: 'webkit' as const } }
  ]
});
