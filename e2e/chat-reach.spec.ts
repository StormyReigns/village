import { test, expect, type Page } from '@playwright/test';
import { ask, author, GAME, KESTREL, ME, message, post, stand, world, type Row, type World } from './forum-world';
import { skinKey } from '../src/lib/skins';
import { fakeSignIn, json, shoot, supabaseUrl, watch } from './helpers';

// Build 29 (docs/forums.md, "Always in reach"): the bubble by the logo in every header, its number, following, tagging
// and "Your chats". The database's side (what counts, who may) is checked in supabase/tests/chat-data-check.mjs; the
// stand-in here answers as it does, over the forums' made-up chats.

interface Mark { scope: string; game_id: string | null; thread_key: string | null; follow: string | null; posted: boolean; last_read_id: number }
interface Mention { message_id: number; why: 'tag' | 'reply'; scope: string; game_id: string | null; thread_key: string | null; read_at: string | null; created_at: string }
interface Reach extends World { marks: Mark[]; mentions: Mention[] }

const same = (a: Pick<Mark, 'scope' | 'game_id' | 'thread_key'>, b: Pick<Mark, 'scope' | 'game_id' | 'thread_key'>) => a.scope === b.scope && a.game_id === b.game_id && a.thread_key === b.thread_key;
const rowsOf = (w: Reach, m: Pick<Mark, 'scope' | 'game_id' | 'thread_key'>) => w.rows.filter((r) => same(r as unknown as Mark, m));
const fresh = (w: Reach, m: Mark) => rowsOf(w, m).filter((r) => r.id > m.last_read_id && r.author_id !== ME);

/** Kestrel says something, as the database would record it: a tag or a reply is a mention. */
function says(w: Reach, row: Row, why?: 'tag' | 'reply') {
  w.rows.push(row);
  if (why) w.mentions.push({ message_id: row.id, why, scope: row.scope, game_id: row.game_id, thread_key: row.thread_key, read_at: null, created_at: row.created_at });
}

