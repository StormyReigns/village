import { test, expect, type Page } from '@playwright/test';
import { DRAFT, GAME, KESTREL, ME, message, NAME, stand, world, type World } from './forum-world';
import { fakeSignIn, shoot, watch } from './helpers';
import { follow, toForum, wherePath } from './where';

// Every forum and chat is one place (Build 26b, docs/forums.md "One shell"): the same column, line, rows and reply box on
// every page and in every skin, and on a phone a box that rides the keyboard.

const phone = () => test.info().project.name === 'phone';
const POST = `/g/${GAME}/forum?chat=post:800001`;

/** A stand-in world with a post long enough to scroll, and a busy main chat. */
async function busyWorld() {
  const w = await world();
  for (let i = 0; i < 30; i++) {
    const author_id = i % 3 ? KESTREL : ME;
    w.rows.push(message(842000 + i, `Main chat line ${i}`, 3 - i / 15, { author_id }), message(843000 + i, `Reply number ${i}, with a few more words.`, 3 - i / 15, { thread_key: 'post:800001', author_id }),
      message(844000 + i, `Talk line ${i}`, 3 - i / 15, { thread_key: 'post:800006', scope: 'talk', game_id: null, author_id }),
      message(845000 + i, `Builds line ${i}`, 3 - i / 15, { thread_key: 'post:800003', author_id }));
  }
  return w;
}
async function busy(page: Page, w?: World) {
  const at = w ?? await busyWorld();
  await fakeSignIn(page, 30);
  await stand(page, at);
  return at;
}
const wear = (page: Page, skin: string) => page.addInitScript(([g, s]) => localStorage.setItem(`village:${g}:skin`, JSON.stringify(s)), [GAME, skin]);
const path = (page: Page) => page.locator('.top-bar').getByRole('navigation', { name: 'Where this is' }).locator('visible=true');
const bar = (page: Page) => page.locator('nav.fixed[aria-label="Pages"]');
const box = (page: Page) => page.locator('[data-open-chat] textarea:visible, .above-keyboard textarea:visible').last();

/** A phone's keyboard, as iPhone Safari does it: the page stays as tall as it was and only the part in view shrinks. */
async function withKeyboard(page: Page) {
  await page.addInitScript(() => {
    const real = Object.getOwnPropertyDescriptor(VisualViewport.prototype, 'height')!.get!;
    const w = window as unknown as { keyboard: number };
    w.keyboard = 0;
    Object.defineProperty(VisualViewport.prototype, 'height', { get() { return real.call(this) - w.keyboard; } });
  });
}
const keyboard = (page: Page, px: number) => page.evaluate((h) => {
  (window as unknown as { keyboard: number }).keyboard = h;
  window.visualViewport!.dispatchEvent(new Event('resize'));
}, px);

test('every forum and chat page is the one shell, with no side menu', async ({ page }) => {
  const errors = watch(page), w = await busy(page);
  const at = [`/forum`, `/talk`, `/g/${GAME}/forum`, `/g/${GAME}/forum?topic=workshop`, POST, `/g/${GAME}/forum?chat=card:${w.card}`, `/g/${GAME}/forum?chat=draft:${DRAFT}`, `/g/${GAME}/forum?chat=main`, '/talk?chat=post:800006'];
  const columns = new Set<string>();
  for (const a of at) {
    await page.goto(a);
    const shell = page.locator('[data-forum-shell]:visible');
    await expect(shell, a).toHaveCount(1);
    await expect(path(page), a).toHaveCount(1);
    await expect(page.locator('aside:visible'), a).toHaveCount(0);
    await expect(shell.locator('[data-skin]'), a).toHaveCount(0);
    const r = await shell.locator('main').boundingBox();
    columns.add(`${Math.round(r!.x)} ${Math.round(r!.width)}`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), a).toBeLessThanOrEqual(0);
  }
  expect([...columns], 'the same column on every page').toHaveLength(1);
  // As wide as the top bar's own content (max-w-6xl).
  if (!phone()) expect(Number([...columns][0].split(' ')[1])).toBe(1152);
  expect(errors).toEqual([]);
});

