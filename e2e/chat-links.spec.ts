import { test, expect, type Page } from '@playwright/test';
import { GAME, message, NAME, stand, world, DRAFT } from './forum-world';
import { fakeSignIn, shoot, watch } from './helpers';

// Build 27 (docs/forums.md, "One home per chat" and "Links are live cards"): a thing's one chat, seen from its card, the
// forum and anywhere it's linked; links to messages, entries and Blocks; and feedback on a Block.
const list = (page: Page) => page.getByRole('list', { name: 'Chats' });
const windowOf = (page: Page, title: string) => page.getByRole('region', { name: `Chat: ${title}` });
const cards = (page: Page, kind: string) => page.locator(`[data-link-card="${kind}"]`);
const inView = (page: Page, id: number) => expect.poll(() => page.locator(`#msg-${id}`).evaluate((el) => {
  const r = el.getBoundingClientRect();
  return r.bottom > 0 && r.top < innerHeight;
})).toBe(true);
const fitsScreen = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

test('a reply in a forum window is in the chat at its home, and the other way round', async ({ page }) => {
  const errors = watch(page), w = await world();
  await fakeSignIn(page, 30);
  await stand(page, w);
  await page.goto(`/g/${GAME}/forum`);
  const eshmel = windowOf(page, 'Eshmel');
  await expect(eshmel.getByRole('navigation').getByRole('link')).toHaveText(['Village', NAME]);
  await eshmel.getByRole('combobox').fill('Yes, I checked it tonight.');
  await eshmel.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(eshmel.getByRole('list', { name: 'Latest messages' })).toContainText('Yes, I checked it tonight.');
  // The one chat, never a copy.
  expect(w.rows.at(-1)).toMatchObject({ thread_key: `card:${w.card}`, game_id: GAME });
  await fitsScreen(page);
  await eshmel.scrollIntoViewIfNeeded();
  await shoot(page, 'window-forum');

  // Its home, with the entry on top.
  await eshmel.getByRole('link', { name: 'Chat: Eshmel' }).click();
  await expect(page).toHaveURL(new RegExp(`/forum\\?chat=card:${w.card}`));
  const about = page.getByRole('region', { name: 'About: Eshmel' });
  await expect(about).toBeVisible();
  const room = page.getByRole('region', { name: 'Thread: Eshmel' });
  await expect(room).toContainText('Yes, I checked it tonight.');
  await fitsScreen(page);
  await shoot(page, 'window-home');

  // On the entry's own card in the app.
  await about.getByRole('link').click();
  await expect(page).toHaveURL(/\/units/);
  await page.getByRole('button', { name: 'Discussion (2)' }).first().click();
  const sheet = page.getByRole('dialog', { name: 'Discussion: Eshmel' });
  await expect(sheet).toContainText('Yes, I checked it tonight.');
  await sheet.getByRole('combobox', { name: 'Message about Eshmel' }).fill('Written on her card.');
  await sheet.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(sheet).toContainText('Written on her card.');
  await page.goto(`/g/${GAME}/forum`);
  await expect(windowOf(page, 'Eshmel')).toContainText('Written on her card.');
  expect(errors).toEqual([]);
});