async function reach(page: Page): Promise<Reach> {
  const w: Reach = { ...await world(), marks: [], mentions: [] }, base = supabaseUrl();
  await fakeSignIn(page, 30);
  await stand(page, w);
  // What the database does as you post, caught up on before each answer: the first message of a thread follows it, and
  // any message moves your mark.
  let done = w.rows.length;
  const catchUp = () => {
    for (; done < w.rows.length; done++) {
      const row = w.rows[done];
      if (row.author_id !== ME) continue;
      const had = w.marks.find((m) => same(m, row as unknown as Mark));
      if (had) { had.posted = true; had.last_read_id = row.id; continue; }
      const started = rowsOf(w, row as unknown as Mark)[0] === row;
      w.marks.push({ scope: row.scope, game_id: row.game_id, thread_key: row.thread_key, follow: started ? 'auto' : null, posted: true, last_read_id: row.id });
    }
  };
  await page.route(`${base}/rest/v1/chat_thread_marks*`, (r) => { catchUp(); return json(r, ask(r.request().url().replace(/follow=in\.\([^)]*\)/, 'limit=1'), w.marks as unknown as Record<string, unknown>[])
    .filter((m) => !r.request().url().includes('follow=in') || m.follow === 'self' || m.follow === 'auto')); });
  await page.route(`${base}/rest/v1/chat_mentions*`, (r) => json(r, w.mentions.filter((m) => !r.request().url().includes('read_at=is.null') || !m.read_at)));
  const rpc = (name: string, answer: (args: Record<string, never>) => unknown) => page.route(`${base}/rest/v1/rpc/${name}*`, (r) => { catchUp(); return json(r, answer(r.request().postDataJSON() ?? {})); });
  const following = (m: Mark) => m.follow === 'self' || m.follow === 'auto';
  await rpc('my_chat_counts', () => {
    const ids = new Set([...w.marks.filter(following).flatMap((m) => fresh(w, m).map((r) => r.id)), ...w.mentions.filter((m) => !m.read_at).map((m) => m.message_id)]);
    return [{ threads: 0, mentions: 0, total: ids.size }];
  });
  await rpc('my_chats', () => w.marks.filter((m) => following(m) || (m.posted && m.follow !== 'off')).map((m) => {
    const last = rowsOf(w, m).sort((a, b) => a.id - b.id).at(-1);
    return { ...m, unread: fresh(w, m).length, last_id: last?.id ?? null, last_at: last?.created_at ?? null };
  }).sort((a, b) => String(b.last_at).localeCompare(String(a.last_at))));
  await rpc('chat_thread_rows', (a) => rowsOf(w, { scope: a.p_scope, game_id: a.p_game, thread_key: a.p_key }).sort((x, y) => y.id - x.id).slice(0, 1));
  const markOf = (a: Record<string, never>) => {
    const at = { scope: a.p_scope as string, game_id: a.p_game as string | null, thread_key: a.p_thread as string | null };
    let m = w.marks.find((x) => same(x, at));
    if (!m) { m = { ...at, follow: null, posted: false, last_read_id: 0 }; w.marks.push(m); }
    return m;
  };
  await rpc('follow_chat_thread', (a) => { const m = markOf(a); m.follow = a.p_follow ? 'self' : 'off'; if (!m.last_read_id) m.last_read_id = Math.max(0, ...rowsOf(w, m).map((r) => r.id)); return null; });
  await rpc('mark_chat_read', (a) => {
    const m = markOf(a), upto = Math.min(a.p_upto as number, Math.max(0, ...rowsOf(w, m).map((r) => r.id)));
    if (upto <= m.last_read_id) return null;
    m.last_read_id = upto;
    for (const x of w.mentions) if (same(x, m) && x.message_id <= upto) x.read_at ??= new Date().toISOString();
    return null;
  });
  return w;
}
const mark = (thread_key: string | null, more: Partial<Mark> = {}): Mark => ({ scope: 'site', game_id: null, thread_key, follow: null, posted: true, last_read_id: 800005, ...more });
const inSite = (id: number, body: string, h: number, more: Partial<Row> = {}) => message(id, body, h, { scope: 'site', game_id: null, thread_key: 'post:800005', ...more });

const bubble = (page: Page) => page.locator('.chat-bubble:visible');
const badge = (page: Page) => bubble(page).locator('[data-badge]');
const panel = (page: Page) => page.getByRole('dialog', { name: 'Your chats' });
/** Coming back to the tab reads the number again, as its live line would. */
const look = (page: Page) => page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); });
/** Opens the panel; a tap before the page has started up is lost. */
const open = (page: Page) => expect(async () => { if (!await panel(page).isVisible()) await bubble(page).click({ timeout: 1000 }); await expect(panel(page)).toBeVisible({ timeout: 1000 }); }).toPass();

