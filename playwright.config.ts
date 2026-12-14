import { defineConfig, devices } from '@playwright/test';

// The browser tests (e2e/*.spec.ts, one spec per area): each at computer and phone width, failing on
// console errors, keeping screenshots in test-results/smoke/.
//   npm run test:quick                 the quick set (e2e/quick.spec.ts), under 2 minutes
//   npm run test:quick -- items        the quick set plus one area's spec (e2e/items.spec.ts)
//   npm run test:full                  everything, once, right before pushing (npm run smoke is the same)
//   SMOKE_URL=https://... npm run test:full   against another copy, such as the live site
const remote = process.env.SMOKE_URL;
// The Chrome already installed on the computer, so there's no browser to download (Playwright's own
// Chromium download stalled on Matt's PC, 2026-12-11). SMOKE_BROWSER=msedge uses Edge instead.
const channel = process.env.SMOKE_BROWSER ?? 'chrome';

export default defineConfig({
  testDir: './e2e',
  outputDir: './test-results/playwright',
  // Every test opens its own fresh browser (no shared sign-in or saved data), so they can run side by
  // side. Four at once: more makes the one dev server, which compiles each page on first visit, the
  // bottleneck and tests start timing out. SMOKE_WORKERS=1 runs one at a time, to rule that out.
  fullyParallel: true,
  workers: Number(process.env.SMOKE_WORKERS ?? 4),
  timeout: 90_000,
  expect: { timeout: 20_000 },
  // A dot per test, then only the failures in full: short to read.
  reporter: [['dot']],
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
