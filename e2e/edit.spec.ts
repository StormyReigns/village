import { test, expect, type Page, type Route } from '@playwright/test';
import { asksItself, fakeSignIn, json, shoot, supabaseKey, supabaseUrl, watch } from './helpers';

// Build 17 (docs/blocks/ghosts.md): Fix turns the card itself into the editor, posting shows the player's update as its
// ghost, an author edits their own waiting update in place, and one amber outline marks what can be edited. The drafts
// tables are stood in for, so posting is exact and nothing reaches the real database.
const GAME = 'fortunes-weave';
const ME = '99999999-9999-4999-8999-999999999999'; // fakeSignIn's account
type Content = { name: string; description?: string; stats?: Record<string, number>; perRoute?: Record<string, { label: string; text: string }[]>; sections: unknown[]; categories: Record<string, string> };

async function eshmel() {
  const res = await fetch(`${supabaseUrl()}/rest/v1/card_pointers?select=card:cards!inner(id,slug,block_key,game_id),revision:card_revisions(id,content)&channel=eq.stable&card.game_id=eq.${GAME}&card.block_key=eq.units&card.slug=eq.eshmel`, { headers: { apikey: supabaseKey() } });
  const [row] = await res.json() as { card: { id: string }; revision: { id: number; content: Content } }[];
  return { card: row.card.id, revision: row.revision.id, content: row.revision.content };
}

interface Db { drafts: Record<string, unknown>[]; posts: Record<string, unknown>[]; rpc: Record<string, unknown>[]; shows: string[] }
const MINE = '00000000-0000-4000-8000-0000000000c1';

async function freshDb(withMine = false): Promise<Db> {
  const db: Db = { drafts: [], posts: [], rpc: [], shows: [] };
  if (withMine) {
    const e = await eshmel();
    db.drafts.push({ id: MINE, status: 'open', card_id: e.card, block_key: 'units', base_revision_id: e.revision, action: 'edit', kind: 'fact', theory: false,
      title: 'Eshmel', content: { ...e.content, description: `${e.content.description} Leads the Vandhal company.` }, created_at: new Date(Date.now() - 3600000).toISOString(),
      author_id: ME, author: { username: 'newcomer', display_name: 'Newcomer' } });
    db.shows.push(MINE);
  }
  return db;
}

/** The drafts tables, stood in. Call after fakeSignIn (later routes win). */
async function stand(page: Page, db: Db) {
  const base = supabaseUrl();
  await asksItself(page);
  await page.route(`${base}/rest/v1/drafts*`, async (route: Route) => {
    const r = route.request();
    if (r.method() === 'POST') {
      const b = r.postDataJSON();
      db.posts.push(b);
      const id = `00000000-0000-4000-8000-${String(900 + db.posts.length).padStart(12, '0')}`;
      db.drafts.push({ ...b, id, status: 'open', action: b.action ?? 'edit', created_at: new Date().toISOString(), author: { username: 'newcomer', display_name: 'Newcomer' } });
      return json(route, { id }, 201);
    }
    const blocks = /^in\.\((.*)\)$/.exec(new URL(r.url()).searchParams.get('block_key') ?? '')?.[1].split(',');
    if (blocks) return json(route, db.drafts.filter((d) => blocks.includes(d.block_key as string) && d.status === 'open'));
    const ids = /^in\.\((.*)\)$/.exec(new URL(r.url()).searchParams.get('id') ?? '')?.[1].split(',');
    if (ids) return json(route, db.drafts.filter((d) => ids.includes(d.id as string)).map((d) => ({ id: d.id, status: d.status, title: d.title })));
    return route.fallback();
  });
  await page.route(`${base}/rest/v1/draft_credits*`, (route) => json(route, [], 201));
  await page.route(`${base}/rest/v1/draft_scores*`, (route) => json(route, []));
  await page.route(`${base}/rest/v1/draft_votes*`, (route) => json(route, []));
  await page.route(`${base}/rest/v1/draft_shows*`, (route) => {
    const r = route.request();
    if (r.method() === 'POST') { for (const s of [r.postDataJSON()].flat()) if (!db.shows.includes(s.draft_id)) db.shows.push(s.draft_id); return json(route, [], 201); }
    if (r.method() === 'DELETE') return json(route, []);
    return json(route, db.shows.map((id) => ({ draft_id: id, draft: { status: 'open', title: 'Eshmel', game_id: GAME } })));
  });
  await page.route(`${base}/rest/v1/chat_messages*`, (route) => route.fulfill({ status: 200, headers: { 'content-range': '*/0', 'access-control-allow-origin': '*', 'access-control-expose-headers': 'content-range', 'content-type': 'application/json' }, body: route.request().method() === 'HEAD' ? '' : '[]' }));
  await page.route(`${base}/rest/v1/rpc/own_draft`, (route) => {
    const b = route.request().postDataJSON();
    db.rpc.push(b);
    const d = db.drafts.find((x) => x.id === b.d);
    if (d && b.what === 'replace') d.content = b.new_content;
    return json(route, null);
  });
}

