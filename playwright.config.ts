import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests run against the production build (vite preview), in WebKit (closest to
 * iPhone Safari) at the iPhone widths from the brief, plus Chromium at one width.
 * This is automated browser verification. It is not a substitute for a real iPhone.
 */
const WIDTHS = [
  { name: '320', width: 320, height: 568 },
  { name: '375', width: 375, height: 667 },
  { name: '390', width: 390, height: 844 },
  { name: '393', width: 393, height: 852 },
  { name: '430', width: 430, height: 932 },
  { name: '440', width: 440, height: 956 }
];

export default defineConfig({
  testDir: 'e2e',
  testIgnore: 'device/**',
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: 'http://127.0.0.1:4173', trace: 'retain-on-failure' },
  webServer: { command: 'npm run preview', url: 'http://127.0.0.1:4173/', reuseExistingServer: true },
  projects: [
    ...WIDTHS.map((w) => ({
      name: `webkit-${w.name}`,
      use: {
        ...devices['iPhone 13'],
        browserName: 'webkit' as const,
        viewport: { width: w.width, height: w.height },
        deviceScaleFactor: 3
      }
    })),
    { name: 'chromium-390', use: { ...devices['Pixel 7'], browserName: 'chromium' as const, viewport: { width: 390, height: 844 } } },
    // Desktop browsers run only the platform spec (milestone 9).
    ...(['chromium', 'firefox', 'webkit'] as const).map((b) => ({
      name: `desktop-${b}`,
      testMatch: /platforms\.spec\.ts/,
      use: { ...devices[b === 'chromium' ? 'Desktop Chrome' : b === 'firefox' ? 'Desktop Firefox' : 'Desktop Safari'], viewport: { width: 1280, height: 800 } }
    }))
  ]
});