test('the top is one line and a row of topics, and the topics stay while the list scrolls', async ({ page }) => {
  const errors = watch(page), w = await busy(page);
  for (let i = 0; i < 25; i++) w.rows.push(message(830000 + i, `Post number ${i}\n\nWords.`, 40 + i, { thread_key: `post:${830000 + i}`, topic_id: 't-game-help' }));
  await page.goto(`/g/${GAME}/forum`);
  const first = page.locator('[data-chat-row]:visible').first();
  await expect(first).toBeVisible();
  await expect(page.getByText('Forum', { exact: true }).locator('visible=true').and(page.locator('h1'))).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'New post' })).toBeVisible();
  if (phone()) {
    await page.waitForTimeout(400);
    expect(await first.evaluate((e) => e.getBoundingClientRect().top)).toBeLessThanOrEqual(152);
  }
  await shoot(page, 'shell-game-forum');
  await page.evaluate(() => window.scrollTo(0, 900));
  await page.waitForTimeout(200);
  const [chips, top] = await page.evaluate(() => [document.querySelector('[data-topics]')!.getBoundingClientRect().top, document.querySelector('.top-bar')!.getBoundingClientRect().bottom]);
  expect(Math.abs(chips - top)).toBeLessThanOrEqual(1.5);
  await page.getByRole('navigation', { name: 'Topics' }).getByRole('link', { name: 'Help', exact: true }).click();
  await expect(page).toHaveURL(/topic=help/);
  await wherePath(page, ['Forums', NAME, 'Help']);
  expect(errors).toEqual([]);
});

test('each part of the path is a level, and the phone bar comes back on leaving a chat', async ({ page }) => {
  const errors = watch(page);
  await busy(page);
  await page.goto(POST);
  await expect(page.locator('#msg-843029')).toBeInViewport();
  await wherePath(page, ['Forums', NAME, 'Help', 'Where do I find the second key?']);
  await expect(page.locator('[data-topics]:visible')).toHaveCount(0);
  const barShows = () => (phone() ? expect(bar(page).locator('visible=true')).toHaveCount(1) : expect(bar(page).locator('visible=true')).toHaveCount(0));
  await expect(bar(page).locator('visible=true')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Home/ }).or(page.locator('[data-home-stick]')).locator('visible=true')).toHaveCount(0);
  await follow(page, 'Help');
  await expect(page).toHaveURL(new RegExp(`/g/${GAME}/forum\\?topic=help`));
  await barShows();
  await page.goBack();
  await expect(page.locator('#msg-843029')).toBeVisible();
  await expect(bar(page).locator('visible=true')).toHaveCount(0);
  await toForum(page);
  await expect(page).toHaveURL(new RegExp(`/g/${GAME}/forum$`));
  await barShows();
  await follow(page, 'Forums');
  await expect(page).toHaveURL(new RegExp(`/g/${GAME}/forums$`));
  await page.goto('/forum');
  await expect(page).toHaveURL(/\/forum$/);
  await expect(page.locator('[data-forum-shell]:visible')).toHaveCount(1);
  await wherePath(page, ['Forums', 'Village forum']);
  expect(errors).toEqual([]);
});

/** Everything about how a message and the reply box look. A skin's own accent, link color and tint read as the plain
 *  look's, so anything else that differs shows. */
const looks = (page: Page, id: number, colors = true) => page.evaluate(([msg, withColors]) => {
  const shell = document.querySelector<HTMLElement>('[data-forum-shell], [data-open-chat]')!;
  const probe = shell.appendChild(document.createElement('i'));
  const spelled = (c: string) => { probe.style.color = c; return getComputedStyle(probe).color; };
  const named = [['--forum-accent', '--signal'], ['--forum-link', '--sky'], ['--forum-tint', '--paper']].map(([v, plain]) => [spelled(`var(${v})`), spelled(`var(${plain})`)] as const);
  probe.remove();
  const props = ['font-family', 'font-size', 'font-weight', 'line-height', 'letter-spacing', 'padding', 'margin', 'border-radius', 'border-width', 'width', 'height', 'display', 'text-transform', 'text-shadow', 'filter', 'clip-path', 'background-image',
    ...(withColors ? ['color', 'background-color', 'box-shadow', 'border-color'] : [])];
  const of = (root: Element) => [root, ...root.querySelectorAll('*')].map((e) => {
    const s = getComputedStyle(e);
    return e.tagName + ' ' + props.map((p) => named.reduce((v, [c, n]) => v.replaceAll(c, n), s.getPropertyValue(p))).join('; ');
  });
  return [...of(document.getElementById(`msg-${msg}`)!), ...of([...document.querySelectorAll('[data-open-chat] .chat-box')].find((e) => (e as HTMLElement).offsetHeight)!)];
}, [id, colors] as const);

