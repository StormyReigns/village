import { test, expect, webkit, devices, type Page, type Route } from '@playwright/test';
import { GAME, KESTREL, ME, message, stand, world, type World } from './forum-world';
import { refToken } from '../src/lib/refs';
import { fakeSignIn, json, shoot, supabaseUrl, watch } from './helpers';

// Build 65 (docs/forums.md, "# cards open in place" and "Media anywhere in a post"): a small "#" card opens the entry's full
// card in a sheet over the chat, with an arrow to its page; pictures and videos sit anywhere in a post's words.
const POST = `/g/${GAME}/forum?chat=post:800001`;
const sheet = (page: Page) => page.getByRole('dialog', { name: 'Eshmel', exact: true });
const top = (page: Page, id: number) => page.locator(`#msg-${id}`).evaluate((el) => Math.round(el.getBoundingClientRect().top));

/** A long chat with "#Eshmel" in the middle of it, so where it's scrolled to matters. */
function withCard(w: World) {
  const post = { thread_key: 'post:800001' };
  for (let i = 0; i < 14; i++) w.rows.push(message(850000 + i, `Before it, line ${i + 1}.`, 3 - i / 100, post));
  w.rows.push(message(850050, `She's the one: ${refToken({ game: GAME, key: `card:${w.card}` })}`, 2.5, post));
  for (let i = 0; i < 14; i++) w.rows.push(message(850100 + i, `After it, line ${i + 1}.`, 2 - i / 100, post));
}
async function openChat(page: Page, more: (w: World) => void = withCard) {
  const w = await world();
  more(w);
  await fakeSignIn(page, 30);
  await stand(page, w);
  await page.goto(POST);
  const card = page.locator('#msg-850050 [data-link-card="entry"]');
  await expect(card).toContainText('Eshmel');
  await page.locator('#msg-850050').evaluate((el) => el.scrollIntoView({ block: 'center' }));
  // A touch that lands while the list still moves only stops it (useHold.ts).
  await page.waitForTimeout(300);
  return { w, card };
}

test('a # card opens the full card over the chat; Back, the X and Escape return to the same message', async ({ page }) => {
  const errors = watch(page), { card } = await openChat(page);
  const was = await top(page, 850050);
  await shoot(page, 'posts-card-small');
  await card.getByRole('button', { name: 'Open Eshmel' }).click();
  await expect(sheet(page)).toBeVisible();
  // The whole card, pencil included, and the chat still under it.
  await expect(sheet(page).getByRole('link', { name: /^Fix/ }).or(sheet(page).getByRole('button', { name: /^Fix/ })).first()).toBeVisible();
  await expect(page).toHaveURL(new RegExp('chat=post:800001'));
  await page.waitForTimeout(400);
  await shoot(page, 'posts-card-open');
  await page.goBack();
  await expect(sheet(page)).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp('chat=post:800001'));
  expect(await top(page, 850050)).toBe(was);

  // Its name in the words opens it too.
  await page.locator('#msg-850050').getByRole('link', { name: '#Eshmel' }).click();
  await expect(sheet(page)).toBeVisible();
  await sheet(page).getByRole('button', { name: 'Close' }).click();
  await expect(sheet(page)).toHaveCount(0);
  expect(await top(page, 850050)).toBe(was);

  await card.getByRole('button', { name: 'Open Eshmel' }).click();
  await expect(sheet(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sheet(page)).toHaveCount(0);
  expect(await top(page, 850050)).toBe(was);
  expect(errors).toEqual([]);
});

test('the arrow on a # card goes to the entry in the app, and Back is the chat at that message', async ({ page }) => {
  const errors = watch(page), { card } = await openChat(page);
  const arrow = card.getByRole('link', { name: 'Go to Eshmel in the app' });
  // At the card's right end, and a whole thumb wide.
  const [c, a] = [(await card.boundingBox())!, (await arrow.boundingBox())!];
  expect(Math.round(a.x + a.width)).toBe(Math.round(c.x + c.width));
  expect(a.width).toBeGreaterThanOrEqual(44);
  await arrow.click();
  await expect(page).toHaveURL(new RegExp(`/g/${GAME}/units`));
  // Her card, over her Page in the app (Build 85), and one Back is the chat.
  await expect(page.locator('#msg-850050')).toHaveCount(0);
  await expect(sheet(page)).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(new RegExp('chat=post:800001'));
  await expect(page.locator('#msg-850050')).toBeInViewport();
  expect(errors).toEqual([]);
});