const card = (page: Page) => page.locator('[role="dialog"][data-capture]').filter({ has: page.getByRole('heading', { level: 2 }) }).first();
const editor = (page: Page) => page.locator('[data-card-editor]');
/** Fix on Eshmel's card, once the page shows Eshmel (it opens on the first character until it reads the address). */
async function fixEshmel(page: Page) {
  await expect(card(page).getByRole('heading', { level: 2, name: /^Eshmel/ })).toBeVisible();
  await card(page).getByRole('link', { name: 'Fix', exact: true }).click();
  await expect(editor(page)).toBeVisible();
}

test('Fix turns the card into the editor: a stat and a recruit row, posted as one update, shown as its ghost', async ({ page }) => {
  const errors = watch(page);
  const db = await freshDb();
  await fakeSignIn(page, 30);
  await stand(page, db);
  await page.goto(`/g/${GAME}/units?e=units.eshmel`);
  // Browsing: nothing has the editable outline.
  await expect(card(page).getByRole('heading', { level: 2 })).toBeVisible();
  await expect(page.locator('.editable')).toHaveCount(0);

  await fixEshmel(page);
  const ed = editor(page);
  await expect(ed).toBeVisible();
  await expect(ed).toContainText('Units › Eshmel');
  await expect(ed).toContainText('Fixing Eshmel');
  await expect(ed).toHaveClass(/editable/);
  await expect(page).toHaveURL(/\/units/);
  const post = ed.getByRole('button', { name: /^Post my update/ });
  await expect(post).toBeDisabled();
  await ed.evaluate((el) => el.scrollIntoView({ block: 'start' }));
  await page.evaluate(() => window.scrollBy(0, -80));
  await shoot(page, 'card-editor-top');

  const hp = ed.getByRole('spinbutton', { name: 'HP' }).or(ed.getByRole('textbox', { name: 'HP' })).first();
  const was = Number(await hp.inputValue());
  await hp.fill(String(was + 1));
  await ed.getByRole('group', { name: 'Routes' }).or(ed.locator('fieldset', { hasText: 'Routes' })).first().getByRole('textbox', { name: 'Leda' }).fill('Chapter 2, after the bridge');
  await expect(post).toHaveText('Post my update · 2 changes');
  await shoot(page, 'card-editor');
  await post.click();

  // One update, both changes in it.
  await expect.poll(() => db.posts.length).toBe(1);
  const sent = db.posts[0].content as Content;
  expect(sent.stats?.hp).toBe(was + 1);
  expect(sent.perRoute?.leda?.[0]?.text).toBe('Chapter 2, after the bridge');
  // The card goes to the player's new update, last in the bar, with "Show in my app" ticked and the note.
  const bar = page.getByRole('toolbar', { name: 'Waiting updates' });
  await expect(bar).toContainText('1/1');
  await expect(card(page).locator('[data-posted]')).toHaveText('Your update is up and shows in your app. Others can check it now.');
  await expect(card(page).getByRole('checkbox', { name: 'Show in my app' })).toBeChecked();
  // Ghost view: its ways in carry the outline; the ghost keeps its own violet look.
  await expect(card(page).getByRole('link', { name: 'Fix', exact: true })).toHaveClass(/editable/);
  await expect(card(page).locator('[data-ghost]').first()).toHaveClass(/ghost-part/);
  await card(page).locator('[data-posted]').evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await shoot(page, 'card-posted');
  expect(errors).toEqual([]);
});