test('messages and the reply box look the same in every skin', async ({ browser }, info) => {
  const seen: Record<string, string[][]> = {}, tints: string[] = [], same = await busyWorld();
  for (const skin of ['clean', 'pixel', 'fantasy']) {
    const context = await browser.newContext(info.project.use), page = await context.newPage();
    await busy(page, same);
    await wear(page, skin);
    // The hint that slides a message aside would show in one of them and not another.
    await page.addInitScript(() => localStorage.setItem('village:hints', JSON.stringify({ 'message-hold': { shown: 9, done: true } })));
    await page.goto(POST);
    await expect(page.locator('#msg-843029')).toBeInViewport();
    await expect(page.locator('[data-forum-shell]')).toHaveAttribute('data-look', skin);
    await page.waitForTimeout(500);
    seen[skin] = [await looks(page, 843027), await looks(page, 843029)];
    tints.push(await page.locator('[data-forum-shell]').evaluate((e) => getComputedStyle(e).backgroundColor));
    await shoot(page, `shell-chat-${skin}`);
    await page.goto(`/g/${GAME}/forum`);
    await expect(page.locator('[data-chat-row]:visible').first()).toBeVisible();
    await page.waitForTimeout(400);
    await shoot(page, `shell-forum-${skin}`);
    await context.close();
  }
  expect(seen.pixel).toEqual(seen.clean);
  expect(seen.fantasy).toEqual(seen.clean);
  expect(new Set(tints).size, 'each skin tints the page').toBe(3);
});

test('a chat in Village talk and the Workshop\'s own chat have the same rows as a game\'s', async ({ page }) => {
  await busy(page);
  const at = async (url: string, id: number) => {
    await page.goto(url);
    await expect(page.locator(`#msg-${id}:visible`)).toBeVisible();
    await page.waitForTimeout(500);
    return page.locator(`#msg-${id}`).evaluate((row) => [...row.querySelectorAll('p, a, button, [data-avatar], span')].slice(0, 6).map((e) => { const s = getComputedStyle(e); return `${e.tagName} ${s.fontSize} ${s.fontWeight} ${s.lineHeight} ${s.padding}`; }).concat(`${getComputedStyle(row).padding} ${Math.round(row.getBoundingClientRect().height)}`));
  };
  // Not a Help post: a reply there has "This helped" under it (Build 39).
  const game = await at(`/g/${GAME}/forum?chat=post:800003`, 845028);
  expect(await at('/talk?chat=post:800006', 844028)).toEqual(game);
  await shoot(page, 'shell-talk-chat');
  expect(await at(`/g/${GAME}/forum?chat=main`, 842028)).toEqual(game);
  expect(await at(`/g/${GAME}/workshop?tab=chat`, 842028)).toEqual(game);
  await shoot(page, 'shell-workshop-chat');
});

test('the reply box grows to five lines, then scrolls, and keeps what was typed', async ({ page }) => {
  const errors = watch(page), w = await busy(page);
  await page.goto(POST);
  await expect(page.locator('#msg-843029')).toBeInViewport();
  const field = box(page), size = () => field.evaluate((e: HTMLElement) => ({ box: e.offsetHeight, inside: e.scrollHeight, line: parseFloat(getComputedStyle(e).lineHeight), pad: parseFloat(getComputedStyle(e).paddingTop) + parseFloat(getComputedStyle(e).paddingBottom) }));
  const one = await size();
  await field.fill('1\n2\n3\n4\n5');
  const five = await size();
  expect(Math.abs(five.box - 5 * five.line - one.pad)).toBeLessThanOrEqual(1);
  await field.fill('1\n2\n3\n4\n5\n6\n7\n8');
  const eight = await size();
  expect(eight.box).toBe(five.box);
  expect(eight.inside).toBeGreaterThan(eight.box + 2 * eight.line);
  // The newest message stays right above the box as it grows.
  await expect(page.locator('#msg-843029')).toBeInViewport({ ratio: 0.9 });
  const typed = 'Half a thought';
  await field.fill(typed);
  await toForum(page);
  await expect(page.locator('[data-topics]:visible')).toBeVisible();
  await page.goBack();
  await expect(box(page)).toHaveValue(typed);
  // Enter sends on a computer and Shift+Enter starts a line; a phone's Enter starts a line and Send sends.
  await box(page).focus();
  await box(page).press('End');
  await box(page).press(phone() ? 'Enter' : 'Shift+Enter');
  await box(page).pressSequentially('and the rest');
  await expect(box(page)).toHaveValue(`${typed}\nand the rest`);
  if (phone()) await page.getByRole('button', { name: 'Send', exact: true }).locator('visible=true').click(); else await box(page).press('Enter');
  await expect(box(page)).toHaveValue('');
  expect(w.rows.at(-1)).toMatchObject({ thread_key: 'post:800001', body: `${typed}\nand the rest` });
  expect(errors).toEqual([]);
});

