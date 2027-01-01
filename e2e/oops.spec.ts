import { expect, test } from '@playwright/test';

// An error in somebody's browser is told to our own server, cut down first (docs/errors.md). What's cut and how seldom it's sent on:
// src/lib/oops.test.ts. The copy of the site these run on has no channel, so nothing is sent anywhere.
type Told = { name: string; line: string; stack: string; path: string; build: string };

test('a loop of errors is told once, without who it was, what they wrote or their cookies', async ({ page }) => {
  const told: Told[] = [], cookies: (string | undefined)[] = [];
  await page.route('**/api/oops', async (r) => { told.push(r.request().postDataJSON() as Told); cookies.push((await r.request().allHeaders()).cookie); await r.fulfill({ status: 204 }); });
  await page.goto('/u/juniper?q=private');
  await page.context().addCookies([{ name: 'mine', value: 'private', url: page.url() }]);
  await page.evaluate(() => {
    for (let i = 0; i < 20; i++) setTimeout(() => { throw new RangeError(`row ${i} of "something private" by juniper@example.com`); });
    void Promise.reject(new TypeError('Failed to fetch'));
  });
  await expect.poll(() => told.length).toBe(1);
  await page.waitForTimeout(500);
  expect(told).toHaveLength(1);
  expect(told[0]).toMatchObject({ name: 'RangeError', line: expect.stringMatching(/^row \d+ of "…" by \[email\]$/), path: '/u/…' });
  expect(JSON.stringify(told)).not.toMatch(/private|juniper/);
  expect(cookies).toEqual([undefined]);
});

test('an error screen tells of what it caught', async ({ page }) => {
  const told: Told[] = [];
  await page.route('**/api/oops', (r) => { told.push(r.request().postDataJSON() as Told); return r.fulfill({ status: 204 }); });
  await page.addInitScript(() => {
    const real = window.IntersectionObserver;
    window.IntersectionObserver = class extends real {
      constructor(...a: ConstructorParameters<typeof IntersectionObserver>) { if (a[1]?.rootMargin !== '200px') throw new Error('It broke'); super(...a); }
    };
  });
  await page.goto('/g/fortunes-weave/items');
  await expect(page.locator('[data-trouble]:visible')).toBeVisible();
  await expect.poll(() => told.map((o) => `${o.line} ${o.path}`)).toEqual(['It broke /g/fortunes-weave/items']);
});

test('only our own pages ask for a serious report to be told, a few times, and the answer says nothing', async ({ request }, { project }) => {
  const ask = async (site: string) => { const r = await request.post('/api/serious', { headers: { 'sec-fetch-site': site, 'x-forwarded-for': `${project.name}-s-${Date.now() >> 16}` } }); return [r.status(), await r.text()]; };
  expect(await ask('cross-site')).toEqual([403, '']);
  expect(await ask('same-origin')).toEqual([204, '']);
  let last: unknown[] = [];
  for (let i = 0; i < 12; i++) last = await ask('same-origin');
  expect(last).toEqual([429, '']);
  expect((await request.get('/api/serious')).status(), 'the timer has a secret').toBe(401);
  expect((await request.get('/api/cron/videos')).status()).toBe(401);
});

test('the way in takes an error and nothing else, and a few from one visitor', async ({ request }, { project }) => {
  const good = { name: 'TypeError', line: 'x is not a function', stack: '', path: '/', build: '' };
  // An address of its own for each thing tried, so they don't use up each other's share.
  const ask = async (who: string, data: unknown, site = 'same-origin') => (await request.post('/api/oops', { data: JSON.stringify(data), headers: { 'content-type': 'application/json', 'sec-fetch-site': site, 'x-forwarded-for': `${project.name}-${who}-${Date.now() >> 16}` } })).status();
  expect(await ask('a', good)).toBe(204);
  expect(await ask('a', good, 'cross-site')).toBe(403);
  expect(await ask('a', { ...good, who: 'me' })).toBe(400);
  expect(await ask('a', { ...good, line: 'x'.repeat(301) })).toBe(400);
  expect(await ask('a', { ...good, line: 'x'.repeat(5000) })).toBe(413);
  const many = [];
  for (let i = 0; i < 12; i++) many.push(await ask('b', good));
  expect(many.at(-1)).toBe(429);
});
