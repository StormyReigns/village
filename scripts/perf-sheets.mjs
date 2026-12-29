// How fast a sheet of 100 rows opens, and regroups (docs/blocks/planner.md, "Sheets"), on a Pixel 7 screen with the computer slowed 4x,
// on a built copy. Asked for by Matt: open in under 1 s, regrouped in under 0.1 s.
//   node scripts/test-site.mjs 3202        then, in another window:  PERF_URL=http://localhost:3202 node scripts/perf-sheets.mjs
// Opening: from the tap on it in the list to the first picture with its rows in it, and from its address, cold. Regrouping and sorting:
// from the pick to the first picture in the new order, and until a hundred rows are in (the ones off the screen come last). Under a minute.
import { randomUUID } from 'node:crypto';
import { chromium, devices } from '@playwright/test';
import { onlyLocal } from './local/only-local.mjs';
import { herdCard, SHEETS } from './test-sheets.mjs';

const url = process.env.PERF_URL ?? 'http://localhost:3202', slow = Number(process.env.PERF_CPU ?? 4), ROWS = Number(process.env.PERF_ROWS ?? 100), wide = Boolean(process.env.PERF_WIDE);
onlyLocal(url, 'This speed check');
const db = `http://localhost:${Number(new URL(url).port) + 1000}`, me = randomUUID(), id = randomUUID();
const b64 = (s) => Buffer.from(s).toString('base64url'), exp = Math.floor(Date.now() / 1000) + 3600, created = '2026-12-01T12:00:00Z';
const token = `${b64('{"alg":"HS256","typ":"JWT"}')}.${b64(JSON.stringify({ sub: me, role: 'authenticated', exp }))}.sig`;
const user = { id: me, aud: 'authenticated', role: 'authenticated', email: 'perf@example.test', app_metadata: {}, user_metadata: {}, created_at: created };
const own = [{ key: 'a', name: 'Purpose', chips: ['Grow', 'Water', 'Dig', 'Cook'].map((name, i) => ({ key: `p${i}`, name })) }, { key: 'b', name: 'Which farm', chips: ['North', 'Beach', 'Indoors', 'Sky'].map((name, i) => ({ key: `f${i}`, name })) }];
const rows = Array.from({ length: ROWS }, (_, i) => ({ card: herdCard(i + 1), set: { a: [`p${i % 4}`], b: [`f${(i * 7) % 4}`] } }));
const r = await fetch(`${db}/rest/v1/rpc/save_sheet`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ p_id: id, g: SHEETS, b: 'herd', p: { title: 'Big farm', rows, own, group: 'own:b' }, p_version: null }) });
if (!r.ok) throw new Error(`The made-up sheet wasn't saved: ${r.status} ${await r.text()}`);

const browser = await chromium.launch({ channel: process.env.SMOKE_BROWSER ?? 'chrome' });
const page = await (await browser.newContext({ ...(wide ? { viewport: { width: 1440, height: 900 } } : devices['Pixel 7']), serviceWorkers: 'block' })).newPage();
await page.context().addCookies([{ name: 'sb-localhost-auth-token', value: `base64-${b64(JSON.stringify({ access_token: token, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'fake', user }))}`, url }]);
await page.context().route(`${db}/auth/v1/**`, (x) => x.fulfill({ json: x.request().url().includes('/user') ? user : {} }));
await page.context().route(`${db}/rest/v1/profiles*`, (x) => { const p = { id: me, username: 'perf', display_name: 'Perf', is_founder: false, created_at: created }; return x.fulfill({ json: x.request().headers().accept?.includes('pgrst.object') ? p : [p] }); });
await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: slow });
const drawn = `const drawn = () => new Promise((go) => { const c = new MessageChannel(); c.port1.onmessage = () => go(performance.now()); requestAnimationFrame(() => c.port2.postMessage(0)); });`;
const line = (what, ms) => { const s = [...ms].sort((a, b) => a - b); console.log(`  ${what}: first ${Math.round(ms[0])} ms, middle ${Math.round(s[s.length >> 1])} ms, slowest ${Math.round(s.at(-1))} ms`); };
console.log(`${ROWS} rows, ${wide ? 'computer' : 'phone'} screen, computer slowed ${slow}x`);

// From the list: the first is with nothing asked for yet, as a player's is.
const taps = [];
for (let i = 0; i < 4; i++) {
  await page.goto(`${url}/g/${SHEETS}/planner`);
  await page.getByRole('button', { name: /Big farm/ }).waitFor();
  await page.waitForTimeout(1500);
  taps.push(await page.evaluate(`(async () => { ${drawn} const b = [...document.querySelectorAll('button')].find((x) => x.textContent.includes('Big farm')); const from = performance.now();
    b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); b.click(); while (!document.querySelector('[data-row]')) await new Promise((go) => requestAnimationFrame(go)); const first = await drawn(); while (document.querySelectorAll('[data-row]').length < ${ROWS}) await new Promise((go) => requestAnimationFrame(go)); return [first - from, (await drawn()) - from]; })()`));
}
line('opened from the list', taps.map((t) => t[0]));
line('opened from the list, every row in', taps.map((t) => t[1]));
const cold = [];
for (let i = 0; i < 4; i++) {
  await page.goto('about:blank');
  await page.goto(`${url}/g/${SHEETS}/planner?sheet=${id}`, { waitUntil: 'commit' });
  cold.push(await page.evaluate(`(async () => { ${drawn} while (!document.querySelector('[data-row]')) await new Promise((go) => requestAnimationFrame(go)); const first = await drawn(); while (document.querySelectorAll('[data-row]').length < ${ROWS}) await new Promise((go) => requestAnimationFrame(go)); return [first, await drawn()]; })()`));
}
line('opened from its address, the whole page with it', cold.map((t) => t[0]));
line('opened from its address, every row in', cold.map((t) => t[1]));
await page.waitForTimeout(1500);
for (const [what, label, picks] of [['regrouped', 'Group by', ['own:a', 'field:Job', 'field:Likes', 'own:b', '']], ['sorted', 'Sort by', ['name', 'field:Number', 'own:a', '']]]) {
  const ms = [], whole = [];
  for (let i = 0; i < 12; i++) {
    const [first, last] = await page.evaluate(`(async () => { ${drawn} const s = document.querySelector('select[aria-label="${label}"]'); const from = performance.now();
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, ${JSON.stringify(picks[i % picks.length])}); s.dispatchEvent(new Event('change', { bubbles: true })); const first = (await drawn()) - from;
      while (document.querySelector('[data-sheet] [data-waiting]') && document.querySelectorAll('[data-row]').length < 100) await new Promise((go) => requestAnimationFrame(go)); return [first, (await drawn()) - from]; })()`);
    ms.push(first); whole.push(last);
    await page.waitForTimeout(350);
  }
  line(what, ms);
  if (process.env.PERF_EACH) console.log(`    ${ms.map((m, i) => `${picks[i % picks.length] || 'none'} ${Math.round(m)}`).join(', ')}`);
  line(`${what}, every row in`, whole);
}
const chips = await page.evaluate(`(async () => { ${drawn} const out = []; for (const b of [...document.querySelectorAll('[data-own-chip][aria-pressed=true]')].slice(0, 8)) { const from = performance.now(); b.click(); out.push((await drawn()) - from); await new Promise((go) => setTimeout(go, 200)); } return out; })()`);
line('a chip tapped', chips);
await browser.close();