test('Cancel and Post stay on screen however far down the form goes, on the page and in a sheet', async ({ page }) => {
  const errors = watch(page), db = await freshDb();
  await fakeSignIn(page, 30);
  await stand(page, db);
  await page.goto(`/g/${GAME}/units?e=units.eshmel`);
  const ed = editor(page), post = ed.getByRole('button', { name: /^Post my update/ }), cancel = ed.getByRole('button', { name: 'Cancel' });
  const inView = async (where: string) => {
    for (const b of [post, cancel]) {
      await expect(b, where).toBeInViewport({ ratio: 1 });
      // Not under anything else that's pinned, either.
      expect(await b.evaluate((el) => { const r = el.getBoundingClientRect(); return el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) || (el as HTMLButtonElement).disabled; }), where).toBe(true);
    }
  };
  await fixEshmel(page);
  await page.waitForTimeout(700);
  await inView('as it opens');
  await shoot(page, 'card-editor-opens');
  await ed.getByRole('textbox', { name: /Description|About/ }).first().fill('Leads the Vandhal company, from the front.');
  await inView('after typing');
  await shoot(page, 'card-editor-typed');
  await ed.getByText('Where can others check this?').scrollIntoViewIfNeeded();
  await inView('at the foot');
  await cancel.click();
  await expect(ed).toHaveCount(0);
  // An item's card is a sheet, which scrolls in a box of its own.
  await page.goto(`/g/${GAME}/world?e=dungeons-and-places.corroios-fort-ruins`);
  await page.locator('[data-capture][role="dialog"]').getByRole('link', { name: 'Fix', exact: true }).click();
  await expect(ed).toBeVisible();
  await ed.getByText('Where can others check this?').scrollIntoViewIfNeeded();
  await inView('in a sheet');
  await shoot(page, 'card-editor-sheet');
  for (const width of [390, 320]) {
    if (test.info().project.name !== 'phone') break;
    await page.setViewportSize({ width, height: 420 }); // what an Android keyboard leaves
    await inView(`${width} px, keyboard up`);
    if (width === 320) await shoot(page, 'card-editor-320');
  }
  expect(errors).toEqual([]);
});

test('editing your own waiting update saves over it, not as another', async ({ page }) => {
  const errors = watch(page);
  const db = await freshDb(true);
  await fakeSignIn(page, 30);
  await stand(page, db);
  await page.goto(`/g/${GAME}/units?e=units.eshmel`);
  await card(page).getByRole('button', { name: '1 update waiting' }).click();
  await card(page).getByRole('button', { name: 'Edit' }).click();
  const ed = editor(page);
  await expect(ed).toContainText('Editing your update to Eshmel');
  const about = ed.getByRole('textbox', { name: /Description|About/ }).first();
  await expect(about).toHaveValue(/Leads the Vandhal company\./);
  await about.fill('Your avatar. Leads the Vandhal company from chapter 2.');
  await ed.getByRole('button', { name: /^Post my update · 1 change$/ }).click();
  await expect.poll(() => db.rpc.length).toBe(1);
  expect(db.rpc[0]).toMatchObject({ d: MINE, what: 'replace' });
  expect((db.rpc[0].new_content as Content).description).toBe('Your avatar. Leads the Vandhal company from chapter 2.');
  expect(db.posts).toEqual([]);
  await expect(page.getByRole('toolbar', { name: 'Waiting updates' })).toContainText('1/1');
  expect(errors).toEqual([]);
});

