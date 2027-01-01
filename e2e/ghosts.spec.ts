import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test, expect, type Page, type Locator } from '@playwright/test';
import { asksItself, fakeSignIn, json, shoot, supabaseKey, supabaseUrl, watch } from './helpers';

// Waiting updates as ghosts on entry cards (Build 14, docs/blocks/ghosts.md), signed out. The database's open Drafts are
// stood in for, written against each entry's live version, so the cards always have 0, 1 or 3 updates to show:
//   Eshmel (Units, a character's profile)   3 updates: a new name, new words in the description, a stat
//   Hong Hua (Units)                        none
//   Borges (Foes, the plain card)           1 removal
//   Recruitment (How to, a guide)           1 update: the tip's words
const GAME = 'fortunes-weave';
type Content = { name: string; description?: string; stats?: Record<string, number>; sections: { label: string; text: string }[]; categories: Record<string, string> };
type Live = { card: string; revision: number; content: Content };

/** An entry's live version, straight from the database (read as any visitor can). */
async function live(block: string, slug: string): Promise<Live> {
  const base = supabaseUrl(), key = supabaseKey();
  const res = await fetch(`${base}/rest/v1/card_pointers?select=card:cards!inner(id,slug,block_key,game_id),revision:card_revisions(id,content)&channel=eq.stable&card.game_id=eq.${GAME}&card.block_key=eq.${block}&card.slug=eq.${slug}`, { headers: { apikey: key } });
  const [row] = await res.json() as { card: { id: string }; revision: { id: number; content: Content } }[];
  return { card: row.card.id, revision: row.revision.id, content: row.revision.content };
}

let n = 0;
const draft = (block: string, l: Live, content: Content, action: 'edit' | 'remove' = 'edit', daysAgo = 2) => ({
  id: `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`, card_id: l.card, block_key: block, base_revision_id: l.revision,
  action, kind: 'fact', theory: false, created_at: new Date(Date.now() - daysAgo * 86400000).toISOString(), content,
  author: { username: 'kestrel_fw', display_name: 'Kestrel' },
});

/** Stands in the open Drafts; keeps every drafts request's address, to check how the app asks. */
async function standIn(page: Page) {
  const [eshmel, borges, recruit] = await Promise.all([live('units', 'eshmel'), live('foes', 'borges'), live('how-to', 'recruit-a-unit')]);
  const c = eshmel.content;
  const firstStat = Object.keys(c.stats ?? {})[0];
  const tip = recruit.content.sections.find((s) => s.label === 'Tip');
  const drafts = [
    draft('units', eshmel, { ...c, name: `${c.name} the Bold` }, 'edit', 3),
    draft('units', eshmel, { ...c, description: `${c.description} Leads the Vandhal company.` }, 'edit', 2),
    draft('units', eshmel, { ...c, stats: { ...c.stats, [firstStat]: (c.stats?.[firstStat] ?? 0) + 1 } }, 'edit', 1),
    draft('foes', borges, borges.content, 'remove'),
    draft('how-to', recruit, { ...recruit.content, sections: recruit.content.sections.map((s) => (s === tip ? { ...s, text: `${s.text} Ask twice.` } : s)) }),
  ];
  const asked: string[] = [];
  const base = supabaseUrl();
  await asksItself(page);
  await page.route(`${base}/rest/v1/drafts*`, (route) => {
    const url = decodeURIComponent(route.request().url());
    asked.push(url);
    const blocks = /block_key=in\.\(([^)]*)\)/.exec(url)?.[1].split(',').map((b) => b.replace(/"/g, '')) ?? [];
    return json(route, drafts.filter((d) => blocks.includes(d.block_key)));
  });
  await page.route(`${base}/rest/v1/draft_scores*`, (route) => json(route, []));
  return { asked, eshmel, drafts };
}

/** A sideways swipe on the card, as a finger makes it. */
async function swipe(card: Locator, dx: number) {
  await card.evaluate((el, d) => {
    const r = el.getBoundingClientRect();
    const at = (type: string, x: number) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType: 'touch', pointerId: 7, clientX: x, clientY: r.top + 120, isPrimary: true }));
    const x0 = r.left + r.width / 2;
    at('pointerdown', x0);
    at('pointerup', x0 + d);
  }, dx);
}

