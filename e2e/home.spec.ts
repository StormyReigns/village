import { test, expect, type Page } from '@playwright/test';
import { watch, shoot, fakeSignIn, json, supabaseUrl } from './helpers';
import { PACE, SETTLE } from '../src/lib/banner-pace';

// The front page's banner (Build 19, docs/home.md): find your game on the left, a ghost becoming an entry on the
// right (a strip under the search on a phone). Which cards it picks (the 24-hour window, the cap, no spoilers, the
// fallback) is checked in src/lib/banner.test.ts; here, that it draws, works and stays still when asked.

/** The old front page: "/" is the new one since 2026-12-24 (home-new.spec.ts). */
const HOME = '/?home=old';

const card = (page: Page) => page.locator('[data-banner-card]').first();

test('the banner draws, with its card and both actions', async ({ page }) => {
  const errors = watch(page);
  await page.goto(HOME);
  const banner = page.locator('header.home-banner');
  await expect(banner.getByRole('textbox', { name: 'Search games and everything in them' })).toBeVisible();
  await expect(banner.getByRole('link', { name: 'Start building' })).toBeVisible();
  await expect(card(page)).toBeVisible();
  // No AI-made art: the hill picture is gone.
  await expect(page.locator('img[src*="banner.jpg"]')).toHaveCount(0);
  // The search comes before the builders' strip (on a phone, the first thing a thumb reaches).
  const search = await banner.getByRole('textbox', { name: 'Search games and everything in them' }).boundingBox();
  const start = await banner.getByRole('link', { name: 'Start building' }).boundingBox();
  if (test.info().project.name === 'phone') expect(search!.y).toBeLessThan(start!.y);
  // Nothing spills sideways.
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await page.waitForLoadState('networkidle').catch(() => {});
  await shoot(page, 'home-banner');
  expect(errors, 'console errors on the home page').toEqual([]);
});