for (const [name, path] of [['a game page', `/g/${GAME}`], ['the site forum', '/forum'], ['the front page', '/']]) {
  test(`the bubble on ${name}: 44px, clear of the logo's link, and Back closes what it opens`, async ({ page }) => {
    const errors = watch(page);
    await page.goto(path);
    await expect(bubble(page)).toHaveCount(1);
    const box = (await bubble(page).boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
    // Every part of the button is the button's, not the logo's (or the bar's next thing).
    const owned = await bubble(page).evaluate((el) => {
      const r = el.getBoundingClientRect(), miss: string[] = [];
      for (const x of [0.12, 0.5, 0.88]) for (const y of [0.12, 0.5, 0.88]) {
        const at = document.elementFromPoint(r.left + r.width * x, r.top + r.height * y);
        if (!el.contains(at)) miss.push(`${x},${y}: ${at?.outerHTML.slice(0, 80)}`);
      }
      return miss;
    });
    expect(owned).toEqual([]);
    await open(page);
    await expect(panel(page)).toContainText('Sign in and your chats');
    await expect(page).toHaveURL(new RegExp(`${path.replace('/', '\\/')}$`));
    await page.goBack();
    await expect(panel(page)).toHaveCount(0);
    await expect(page).toHaveURL(new RegExp(`${path.replace('/', '\\/')}$`));
    // The logo still goes home.
    await expect(page.getByRole('link', { name: 'Village square' }).first()).toHaveAttribute('href', '/');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    expect(errors).toEqual([]);
  });
}

test('the bubble is there in each skin', async ({ page }) => {
  // The first visit's pop has been seen, so the pictures show it at rest.
  await page.addInitScript(() => localStorage.setItem('village:hints', JSON.stringify({ 'chat-bubble': { shown: 1, done: false } })));
  for (const skin of ['pixel', 'fantasy']) {
    await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [skinKey(GAME), JSON.stringify(skin)]);
    await page.goto(`/g/${GAME}`);
    await expect(page.locator(`[data-skin="${skin}"]`).first()).toBeAttached();
    await expect(bubble(page)).toBeVisible();
    await page.waitForLoadState('networkidle').catch(() => {});
    await shoot(page, `reach-skin-${skin}`);
  }
});