test('on a phone, a swipe down closes the card and a short one does not', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'a touch gesture');
  const errors = watch(page), { card } = await openChat(page);
  const was = await top(page, 850050);
  await card.getByRole('button', { name: 'Open Eshmel' }).tap();
  await expect(sheet(page)).toBeVisible();
  await page.waitForTimeout(400);
  const box = (await sheet(page).boundingBox())!;
  const cdp = await page.context().newCDPSession(page);
  const pull = async (dy: number, ms: number) => {
    const from = { x: box.x + box.width / 2, y: box.y + 14 }, steps = 8;
    const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', i: number) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: from.x, y: from.y + (dy * i) / steps }] });
    await send('touchStart', 0);
    for (let i = 1; i <= steps; i++) { await page.waitForTimeout(ms / steps); await send('touchMove', i); }
    await send('touchEnd', steps);
  };
  await pull(40, 600);
  await page.waitForTimeout(300);
  await expect(sheet(page)).toBeVisible();
  await pull(180, 240);
  await expect(sheet(page)).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp('chat=post:800001'));
  expect(await top(page, 850050)).toBe(was);
  expect(errors).toEqual([]);
});

test("a # name in a live window's message opens the card over the list", async ({ page }) => {
  const errors = watch(page), w = await world();
  w.rows.push(message(850200, `Compare with ${refToken({ game: GAME, key: `card:${w.card}` })} herself.`, 1, { thread_key: `card:${w.card}` }));
  await fakeSignIn(page, 30);
  await stand(page, w);
  await page.goto(`/g/${GAME}/forum`);
  const win = page.getByRole('region', { name: 'Chat: Eshmel' });
  await win.getByRole('link', { name: '#Eshmel' }).click();
  await expect(sheet(page)).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/g/${GAME}/forum$`));
  await page.goBack();
  await expect(sheet(page)).toHaveCount(0);
  await expect(win).toBeVisible();
  expect(errors).toEqual([]);
});

// Posts from before Build 65 ---------------------------------------------------------------------------------------------

const svg = (w: number, h: number, fill = '#7a3b52') => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#e9eef5"/><circle cx="50%" cy="50%" r="20%" fill="${fill}"/></svg>`;
const art = (name: string, w: number, h: number) => ({ path: `${GAME}/${KESTREL}/${name}-${w}x${h}.webp`, w, h });
/** Pictures answered here, each as big as its name says. */
async function pictures(page: Page) {
  const draw = (r: Route) => { const [, a, b] = /(\d+)x(\d+)/.exec(decodeURIComponent(r.request().url())) ?? ['', '800', '600']; return r.fulfill({ contentType: 'image/svg+xml', body: svg(Number(a), Number(b)) }); };
  await page.route(`${supabaseUrl()}/storage/v1/object/public/chat-images/**`, draw);
  await page.route(/\/_next\/image\?url=[^&]*chat-images/, draw);
}
/** A fixed day, so two pictures of the same chat can be laid over each other. */
const on = (minute: number) => ({ thread_key: 'post:800001', created_at: `2026-12-20T15:${String(minute).padStart(2, '0')}:00.000Z` });
const OLD = (w: World) => {
  w.rows.find((r) => r.id === 800001)!.created_at = '2026-12-20T14:00:00.000Z';
  w.rows.find((r) => r.id === 800002)!.created_at = '2026-12-20T14:30:00.000Z';
  w.rows.push(
    message(851001, 'Here it is, behind the statue.', 0, { ...on(1), attachments: [art('one', 1200, 800)] }),
    message(851002, 'And the three rooms after it:', 0, { ...on(2), author_id: ME, attachments: [art('a', 800, 600), art('b', 800, 600), art('c', 600, 800)] }),
    message(851003, '', 0, { ...on(3), attachments: [art('tall', 400, 900)] }),
    message(851004, 'This run shows the jump: https://www.youtube.com/watch?v=dQw4w9WgXcQ', 0, on(4)),
  );
};
const CARDS = (w: World) => {
  w.rows.find((r) => r.id === 800001)!.created_at = '2026-12-20T14:00:00.000Z';
  w.rows.find((r) => r.id === 800002)!.created_at = '2026-12-20T14:30:00.000Z';
  w.rows.push(
    message(851011, `Ask ${refToken({ game: GAME, key: `card:${w.card}` })} about it.`, 0, on(1)),
    message(851012, `Or look through all of ${refToken({ game: GAME, key: 'block:units' })}.`, 0, { ...on(2), author_id: ME }),
  );
};

// Before and after (docs/build-log.md, Build 65): the same two chats, in two looks. `SHOTS=before` keeps them apart.
for (const skin of ['clean', 'pixel']) for (const [name, fill, last] of [['attachments', OLD, 851004], ['cards', CARDS, 851012]] as const) {
  test(`${skin}: a chat from before reads as it did (${name})`, async ({ page }) => {
    const errors = watch(page), w = await world();
    fill(w);
    w.drafts.length = 0;
    if (test.info().project.name === 'phone') await page.setViewportSize({ width: 390, height: 844 });
    await fakeSignIn(page, 30);
    await stand(page, w);
    await pictures(page);
    await page.route('https://i.ytimg.com/**', (r) => r.fulfill({ contentType: 'image/svg+xml', body: svg(480, 360, '#c33') }));
    await page.addInitScript(([g, s]) => localStorage.setItem(`village:${g}:skin`, JSON.stringify(s)), [GAME, skin]);
    await page.goto(POST);
    await expect(page.locator(`#msg-${last}`)).toBeVisible();
    if (name === 'cards') await expect(page.locator('[data-link-card="entry"]')).toContainText('Eshmel');
    else {
      // As they were: under the words, one at its own shape, several as one tile, a video's picture linking out.
      await expect(page.locator('#msg-851001 .chat-picture img[data-there]')).toBeVisible();
      await expect(page.locator('#msg-851002 .chat-pictures[data-count="3"] img[data-there]')).toHaveCount(3);
      await expect(page.locator('#msg-851004 a[href*="youtube.com"]').last()).toHaveAttribute('target', '_blank');
      await expect(page.locator('[data-inline-picture], [data-post-video]')).toHaveCount(0);
    }
    await page.mouse.move(0, 0);
    await page.waitForTimeout(700);
    await page.screenshot({ path: `test-results/build65/${process.env.SHOTS ?? 'after'}/${test.info().project.name}-${name}-${skin}.png`, caret: 'initial' });
    expect(errors).toEqual([]);
  });
}

// Media anywhere in a post ---------------------------------------------------------------------------------------------

const PIC = 'src/app/icon.png', V1 = 'dQw4w9WgXcQ', V2 = 'aBcDeFgHiJk';
const details = (id: string) => ({ ok: true, title: `How to find the key (${id.slice(0, 3)})`, thumb: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`, seconds: 213, publishedAt: '2026-11-03T00:00:00Z', views: 5200, likes: 310,
  channel: 'Lantern Plays', channelId: 'UCx', channelUrl: 'https://www.youtube.com/@lantern', avatar: null, subscribers: 12000 });
const saved = (id: string) => ({ youtube_id: id, state: 'ok', title: details(id).title, thumb_url: details(id).thumb, seconds: 213, published_at: '2026-11-03T00:00:00Z', views: 5200, likes: 310,
  channel: { id: 'UCx', name: 'Lantern Plays', handle: '@lantern', avatar_url: null, subscribers: 12000 } });

interface Media extends World { sent: string[]; looked: string[] }
/** A chat to write in: pictures go up and come back, and YouTube's part is stood in. `known`: videos the village has saved. */
async function room(page: Page, more: (w: World) => void = () => {}, known = [V1, V2]): Promise<Media> {
  const base = supabaseUrl(), w: Media = { ...await world(), sent: [], looked: [] };
  w.drafts.length = 0;
  more(w);
  await fakeSignIn(page, 30);
  await stand(page, w);
  await pictures(page);
  await page.route(`${base}/storage/v1/object/chat-images/**`, (r) => {
    if (r.request().method() !== 'POST') return r.fulfill({ contentType: 'image/svg+xml', body: svg(256, 256) });
    const at = new URL(r.request().url()).pathname.split('/storage/v1/object/')[1];
    w.sent.push(at.replace('chat-images/', ''));
    return json(r, { Id: 'x', Key: at });
  });
  await page.route('**/api/videos/lookup', (r) => {
    const { id } = r.request().postDataJSON();
    w.looked.push(id);
    return json(r, known.includes(id) ? details(id) : { ok: false, reason: 'gone' });
  });
  await page.route(`${base}/rest/v1/youtube_videos*`, (r) => json(r, known.filter((id) => decodeURIComponent(r.request().url()).includes(id)).map(saved)));
  await page.route(`${base}/rest/v1/rpc/edit_message*`, (r) => {
    const { mid, words } = r.request().postDataJSON(), row = w.rows.find((x) => x.id === mid);
    if (row) Object.assign(row, { body: words, edited_at: new Date().toISOString() });
    return json(r, null);
  });
  await page.route('https://i.ytimg.com/**', (r) => r.fulfill({ contentType: 'image/svg+xml', body: svg(480, 360, '#c33') }));
  await page.route(/youtube(-nocookie)?\.com\/embed/, (r) => r.fulfill({ contentType: 'text/html', body: '<body style="background:#000"></body>' }));
  return w;
}
const reply = (page: Page) => page.locator('.chat-box').last();
/** What's in the box, top to bottom: each run's words, and P or V for what's placed. */
const inBox = (page: Page) => reply(page).locator('textarea, [data-box-media]').evaluateAll((els) => els.map((e) => (e instanceof HTMLTextAreaElement ? e.value : e.getAttribute('data-box-media') === 'video' ? 'V' : 'P')));
const paste = (page: Page, text: string) => page.locator('.chat-box textarea:focus').evaluate((el, said) => {
  const data = new DataTransfer();
  data.setData('text/plain', said);
  el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
}, text);
async function addPicture(page: Page) {
  const pick = page.waitForEvent('filechooser');
  await reply(page).getByRole('button', { name: 'Add a picture' }).click();
  await (await pick).setFiles(PIC);
}
/** What a sent message shows, top to bottom. */
const inPost = (page: Page, id: number) => page.locator(`#msg-${id} [data-post-flow] > *`).evaluateAll((els) => els.map((e) => (e.matches('[data-inline-picture]') ? 'P' : e.matches('[data-post-video], [aria-label="Loading a video"]') ? 'V' : e.textContent)));

test('words, a picture, words, a video, words: sent in that order, and the same after a reload', async ({ page }) => {
  const errors = watch(page), w = await room(page);
  await page.goto(POST);
  const first = reply(page).getByRole('combobox').first();
  await first.click();
  await first.pressSequentially('Step one: the statue');
  await addPicture(page);
  // The cursor is under the picture, for the next step.
  await expect(reply(page).locator('textarea:focus')).toHaveAttribute('data-seg', '1');
  await page.keyboard.type('Step two: watch the jump');
  await page.keyboard.press('Shift+Enter');
  await paste(page, `https://youtu.be/${V1}?t=90`);
  await expect(reply(page).locator('[data-box-media="video"]')).toContainText('How to find the key');
  await page.keyboard.type('Step three: done');
  expect(await inBox(page)).toEqual(['Step one: the statue', 'P', 'Step two: watch the jump', 'V', 'Step three: done']);
  await reply(page).scrollIntoViewIfNeeded();
  await shoot(page, 'posts-box');
  await reply(page).getByRole('button', { name: 'Send', exact: true }).click();
  await expect.poll(() => w.rows.at(-1)?.body).toBe(`Step one: the statue\n<pic:1>\nStep two: watch the jump\n<yt:${V1}:90>\nStep three: done`);
  const id = w.rows.at(-1)!.id;
  expect(w.rows.at(-1)).toMatchObject({ attachments: [{ path: w.sent[0] }] });
  expect(w.looked).toEqual([V1]);
  await expect.poll(() => inPost(page, id)).toEqual(['Step one: the statue', 'P', 'Step two: watch the jump', 'V', 'Step three: done']);
  // The box is one empty run again.
  expect(await inBox(page)).toEqual(['']);
  await page.reload();
  await expect.poll(() => inPost(page, id)).toEqual(['Step one: the statue', 'P', 'Step two: watch the jump', 'V', 'Step three: done']);
  await expect(page.locator(`#msg-${id} [data-post-video]`)).toContainText('Lantern Plays');
  await page.locator(`#msg-${id}`).scrollIntoViewIfNeeded();
  await shoot(page, 'posts-sent');
  expect(errors).toEqual([]);
});

test('a quick picture under some words goes as it always has, and so does one alone', async ({ page }) => {
  const errors = watch(page), w = await room(page);
  await page.goto(POST);
  await addPicture(page);
  // An empty box: the cursor stays above it.
  await reply(page).getByRole('combobox').first().fill('Look at this');
  expect(await inBox(page)).toEqual(['Look at this', 'P', '']);
  await reply(page).getByRole('button', { name: 'Send', exact: true }).click();
  await expect.poll(() => w.rows.at(-1)?.body).toBe('Look at this');
  const id = w.rows.at(-1)!.id;
  await expect(page.locator(`#msg-${id} .chat-picture`)).toBeVisible();
  await expect(page.locator(`#msg-${id} [data-post-flow]`)).toHaveCount(0);
  await addPicture(page);
  await reply(page).getByRole('button', { name: 'Send', exact: true }).click();
  await expect.poll(() => w.rows.length && w.rows.at(-1)!.id !== id && w.rows.at(-1)!.body).toBe('');
  expect(errors).toEqual([]);
});

test('a link that is not a video the village can play stays a link, and says why', async ({ page }) => {
  const errors = watch(page), w = await room(page, undefined, []);
  await page.goto(POST);
  await reply(page).getByRole('combobox').first().click();
  await paste(page, `https://www.youtube.com/watch?v=${V2}`);
  await expect(reply(page).getByRole('status')).toContainText('stays a link');
  expect(await inBox(page)).toEqual([`https://www.youtube.com/watch?v=${V2}`]);
  // Pasted into the middle of a line, a link is only words: nothing is asked.
  await reply(page).getByRole('combobox').first().fill('See ');
  await paste(page, `https://www.youtube.com/watch?v=${V1}`);
  expect(w.looked).toEqual([V2]);
  expect(errors).toEqual([]);
});

test('in the box, a picture moves with the arrow keys and a drag, and the × takes it out', async ({ page, isMobile }) => {
  const errors = watch(page), w = await room(page);
  await page.goto(POST);
  const first = reply(page).getByRole('combobox').first();
  await first.click();
  await page.keyboard.type('one');
  await page.keyboard.press('Shift+Enter');
  await page.keyboard.type('two');
  await page.keyboard.press('Shift+Enter');
  await page.keyboard.type('three');
  await addPicture(page);
  expect(await inBox(page)).toEqual(['one\ntwo\nthree', 'P', '']);
  const handle = reply(page).getByRole('button', { name: /^Move this picture/ });
  await handle.focus();
  await page.keyboard.press('ArrowUp');
  expect(await inBox(page)).toEqual(['one\ntwo', 'P', 'three']);
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  expect(await inBox(page)).toEqual(['', 'P', 'one\ntwo\nthree']);
  await page.keyboard.press('ArrowDown');
  expect(await inBox(page)).toEqual(['one', 'P', 'two\nthree']);

  // Dragged to under the last line: with a mouse at once, with a finger after a hold.
  const row = reply(page).locator('[data-box-media]'), from = (await row.boundingBox())!, last = (await reply(page).locator('textarea').last().boundingBox())!;
  const start = { x: from.x + from.width / 2, y: from.y + from.height / 2 }, end = { x: start.x, y: last.y + last.height - 2 };
  if (isMobile) {
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', at?: { x: number; y: number }) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [at] : [] });
    // A short drag without the hold moves nothing.
    await touch('touchStart', start);
    await touch('touchMove', { x: start.x, y: start.y + 30 });
    await touch('touchEnd');
    expect(await inBox(page)).toEqual(['one', 'P', 'two\nthree']);
    await touch('touchStart', start);
    await page.waitForTimeout(600);
    for (let i = 1; i <= 6; i++) { await touch('touchMove', { x: start.x, y: start.y + ((end.y - start.y) * i) / 6 }); await page.waitForTimeout(30); }
    await expect(reply(page).locator('[data-drop-line]')).toBeVisible();
    await shoot(page, 'posts-box-drag');
    await touch('touchEnd');
  } else {
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(start.x, start.y + 20, { steps: 3 });
    await page.mouse.move(end.x, end.y, { steps: 6 });
    await expect(reply(page).locator('[data-drop-line]')).toBeVisible();
    await shoot(page, 'posts-box-drag');
    await page.mouse.up();
  }
  expect(await inBox(page)).toEqual(['one\ntwo\nthree', 'P', '']);
  await expect(reply(page).locator('[data-drop-line]')).toHaveCount(0);

  await reply(page).getByRole('button', { name: 'Remove this picture' }).click();
  expect(await inBox(page)).toEqual(['one\ntwo\nthree']);
  await reply(page).getByRole('button', { name: 'Send', exact: true }).click();
  await expect.poll(() => w.rows.at(-1)).toMatchObject({ body: 'one\ntwo\nthree', attachments: [] });
  expect(w.sent).toEqual([]);
  expect(errors).toEqual([]);
});

const FLOW = (w: World) => w.rows.push(
  message(852001, `Wide one first.\n<pic:1>\nThen a small one, and a tall one.\n<pic:2>\n<pic:3>\nThat's all.`, 1, { thread_key: 'post:800001', attachments: [art('wide', 1600, 900), art('small', 200, 120), art('tall', 720, 1600)] }),
  message(852002, `Two takes on it.\n<yt:${V1}>\nand\n<yt:${V2}:42>`, 0.9, { thread_key: 'post:800001', author_id: ME }),
);

test('a placed picture is whole, as wide as the words at most, and opens over the screen; Back closes it', async ({ page }) => {
  const errors = watch(page);
  await room(page, FLOW);
  await page.goto(POST);
  const post = page.locator('#msg-852001');
  await expect.poll(() => inPost(page, 852001)).toEqual(['Wide one first.', 'P', 'Then a small one, and a tall one.', 'P', 'P', "That's all."]);
  await expect(post.locator('[data-inline-picture] img[data-there]')).toHaveCount(3);
  const size = (n: number) => post.locator(`[data-inline-picture="${n}"]`).evaluate((el) => { const r = el.getBoundingClientRect(), words = el.parentElement!.firstElementChild!.getBoundingClientRect(); return { w: Math.round(r.width), ratio: r.width / r.height, words: Math.round(words.width), tall: r.height / innerHeight }; });
  const [wide, small, tall] = [await size(1), await size(2), await size(3)];
  expect(wide.w).toBe(Math.min(wide.words, 896));
  expect(wide.ratio).toBeCloseTo(1600 / 900, 1);
  expect(small.w).toBe(200);
  expect(tall.ratio).toBeCloseTo(720 / 1600, 1);
  expect(tall.tall).toBeLessThanOrEqual(0.71);
  // No tile, and none of it attached under the words a second time.
  await expect(post.locator('.chat-pictures')).toHaveCount(0);
  await post.scrollIntoViewIfNeeded();
  await shoot(page, 'posts-pictures');
  // Where the chat is once the picture is in reach, which is where it should be again.
  await post.locator('[data-inline-picture="1"]').scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  const was = await top(page, 852001);
  await post.locator('[data-inline-picture="1"]').getByRole('button').click();
  const screen = page.getByRole('dialog', { name: 'Picture', exact: true });
  await expect(screen.locator('[data-picture-screen] img')).toBeVisible();
  await page.goBack();
  await expect(screen).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp('chat=post:800001'));
  expect(await top(page, 852001)).toBe(was);
  expect(errors).toEqual([]);
});