test.describe('the keyboard', () => {
  test.beforeEach(() => { test.skip(!phone(), 'a phone thing'); });
  const KEYS = 330;

  for (const [name, url, last] of [['a forum chat', POST, 843029], ["the Workshop's chat", `/g/${GAME}/workshop?tab=chat`, 842029]] as const) {
    test(`${name}: the box sits right on it, with the newest message above`, async ({ page }) => {
      const errors = watch(page);
      await withKeyboard(page);
      await busy(page);
      await page.goto(url);
      await expect(page.locator(`#msg-${last}:visible`)).toBeInViewport();
      const tall = await page.evaluate(() => innerHeight), inView = tall - KEYS;
      const edge = () => page.locator('.chat-box:visible').last().evaluate((e) => e.getBoundingClientRect().bottom);
      expect(Math.abs(await edge() - tall)).toBeLessThanOrEqual(1);
      await box(page).tap();
      await keyboard(page, KEYS);
      await expect.poll(async () => Math.abs(await edge() - inView)).toBeLessThanOrEqual(1);
      await expect.poll(() => page.locator(`#msg-${last}`).evaluate((e) => Math.round(document.querySelector<HTMLElement>('.chat-box textarea:focus')!.closest('.chat-box')!.getBoundingClientRect().top - e.getBoundingClientRect().bottom))).toBeGreaterThanOrEqual(0);
      await box(page).fill('1\n2\n3\n4\n5\n6');
      await expect.poll(async () => Math.abs(await edge() - inView)).toBeLessThanOrEqual(1);
      expect(await page.evaluate(() => scrollY)).toBe(0);
      await shoot(page, `shell-keyboard-${name.startsWith('a') ? 'forum' : 'workshop'}`);
      // "#", "@" and "/" open above the box, inside what's left of the screen.
      for (const mark of ['#Es', '@', '/']) {
        await box(page).fill('');
        await box(page).pressSequentially(mark);
        const list = page.getByRole('listbox').locator('visible=true');
        await expect(list).toBeVisible();
        const r = (await list.boundingBox())!;
        expect(r.y, mark).toBeGreaterThanOrEqual(0);
        expect(r.y + r.height, mark).toBeLessThanOrEqual(inView);
        if (mark === '#Es') await shoot(page, `shell-keyboard-list-${name.startsWith('a') ? 'forum' : 'workshop'}`);
      }
      await box(page).fill('');
      // Tapping a message puts it away.
      await page.locator(`#msg-${last}`).getByText(/line 29|number 29/).tap();
      await expect(page.locator('textarea:focus')).toHaveCount(0);
      await keyboard(page, 0);
      await expect.poll(async () => Math.abs(await edge() - tall)).toBeLessThanOrEqual(1);
      // So does the phone's own button.
      await box(page).tap();
      await keyboard(page, KEYS);
      await expect.poll(async () => Math.abs(await edge() - inView)).toBeLessThanOrEqual(1);
      await keyboard(page, 0);
      await expect(page.locator('textarea:focus')).toHaveCount(0);
      expect(errors).toEqual([]);
    });
  }

  test('the menu on a message opened while typing stays above it', async ({ page }) => {
    await withKeyboard(page);
    await busy(page);
    await page.goto(POST);
    await expect(page.locator('#msg-843028')).toBeInViewport();
    await box(page).tap();
    await keyboard(page, KEYS);
    await page.waitForTimeout(500);
    const inView = await page.evaluate(() => window.visualViewport!.height);
    const at = (await page.locator('#msg-843028 p').first().boundingBox())!;
    const cdp = await page.context().newCDPSession(page), touch = [{ x: at.x + 30, y: at.y + 8 }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: touch });
    await page.waitForTimeout(700);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    const reply = page.getByRole('dialog').getByRole('button', { name: 'Reply', exact: true });
    await expect(reply).toBeVisible();
    await page.waitForTimeout(400);
    const r = (await reply.boundingBox())!;
    expect(r.y).toBeGreaterThanOrEqual(0);
    expect(r.y + r.height).toBeLessThanOrEqual(inView + 1);
    await shoot(page, 'shell-keyboard-menu');
  });

  test('on a list, the bar steps aside while a window is replied in', async ({ page }) => {
    await withKeyboard(page);
    await busy(page);
    await page.goto(`/g/${GAME}/forum`);
    const reply = page.locator('[data-chat-window] textarea:visible').first();
    await expect(bar(page).locator('visible=true')).toHaveCount(1);
    await reply.tap();
    await keyboard(page, KEYS);
    await expect(bar(page).locator('visible=true')).toHaveCount(0);
    await keyboard(page, 0);
    await expect(bar(page).locator('visible=true')).toHaveCount(1);
  });
});