test('a character with three waiting updates: cue, dot, bar, swipe, close and Back', async ({ page }) => {
  const errors = watch(page);
  const { asked } = await standIn(page);
  await page.goto(`/g/${GAME}/units?e=units.eshmel`);
  const block = page.locator('#units');
  const card = page.getByRole('dialog', { name: 'Eshmel', exact: true }), cue = card.getByRole('button', { name: '3 updates waiting' });
  await expect(cue).toBeVisible();
  // The list behind the card marks who has updates waiting; Hong Hua has none.
  await expect(block.locator('[data-entry="units.eshmel"] [data-waiting]')).toHaveCount(1);
  await expect(block.locator('[data-entry="units.hong-hua"]')).toHaveCount(1);
  await expect(block.locator('[data-entry="units.hong-hua"] [data-waiting]')).toHaveCount(0);

  // Where the page is as the tap lands, not before: Playwright scrolls a button that's still settling into place to reach it.
  await cue.evaluate((el) => el.addEventListener('click', () => { document.documentElement.dataset.tappedAt = String(window.scrollY); }, { capture: true, once: true }));
  await cue.click();
  const top = Number(await page.locator('html').getAttribute('data-tapped-at') ?? NaN);
  const bar = page.getByRole('toolbar', { name: 'Waiting updates' });
  await expect(bar).toContainText('1/3');
  // The first, oldest: the name, its new words beside the old.
  await expect(card.locator('[data-check-box]')).toContainText('kestrel_fw’s fix · 3 days ago.');
  await expect(card.locator('[data-ghost="changed"] ins').first()).toContainText('the Bold');
  await card.locator('[data-check-box]').scrollIntoViewIfNeeded();
  await shoot(page, 'ghost-character');

  await bar.getByRole('button', { name: 'Next update' }).click();
  await expect(bar).toContainText('2/3');
  await expect(card.locator('[data-ghost] ins')).toContainText('Leads the Vandhal company.');
  await card.locator('[data-ghost] ins').evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await shoot(page, 'ghost-character-words');
  // A sideways swipe moves along too, and back.
  await swipe(card.locator('.thin-scroll').first(), -160);
  await expect(bar).toContainText('3/3');
  await expect(card.locator('[data-ghost="changed"] del').first()).toBeVisible();
  await card.locator('[data-ghost="changed"] del').first().scrollIntoViewIfNeeded();
  await shoot(page, 'ghost-character-stat');
  await swipe(card.locator('.thin-scroll').first(), 160);
  await expect(bar).toContainText('2/3');

  await bar.getByRole('button', { name: 'Close updates' }).click();
  await expect(bar).toHaveCount(0);
  await expect(card.locator('[data-ghost]')).toHaveCount(0);
  await expect(cue).toBeVisible();
  await expect.poll(() => page.evaluate((y) => Math.abs(window.scrollY - y), top)).toBeLessThanOrEqual(4);

  // The phone's Back closes it too, and stays on the page.
  await cue.click();
  await expect(bar).toBeVisible();
  await page.goBack();
  await expect(bar).toHaveCount(0);
  await expect(page).toHaveURL(/\/units/);
  await expect(cue).toBeVisible();

  // One request per Page for its Blocks; no card asks on its own.
  expect(asked.length).toBeGreaterThan(0);
  expect(asked.every((u) => u.includes('block_key=in.') && !u.includes('card_id=eq.'))).toBe(true);
  expect(errors).toEqual([]);
});

test('Visitor view leaves out the updates a moderator keeps in their own app', async ({ page }) => {
  const errors = watch(page), wrote: string[] = [];
  await fakeSignIn(page, 30);
  await page.route(`${supabaseUrl()}/rest/v1/moderators*`, (r) => json(r, [{ game_id: null }]));
  const { drafts } = await standIn(page);
  await page.route(`${supabaseUrl()}/rest/v1/draft_shows*`, (r) => {
    if (r.request().method() !== 'GET') { wrote.push(r.request().method()); return r.fulfill({ status: 201 }); }
    return json(r, [{ draft_id: drafts[0].id, draft: { status: 'open', title: 'Eshmel', game_id: GAME } }]);
  });
  await page.goto(`/g/${GAME}/units?e=units.eshmel`);
  const block = page.getByRole('dialog', { name: 'Eshmel', exact: true }), kept = block.getByText('only in your app');
  await expect(kept.first()).toBeVisible();
  await page.evaluate(() => localStorage.setItem('village:view-as', 'visitor'));
  await page.reload();
  const cue = block.getByRole('button', { name: '3 updates waiting' });
  await expect(cue).toBeVisible();
  await expect(kept).toHaveCount(0);
  // As a visitor has it: the pair, which asks to sign in, and nothing to tick.
  await cue.click();
  await expect(block.getByRole('button', { name: 'Looks right' })).toBeVisible();
  await expect(block.getByRole('checkbox', { name: 'Show in my app' })).toHaveCount(0);
  await block.getByRole('button', { name: 'Looks right' }).click();
  await expect(page.getByRole('dialog', { name: 'Sign in' })).toBeVisible();
  expect(wrote).toEqual([]);
  expect(errors).toEqual([]);
});