test('a video plays in the post, and starting another stops the first', async ({ page }) => {
  const errors = watch(page);
  await room(page, FLOW);
  await page.goto(POST);
  const post = page.locator('#msg-852002'), videos = post.locator('[data-post-video]');
  await expect(videos).toHaveCount(2);
  await expect(videos.first().getByRole('link', { name: /Subscribe to Lantern Plays/ })).toBeVisible();
  await videos.first().getByRole('button', { name: /^Play / }).click();
  const player = page.locator('iframe[data-video]');
  await expect(player).toHaveCount(1);
  await expect(player).toHaveAttribute('data-video', V1);
  // Over its own place in the post.
  await expect.poll(async () => { const [a, b] = [(await player.boundingBox())!, (await videos.first().locator('.aspect-video').boundingBox())!]; return Math.abs(a.x - b.x) + Math.abs(a.y - b.y); }).toBeLessThan(3);
  await shoot(page, 'posts-video');
  await videos.nth(1).getByRole('button', { name: /^Play / }).click();
  await expect(player).toHaveCount(1);
  await expect(player).toHaveAttribute('data-video', V2);
  await expect(videos.first().getByRole('button', { name: /^Play / })).toBeVisible();
  expect(errors).toEqual([]);
});

test('a concern blurs a placed picture, and it no longer opens', async ({ page }) => {
  const errors = watch(page), w = await room(page, FLOW);
  const ref = `chat-images/${(w.rows.find((r) => r.id === 852001)!.attachments as { path: string }[])[0].path}`;
  await page.route('**/api/pictures-out', (r) => json(r, [[ref, 'blurred']]));
  await page.goto(POST);
  const held = page.locator('#msg-852001 [data-inline-picture="1"]'), open = page.locator('#msg-852001 [data-inline-picture="2"]');
  await expect(held.getByText('Under review')).toBeVisible();
  await expect.poll(() => held.locator('img').evaluate((e) => getComputedStyle(e).filter)).toContain('blur');
  await expect(held.getByRole('button')).toHaveCount(0);
  // The one beside it is as it was.
  await expect(open.getByRole('button')).toBeVisible();
  expect(await open.locator('img').evaluate((e) => getComputedStyle(e).filter)).toBe('none');
  // And the menu still offers a concern about each.
  await held.scrollIntoViewIfNeeded();
  await shoot(page, 'posts-concern');
  expect(errors).toEqual([]);
});

