import { test, type Page } from '@playwright/test';

// Shared by the Playwright specs in e2e/. Each spec covers one area of the site; quick.spec.ts is the
// small set run all the time (npm run test:quick), the rest run with it before pushing (npm run test:full).

/** Console errors and uncaught exceptions while the page is open. */
export function watch(page: Page) {
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

/**
 * Keeps a screenshot in test-results/smoke/<width>-<name>.png. The text cursor is left as it is: hiding it, Playwright
 * writes `caret-color` onto the page's text boxes, and a page still starting up (a busy full run) then reports a
 * hydration mismatch (the sign-in test's flake, 2026-12-19).
 */
export async function shoot(page: Page, name: string) {
  await page.screenshot({ path: `test-results/smoke/${test.info().project.name}-${name}.png`, caret: 'initial' });
}
