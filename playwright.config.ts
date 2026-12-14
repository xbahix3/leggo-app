import { defineConfig, devices } from "@playwright/test";

/**
 * Mobile E2E at iPhone size (390×844) in Chromium and WebKit. Each browser gets
 * its own production server and its own freshly seeded SQLite file, so the two
 * runs never share learner state.
 */
const iPhone = devices["iPhone 13"]; // 390×844, touch, mobile Safari UA

const servers = [
  { name: "chromium", port: 3210 },
  { name: "webkit", port: 3211 },
] as const;

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  timeout: 45_000,
  expect: { timeout: 7_000 },
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : [["list"]],
  use: {
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    serviceWorkers: "block",
  },
  projects: servers.map(({ name, port }) => ({
    name: `iphone-${name}`,
    use: {
      ...iPhone,
      browserName: name,
      viewport: { width: 390, height: 844 },
      baseURL: `http://127.0.0.1:${port}`,
    },
  })),
  webServer: servers.map(({ name, port }) => ({
    command: `npm run e2e:server -- -p ${port}`,
    url: `http://127.0.0.1:${port}/api/stats`,
    env: { DATABASE_URL: `file:./prisma/e2e-${name}.db`, NODE_ENV: "production" },
    reuseExistingServer: false,
    timeout: 120_000,
    stdout: "ignore",
    stderr: "pipe",
  })),
});