test('a spoiler covers the whole post, placed pictures and videos too', async ({ page }) => {
  const errors = watch(page);
  await room(page, (w) => { FLOW(w); w.rows.find((r) => r.id === 852001)!.spoiler = true; });
  await page.goto(POST);
  const post = page.locator('#msg-852001');
  await expect(post.getByRole('button', { name: /Spoiler/ })).toBeVisible();
  await expect(post.locator('[data-inline-picture], img')).toHaveCount(0);
  await post.getByRole('button', { name: /Spoiler/ }).click();
  await expect(post.locator('[data-inline-picture]')).toHaveCount(3);
  expect(errors).toEqual([]);
});

test('changing a sent post: its pictures come back as rows, move, and stay on it', async ({ page, isMobile }) => {
  const errors = watch(page), w = await room(page, (x) => x.rows.push(
    message(852010, 'First this.\n<pic:1>\nThen that.', 1, { thread_key: 'post:800001', author_id: ME, attachments: [art('a', 800, 600), art('b', 800, 600)] }),
  ));
  await page.goto(POST);
  const post = page.locator('#msg-852010');
  // The second was never placed: it's under the words, the old way.
  await expect(post.locator('[data-inline-picture]')).toHaveCount(1);
  await expect(post.locator('.chat-picture:not(.post-picture)')).toHaveCount(1);
  // Its menu: a right-click, or a finger resting on its words.
  const words = post.locator('.whitespace-pre-wrap').first();
  await words.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  if (isMobile) {
    const at = (await words.boundingBox())!, cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: at.x + 10, y: at.y + 8 }] });
    await page.waitForTimeout(600);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else await words.click({ button: 'right', position: { x: 10, y: 8 } });
  await page.getByRole('dialog', { name: 'Message options' }).getByRole('button', { name: 'Edit', exact: true }).click();
  const rows = () => post.locator('textarea, [data-box-media]').evaluateAll((els) => els.map((e) => (e instanceof HTMLTextAreaElement ? e.value : 'P')));
  expect(await rows()).toEqual(['First this.', 'P', 'Then that.', 'P', '']);
  // They can't be taken off a sent message.
  await expect(post.getByRole('button', { name: 'Remove this picture' })).toHaveCount(0);
  await post.getByRole('button', { name: /^Move this picture/ }).last().focus();
  await page.keyboard.press('ArrowUp');
  expect(await rows()).toEqual(['First this.', 'P', '', 'P', 'Then that.']);
  await post.getByRole('button', { name: 'Save' }).click();
  await expect.poll(() => w.rows.find((r) => r.id === 852010)!.body).toBe('First this.\n<pic:1>\n<pic:2>\nThen that.');
  await expect(post.locator('[data-inline-picture]')).toHaveCount(2);
  expect(errors).toEqual([]);
});

