import { test, expect, type Page, type Route } from '@playwright/test';
import { asksItself, fakeSignIn, json, shoot, supabaseKey, supabaseUrl, watch } from './helpers';

// Builds 15 and 86 (docs/blocks/ghosts.md): "Looks right" / "Looks wrong" under the words that changed, "Show in my app" and Pending
// in your own view, and withdrawing your own update. The database is stood in by a small in-memory one per test, so votes, ticks and
// withdrawals are exact: Eshmel (Units) has two waiting updates, one by kestrel_fw and one by the signed-in player.
const GAME = 'fortunes-weave';
const ME = '99999999-9999-4999-8999-999999999999'; // fakeSignIn's account
const KESTREL = '77777777-7777-4777-8777-777777777777';
type Content = { name: string; description?: string; sections: { label: string; text: string }[]; categories: Record<string, string> };

async function eshmel() {
  const res = await fetch(`${supabaseUrl()}/rest/v1/card_pointers?select=card:cards!inner(id,slug,block_key,game_id),revision:card_revisions(id,content)&channel=eq.stable&card.game_id=eq.${GAME}&card.block_key=eq.units&card.slug=eq.eshmel`, { headers: { apikey: supabaseKey() } });
  const [row] = await res.json() as { card: { id: string }; revision: { id: number; content: Content } }[];
  return { card: row.card.id, revision: row.revision.id, content: row.revision.content };
}

interface Db {
  drafts: { id: string; status: string; author_id: string; title: string; content: Content; created_at: string; card_id: string; base_revision_id: number }[];
  votes: { draft_id: string; voter_id: string; value: number }[];
  shows: { draft_id: string; player_id: string }[];
  calls: string[];
}
const KD = '00000000-0000-4000-8000-0000000000a1', MD = '00000000-0000-4000-8000-0000000000a2', OLD = '00000000-0000-4000-8000-0000000000a3';

/** A fresh stand-in database: kestrel's update (new words in the description) and mine (a new name). */
async function freshDb(): Promise<Db> {
  const e = await eshmel();
  const at = (days: number) => new Date(Date.now() - days * 86400000).toISOString();
  return {
    drafts: [
      { id: KD, status: 'open', author_id: KESTREL, title: 'Eshmel', content: { ...e.content, description: `${e.content.description} Leads the Vandhal company.` }, created_at: at(2), card_id: e.card, base_revision_id: e.revision },
      { id: MD, status: 'open', author_id: ME, title: 'Eshmel', content: { ...e.content, name: 'Eshmel the Bold' }, created_at: at(1), card_id: e.card, base_revision_id: e.revision },
      { id: OLD, status: 'declined', author_id: KESTREL, title: 'Eshmel', content: e.content, created_at: at(9), card_id: e.card, base_revision_id: e.revision },
    ],
    votes: [], shows: [], calls: [],
  };
}

