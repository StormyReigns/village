import { existsSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

// The browser tests (e2e/*.spec.ts, one spec per area): each at computer and phone width, failing on
// console errors, keeping screenshots in test-results/smoke/.
//   npm run test:quick                 the quick set (e2e/quick.spec.ts), under 2 minutes
//   npm run test:quick -- items        the quick set plus one area's spec (e2e/items.spec.ts)
//   npm run test:full                  everything, once, right before pushing (npm run smoke is the same)
//   SMOKE_URL=https://... npm run test:full   against another copy, such as the live site
//   SMOKE_URL=http://localhost:3000 npm run test:quick   against `npm run dev`, while working on one page (see below)
const remote = process.env.SMOKE_URL;
// Otherwise the tests run on a built copy of the site (scripts/test-site.mjs), which keeps its cache like the live site.
// Never a full suite on `npm run dev`: there every page view reads the live database again, and that froze it for
// everyone (2026-12-25). SMOKE_PORT is for a second copy of the project; still one full suite at a time.
const port = process.env.SMOKE_PORT ?? '3200';
const local = `http://localhost:${port}`;
// That copy reads saved answers, not the live database (scripts/test-db.mjs, 1000 ports up), and so do the tests that ask
// it something themselves (supabaseUrl in e2e/helpers.ts). The same for a copy someone started by hand (node
// scripts/test-site.mjs 3202, then SMOKE_URL=http://localhost:3202): it has a build folder named after its port.
// Against anything else, the live site or `npm run dev`, everything is live.
const byHand = /^http:\/\/localhost:(\d+)/.exec(remote ?? '')?.[1];
const copy = remote ? (byHand && existsSync(`.next-test-${byHand}`) ? byHand : null) : port;
if (copy) process.env.NEXT_PUBLIC_SUPABASE_URL = `http://localhost:${Number(copy) + 1000}`;
// The Chrome already installed on the computer, so there's no browser to download (Playwright's own
// Chromium download stalled on Matt's PC, 2026-12-11). SMOKE_BROWSER=msedge uses Edge instead.
const channel = process.env.SMOKE_BROWSER ?? 'chrome';

export default defineConfig({
  testDir: './e2e',
  outputDir: './test-results/playwright',
  // Every test opens its own fresh browser (no shared sign-in or saved data), so they can run side by
  // side. Four at once: they share this computer, and more makes tests start timing out. SMOKE_WORKERS=1 runs one at a time, to rule that out.
  fullyParallel: true,
  workers: Number(process.env.SMOKE_WORKERS ?? 4),
  timeout: 90_000,
  expect: { timeout: 20_000 },
  // A dot per test, then only the failures in full: short to read.
  reporter: [['dot']],
  use: {
    baseURL: remote ?? local,
    // The phone app's service worker runs in built copies only. It would answer before the tests' stand-ins do.
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel, viewport: { width: 1280, height: 800 } } },
    { name: 'phone', use: { ...devices['Pixel 7'], channel } },
  ],
  globalTeardown: copy ? './e2e/test-db-check.ts' : undefined,
  webServer: remote ? undefined : {
    command: `node scripts/test-site.mjs ${port}`,
    url: local,
    // Never a copy that's already running: it could be an older build. If the port is taken, another suite is running.
    reuseExistingServer: false,
    timeout: 300_000,
  },
});