test('windows update as messages come in: in the game forum, and linked from another', async ({ page, baseURL }) => {
  const errors = watch(page), w = await world(), say: ((row: object) => void)[] = [];
  // The live line, stood in: it says yes to every channel, then tells each that asked about new messages.
  await page.routeWebSocket(/\/realtime\/v1\/websocket/, (ws) => {
    ws.onMessage((raw) => {
      const [join, ref, topic, event, payload] = JSON.parse(String(raw));
      const asked = ((payload?.config?.postgres_changes ?? []) as { event: string; table: string }[]).map((c, i) => ({ ...c, id: i + 1 }));
      ws.send(JSON.stringify([join, ref, topic, 'phx_reply', { status: 'ok', response: event === 'phx_join' ? { postgres_changes: asked } : {} }]));
      if (event !== 'phx_join') return;
      const ids = asked.filter((c) => c.event === 'INSERT' && c.table === 'chat_messages').map((c) => c.id);
      if (ids.length) say.push((record) => ws.send(JSON.stringify([join, null, topic, 'postgres_changes', { ids, data: { schema: 'public', table: 'chat_messages', type: 'INSERT', commit_timestamp: new Date().toISOString(), columns: [], record, errors: null } }])));
    });
  });
  w.rows.push(message(800070, `Join in: ${new URL(baseURL!).origin}/g/${GAME}/forum?chat=card:${w.card}`, 1, { scope: 'site', game_id: null, thread_key: 'post:800005' }));
  await stand(page, w);
  for (const [at, id] of [[`/g/${GAME}/forum`, 800071], ['/forum?chat=post:800005', 800072]] as const) {
    say.length = 0;
    await page.goto(at);
    const eshmel = windowOf(page, 'Eshmel');
    await eshmel.scrollIntoViewIfNeeded();
    await expect(eshmel).toContainText('Is her chapter 3 line right?');
    // The chat you're in and the window in it are each on their own line.
    await expect.poll(() => say.length).toBeGreaterThanOrEqual(at.startsWith('/forum') ? 2 : 1);
    await page.waitForTimeout(300);
    say.forEach((tell) => tell(message(id, `Just in, ${id}.`, 0, { thread_key: `card:${w.card}` })));
    await expect(eshmel).toContainText(`Just in, ${id}.`);
  }
  expect(errors).toEqual([]);
});