test('Cancel keeps nothing; unsent work survives a reload and shows in the Workshop', async ({ page }) => {
  const errors = watch(page);
  const db = await freshDb();
  await fakeSignIn(page, 30);
  await stand(page, db);
  await page.goto(`/g/${GAME}/units?e=units.eshmel`);
  const key = `village:draft:${GAME}:entry:units:eshmel`;

  await fixEshmel(page);
  let about = editor(page).getByRole('textbox', { name: /Description|About/ }).first();
  const original = await about.inputValue();
  await about.fill('Something I typed and then thought better of.');
  await expect.poll(() => page.evaluate((k) => localStorage.getItem(k), key)).not.toBeNull();
  await editor(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(editor(page)).toHaveCount(0);
  expect(await page.evaluate((k) => localStorage.getItem(k), key)).toBeNull();
  await fixEshmel(page);
  about = editor(page).getByRole('textbox', { name: /Description|About/ }).first();
  await expect(about).toHaveValue(original);

  // Typed, then the page reloads: it comes back, on the card and in the Workshop.
  await about.fill('Kept across a reload.');
  await expect.poll(() => page.evaluate((k) => localStorage.getItem(k), key)).toContain('Kept across a reload.');
  await page.reload();
  await fixEshmel(page);
  await expect(editor(page).getByRole('textbox', { name: /Description|About/ }).first()).toHaveValue('Kept across a reload.');
  await expect(editor(page)).toContainText('Picked up where you left off');
  await page.goto(`/g/${GAME}/workshop?fix=units.eshmel`);
  await expect(page.locator('#entry-form').getByRole('textbox', { name: /Description|About/ }).first()).toHaveValue('Kept across a reload.');
  expect(errors).toEqual([]);
});

test('every field of the old form is reachable on the card', async ({ page }) => {
  test.skip(test.info().project.name !== 'desktop', 'the same form at either width');
  const errors = watch(page);
  const db = await freshDb();
  await fakeSignIn(page, 30);
  await stand(page, db);
  const labels = async (root: ReturnType<Page['locator']>) => (await root.locator('form#entry-form').locator('span.text-sm.font-bold, legend, [role="group"][aria-label]').evaluateAll(
    (els) => els.map((el) => (el.getAttribute('aria-label') ?? el.textContent ?? '').replace(/\s*\(.*\)\s*$/, '').replace(/\s*\*$/, '').trim()).filter(Boolean)));
  await page.goto(`/g/${GAME}/workshop?fix=units.eshmel`);
  await expect(page.locator('form#entry-form')).toBeVisible();
  const workshop = new Set(await labels(page.locator('body')));
  await page.goto(`/g/${GAME}/units?e=units.eshmel`);
  await fixEshmel(page);
  await editor(page).getByRole('button', { name: 'More fields' }).click();
  const onCard = new Set(await labels(editor(page)));
  const missing = [...workshop].filter((l) => !onCard.has(l));
  expect(missing).toEqual([]);
  expect(workshop.size).toBeGreaterThan(5);
  expect(errors).toEqual([]);
});

test('a guide is fixed in place, over the app', async ({ page }) => {
  const errors = watch(page);
  const db = await freshDb();
  await fakeSignIn(page, 30);
  await stand(page, db);
  await page.goto(`/g/${GAME}/guides?e=how-to.recruit-a-unit`);
  await page.getByRole('link', { name: 'Fix', exact: true }).click();
  await expect(editor(page)).toContainText('Fixing Recruitment');
  await expect(page).toHaveURL(/\/guides/);
  expect(errors).toEqual([]);
});

test('a Timeline row has its own Fix', async ({ page }) => {
  const errors = watch(page);
  const db = await freshDb();
  await fakeSignIn(page, 30);
  await stand(page, db);
  await page.goto(`/g/${GAME}/story`);
  const row = page.locator('#story li').first();
  const name = (await row.locator('h3').first().textContent())!.trim();
  await row.getByRole('link', { name: 'Fix', exact: true }).click();
  await expect(editor(page)).toContainText('Fixing');
  await expect(editor(page)).toContainText(name.split(' ')[0]);
  await expect(page).toHaveURL(/\/story/);
  await shoot(page, 'timeline-editor');
  expect(errors).toEqual([]);
});

test('signed out: posting asks to sign in', async ({ page }) => {
  const errors = watch(page);
  const db = await freshDb();
  await stand(page, db);
  await page.goto(`/g/${GAME}/units?e=units.eshmel`);
  await fixEshmel(page);
  const about = editor(page).getByRole('textbox', { name: /Description|About/ }).first();
  await about.fill('Signed out, still writing.');
  await editor(page).getByRole('button', { name: /^Post my update/ }).click();
  await expect(page.getByRole('dialog', { name: 'Sign in' })).toBeVisible();
  expect(db.posts).toEqual([]);
  expect(errors).toEqual([]);
});

test('a long name fits in the editor on a phone', async ({ page }) => {
  const errors = watch(page);
  // The narrowest phones too. The name shortens with "…"; nothing sticks out past the editor's edge.
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto(`/g/${GAME}/world?e=dungeons-and-places.corroios-fort-ruins`);
    await page.locator('[data-capture][role="dialog"]').getByRole('link', { name: 'Fix', exact: true }).click();
    await expect(editor(page)).toContainText('Fixing Corroios Fort Ruins');
    await expect(editor(page).locator('[aria-roledescription="map"]')).toBeVisible();
    expect(await editor(page).evaluate(pastEdge), `${width} px wide`).toEqual([]);
    if (width === 390) await shoot(page, 'card-editor-long-name');
  }
  expect(errors).toEqual([]);
});

/** What sticks out past the editor's right edge. A map's insides and a line shortened with "…" don't count: they're clipped. */
function pastEdge(el: Element) {
  const right = el.getBoundingClientRect().right;
  return [...el.querySelectorAll('*')].filter((n) => !n.parentElement!.closest('[aria-roledescription="map"], .truncate') && n.getBoundingClientRect().width > 0 && n.getBoundingClientRect().right > right + 1)
    .map((n) => `${n.tagName.toLowerCase()} ${(n.textContent ?? '').slice(0, 40)}`);
}
