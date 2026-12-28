import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { Page } from '@playwright/test';

// The quick tests after a deploy run on the live site, so they ask the live database. Every test opens a fresh browser, which
// asks everything again, and each question needs a second trip to ask permission first: 6,286 requests in a day, more than
// twice what people asked (2026-12-27, docs/database-use.md). Here each question is asked live once a run, for real, and the
// other tests of that run get the same answer. Changes, sign-ins and the live line go through as they are.

interface Saved { status: number; type: string; range: string | null; body: string }

/** `folder`: this run's own (playwright.config.ts), so nothing is kept for the next one. */
export async function askOnce(page: Page, database: string, folder: string) {
  mkdirSync(folder, { recursive: true });
  // On the whole browser, not the page: a test's own stand-ins (page.route) go first. While this listens, Playwright itself
  // answers the browser's asking for permission.
  await page.context().route(`${database}/rest/v1/**`, async (route) => {
    const r = route.request();
    if (r.method() !== 'GET') return route.fallback();
    const h = r.headers();
    const file = `${folder}/${createHash('sha1').update([r.url(), h.accept, h.prefer, h.range, h.authorization].join('\n')).digest('hex')}.json`;
    const give = (s: Saved) => route.fulfill({
      status: s.status, body: s.body,
      headers: { 'content-type': s.type, 'access-control-allow-origin': '*', 'access-control-expose-headers': 'Content-Range', ...(s.range ? { 'content-range': s.range } : {}) },
    });
    // The page may have been left by the time the answer is in.
    try {
      if (existsSync(file)) return await give(JSON.parse(readFileSync(file, 'utf8')) as Saved);
      // A very long address comes back in the answer's headers, longer than Playwright takes: the browser asks that one itself.
      const res = await route.fetch().catch(() => null);
      if (!res) return await route.continue();
      const s: Saved = { status: res.status(), type: res.headers()['content-type'] ?? 'application/json', range: res.headers()['content-range'] ?? null, body: await res.text() };
      // A failure is never handed on: the next test asks again.
      if (res.ok()) writeFileSync(file, JSON.stringify(s));
      await give(s);
    } catch { await route.abort().catch(() => {}); }
  });
}
