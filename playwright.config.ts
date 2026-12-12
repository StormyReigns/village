import { defineConfig, devices } from '@playwright/test';

// The smoke test (e2e/smoke.spec.ts): opens the main pages at computer and phone widths, fails on
// console errors, and keeps a screenshot of each in test-results/smoke/.
//   npm run smoke                      against the local dev server (started if it isn't running)
//   SMOKE_URL=https://... npm run smoke against another copy, such as the live site
const remote = process.env.SMOKE_URL;
// The Chrome already installed on the computer, so there's no browser to download (Playwright's own
// Chromium download stalled on Matt's PC, 2026-12-11). SMOKE_BROWSER=msedge uses Edge instead.
const channel = process.env.SMOKE_BROWSER ?? 'chrome';

export default defineConfig({
  testDir: './e2e',
  outputDir: './test-results/playwright',
  // Pages share one dev server that compiles on first visit, so one at a time is steadier.
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 20_000 },
  reporter: [['list']],
  use: {
    baseURL: remote ?? 'http://localhost:3000',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel, viewport: { width: 1280, height: 800 } } },
    { name: 'phone', use: { ...devices['Pixel 7'], channel } },
  ],
  webServer: remote ? undefined : {
    command: 'npm run dev',
    url: 'http://localhost:3000',
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