test('with the keyboard up, a box with a picture in it stays on the keyboard and inside the screen', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'a phone thing');
  const errors = watch(page), KEYS = 330;
  await page.addInitScript(() => {
    const real = Object.getOwnPropertyDescriptor(VisualViewport.prototype, 'height')!.get!;
    const w = window as unknown as { keyboard: number };
    w.keyboard = 0;
    Object.defineProperty(VisualViewport.prototype, 'height', { get() { return real.call(this) - w.keyboard; } });
  });
  await room(page);
  await page.goto(POST);
  // Written first, then the keyboard comes up as a run of words is tapped.
  const first = reply(page).getByRole('combobox').first();
  await first.fill('1\n2\n3\n4\n5\n6\n7\n8');
  await addPicture(page);
  await addPicture(page);
  expect((await inBox(page)).filter((x) => x === 'P')).toHaveLength(2);
  const under = reply(page).locator('textarea').last();
  await under.tap();
  await page.evaluate((h) => { (window as unknown as { keyboard: number }).keyboard = h; window.visualViewport!.dispatchEvent(new Event('resize')); }, KEYS);
  await under.fill('9\n10\n11\n12');
  await expect(under).toBeFocused();
  const inView = await page.evaluate(() => innerHeight) - KEYS;
  await expect.poll(() => reply(page).evaluate((e) => Math.round(e.getBoundingClientRect().bottom))).toBeLessThanOrEqual(inView + 1);
  const box = await reply(page).evaluate((e) => { const r = e.getBoundingClientRect(), flow = e.querySelector('[data-box-flow]')!; return { top: r.top, scrolls: flow.scrollHeight > flow.clientHeight, send: e.querySelector('button.btn-primary')!.getBoundingClientRect().bottom }; });
  // It scrolls inside itself, under the header, with Send in reach.
  expect(box.scrolls).toBe(true);
  expect(box.top).toBeGreaterThan(80);
  expect(box.send).toBeLessThanOrEqual(inView + 1);
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await shoot(page, 'posts-box-keyboard');
  expect(errors).toEqual([]);
});