test('an entry with no updates shows no cue', async ({ page }) => {
  const errors = watch(page);
  await standIn(page);
  await page.goto(`/g/${GAME}/units?e=units.hong-hua`);
  await expect(page.getByRole('dialog').getByRole('heading', { level: 2, name: /Hong Hua/ })).toBeVisible();
  // The Page's drafts have come in (Eshmel's dot) before checking Hong Hua has none.
  await expect(page.locator('#units [data-waiting]').first()).toBeAttached();
  await expect(page.getByRole('button', { name: /^\d+ updates? waiting$/ })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('a removal marks the whole card "Removed"', async ({ page }) => {
  const errors = watch(page);
  await standIn(page);
  await page.goto(`/g/${GAME}/world?e=foes.borges`);
  const dialog = page.getByRole('dialog', { name: 'Borges' });
  await dialog.getByRole('button', { name: '1 update waiting' }).click();
  await expect(page.getByRole('toolbar', { name: 'Waiting updates' })).toContainText('1/1');
  await expect(dialog.locator('[data-ghost="removed"]')).toContainText('Removed');
  await expect(dialog.locator('[data-check-box]')).toContainText(/kestrel_fw’s request · .* ago\. Should it leave the app\?/);
  await shoot(page, 'ghost-removal');
  // Escape closes the ghost first, then the card.
  await page.keyboard.press('Escape');
  await expect(dialog.locator('[data-ghost]')).toHaveCount(0);
  await expect(dialog).toBeVisible();
  expect(errors).toEqual([]);
});

test("a guide's waiting update marks its changed part", async ({ page }) => {
  const errors = watch(page);
  await standIn(page);
  await page.goto(`/g/${GAME}/guides?e=how-to.recruit-a-unit`);
  await page.getByRole('button', { name: '1 update waiting' }).click();
  const changed = page.locator('article [data-ghost="changed"]');
  await expect(changed).toHaveCount(1);
  await expect(changed.locator('ins')).toContainText('Ask twice.');
  await expect(changed.locator('[data-check-box]')).toContainText('kestrel_fw’s fix · 2 days ago.');
  await shoot(page, 'ghost-guide');
  expect(errors).toEqual([]);
});

test('a Page that takes over late, its waiting updates already here, is not thrown away and drawn again', async ({ page, baseURL }) => {
  test.skip(test.info().project.name !== 'phone', "the Home button, which asks first, is a phone's");
  const errors = watch(page);
  await standIn(page);
  // A slow connection: the Page's own part comes a while after the bar's, which has asked what's waiting by then (React's error 418).
  let letIn = () => {};
  const held = new Promise<void>((ok) => { letIn = ok; });
  const slow = createServer(async (q, r) => {
    const a = await fetch(baseURL + q.url!, { headers: { cookie: q.headers.cookie ?? '', accept: q.headers.accept ?? '*/*', ...(q.headers.rsc ? { rsc: '1' } : {}) } });
    const body = Buffer.from(await a.arrayBuffer()), html = q.headers['sec-fetch-dest'] === 'document' ? body.toString() : '';
    r.writeHead(a.status, { 'content-type': a.headers.get('content-type') ?? 'text/plain' });
    // Everything is sent but the line that puts the Page's part in its place.
    const part = /id="(S:\w+)"/.exec(html.slice(html.lastIndexOf('<div hidden id="S:', html.indexOf('class="page-field'))))?.[1];
    const place = new RegExp(`\\$RC\\("B:\\w+","${part}"\\)`).exec(html)?.[0], end = '</body></html>';
    if (place) { r.write(html.replace(place, () => '').replace(end, '')); await held; r.end(`<script>${place}</script>${end}`); } else r.end(body);
  });
  // A server just started draws more of the page late (its header too), in another order: from the second visit on it's only the bar and the Page.
  await expect(async () => expect(await (await fetch(`${baseURL}/g/${GAME}/guides/how-to.recruit-a-unit`)).text()).not.toContain('id="B:2"')).toPass();
  await new Promise<void>((ok) => { slow.listen(0, 'localhost', ok); });
  try {
    const asked = page.waitForResponse(/rest\/v1\/drafts\?/);
    await page.goto(`http://localhost:${(slow.address() as AddressInfo).port}/g/${GAME}/guides/how-to.recruit-a-unit`, { waitUntil: 'commit' });
    await asked;
    await page.waitForTimeout(1000); // and the answer is taken in
    await expect(page.locator('main .page-field')).toHaveCount(0);
    await page.locator('.page-field').evaluate((el: HTMLElement) => { el.dataset.firstDrawn = ''; });
    letIn();
    await expect(page.getByRole('button', { name: '1 update waiting' })).toBeVisible();
    // What the server sent is what's on screen, taken over and not replaced.
    await expect(page.locator('main .page-field[data-first-drawn]')).toBeVisible();
    expect(errors, 'console errors').toEqual([]);
  } finally { letIn(); slow.close(); slow.closeAllConnections(); }
});
