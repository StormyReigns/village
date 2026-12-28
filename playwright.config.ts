import { existsSync, readdirSync, rmSync, statSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';
import { isLocal, live } from './scripts/local/only-local.mjs';

// The browser tests (e2e/*.spec.ts, one spec per area): each at computer and phone width, failing on
// console errors, keeping screenshots in test-results/smoke/.
//   npm run test:quick                 the quick set (e2e/quick.spec.ts), under 2 minutes
//   npm run test:quick -- items        the quick set plus one area's spec (e2e/items.spec.ts)
//   npm run test:full                  everything, once, right before pushing (npm run smoke is the same)
//   SMOKE_URL=http://localhost:3000 npm run test:quick   against `npm run dev`, while working on one page (see below)
//   npm run test:live                  the quick set against the live site, on purpose (docs/local-database.md)
const remote = process.env.SMOKE_URL;
// Live only on purpose: any other run stops here, and further down its browsers can't find the live site or its database.
if (remote && !live && !isLocal(remote)) throw new Error(`${remote} isn't on this PC. To test the live site, use: npm run test:live (docs/local-database.md)`);
// Otherwise the tests run on a built copy of the site (scripts/test-site.mjs), which keeps its cache like the live site.
// Never a full suite on `npm run dev`: there every page view reads the database again, slower than any test waits. SMOKE_PORT is for a second copy of the project; still one full suite at a time.
const port = process.env.SMOKE_PORT ?? '3200';
const local = `http://localhost:${port}`;
// That copy reads saved answers from the database on this PC (scripts/test-db.mjs, 1000 ports up), and so do the tests that
// ask it something themselves (supabaseUrl in e2e/helpers.ts). The same for a copy someone started by hand (node
// scripts/test-site.mjs 3202, then SMOKE_URL=http://localhost:3202): it has a build folder named after its port.
// Against `npm run dev` they ask the database on this PC itself; on the live site, the live one.
const byHand = /^http:\/\/localhost:(\d+)/.exec(remote ?? '')?.[1];
const copy = remote ? (byHand && existsSync(`.next-test-${byHand}`) ? byHand : null) : port;
if (copy) process.env.NEXT_PUBLIC_SUPABASE_URL = `http://localhost:${Number(copy) + 1000}`;
else delete process.env.NEXT_PUBLIC_SUPABASE_URL;
// The Chrome already installed on the computer, so there's no browser to download (Playwright's own
// Chromium download stalled on Matt's PC, 2026-12-11). SMOKE_BROWSER=msedge uses Edge instead.
const channel = process.env.SMOKE_BROWSER ?? 'chrome';

// Each run keeps its results in a folder of its own. Playwright empties the folder as a run starts, so with one for
// everybody, starting a run pulled the files out from under another chat's (4 tests of a full run lost theirs, 2026-12-26).
// The run names it once; its workers read this file again and take the name from the environment.
const RESULTS = './test-results/playwright';
if (!process.env.SMOKE_RESULTS) {
  const [, month, day, time] = /-(\d+)-(\d+)T(.{8})/.exec(new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString())!;
  process.env.SMOKE_RESULTS = `${RESULTS}/run-${month}${day}-${time.replaceAll(':', '')}-${process.pid}`;
  // The last two days' runs stay, to look into; older ones go.
  for (const name of existsSync(RESULTS) ? readdirSync(RESULTS) : []) {
    const dir = `${RESULTS}/${name}`;
    try { if (/^run-\d{4}-\d{6}-\d+$/.test(name) && Date.now() - statSync(dir).mtimeMs > 48 * 3_600_000) rmSync(dir, { recursive: true, force: true }); } catch { /* another run got to it first */ }
  }
}
// `--last-failed` looks at the last run to finish, whichever folder that had.
process.env.PLAYWRIGHT_LAST_RUN_OUTPUT_FILE ??= `${RESULTS}/last-run.json`;

export default defineConfig({
  testDir: './e2e',
  outputDir: process.env.SMOKE_RESULTS,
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
    launchOptions: live ? {} : { args: ['--host-resolver-rules=MAP *.supabase.co ~NOTFOUND, MAP village-tawny-beta.vercel.app ~NOTFOUND'] },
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