// Chrome on an iPhone is WebKit underneath: this is that engine at an iPhone's size, not a real phone. Playwright can
// only tap there, so a finger's longer moves are told to the page as the touches a phone would send.
const drawn = (page: Page, from: { x: number; y: number }, to: { x: number; y: number }, holdMs: number) => page.evaluate(async ([a, b, hold]) => {
  const el = document.elementFromPoint(a.x, a.y)!;
  // WebKit on a computer won't make a Touch, so each is an event that carries what the page reads from one.
  const say = (type: string, p: { x: number; y: number }, up = false) => {
    const t = { identifier: 7, target: el, clientX: p.x, clientY: p.y, pageX: p.x, pageY: p.y }, e = new Event(type, { bubbles: true, cancelable: true });
    Object.defineProperties(e, { touches: { value: up ? [] : [t] }, targetTouches: { value: up ? [] : [t] }, changedTouches: { value: [t] } });
    el.dispatchEvent(e);
  };
  const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
  say('touchstart', a);
  await wait(hold);
  for (let i = 1; i <= 6; i++) { say('touchmove', { x: a.x + ((b.x - a.x) * i) / 6, y: a.y + ((b.y - a.y) * i) / 6 }); await wait(30); }
  say('touchend', b, true);
  return true;
}, [from, to, holdMs] as const);