test('the number counts a tag, a reply and a followed post, never other talk; reading clears each', async ({ page }) => {
  const errors = watch(page), w = await reach(page);
  w.marks.push(mark('post:800005', { follow: 'self' }), mark('post:800001', { scope: 'game', game_id: GAME, last_read_id: 800002 }), mark('post:800006', { scope: 'talk', last_read_id: 800006 }));
  await page.goto('/builders');
  await expect(bubble(page)).toHaveAccessibleName('Your chats');
  // Talk in a forum, and in a chat only posted in: not for you.
  says(w, post(800050, 'Anyone here?', 'Hello.', 0, 'help'));
  says(w, message(800051, 'Still looking.', 0, { thread_key: 'post:800001' }));
  await look(page);
  await page.waitForTimeout(600);
  await expect(badge(page)).toHaveCount(0);
  // A followed chat's new post, a reply to you, a tag.
  says(w, inSite(800052, 'Hades, again.', 0));
  await look(page);
  await expect(badge(page)).toHaveText('1');
  says(w, message(800053, 'Same here.', 0, { thread_key: 'post:800001' }), 'reply');
  await look(page);
  await expect(badge(page)).toHaveText('2');
  says(w, message(800054, `Ask <@${ME}>.`, 0, { scope: 'talk', game_id: null, thread_key: 'post:800006' }), 'tag');
  await look(page);
  await expect(badge(page)).toHaveText('3');
  await expect(bubble(page)).toHaveAccessibleName('Your chats, 3 new');
  await shoot(page, 'reach-badge');
  // The tag is news in the inbox too, and opening that doesn't read the chat.
  await page.route(`${supabaseUrl()}/rest/v1/profiles?*id=in*`, (r) => json(r, [author(KESTREL)]));
  // (Its live line has no stand-in here, so the page is opened again.)
  await page.reload();
  await page.getByRole('button', { name: 'Inbox, 2 new' }).click();
  await expect(page.getByText('Kestrel mentioned you')).toBeVisible();
  await expect(page.getByText('Kestrel replied to you')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Inbox', exact: true })).toBeVisible();
  await expect(badge(page)).toHaveText('3');
  // Reading one chat clears that one's.
  await page.goto('/talk?chat=post:800006');
  await expect(page.locator('#msg-800054')).toBeVisible();
  await expect(badge(page)).toHaveText('2');
  await page.goto('/forum?chat=post:800005');
  await expect(badge(page)).toHaveText('1');
  expect(errors).toEqual([]);
});

test('follow and unfollow in one tap; a chat you start is followed', async ({ page }) => {
  const w = await reach(page);
  await page.goto('/forum?chat=post:800005');
  const follow = page.locator('[data-follow]:visible');
  await expect(follow).toHaveText('Follow');
  await follow.click();
  await expect(follow).toHaveText('Following');
  await expect.poll(() => w.marks.find((m) => m.thread_key === 'post:800005')?.follow).toBe('self');
  await shoot(page, 'reach-following');
  await follow.click();
  await expect(follow).toHaveText('Follow');
  await expect.poll(() => w.marks.find((m) => m.thread_key === 'post:800005')?.follow).toBe('off');
  await page.goto('/forum');
  await page.getByRole('button', { name: 'New post' }).click();
  await page.getByRole('textbox', { name: 'Title' }).fill('Mine from the start');
  await page.getByRole('button', { name: 'Post', exact: true }).click();
  await expect(page).toHaveURL(/chat=post:/);
  await expect(follow).toHaveText('Following');
});

test('your chats: every place, newest first, with what is new; opens at the last message read', async ({ page }) => {
  const errors = watch(page), w = await reach(page);
  for (let i = 0; i < 40; i++) says(w, inSite(810000 + i, `Site line ${i}.`, 7 - i / 10));
  says(w, message(820000, `<@${ME}> see this?`, 1, { scope: 'talk', game_id: null, thread_key: 'post:800006' }), 'tag');
  w.marks.push(mark('post:800005', { follow: 'auto', last_read_id: 810010 }), mark('post:800001', { scope: 'game', game_id: GAME, last_read_id: 800002 }),
    mark(`card:${w.card}`, { scope: 'game', game_id: GAME, follow: 'self', last_read_id: 800004 }));
  await page.goto('/builders');
  await expect(badge(page)).toHaveText('30');
  await open(page);
  const rows = panel(page).locator('[data-your-chat]');
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(0)).toContainText('Village › Village talk › Bugs');
  await expect(rows.nth(0)).toContainText('The map jumps when I zoom');
  await expect(rows.nth(0)).toContainText('Kestrel: @you see this?');
  await expect(rows.nth(1)).toContainText('Eshmel');
  await expect(rows.nth(1)).toContainText('Kestrel: Is her chapter 3 line right?');
  await expect(rows.nth(2)).toContainText('What are you playing this week?');
  await expect(rows.nth(2)).toContainText('29 new');
  await expect(rows.nth(3)).toContainText('Help');
  await page.waitForTimeout(300);
  await shoot(page, 'reach-your-chats');
  await panel(page).getByRole('button', { name: 'Tagged' }).click();
  await expect(rows).toHaveCount(1);
  await panel(page).getByRole('button', { name: 'Unread' }).click();
  await expect(rows).toHaveCount(2);
  await rows.filter({ hasText: 'What are you playing' }).click();
  await expect(page).toHaveURL(/\/forum\?chat=post:800005$/);
  await expect(panel(page)).toHaveCount(0);
  await expect(page.locator('#msg-810010')).toBeInViewport();
  await expect(page.locator('#msg-810039')).not.toBeInViewport();
  // Read as far as it's been seen, and to the end once scrolled there.
  await expect.poll(() => w.marks[0].last_read_id).toBeGreaterThan(810009);
  expect(w.marks[0].last_read_id).toBeLessThan(810039);
  await page.locator('#msg-810039').evaluate((el) => { el.closest('ul')!.scrollTop = 1e6; });
  await expect.poll(() => w.marks[0].last_read_id).toBe(810039);
  await expect(badge(page)).toHaveText('1');
  // Back is the page the list was opened on, with the list gone.
  await page.goBack();
  await expect(page).toHaveURL(/\/builders$/);
  await expect(panel(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('nothing yet: one friendly line and the way to the forum', async ({ page }) => {
  await reach(page);
  await page.goto('/builders');
  await open(page);
  await expect(panel(page)).toContainText('No chats yet.');
  await panel(page).getByRole('link', { name: 'Visit the Village forum' }).click();
  await expect(page).toHaveURL(/\/forum$/);
  await expect(panel(page)).toHaveCount(0);
});

test('"@" offers people in the chat first, then others by name', async ({ page }) => {
  const w = await reach(page);
  const ana = { id: '66666666-6666-4666-8666-666666666666', username: 'kesana', display_name: 'Kesana' };
  await page.route(`${supabaseUrl()}/rest/v1/profiles?*or=*`, (r) => json(r, [ana]));
  await page.goto('/forum?chat=post:800005');
  const box = page.getByRole('combobox', { name: 'Reply' });
  await expect(page.locator('#msg-800005')).toBeVisible();
  await box.fill('Hey ');
  await box.pressSequentially('@kes');
  const people = page.getByRole('listbox', { name: 'Mention someone' }).getByRole('option');
  await expect(people).toHaveCount(2);
  await expect(people.nth(0)).toContainText('@Kestrel');
  await people.nth(1).click();
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect.poll(() => w.rows.at(-1)?.body).toBe(`Hey <@${ana.id}>`);
  await expect(page.getByText('@Kesana')).toBeVisible();
});

test('the header stays on every Village page, over nothing it covers', async ({ page }) => {
  for (const path of ['/', '/forum', '/talk', '/builders', '/inbox', '/me', '/start', '/signin', '/offline', '/u/nobody-by-this-name']) {
    await page.goto(path);
    const bar = path === '/' ? page.locator('.home-bar') : page.locator('.top-bar:visible');
    await expect(bar, path).toHaveCount(1);
    // At the top, the page starts under the bar.
    if (path !== '/') {
      const gap = await page.evaluate(() => {
        const bottom = [...document.querySelectorAll('.top-bar')].find((e) => (e as HTMLElement).offsetParent !== null || e.getBoundingClientRect().height)!.getBoundingClientRect().bottom;
        const main = [...document.querySelectorAll('main')].find((e) => e.getBoundingClientRect().height)!;
        return main.getBoundingClientRect().top - bottom;
      });
      expect(gap, `${path} starts under the bar`).toBeGreaterThanOrEqual(-0.5);
    }
    // However short the page, room to scroll.
    await page.addStyleTag({ content: '.page-layer::after { content: ""; display: block; height: 1500px; flex: none; }' });
    await page.evaluate(() => scrollTo({ top: 700, behavior: 'instant' }));
    await expect.poll(() => page.evaluate(() => scrollY), { message: path }).toBeGreaterThan(300);
    await expect.poll(async () => Math.round((await bar.boundingBox())!.y), { message: `${path} sticks` }).toBe(0);
    await expect(bubble(page), path).toBeInViewport();
    if (path === '/') { await expect(bar).toHaveAttribute('data-stuck', ''); await shoot(page, 'reach-home-stuck'); }
  }
});

/** How often the bubble breathed over a minute and a half of the page's clock. */
async function breaths(page: Page) {
  await page.clock.install();
  await page.goto('/builders');
  await expect(bubble(page)).toBeVisible();
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.clock.runFor(90_000);
  return Number(await bubble(page).locator('.chat-bubble-art').getAttribute('data-breaths') ?? 0);
}
test('it breathes now and then', async ({ page }) => {
  const n = await breaths(page);
  expect(n).toBeGreaterThanOrEqual(2);
  expect(n).toBeLessThanOrEqual(4);
});
test('reduced motion: it never breathes', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await breaths(page)).toBe(0);
});

test('the first visit has one pop, never again', async ({ page }) => {
  await page.goto('/builders');
  await expect(bubble(page)).toHaveAttribute('data-hint', '', { timeout: 10_000 });
  await expect(bubble(page)).not.toHaveAttribute('data-hint', '');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('village:hints')!)['chat-bubble'].shown)).toBe(1);
  await page.reload();
  await page.waitForTimeout(3500);
  await expect(bubble(page)).not.toHaveAttribute('data-hint', '');
});