const q = (url: string) => new URL(url).searchParams;
const eq = (p: URLSearchParams, k: string) => p.get(k)?.replace(/^eq\./, '');
const inList = (p: URLSearchParams, k: string) => /^in\.\((.*)\)$/.exec(p.get(k) ?? '')?.[1].split(',').map((x) => x.replace(/"/g, '')) ?? null;
const bodyOf = (r: Route) => { const b = r.request().postDataJSON(); return Array.isArray(b) ? b : [b]; };

/** Routes the stand-in database. Call after fakeSignIn (later routes win). */
async function stand(page: Page, db: Db) {
  const base = supabaseUrl();
  await asksItself(page);
  await page.route(`${base}/rest/v1/drafts*`, (route) => {
    const p = q(route.request().url());
    const blocks = inList(p, 'block_key'), ids = inList(p, 'id');
    const open = (s: string) => s === 'open' || s === 'checking';
    const view = (d: Db['drafts'][number]) => ({ ...d, block_key: 'units', action: 'edit', kind: 'fact', theory: false, author: { username: d.author_id === ME ? 'newcomer' : 'kestrel_fw' } });
    if (blocks) return json(route, blocks.includes('units') ? db.drafts.filter((d) => open(d.status)).map(view) : []);
    if (ids) return json(route, db.drafts.filter((d) => ids.includes(d.id)).map((d) => ({ id: d.id, status: d.status, title: d.title })));
    return route.fallback();
  });
  await page.route(`${base}/rest/v1/draft_scores*`, (route) => {
    const ids = inList(q(route.request().url()), 'draft_id') ?? [];
    return json(route, ids.map((id) => ({ draft_id: id, ups: db.votes.filter((v) => v.draft_id === id && v.value === 1).length, downs: db.votes.filter((v) => v.draft_id === id && v.value === -1).length })));
  });
  await page.route(`${base}/rest/v1/draft_votes*`, (route) => {
    const r = route.request(), p = q(r.url());
    db.calls.push(`${r.method()} votes`);
    if (r.method() === 'POST') {
      for (const v of bodyOf(route)) { db.votes = db.votes.filter((x) => !(x.draft_id === v.draft_id && x.voter_id === v.voter_id)); db.votes.push(v); }
      return json(route, [], 201);
    }
    if (r.method() === 'DELETE') { db.votes = db.votes.filter((v) => !(v.draft_id === eq(p, 'draft_id') && v.voter_id === eq(p, 'voter_id'))); return json(route, []); }
    return json(route, db.votes.filter((v) => v.voter_id === eq(p, 'voter_id')));
  });
  await page.route(`${base}/rest/v1/draft_shows*`, (route) => {
    const r = route.request(), p = q(r.url());
    db.calls.push(`${r.method()} shows`);
    if (r.method() === 'POST') {
      for (const s of bodyOf(route)) if (!db.shows.some((x) => x.draft_id === s.draft_id && x.player_id === s.player_id)) db.shows.push(s);
      return json(route, [], 201);
    }
    if (r.method() === 'DELETE') {
      const ids = inList(p, 'draft_id') ?? [eq(p, 'draft_id')];
      db.shows = db.shows.filter((s) => !(s.player_id === eq(p, 'player_id') && ids.includes(s.draft_id)));
      return json(route, []);
    }
    return json(route, db.shows.filter((s) => s.player_id === eq(p, 'player_id')).map((s) => {
      const d = db.drafts.find((x) => x.id === s.draft_id)!;
      return { draft_id: s.draft_id, draft: { status: d.status, title: d.title, game_id: GAME } };
    }));
  });
  await page.route(`${base}/rest/v1/rpc/own_draft`, (route) => {
    const { d, what } = route.request().postDataJSON();
    db.calls.push(`own_draft ${what}`);
    const dr = db.drafts.find((x) => x.id === d);
    if (dr && what === 'withdraw') dr.status = 'withdrawn';
    return json(route, null);
  });
}

const card = (page: Page) => page.locator('[role="dialog"][data-capture]').filter({ has: page.getByRole('heading', { level: 2 }) }).first();
const openGhost = async (page: Page, n: number) => {
  await card(page).getByRole('button', { name: /^\d+ updates? waiting$/ }).click();
  const bar = page.getByRole('toolbar', { name: 'Waiting updates' });
  await expect(bar).toBeVisible();
  for (let i = 1; i < n; i++) await bar.getByRole('button', { name: 'Next update' }).click();
  return bar;
};

test('the pair sits in the box with the change; looks right shows it in your app, and unticking keeps the vote', async ({ page }) => {
  const errors = watch(page);
  const db = await freshDb();
  await fakeSignIn(page, 30);
  await stand(page, db);
  await page.goto(`/g/${GAME}/units?e=units.eshmel`);
  await openGhost(page, 1);
  const c = card(page);
  // The very box that holds the changed words, in view as the update opens.
  const box = c.locator('.ghost-part').filter({ has: page.locator('ins') });
  await expect(box.locator('[data-check-box]')).toContainText('kestrel_fw’s fix · 2 days ago. Does it match your game?');
  await expect(c.locator('[data-check-box]')).toHaveCount(1);
  const right = box.getByRole('button', { name: 'Looks right' }), tick = box.getByRole('checkbox', { name: 'Show in my app' });
  // Clear of the phone's bar at the foot.
  await expect.poll(async () => { const b = await right.boundingBox(); return b && b.y > 150 && b.y + b.height < page.viewportSize()!.height - 100; }).toBe(true);
  await page.waitForTimeout(500);
  await expect(tick, 'nothing to tick before you have said so').toHaveCount(0);
  await shoot(page, 'ghost-pair');

  await right.click();
  await expect(right).toHaveAttribute('aria-pressed', 'true');
  await expect(tick).toBeChecked();
  await expect(page.getByRole('toolbar', { name: 'Waiting updates' }), 'nothing closes').toBeVisible();
  expect(db.votes).toEqual([{ draft_id: KD, voter_id: ME, value: 1 }]);
  expect(db.shows).toEqual([{ draft_id: KD, player_id: ME }]);
  await shoot(page, 'ghost-checked');

  await tick.uncheck();
  await expect(tick).not.toBeChecked();
  expect(db.shows).toEqual([]);
  expect(db.votes).toHaveLength(1);
  await expect(right).toHaveAttribute('aria-pressed', 'true');
  expect(errors).toEqual([]);
});

test('looks wrong offers one line, which goes in the chat of the entry', async ({ page }) => {
  const errors = watch(page), db = await freshDb(), said: Record<string, unknown>[] = [];
  await fakeSignIn(page, 30);
  await stand(page, db);
  await page.route(`${supabaseUrl()}/rest/v1/chat_messages*`, (r) => { if (r.request().method() !== 'POST') return r.fallback(); said.push(r.request().postDataJSON()); return json(r, [], 201); });
  await page.goto(`/g/${GAME}/units?e=units.eshmel`);
  await openGhost(page, 1);
  const box = card(page).locator('[data-check-box]');
  await box.getByRole('button', { name: 'Looks wrong' }).click();
  await expect.poll(() => db.votes).toEqual([{ draft_id: KD, voter_id: ME, value: -1 }]);
  expect(db.shows).toEqual([]);
  const line = box.getByRole('textbox', { name: /What’s in your game/ });
  await line.fill('She leads nobody');
  await shoot(page, 'ghost-looks-wrong');
  await line.press('Enter');
  await expect(box.getByRole('status')).toHaveText('Sent. It’s in the chat.');
  expect(said).toMatchObject([{ body: 'In my game: She leads nobody', author_id: ME, game_id: GAME }]);
  // A changed mind moves the vote.
  await box.getByRole('button', { name: 'Looks right' }).click();
  await expect.poll(() => db.votes).toEqual([{ draft_id: KD, voter_id: ME, value: 1 }]);
  expect(errors).toEqual([]);
});

test("the author has no pair to tap, their update starts ticked, and Withdraw takes it away for everyone", async ({ page, browser }) => {
  const errors = watch(page);
  const db = await freshDb();
  // As sendDraft does on sending: your own update starts in your view.
  db.shows.push({ draft_id: MD, player_id: ME });
  await fakeSignIn(page, 30);
  await stand(page, db);
  await page.goto(`/g/${GAME}/units?e=units.eshmel`);
  await expect(card(page).locator('[data-pending]')).toHaveText('Pending · only in your app');
  await openGhost(page, 2);
  const c = card(page);
  await expect(c.locator('[data-check-box]')).toContainText(/Your fix · yesterday\.\s*no votes yet/i);
  await expect(c.getByRole('button', { name: /^Looks/ })).toHaveCount(0);
  await expect(c.getByRole('checkbox', { name: 'Show in my app' })).toBeChecked();

  await c.getByRole('button', { name: 'Withdraw' }).click();
  await c.getByRole('group', { name: 'Withdraw this update' }).getByRole('button', { name: 'Withdraw' }).click();
  await expect(card(page).getByRole('button', { name: '1 update waiting' })).toBeVisible();
  expect(db.calls).toContain('own_draft withdraw');
  expect(db.shows).toEqual([]);

  // Someone else, signed out, sees only kestrel's.
  const other = await browser.newPage();
  await stand(other, db);
  await other.goto(`/g/${GAME}/units?e=units.eshmel`);
  await expect(card(other).getByRole('button', { name: '1 update waiting' })).toBeVisible();
  await other.close();
  expect(errors).toEqual([]);
});

test('Pending stays in your view across a reload and a new visit, marked', async ({ page, context }) => {
  const errors = watch(page);
  const db = await freshDb();
  db.shows.push({ draft_id: KD, player_id: ME });
  await fakeSignIn(page, 30);
  await stand(page, db);
  await page.goto(`/g/${GAME}/units?e=units.eshmel`);
  const c = card(page);
  await expect(c.locator('[data-pending]')).toHaveText('Pending · only in your app');
  await expect(c).toContainText('Leads the Vandhal company.');
  await shoot(page, 'ghost-pending');
  await page.reload();
  await expect(card(page).locator('[data-pending]')).toBeVisible();
  await expect(card(page)).toContainText('Leads the Vandhal company.');
  const later = await context.newPage();
  await stand(later, db);
  await later.goto(`/g/${GAME}/units?e=units.eshmel`);
  await expect(card(later).locator('[data-pending]')).toBeVisible();
  await later.close();
  expect(errors).toEqual([]);
});

test('a kept update that was turned down leaves your view, with a note said once', async ({ page }) => {
  const errors = watch(page);
  const db = await freshDb();
  db.shows.push({ draft_id: OLD, player_id: ME });
  await fakeSignIn(page, 30);
  await stand(page, db);
  await page.goto(`/g/${GAME}/units?e=units.eshmel`);
  await expect(page.locator('[data-show-notes]')).toHaveText('An update you were showing for Eshmel was turned down.');
  await expect(card(page).locator('[data-pending]')).toHaveCount(0);
  expect(db.shows).toEqual([]);
  await page.reload();
  await expect(card(page).getByRole('button', { name: '2 updates waiting' })).toBeVisible();
  await expect(page.locator('[data-show-notes]')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('signed out: the same pair asks to sign in and comes back to the same update; what was ticked on this device stays', async ({ page }) => {
  const errors = watch(page);
  const db = await freshDb();
  await stand(page, db);
  await page.goto(`/g/${GAME}/units?e=units.eshmel`);
  await openGhost(page, 2);
  const c = card(page);
  await expect(c.getByRole('checkbox', { name: 'Show in my app' })).toHaveCount(0);
  await c.getByRole('button', { name: 'Looks right' }).click();
  await expect(page.getByRole('dialog', { name: 'Sign in' })).toContainText('Sign in to vote');
  await page.getByRole('dialog', { name: 'Sign in' }).getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('toolbar', { name: 'Waiting updates' })).toBeVisible();

  // Ticked before Build 86, when a visitor could.
  await page.evaluate(([g, id]) => localStorage.setItem(`village:shows:${g}`, JSON.stringify([id])), [GAME, MD]);
  expect(db.calls.filter((x) => x.includes('shows'))).toEqual([]);
  await page.reload();
  await expect(card(page).locator('[data-pending]')).toBeVisible();
  await expect(card(page).getByRole('heading', { level: 2 })).toContainText('Eshmel the Bold');

  // Coming back from signing in: the address names the update, and it opens again.
  await page.goto(`/g/${GAME}/units?e=units.eshmel&ghost=${MD}`);
  await expect(page.getByRole('toolbar', { name: 'Waiting updates' })).toContainText('2/2');
  await expect(page).not.toHaveURL(/ghost=/);
  expect(errors).toEqual([]);
});