test('iPhone Chrome’s engine: a # card over the chat, a placed picture, and a picture moved in the box', async ({ baseURL }) => {
  test.skip(test.info().project.name === 'desktop', 'a phone');
  const browser = await webkit.launch({ channel: undefined, args: [] });
  try {
    const page = await (await browser.newContext({ ...devices['iPhone 14'], baseURL, serviceWorkers: 'block', userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/140.0.0.0 Mobile/15E148 Safari/604.1' })).newPage();
    await page.setViewportSize({ width: 390, height: 664 });
    const errors = watch(page);
    await room(page, (w) => { withCard(w); FLOW(w); });
    await page.goto(POST);
    const card = page.locator('#msg-850050 [data-link-card="entry"]');
    await expect(card).toContainText('Eshmel');
    await page.locator('#msg-850050').evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(400);
    const was = await top(page, 850050);

    // The card, and a swipe down to close it.
    await card.getByRole('button', { name: 'Open Eshmel' }).tap();
    await expect(sheet(page)).toBeVisible();
    await page.waitForTimeout(400);
    await page.screenshot({ path: 'test-results/smoke/iphone-posts-card.png' });
    const box = (await sheet(page).boundingBox())!;
    const pulled = await drawn(page, { x: box.x + box.width / 2, y: box.y + 14 }, { x: box.x + box.width / 2, y: box.y + 220 }, 0);
    if (!pulled) await page.goBack();
    await expect(sheet(page)).toHaveCount(0);
    expect(await top(page, 850050)).toBe(was);
    // The arrow, and back.
    await card.getByRole('link', { name: 'Go to Eshmel in the app' }).tap();
    await expect(page).toHaveURL(new RegExp(`/g/${GAME}/units`));
    await page.goBack();
    await expect(page.locator('#msg-850050')).toBeInViewport();

    // A placed picture, opened and closed.
    // Back holds the chat at the message it left for a moment (useChatStop): after that it's ours to move.
    await page.waitForTimeout(2800);
    const pic = page.locator('#msg-852001 [data-inline-picture="2"]');
    await pic.scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
    await page.screenshot({ path: 'test-results/smoke/iphone-posts-pictures.png' });
    await pic.getByRole('button').tap();
    await expect(page.getByRole('dialog', { name: 'Picture', exact: true })).toBeVisible();
    await page.goBack();
    await expect(page.getByRole('dialog', { name: 'Picture', exact: true })).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'nothing wider than the screen').toBe(true);

    // In the box: a picture under the first line, held and dragged to the end.
    const first = reply(page).getByRole('combobox').first();
    await first.fill('one\ntwo');
    await reply(page).locator('input[type=file]').setInputFiles(PIC);
    await expect(reply(page).locator('[data-box-media]')).toHaveCount(1);
    expect(await inBox(page)).toEqual(['one\ntwo', 'P', '']);
    await reply(page).getByRole('button', { name: /^Move this picture/ }).focus();
    await page.keyboard.press('ArrowUp');
    expect(await inBox(page)).toEqual(['one', 'P', 'two']);
    const row = (await reply(page).locator('[data-box-media]').boundingBox())!, last = (await reply(page).locator('textarea').last().boundingBox())!;
    const held = await drawn(page, { x: row.x + row.width / 2, y: row.y + row.height / 2 }, { x: row.x + row.width / 2, y: last.y + last.height - 2 }, 650);
    if (held) expect(await inBox(page)).toEqual(['one\ntwo', 'P', '']);
    await page.screenshot({ path: 'test-results/smoke/iphone-posts-box.png' });
    test.info().annotations.push({ type: 'touches', description: held && pulled ? 'the swipe down and the hold were both done by touch' : 'this WebKit takes no made-up touches: the swipe down and the hold are for a real iPhone' });
    expect(errors, 'console errors').toEqual([]);
  } finally { await browser.close(); }
});