test('the banner in the fantasy skin keeps to the skin', async ({ page }) => {
  const errors = watch(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/lab/banner');
  const fantasy = page.getByRole('region', { name: 'Fantasy look' });
  await expect(fantasy.locator('[data-banner-card]')).toBeVisible();
  // The skin's colors: the banner is the skin's dark card, not the clean look's white.
  await expect(fantasy.locator('header.home-banner')).not.toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await fantasy.scrollIntoViewIfNeeded();
  await page.waitForLoadState('networkidle').catch(() => {});
  await fantasy.screenshot({ path: `test-results/smoke/${test.info().project.name}-home-banner-fantasy.png` });
  expect(errors, 'console errors on the banner lab').toEqual([]);
});

test('the search works from the banner', async ({ page }) => {
  const errors = watch(page);
  await page.goto(HOME);
  const box = page.locator('header.home-banner').getByRole('textbox', { name: 'Search games and everything in them' });
  // Typing before the page has started up is lost, so type until the results show.
  await expect(async () => {
    await box.fill('oot');
    await expect(page.getByRole('link', { name: /Ocarina of Time.*Open the app/ })).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  await shoot(page, 'home-banner-search');
  await box.press('Escape');
  await expect(page.getByRole('heading', { name: 'Results' })).toHaveCount(0);
  expect(errors, 'console errors while searching').toEqual([]);
});

test('with reduced motion the card is finished and still', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(HOME);
  await expect(card(page)).toHaveAttribute('data-state', 'entry');
  await expect(card(page)).toContainText('Added by');
  const first = await card(page).getAttribute('data-banner-card');
  // No autoplay: the same card, still finished, a while later.
  await page.waitForTimeout(4000);
  await expect(card(page)).toHaveAttribute('data-banner-card', first!);
  await expect(page.locator('.banner-stage')).toHaveAttribute('data-step', 'done');
  await expect(page.locator('.banner-queued')).toHaveCount(0);
  // On a phone the finished card is a player's entry: no hatching behind it.
  if (test.info().project.name === 'phone') expect(await hatch(page)).toBe('0');
});

test('the card starts as a ghost and becomes the entry', async ({ page }) => {
  await page.goto(HOME);
  await expect(card(page)).toHaveAttribute('data-state', 'ghost');
  await expect(card(page)).toHaveClass(/ghost-part/);
  // The pace is in src/lib/banner-pace.ts: it waits, crosses (computers), fills in, then turns solid.
  await expect(card(page)).toHaveAttribute('data-state', 'entry', { timeout: PACE.ghost + PACE.cross + PACE.fill + 3000 });
  await expect(card(page)).toContainText('Added by');
});

test('tapping a finished card opens its entry', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(HOME);
  const href = await card(page).getAttribute('href');
  expect(href).toMatch(/^\/g\/[a-z0-9-]+\/[a-z0-9-]+\//);
  // The app may move a short entry address to its own form (/g/<game>/<page>?e=<block>.<entry>): either way, that entry.
  const [, game, pageId] = href!.split('/').slice(1);
  const entry = href!.split('/').pop()!.split('.').pop()!;
  await card(page).click();
  await expect(page).toHaveURL(new RegExp(`/g/${game}/${pageId}.*${entry}`));
  // Next keeps the page you left, hidden.
  await expect(page.locator('header.home-banner')).toBeHidden();
});

// ------------------------------------------------------------------------------- the card's cycle (Build 21)
// A phone: one card that changes in place, the hatching behind it fading away at the end. A computer: the diagonal,
// the card crossing it, the next ghosts waiting behind under the account pill's band. Run on the page's own clock, so
// several cards go by in a few seconds, checking at every half second that no two cards' words are drawn over each
// other, the type line isn't cut off, the card keeps its height and (computers) the pill covers nothing.

/** The phone strip's hatching layer: its opacity. */
const hatch = (page: Page) => page.locator('section.banner-builders').evaluate((el) => getComputedStyle(el, '::before').opacity);

/** Everything that should hold at any moment of the cycle. Returns what's wrong, if anything. */
function bannerProblems() {
  const stage = document.querySelector('.banner-stage') as HTMLElement;
  const header = document.querySelector('header.home-banner') as HTMLElement;
  const problems: string[] = [];
  const opacity = (el: Element) => { let o = 1; for (let e: Element | null = el; e && e !== header; e = e.parentElement) o *= Number(getComputedStyle(e).opacity); return o; };
  const cards = [...stage.querySelectorAll('.banner-card')] as HTMLElement[];
  // Every word in every card. Two cards' words clash only where both show at the spot they cross: a card that is
  // solid (opacity 1) and on top hides what's under it there, even while it slides across the other.
  const words: { card: Element; rect: DOMRect; text: string }[] = [];
  for (const c of cards) {
    const walk = document.createTreeWalker(c, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const text = n.textContent?.trim();
      if (!text || opacity(n.parentElement!) < 0.05) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      for (const rect of range.getClientRects()) if (rect.width >= 1 && rect.height >= 1) words.push({ card: c, rect, text });
    }
  }
  /** Whether this card shows at this spot: no solid other card above it there. */
  const showsAt = (card: Element, x: number, y: number) => {
    for (const e of document.elementsFromPoint(x, y)) {
      if (card.contains(e)) return true;
      const other = e.closest('.banner-card');
      if (other && other !== card && opacity(other) > 0.98) return false;
    }
    return true;
  };
  for (let i = 0; i < words.length; i++) for (let j = i + 1; j < words.length; j++) {
    const a = words[i], b = words[j];
    if (a.card === b.card) continue;
    const left = Math.max(a.rect.left, b.rect.left), right = Math.min(a.rect.right, b.rect.right);
    const top = Math.max(a.rect.top, b.rect.top), bottom = Math.min(a.rect.bottom, b.rect.bottom);
    if (right - left < 1 || bottom - top < 1) continue;
    const x = (left + right) / 2, y = (top + bottom) / 2;
    if (showsAt(a.card, x, y) && showsAt(b.card, x, y)) problems.push(`"${a.text}" over "${b.text}"`);
  }
  // The game and type line wraps instead of being cut off, and nothing spills out of the card's steady height.
  for (const w of stage.querySelectorAll<HTMLElement>('[data-banner-card] [data-banner-where]')) {
    if (w.scrollHeight > w.clientHeight + 1) problems.push(`type line cut off: ${w.textContent}`);
  }
  for (const c of stage.querySelectorAll<HTMLElement>('[data-banner-card]')) {
    if (c.scrollHeight > c.clientHeight + 1) problems.push(`card overflows: ${c.textContent}`);
  }
  // The account pill covers no card and no button of the banner's.
  const pill = document.querySelector('[data-banner-pill]')!.getBoundingClientRect();
  const hits = (r: DOMRect) => r.width > 0 && r.left < pill.right && pill.left < r.right && r.top < pill.bottom && pill.top < r.bottom;
  for (const c of cards) if (hits(c.getBoundingClientRect())) problems.push(`pill over a card: ${c.textContent?.slice(0, 30)}`);
  for (const b of header.querySelectorAll('a, button, input')) {
    if (b.closest('[data-banner-pill]') || b.closest('[data-banner-card]')) continue;
    if (getComputedStyle(b).visibility !== 'hidden' && hits(b.getBoundingClientRect())) problems.push(`pill over: ${b.textContent || b.getAttribute('aria-label')}`);
  }
  return { problems, step: stage.dataset.step ?? '', cards: cards.length, card: stage.querySelector('[data-banner-card]')?.getAttribute('data-banner-card') ?? '',
    height: (stage.querySelector('[data-banner-card]') as HTMLElement | null)?.offsetHeight ?? 0, header: header.offsetHeight };
}

/**
 * Opens the front page with its clock already held, so a slow computer can't let the banner play on before the test
 * looks. The page needs a little time to swap the banner in, so it's given small steps until it has (the ghost waits
 * PACE.ghost, far longer than one step).
 */
async function openHeld(page: Page) {
  await page.clock.install();
  // Well ahead of now: pausing at a moment already gone by is an error, and nothing is loaded yet to notice the jump.
  await page.clock.pauseAt(Date.now() + 60_000);
  await page.goto(HOME);
  await expect(async () => {
    await page.clock.runFor(50);
    await expect(page.locator('.banner-stage')).toHaveCount(1, { timeout: 100 });
  }).toPass();
  await expect(card(page)).toBeVisible();
}

/**
 * Plays the banner (opened with openHeld) on the page's own clock for `cycles` cards, checking every half second. Screenshots of the first
 * card's start, middle and end when `name` is given.
 */
async function playCycles(page: Page, cycles: number, name?: string) {
  const phone = test.info().project.name === 'phone';
  const seen: string[] = [];
  const shots = new Set<string>();
  let done = 0, last = '', height = 0, header = 0;
  const longest = Object.values(PACE).reduce((a, b) => a + b, 0);
  for (let tick = 0; done < cycles; tick++) {
    expect(tick, 'the cycle keeps moving').toBeLessThan(((cycles + 1) * longest) / 500);
    await page.waitForTimeout(120);
    const now = await page.evaluate(bannerProblems);
    expect(now.problems, `at "${now.step}" of card ${done + 1}`).toEqual([]);
    if (phone) expect(now.cards, 'one card on a phone, no second slot').toBe(1);
    else expect(now.cards, 'the card and the ghosts waiting behind it').toBeGreaterThan(1);
    // The card, and so the banner, keep one height from card to card.
    height ||= now.height; header ||= now.header;
    expect(now.height).toBe(height);
    expect(now.header).toBe(header);
    if (last === 'leave' && now.step === 'ghost') done++;
    if (now.step !== last) seen.push(now.step);
    last = now.step;
    if (name && done === 0 && !shots.has(now.step) && ['ghost', 'fill', 'done'].includes(now.step)) {
      shots.add(now.step);
      // Let the step's own movement finish (it runs on the real clock), then keep it.
      await page.waitForTimeout(now.step === 'done' ? SETTLE + 300 : now.step === 'fill' ? PACE.fill : 400);
      if (now.step === 'done' && phone) expect(await hatch(page), 'the hatching is gone behind the finished card').toBe('0');
      if (now.step === 'ghost' && phone) expect(await hatch(page), 'the ghost waits on the hatching').toBe('1');
      expect((await page.evaluate(bannerProblems)).problems).toEqual([]);
      await page.locator('header.home-banner').screenshot({ path: `test-results/smoke/${test.info().project.name}-home-banner-${{ ghost: 'start', fill: 'middle', done: 'end' }[now.step]}.png` });
    }
    await page.clock.runFor(500);
  }
  // A phone skips the crossing; a computer goes through every step.
  expect(seen).toContain('done');
  expect(seen.includes('cross')).toBe(!phone);
}

test('the card cycle: no overlaps, steady height, the pill clear (signed in)', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = watch(page);
  await fakeSignIn(page);
  await openHeld(page);
  if (test.info().project.name === 'desktop') {
    await expect(page.locator('[data-banner-pill]').getByRole('button', { name: /Signed in as/ })).toBeVisible();
    // The diagonal split, as before.
    await expect(page.locator('.banner-builders-bg')).toBeVisible();
    await expect(page.locator('.banner-seam')).toBeVisible();
  } else {
    await expect(page.locator('.banner-builders-bg')).toBeHidden();
  }
  await playCycles(page, 3, 'cycle');
  expect(errors, 'console errors while the banner plays').toEqual([]);
});

test('signed out, the pill stays clear too', async ({ page }) => {
  test.skip(test.info().project.name === 'phone', 'on a phone the pill sits beside the logo, above the strip');
  await openHeld(page);
  await expect(page.locator('[data-banner-pill]').getByRole('button', { name: 'Sign in' })).toBeVisible();
  await playCycles(page, 1);
});

test('on a computer the card crosses the line and the next ghost waits behind', async ({ page }) => {
  test.skip(test.info().project.name === 'phone', 'on a phone the card changes in place');
  await openHeld(page);
  const queued = page.locator('[data-banner-queued="1"]');
  await expect(queued).toBeVisible();
  // One face in the waiting stack: the ghost after it is a blank edge.
  await expect(page.locator('[data-banner-queued="2"]')).toHaveText('');
  // Step by step: each step's timer is set once the one before has drawn.
  for (const step of ['ghost', 'cross', 'fill', 'solid'] as const) {
    await expect(page.locator('.banner-stage')).toHaveAttribute('data-step', step);
    await page.clock.runFor(PACE[step]);
  }
  await expect(page.locator('.banner-stage')).toHaveAttribute('data-step', 'done');
  await page.waitForTimeout(PACE.cross + 200);
  const at = (await card(page).boundingBox())!, wait = (await queued.boundingBox())!;
  expect(at.x + at.width, 'the finished card has moved off the waiting spot').toBeLessThanOrEqual(wait.x + 1);
});

test('the video slot shows its placeholder', async ({ page }) => {
  test.skip(test.info().project.name === 'phone', 'the video card is on computers only');
  await page.goto(HOME);
  // While the page streams in, the slot's loading copy can still be there beside it for a moment: the last is the real one.
  const slot = page.locator('[data-video-placeholder]').last();
  await expect(slot).toBeVisible();
  await expect(slot).toContainText('What Village does');
  await expect(slot).toContainText('Coming soon');
});

// ------------------------------------------------------------------------------------------------- below the header
// Build 20 (docs/home.md): games straight after the search, a slim live strip under each gem, "No app for … yet" with
// Start it and Ask for it, Most wanted, and Just built saying what changed. Asks are stood in for here (the rules
// themselves are checked in supabase/tests/asks-check.mjs); how each change is worded, stats and grouped rows
// included, is in src/lib/change-line.test.ts.

/** Stands in for the asks: the player's own rows, and the counts, kept across reloads. */
async function fakeAsks(page: Page, wanted: { name: string; name_key: string; asks: number }[] = []) {
  const base = supabaseUrl();
  const mine: { name_key: string; name: string }[] = [];
  const posts: string[] = [];
  await page.route(`${base}/rest/v1/game_asks*`, async (route) => {
    const req = route.request();
    if (req.method() === 'POST') {
      const body = req.postDataJSON() as { name: string };
      const key = body.name.toLowerCase().replace(/[^a-z0-9]+/g, '');
      posts.push(key);
      if (mine.some((m) => m.name_key === key)) return json(route, { code: '23505', message: 'duplicate key value' }, 409);
      mine.push({ name_key: key, name: body.name });
      return route.fulfill({ status: 201 });
    }
    if (req.method() === 'DELETE') { mine.length = 0; return route.fulfill({ status: 204 }); }
    const key = /name_key=eq\.([^&]+)/.exec(req.url())?.[1];
    const rows = mine.filter((m) => !key || m.name_key === decodeURIComponent(key));
    return req.headers().accept?.includes('vnd.pgrst.object')
      ? (rows[0] ? json(route, rows[0]) : json(route, { code: 'PGRST116', message: 'no rows' }, 406))
      : json(route, rows);
  });
  await page.route(`${base}/rest/v1/rpc/wanted_count*`, (route) => json(route, mine.length));
  await page.route(`${base}/rest/v1/rpc/wanted_games*`, (route) => json(route, wanted));
  return { posts };
}

const banner = (page: Page) => page.locator('header.home-banner');
const searchBox = (page: Page) => banner(page).getByRole('textbox', { name: 'Search games and everything in them' });
/** Types until the page has started up (typing before that is lost). */
async function search(page: Page, words: string) {
  await expect(async () => {
    await searchBox(page).fill(words);
    await expect(page.locator('[data-no-game]')).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
}

test('the games come straight after the search, with a slim live strip', async ({ page }) => {
  const errors = watch(page);
  // A returning player: "Back to" fills in beside the Try chips.
  await page.addInitScript(() => localStorage.setItem('village:recent-games', JSON.stringify(['fortunes-weave'])));
  await page.goto(HOME);
  const gems = page.locator('[data-gems]');
  await expect(gems).toBeVisible();
  const head = (await banner(page).boundingBox())!;
  const top = (await gems.boundingBox())!;
  expect(top.y - (head.y + head.height), 'space between the header and the gems').toBeLessThanOrEqual(48);
  // The removed headings and sections are gone.
  for (const gone of ['Pick your game', 'Answers, not wiki pages', 'Every kind of game, each in its own look']) {
    await expect(page.getByRole('heading', { name: gone })).toHaveCount(0);
  }
  await expect(page.getByText(/games so far, more on the way/)).toHaveCount(0);
  // The strip: what it's played on and its kind, then its live count. No "Out" or "Look".
  await expect(page.locator('[data-gem-live]').first()).toHaveText(/^\d[\d,]* entr(y|ies)( · \d[\d,]* updates? waiting)?$|^Being built/);
  await expect(page.locator('.gem-strip').first()).not.toContainText('Look');
  // The chips under the search keep to one line: "Back to …", then whatever fits.
  await expect(page.getByRole('link', { name: /Back to Fortune's Weave/ })).toBeVisible();
  const tops = await page.locator('[data-chips] > *').evaluateAll((els) =>
    els.filter((e) => getComputedStyle(e).display !== 'none').map((e) => Math.round(e.getBoundingClientRect().top)));
  expect(new Set(tops).size, 'chips on one line').toBe(1);
  // Five to a row on a computer ("Your game next?" included).
  if (test.info().project.name === 'desktop') {
    const columns = await gems.evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length);
    expect(columns).toBe(5);
  }
  await page.waitForLoadState('networkidle').catch(() => {});
  await shoot(page, 'home-games');
  expect(errors, 'console errors on the home page').toEqual([]);
});

test('a search with no game offers Start it and Ask for it', async ({ page }) => {
  await fakeAsks(page);
  await page.goto(HOME);
  await search(page, 'Elden Ring');
  const box = page.locator('[data-no-game]');
  await expect(box).toContainText('No app for “Elden Ring” yet');
  await expect(box.getByRole('link', { name: 'Start it' })).toHaveAttribute('href', '/start?name=Elden%20Ring');
  await expect(box.getByRole('button', { name: 'Ask for it' })).toBeVisible();
  await shoot(page, 'home-no-game');
});

test('signed out, Ask for it opens the sign-in sheet', async ({ page }) => {
  await fakeAsks(page);
  await page.goto(HOME);
  await search(page, 'Elden Ring');
  await page.locator('[data-no-game]').getByRole('button', { name: 'Ask for it' }).click();
  await expect(page.getByRole('dialog', { name: 'Sign in' })).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Sign in' })).toContainText('Sign in to ask for Elden Ring');
});

test('asking counts once and survives a reload', async ({ page }) => {
  await fakeSignIn(page);
  const asks = await fakeAsks(page);
  await page.goto(HOME);
  await search(page, 'Elden Ring');
  const box = page.locator('[data-no-game]');
  await box.getByRole('button', { name: 'Ask for it' }).click();
  await expect(box.locator('[data-ask-note]')).toHaveText('Asked. 1 player wants Elden Ring.');
  await expect(box.getByRole('button', { name: 'Ask for it' })).toHaveCount(0);
  expect(asks.posts).toEqual(['eldenring']);
  // Reload, and ask about it in other letters: the same game, already asked.
  await page.reload();
  await search(page, 'elden-ring');
  await expect(box.locator('[data-ask-note]')).toHaveText('Asked. 1 player wants elden-ring.');
  await expect(box.getByText('Asked', { exact: true })).toBeVisible();
  expect(asks.posts).toEqual(['eldenring']);
});

test('most wanted is hidden with no asks', async ({ page }) => {
  await fakeAsks(page, []);
  await page.goto(HOME);
  await expect(page.locator('[data-gems]')).toBeVisible();
  await page.waitForLoadState('networkidle').catch(() => {});
  await expect(page.getByRole('heading', { name: 'Most wanted' })).toHaveCount(0);
});

test('most wanted lists the most asked for first, two asks or more, each with Start it', async ({ page }) => {
  await fakeAsks(page, [
    { name: 'Hades II', name_key: 'hadesii', asks: 2 },
    { name: 'Elden Ring', name_key: 'eldenring', asks: 7 },
    { name: 'Silksong', name_key: 'silksong', asks: 4 },
    // One player alone: never listed (Matt, 2026-12-21), so a name only they typed stays off the page.
    { name: 'Just Me', name_key: 'justme', asks: 1 },
  ]);
  await page.goto(HOME);
  const section = page.getByRole('region', { name: 'Most wanted' });
  await expect(section).toBeVisible();
  await expect(section.locator('[data-wanted]')).toHaveCount(3);
  expect(await section.locator('[data-asks]').evaluateAll((els) => els.map((e) => Number(e.getAttribute('data-asks'))))).toEqual([7, 4, 2]);
  await expect(section.getByRole('link', { name: 'Start Elden Ring' })).toHaveAttribute('href', '/start?name=Elden%20Ring');
  await expect(section.getByText('Just Me')).toHaveCount(0);
  await section.scrollIntoViewIfNeeded();
  await shoot(page, 'home-most-wanted');
});

test('Just built says what changed', async ({ page }) => {
  await page.goto(HOME);
  const rows = page.locator('[data-built-row]');
  await expect(rows.first()).toBeVisible();
  // Rows from published fixes name the change ("Pin placed", "Symbols updated"); none says only "updated" when its
  // versions were found.
  await expect(page.locator('[data-built-row] [data-change]').first()).toBeVisible();
  await expect(rows.first()).toContainText(', by ');
  await page.getByRole('heading', { name: 'Just built' }).scrollIntoViewIfNeeded();
  await shoot(page, 'home-just-built');
});