test('a window shows the latest three, and a waiting update opens with its ghost on top', async ({ page }) => {
  const errors = watch(page), w = await world();
  w.rows.push(...[1, 2, 3].map((n) => message(800020 + n, `Later line ${n}.`, 2 - n / 10, { thread_key: `card:${w.card}` })));
  await stand(page, w);
  await page.goto(`/g/${GAME}/forum`);
  const eshmel = windowOf(page, 'Eshmel');
  await expect(eshmel.getByRole('list', { name: 'Latest messages' }).getByRole('listitem')).toHaveCount(3);
  await expect(eshmel).not.toContainText('Is her chapter 3 line right?');
  // Signed out, it reads and asks you in.
  await expect(eshmel.getByRole('button', { name: 'Sign in to reply' })).toBeVisible();
  await windowOf(page, 'Maud the Miller').getByRole('link', { name: 'Chat: Maud the Miller' }).click();
  await expect(page).toHaveURL(new RegExp(`chat=draft:${DRAFT}`));
  const ghost = page.getByRole('region', { name: 'About: Maud the Miller' });
  await expect(ghost).toHaveClass(/ghost-part/);
  await expect(ghost.getByRole('button', { name: 'Sign in to vote' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('message, entry, Block and chat links are live cards in another forum', async ({ page, baseURL }) => {
  const errors = watch(page), w = await world(), site = new URL(baseURL!).origin;
  w.rows.push(
    message(800030, `Look: ${site}/g/${GAME}/forum?msg=800002`, 2, { scope: 'site', game_id: null, thread_key: 'post:800005' }),
    message(800031, `${site}/g/${GAME}/units/eshmel and ${site}/g/${GAME}/units/units`, 1.9, { scope: 'site', game_id: null, thread_key: 'post:800005' }),
    message(800032, `This one: ${site}/g/${GAME}/forum?chat=card:${w.card}`, 1.8, { scope: 'site', game_id: null, thread_key: 'post:800005' }),
    message(800033, `Gone: ${site}/g/${GAME}/forum?msg=800040 ${site}/g/${GAME}/units/nobody-by-this-name`, 1.7, { scope: 'site', game_id: null, thread_key: 'post:800005' }),
    message(800040, 'You should never read this.', 5, { thread_key: 'post:800001', removed_at: new Date().toISOString() }),
  );
  await fakeSignIn(page, 30);
  await stand(page, w);
  await page.goto('/forum?chat=post:800005');
  const said = cards(page, 'message');
  await expect(said).toContainText('Kestrel');
  await expect(said).toContainText('Third waterfall, behind the statue.');
  await expect(said).toContainText(`${NAME} › Help › Where do I find the second key?`);
  await expect(cards(page, 'entry')).toContainText('Eshmel');
  await expect(cards(page, 'entry')).toContainText(NAME);
  await expect(cards(page, 'block')).toContainText(`Block · ${NAME}`);
  await expect(cards(page, 'gone')).toHaveText(['No longer available', 'No longer available']);
  await expect(page.getByText('You should never read this.')).toHaveCount(0);
  await expect(page.getByText(`${site.replace(/^https?:\/\//, '')}/g/`)).toHaveCount(0);
  await fitsScreen(page);
  await said.scrollIntoViewIfNeeded();
  await shoot(page, 'message-link-card');

  // The linked chat is a window: a reply in it goes to that chat, not this one.
  const eshmel = windowOf(page, 'Eshmel');
  await eshmel.scrollIntoViewIfNeeded();
  await expect(eshmel).toContainText('Is her chapter 3 line right?');
  await eshmel.getByRole('combobox').fill('From the site forum.');
  await eshmel.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(eshmel).toContainText('From the site forum.');
  await expect.poll(() => w.rows.at(-1)).toMatchObject({ body: 'From the site forum.', thread_key: `card:${w.card}`, game_id: GAME });

  // The card opens at the message, in its own forum.
  await said.click();
  await expect(page).toHaveURL(new RegExp(`/g/${GAME}/forum\\?chat=post:800001&msg=800002`));
  await expect(page.locator('#msg-800002')).toHaveAttribute('data-found', 'flash');
  await inView(page, 800002);
  expect(errors).toEqual([]);
});

test('a message link opens at its message from a cold load, with a still outline under reduced motion', async ({ page }) => {
  const errors = watch(page), w = await world();
  for (let i = 0; i < 40; i++) w.rows.push(message(800200 + i, `Reply number ${i}`, 3 - i / 20, { thread_key: `card:${w.card}` }));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await stand(page, w);
  await page.goto(`/g/${GAME}/forum?msg=800203`);
  await expect(page).toHaveURL(new RegExp(`chat=card:${w.card}&msg=800203`));
  await expect(page.locator('#msg-800203')).toHaveAttribute('data-found', 'still');
  await expect(page.locator('#msg-800203')).toHaveCSS('outline-style', 'solid');
  await inView(page, 800203);
  // One that was removed says so.
  w.rows.push(message(800300, 'Removed words.', 1, { thread_key: `card:${w.card}`, removed_at: new Date().toISOString() }));
  await page.goto(`/g/${GAME}/forum?msg=800300`);
  await expect(page.getByText('That message is no longer available.')).toBeVisible();
  await expect(list(page)).toBeVisible();
  await page.goto(`/g/${GAME}/forum?chat=card:${w.card}&msg=800300`);
  await expect(page.getByText('That message is no longer available.')).toBeVisible();
  expect(errors).toEqual([]);
});

test('a shared entry: its name, picture and tag open it in the app, "Chat" its chat', async ({ page }) => {
  const errors = watch(page), w = await world(), entry = new RegExp(`/g/${GAME}/units\\?e=units\\.eshmel`);
  w.drafts.length = 0;
  const said = `Ask <#${GAME}:card:${w.card}> about it`;
  w.rows.push(message(800080, said, 1, { thread_key: 'post:800001' }), message(800081, said, 1));
  await fakeSignIn(page, 30);
  await stand(page, w);
  const post = `/g/${GAME}/forum?chat=post:800001`, eshmel = windowOf(page, 'Eshmel');
  await page.goto(post);
  await expect(eshmel.getByRole('combobox')).toBeVisible();
  await expect(eshmel.getByRole('link', { name: 'Chat: Eshmel' })).toHaveText('Chat');
  await expect(page.locator('#msg-800080').getByRole('link', { name: '#Eshmel' })).toHaveAttribute('href', entry);
  await eshmel.scrollIntoViewIfNeeded();
  await shoot(page, 'shared-entry');
  await eshmel.getByRole('link', { name: 'Eshmel', exact: true }).click();
  await expect(page).toHaveURL(entry);
  await expect(page.getByRole('button', { name: /^Discussion/ }).first()).toBeVisible();
  await shoot(page, 'shared-entry-open');
  await page.goto(post);
  await eshmel.locator('a[aria-hidden="true"]').click();
  await expect(page).toHaveURL(entry);
  await page.goto(post);
  await eshmel.getByRole('link', { name: 'Chat: Eshmel' }).click();
  await expect(page).toHaveURL(new RegExp(`chat=card:${w.card}`));

  // The Workshop's one-line card parts the same way.
  await page.goto(`/g/${GAME}/workshop?tab=chat`);
  const line = page.locator('#msg-800081');
  await expect(line.getByRole('button', { name: /^Eshmel.*repl.*Chat$/ })).toBeVisible();
  await expect(line.getByRole('link', { name: '#Eshmel' })).toHaveAttribute('href', entry);
  await fitsScreen(page);
  await shoot(page, 'shared-entry-workshop');
  await line.getByRole('link', { name: 'Eshmel', exact: true }).click();
  await expect(page).toHaveURL(entry);
  expect(errors).toEqual([]);
});

test('a Block has one chat: its setup updates talk there', async ({ page }) => {
  const errors = watch(page), w = await world(), SETUP = '00000000-0000-4000-8000-0000000000c2';
  w.drafts.push({ ...w.drafts[0], id: SETUP, action: 'setup', title: 'Set up Units', content: {} });
  w.rows.push(message(800060, 'Said on the setup.', 2, { thread_key: `draft:${SETUP}`, linked_draft_id: SETUP }), message(800061, 'Said on the Block.', 1, { thread_key: 'block:units', block_key: 'units' }));
  await fakeSignIn(page, 30);
  await stand(page, w);
  await page.goto(`/g/${GAME}/forum?chat=draft:${SETUP}`);
  const room = page.getByRole('region', { name: /^Thread: / });
  await expect(room).toContainText('Said on the setup.');
  await expect(room).toContainText('Said on the Block.');
  await room.getByRole('combobox').fill('One chat.');
  await room.getByRole('button', { name: 'Send', exact: true }).click();
  await expect.poll(() => w.rows.at(-1)).toMatchObject({ body: 'One chat.', thread_key: 'block:units' });
  await page.goto(`/g/${GAME}/forum?topic=workshop`);
  await expect(page.locator('[data-chat-window="block:units"]')).toHaveCount(1);
  await expect(page.locator(`[data-chat-window="draft:${SETUP}"]`)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('Feedback on this Block lands in Village talk under Blocks, with the card in it', async ({ page }) => {
  const errors = watch(page), w = await world();
  await fakeSignIn(page, 30);
  await stand(page, w);
  await page.goto(`/g/${GAME}/units`);
  await page.locator('#units').getByRole('button', { name: /share/i }).first().click();
  await page.getByRole('link', { name: /Feedback on this Block/ }).click();
  await expect(page).toHaveURL(new RegExp(`/talk\\?topic=blocks&about=${GAME}/units/units`));
  const box = page.getByRole('region', { name: 'Feedback on this Block' });
  await expect(cards(page, 'block')).toContainText(`Block · ${NAME}`);
  await expect(box.getByRole('button', { name: 'Post', exact: true })).toBeDisabled();
  await box.getByRole('combobox').fill('The filters reset when I go back.');
  await shoot(page, 'block-feedback');
  await box.getByRole('button', { name: 'Post', exact: true }).click();
  await expect(page).toHaveURL(/\/talk\?chat=post:/);
  expect(w.rows.at(-1)).toMatchObject({ scope: 'talk', game_id: null, topic_id: 't-talk-blocks' });
  expect(w.rows.at(-1)!.body).toMatch(new RegExp(`^Feedback on .+\\n\\nThe filters reset when I go back\\.\\n\\nhttp.+/g/${GAME}/units/units$`));
  await expect(page.getByRole('navigation', { name: 'Where this is' }).getByRole('link').nth(2)).toHaveText('Blocks');
  await expect(cards(page, 'block')).toContainText(NAME);
  expect(errors).toEqual([]);
});
