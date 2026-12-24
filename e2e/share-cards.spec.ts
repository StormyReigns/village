import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';

// Share cards (docs/blocks/discord.md): every Fortune's Weave Block page, fetched signed out like
// Discord does, must have a title, a dated description that isn't "0 entries", and a card picture
// that is a real PNG and not a plain fallback card, and a Discord embed in the one tidy shape. Runs
// with the smoke test (npm run smoke), once.

const GAME = 'fortunes-weave';

/** The site's Supabase address and public key, from the environment or .env.local. */
function supabase() {
  let env = '';
  try { env = readFileSync('.env.local', 'utf8'); } catch { /* none */ }
  const read = (k: string) => process.env[k] ?? env.match(new RegExp(`^${k}=(.*)$`, 'm'))?.[1]?.trim().replace(/^["']|["']$/g, '');
  return { url: read('NEXT_PUBLIC_SUPABASE_URL'), key: read('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY') ?? read('NEXT_PUBLIC_SUPABASE_ANON_KEY') };
}

const meta = (html: string, prop: string) => {
  const m = html.match(new RegExp(`<meta[^>]+(?:property|name)="${prop}"[^>]+content="([^"]*)"`));
  return m?.[1].replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/&quot;/g, '"');
};

test('every Block page has a real, dated share card', async ({ request }, info) => {
  test.skip(info.project.name !== 'desktop', 'fetches only; once is enough');
  test.setTimeout(240_000);
  const { url, key } = supabase();
  test.skip(!url || !key, 'needs the Supabase address and key in .env.local');
  const res = await request.get(`${url}/rest/v1/game_blocks?select=page_key,block_key,type&game_id=eq.${GAME}&page_key=not.is.null`, { headers: { apikey: key!, Authorization: `Bearer ${key}` } });
  expect(res.ok()).toBeTruthy();
  const blocks = (await res.json()) as { page_key: string; block_key: string; type: string }[];
  expect(blocks.length).toBeGreaterThan(3);

  const problems: string[] = [];
  for (const b of blocks) {
    const path = `/g/${GAME}/${b.page_key}/${b.block_key}`;
    const page = await request.get(path, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)' } });
    if (!page.ok()) { problems.push(`${path}: page answered ${page.status()}`); continue; }
    const html = await page.text();
    const title = meta(html, 'og:title');
    const description = meta(html, 'og:description') ?? '';
    const image = meta(html, 'og:image');
    if (!title || /not found/i.test(title)) problems.push(`${path}: og:title is "${title}"`);
    if (!description.startsWith('Updated')) problems.push(`${path}: description doesn't start with "Updated": "${description}"`);
    if (/\b0 entries\b/.test(description)) problems.push(`${path}: description says 0 entries`);
    if (new TextEncoder().encode(description).length > 300) problems.push(`${path}: description is over 300 bytes`);
    if (!image) { problems.push(`${path}: no og:image`); continue; }
    if (!/[?&]v=[0-9a-z]{7}\b/.test(image)) problems.push(`${path}: og:image has no version: ${image}`);
    // The picture from this copy of the site, wherever the page says the site lives.
    const local = new URL(image).pathname + new URL(image).search;
    const started = Date.now();
    const pic = await request.get(local);
    const ms = Date.now() - started;
    if (pic.status() !== 200) problems.push(`${path}: og:image answered ${pic.status()}`);
    if (!pic.headers()['content-type']?.startsWith('image/png')) problems.push(`${path}: og:image is ${pic.headers()['content-type']}`);
    // A plain fallback card is kept for a minute only; a real card for the current version for a year.
    if (!/immutable/.test(pic.headers()['cache-control'] ?? '')) problems.push(`${path}: og:image is a plain fallback card (cache-control ${pic.headers()['cache-control']})`);
    if (ms > 8000) problems.push(`${path}: og:image took ${ms} ms`);
    // Discord's embed: linked from the head, a full address, JSON in one Container, no cropped gallery.
    const embed = html.match(/<link rel="discord:component-embed" href="([^"]+)"/)?.[1]?.replace(/&amp;/g, '&');
    if (!embed || !/^https?:\/\//.test(embed)) { problems.push(`${path}: no Discord embed link (${embed})`); continue; }
    const ej = await request.get(new URL(embed).pathname + new URL(embed).search);
    const body = ej.ok() ? await ej.text() : '';
    if (!ej.ok() || !body.includes('"type":17')) problems.push(`${path}: embed answered ${ej.status()}`);
    if (body.includes('"type":12')) problems.push(`${path}: embed still has a picture gallery`);
    if (new TextEncoder().encode(body).length > 3000) problems.push(`${path}: embed is over 3,000 bytes`);
  }
  expect(problems, problems.join('\n')).toEqual([]);
});

// "Copy as image": a literal picture of the entry, copied where the browser allows it (computers and phones), else saved as a file.
test('Copy as image puts a real PNG on the clipboard', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/g/fortunes-weave/units/alexandra');
  await page.getByRole('button', { name: 'Share Alexandra' }).first().click();
  await page.getByRole('button', { name: 'Copy as image' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Copied, paste it in Discord' })).toBeVisible({ timeout: 30_000 });
  const size = await page.evaluate(async () => {
    const items = await navigator.clipboard.read();
    const item = items.find((i) => i.types.includes('image/png'));
    return item ? (await item.getType('image/png')).size : 0;
  });
  expect(size, 'PNG bytes on the clipboard').toBeGreaterThan(20_000);
});

test('Copy as image is left out where the browser can’t copy pictures, with Download in its place', async ({ page }) => {
  await page.addInitScript(() => { Reflect.deleteProperty(window, 'ClipboardItem'); });
  await page.goto('/g/fortunes-weave/units/alexandra');
  await page.getByRole('button', { name: 'Share Alexandra' }).first().click();
  await expect(page.getByRole('button', { name: 'Download image' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Copy as image' })).toHaveCount(0);
});

test('a refused copy saves the picture instead', async ({ page }) => {
  await page.addInitScript(() => { Clipboard.prototype.write = () => Promise.reject(new DOMException('no', 'NotAllowedError')); });
  await page.goto('/g/fortunes-weave/units/alexandra');
  await page.getByRole('button', { name: 'Share Alexandra' }).first().click();
  const download = page.waitForEvent('download', { timeout: 30_000 });
  await page.getByRole('button', { name: 'Copy as image' }).click();
  expect((await download).suggestedFilename()).toBe('alexandra-village.png');
  await expect(page.getByRole('status').filter({ hasText: 'the image was saved' })).toBeVisible();
});

test('Download image saves a real PNG on a phone', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone', 'once, at phone width');
  await page.goto('/g/fortunes-weave/items/bakul');
  await page.getByRole('button', { name: 'Share Bakul' }).first().click();
  const download = page.waitForEvent('download', { timeout: 30_000 });
  await page.getByRole('button', { name: 'Download image' }).click();
  const file = await (await download).path();
  const bytes = (await import('node:fs')).readFileSync(file);
  expect(bytes.subarray(1, 4).toString(), 'a PNG file').toBe('PNG');
  expect(bytes.length, 'PNG bytes').toBeGreaterThan(20_000);
});

test('a map place and a tier list piece have their own Share', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'once');
  await page.goto('/g/fortunes-weave/world');
  await page.locator('#dungeons-and-places button[aria-label="Collapsed Fort"]').first().dispatchEvent('click');
  await page.getByRole('button', { name: 'Share Collapsed Fort' }).click();
  await expect(page.getByRole('button', { name: 'Copy as image' })).toBeInViewport();
  await page.goto('/g/fortunes-weave/units/unit-tiers?t=unit-tiers.eshmel');
  await expect(page.getByRole('button', { name: 'Share Eshmel' })).toBeVisible();
});
