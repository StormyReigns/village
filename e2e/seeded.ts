// The browser tests with the seed content in view (Build 34; docs/forums.md, "Seed content"): npm run test:seed.
// Visitors never see the seed, so these tests can't either. Here, whatever a test would really ask the database about
// messages and people is asked by this process instead, with the secret key from .env.local. The key never reaches the
// browser, a page or a trace, and nothing changes for anyone else. Requests a spec answers itself stay its own.
// tsconfig.seeded.json puts this in the place of '@playwright/test', so every spec runs as it is.
import { test as base } from 'playwright/test';
import { readFileSync } from 'node:fs';

export * from 'playwright/test';

const env = readFileSync('.env.local', 'utf8');
const url = /^NEXT_PUBLIC_SUPABASE_URL=(\S+)/m.exec(env)?.[1], secret = /^SUPABASE_SECRET_KEY=(\S+)/m.exec(env)?.[1];
if (!url || !secret) throw new Error('npm run test:seed needs SUPABASE_SECRET_KEY in .env.local.');

// Where the site being tested asks: its stand-in (scripts/test-db.mjs), or the live database.
const asks = process.env.NEXT_PUBLIC_SUPABASE_URL ?? url;

export const test = base.extend({
  context: async ({ context }, run) => {
    // What's read for every visitor at once (src/lib/asked.ts) has nothing only staff see: here the browser asks for itself.
    await context.route('**/api/asked/**', (route) => route.fulfill({ status: 204 }));
    await context.route(new RegExp(`^${asks.replace(/[.]/g, '\\.')}/rest/v1/(chat_messages|profiles|rpc/forum_list)\\?`), async (route) => {
      const asked = route.request();
      if (asked.method() !== 'GET') return route.fallback();
      const h = asked.headers(), headers: Record<string, string> = { apikey: secret };
      for (const k of ['accept', 'accept-profile', 'prefer', 'range', 'range-unit']) if (h[k]) headers[k] = h[k];
      try {
        const got = await fetch(asked.url().replace(asks, url).replace(/([?&])apikey=[^&]*&?/, '$1'), { headers });
        await route.fulfill({ status: got.status, body: (await got.text()).replaceAll(url, asks), headers: {
          'content-type': got.headers.get('content-type') ?? 'application/json', 'content-range': got.headers.get('content-range') ?? '',
          'access-control-allow-origin': '*', 'access-control-expose-headers': 'content-range',
        } });
      } catch { await route.abort().catch(() => {}); }  // the page closed, or no network
    });
    await run(context);
  },
});
