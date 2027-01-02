import { test, expect, type Page, type Route } from '@playwright/test';
import { asksItself, fakeSignIn, json, shoot, supabaseKey, supabaseUrl, watch } from './helpers';

// Build 16 (docs/blocks/ghosts.md): a waiting update's talk opens as a sheet over the app. The database's drafts and
// chat are stood in for Eshmel (Units): kestrel_fw's waiting update, one kestrel withdrew, and two messages in the
// entry's thread. Posting adds to the stand-in, so the Workshop then shows the same thread.
const GAME = 'fortunes-weave';
const ME = '99999999-9999-4999-8999-999999999999'; // fakeSignIn's account
const KESTREL = '77777777-7777-4777-8777-777777777777';
const KD = '00000000-0000-4000-8000-0000000000b1', WD = '00000000-0000-4000-8000-0000000000b2';
type Content = { name: string; description?: string; sections: unknown[]; categories: Record<string, string> };

async function eshmel() {
  const res = await fetch(`${supabaseUrl()}/rest/v1/card_pointers?select=card:cards!inner(id,slug,block_key,game_id),revision:card_revisions(id,content)&channel=eq.stable&card.game_id=eq.${GAME}&card.block_key=eq.units&card.slug=eq.eshmel`, { headers: { apikey: supabaseKey() } });
  const [row] = await res.json() as { card: { id: string }; revision: { id: number; content: Content } }[];
  return { card: row.card.id, revision: row.revision.id, content: row.revision.content };
}

interface Msg { id: number; body: string; thread_key: string; linked_draft_id: string | null; author_id: string; created_at: string; kind: string; event?: Record<string, unknown> }
interface Chat { card: string; drafts: Record<string, unknown>[]; messages: Msg[]; posted: string[] }

async function freshChat(): Promise<Chat> {
  const e = await eshmel();
  const at = (h: number) => new Date(Date.now() - h * 3600000).toISOString();
  const draft = (id: string, status: string, content: Content, h: number) => ({
    id, status, card_id: e.card, block_key: 'units', base_revision_id: e.revision, action: 'edit', kind: 'fact', theory: false,
    title: 'Eshmel', content, source: 'I saw it in my game', decline_reason: null, question_id: null, reply: null, batch_id: null,
    created_at: at(h), author_id: KESTREL, author: { id: KESTREL, username: 'kestrel_fw', display_name: 'Kestrel' },
  });
  return {
    card: e.card,
    drafts: [
      draft(KD, 'open', { ...e.content, description: `${e.content.description} Leads the Vandhal company.` }, 30),
      draft(WD, 'withdrawn', { ...e.content, name: 'Eshmel the Old' }, 60),
    ],
    messages: [
      { id: 900001, body: 'The old name was wrong anyway.', thread_key: `card:${e.card}`, linked_draft_id: WD, author_id: KESTREL, created_at: at(50), kind: 'chat' },
      { id: 900002, body: 'Saw the Vandhal line in chapter 3.', thread_key: `card:${e.card}`, linked_draft_id: null, author_id: KESTREL, created_at: at(20), kind: 'chat' },
    ],
    posted: [],
  };
}

const q = (url: string) => new URL(url).searchParams;
const author = (id: string) => (id === ME ? { id, username: 'newcomer', display_name: 'Newcomer' } : { id, username: 'kestrel_fw', display_name: 'Kestrel' });
const row = (m: Msg) => ({ ...m, block_key: 'units', spoiler: false, removed_at: null, event: m.event ?? null, attachments: [], reply_to: null, poll: null, author: author(m.author_id) });

/** Routes the stand-in drafts and chat. Call after fakeSignIn (later routes win). */
async function stand(page: Page, chat: Chat) {
  const base = supabaseUrl();
  await asksItself(page);
  await page.route(`${base}/rest/v1/drafts*`, (route) => {
    const p = q(route.request().url());
    const blocks = /^in\.\((.*)\)$/.exec(p.get('block_key') ?? '')?.[1].split(',');
    let list = chat.drafts;
    if (blocks) list = blocks.includes('units') ? list.filter((d) => d.status === 'open') : [];
    // Every status filter the query carries (the Workshop's review load sends more than one).
    for (const f of p.getAll('status')) {
      const s = (d: Record<string, unknown>) => d.status as string;
      const set = (t: string) => t.replace(/^\(|\)$/g, '').split(',');
      if (f.startsWith('in.')) list = list.filter((d) => set(f.slice(3)).includes(s(d)));
      else if (f.startsWith('not.in.')) list = list.filter((d) => !set(f.slice(7)).includes(s(d)));
      else if (f.startsWith('neq.')) list = list.filter((d) => s(d) !== f.slice(4));
      else if (f.startsWith('eq.')) list = list.filter((d) => s(d) === f.slice(3));
    }
    const id = p.get('id')?.replace(/^eq\./, '');
    if (id) list = list.filter((d) => d.id === id);
    if (route.request().headers().accept?.includes('vnd.pgrst.object')) return list[0] ? json(route, list[0]) : json(route, null, 406);
    return json(route, list);
  });
  await page.route(`${base}/rest/v1/draft_scores*`, (route) => json(route, []));
  await page.route(`${base}/rest/v1/draft_votes*`, (route) => json(route, []));
  await page.route(`${base}/rest/v1/draft_shows*`, (route) => json(route, []));
  await page.route(`${base}/rest/v1/chat_reactions*`, (route) => json(route, []));
  await page.route(`${base}/rest/v1/chat_poll_votes*`, (route) => json(route, []));
  await page.route(`${base}/rest/v1/chat_messages*`, (route: Route) => {
    const r = route.request(), p = q(r.url());
    if (r.method() === 'POST') {
      const b = r.postDataJSON();
      const m: Msg = { id: 900100 + chat.messages.length, body: b.body, thread_key: b.thread_key, linked_draft_id: b.linked_draft_id ?? null, author_id: b.author_id, created_at: new Date().toISOString(), kind: 'chat' };
      chat.messages.push(m);
      chat.posted.push(m.body);
      return json(route, row(m), 201);
    }
    let list = [...chat.messages];
    if (p.get('kind') === 'eq.chat') list = list.filter((m) => m.kind === 'chat');
    const id = p.get('id')?.replace(/^eq\./, '');
    if (id) list = list.filter((m) => String(m.id) === id);
    if (r.method() === 'HEAD' || (r.headers().prefer ?? '').includes('count=exact')) {
      // As the real server does: the count is in a header the page may read across origins.
      return route.fulfill({ status: 200, headers: { 'content-range': `0-${Math.max(list.length - 1, 0)}/${list.length}`, 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-expose-headers': 'content-range' }, body: r.method() === 'HEAD' ? '' : '[]' });
    }
    if (r.headers().accept?.includes('vnd.pgrst.object')) return list[0] ? json(route, row(list[0])) : json(route, null, 406);
    return json(route, list.sort((a, b) => b.id - a.id).map(row));
  });
}

const card = (page: Page) => page.locator('[role="dialog"][data-capture]').filter({ has: page.getByRole('heading', { level: 2 }) }).first();
async function openGhost(page: Page) {
  await card(page).getByRole('button', { name: '1 update waiting' }).click();
  await expect(page.getByRole('toolbar', { name: 'Waiting updates' })).toBeVisible();
}

test('the talk opens over the app: read, quick reply, write, close and Back', async ({ page }) => {
  const errors = watch(page);
  const chat = await freshChat();
  await fakeSignIn(page, 30);
  await stand(page, chat);
  await page.goto(`/g/${GAME}/units?e=units.eshmel`);
  await openGhost(page);
  const talk = card(page).getByRole('button', { name: 'Discussion (2)' });
  await expect(talk).toBeVisible();
  await talk.click();
  const sheet = page.getByRole('dialog', { name: 'Discussion: Eshmel' });
  await expect(sheet).toContainText('Saw the Vandhal line in chapter 3.');
  await expect(sheet).toContainText('The old name was wrong anyway.');
  await expect(page).toHaveURL(/\/units/);

  await sheet.getByRole('group', { name: 'Quick replies' }).getByRole('button').click();
  await expect(sheet.locator('li', { hasText: 'Where is this from?' }).first()).toBeVisible();
  const box = sheet.getByRole('combobox', { name: 'Message about Eshmel' });
  await box.click();
  await box.pressSequentially('Mine says chapter 4 on hard mode.');
  await expect(box).toHaveValue('Mine says chapter 4 on hard mode.');
  await sheet.getByRole('button', { name: 'Send', exact: true }).click();
  await expect.poll(() => chat.posted).toEqual(['Where is this from?', 'Mine says chapter 4 on hard mode.']);
  await expect(sheet.locator('li', { hasText: 'Mine says chapter 4 on hard mode.' }).first()).toBeVisible();
  await shoot(page, 'discussion-sheet');

  await sheet.getByRole('button', { name: 'Close discussion' }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByRole('toolbar', { name: 'Waiting updates' })).toBeVisible();
  await expect(card(page).getByRole('button', { name: 'Discussion (4)' })).toBeVisible();

  // The phone's Back closes the sheet and leaves the ghost open.
  await card(page).getByRole('button', { name: 'Discussion (4)' }).click();
  await expect(sheet).toBeVisible();
  await page.goBack();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByRole('toolbar', { name: 'Waiting updates' })).toBeVisible();
  await expect(page).toHaveURL(/\/units/);

  // The same thread, in the Workshop.
  await page.goto(`/g/${GAME}/workshop?msg=${chat.messages.at(-1)!.id}`);
  const thread = page.getByRole('region', { name: 'Thread: Eshmel' }).or(page.locator('section[aria-label="Thread: Eshmel"]')).first();
  await expect(thread).toContainText('Mine says chapter 4 on hard mode.');
  await expect(thread).toContainText('Where is this from?');
  expect(errors).toEqual([]);
});

test('signed out: the talk reads, and writing asks to sign in', async ({ page }) => {
  const errors = watch(page);
  const chat = await freshChat();
  await stand(page, chat);
  await page.goto(`/g/${GAME}/units?e=units.eshmel`);
  await openGhost(page);
  await card(page).getByRole('button', { name: 'Discussion (2)' }).click();
  const sheet = page.getByRole('dialog', { name: 'Discussion: Eshmel' });
  await expect(sheet).toContainText('Saw the Vandhal line in chapter 3.');
  await sheet.getByRole('button', { name: 'Where is this from?' }).click();
  const signIn = page.getByRole('dialog', { name: 'Sign in' });
  await expect(signIn).toBeVisible();
  await signIn.getByRole('button', { name: 'Close' }).click();
  // On a phone the dev server's own Next.js badge sits over this corner (not in production builds).
  await sheet.getByRole('button', { name: 'Sign in to chat' }).dispatchEvent('click');
  await expect(signIn).toBeVisible();
  expect(chat.posted).toEqual([]);
  expect(errors).toEqual([]);
});

test("a withdrawn update's talk still reads in the Workshop", async ({ page }) => {
  const errors = watch(page);
  const chat = await freshChat();
  await stand(page, chat);
  await page.goto(`/g/${GAME}/workshop?msg=900001`);
  const thread = page.locator('section[aria-label="Thread: Eshmel"]').first();
  await expect(thread).toContainText('The old name was wrong anyway.');
  await expect(thread).toContainText('withdrawn by its author');
  expect(errors).toEqual([]);
});

test('on a phone the sheet keeps to what the keyboard leaves, in the one chat look', async ({ page }) => {
  test.skip(test.info().project.name !== 'phone', 'a phone thing');
  const errors = watch(page), chat = await freshChat();
  // As iPhone Safari does it: only the part in view shrinks (forum-shell.spec.ts has the rest).
  await page.addInitScript(() => {
    const real = Object.getOwnPropertyDescriptor(VisualViewport.prototype, 'height')!.get!, w = window as unknown as { keyboard: number };
    w.keyboard = 0;
    Object.defineProperty(VisualViewport.prototype, 'height', { get() { return real.call(this) - w.keyboard; } });
  });
  await fakeSignIn(page, 30);
  await stand(page, chat);
  await page.goto(`/g/${GAME}/units?e=units.eshmel`);
  await openGhost(page);
  await card(page).getByRole('button', { name: 'Discussion (2)' }).click();
  const sheet = page.getByRole('dialog', { name: 'Discussion: Eshmel' }), field = sheet.getByRole('combobox');
  await expect(sheet).toContainText('Saw the Vandhal line in chapter 3.');
  await expect(page.locator('[data-look] [data-chat-list]')).toHaveCount(1);
  await field.tap();
  const inView = await page.evaluate(() => { (window as unknown as { keyboard: number }).keyboard = 330; window.visualViewport!.dispatchEvent(new Event('resize')); return window.visualViewport!.height; });
  await expect.poll(() => sheet.locator('.chat-box').evaluate((e) => Math.round(e.getBoundingClientRect().bottom))).toBe(Math.round(inView));
  await expect(sheet.getByRole('button', { name: 'Close discussion' })).toBeInViewport();
  await shoot(page, 'shell-keyboard-sheet');
  expect(errors).toEqual([]);
});

// Matt's iPhone, 2027-01-02: "Updated in the app" cut through the middle of its first line. In a chat longer than its box the list squeezed
// whatever hides its overflow, which is each of these notes.
const NOTES: [string, Record<string, unknown>][] = [
  ['Updated in the app', { type: 'published', draft: WD }], ['New in the app', { type: 'published', draft: WD, isNew: true }],
  ['Removed from the app', { type: 'published', draft: WD, removed: true }], ['Back in the app', { type: 'published', draft: WD, restored: true }],
  ['Withdrawn', { type: 'withdrawn', draft: WD }], ['New version', { type: 'replaced', draft: WD }], ['Declined', { type: 'declined', draft: WD, reason: 'Chapter 3 says otherwise.' }],
  ['Put back', { type: 'put_back', before: 1, after: 2, reason: 'The newer one was a guess.' }],
  ['A batch from a sheet is in the app', { type: 'batch_published', shipped: 12, aside: 1 }], ['A batch was declined', { type: 'batch_declined', reason: 'Twice the same.' }],
  ['A batch from a sheet was undone', { type: 'batch_undone', back: 3, out: 1, left: 0 }],
];
for (const skin of ['clean', 'pixel', 'fantasy']) {
  test(`every note from the village shows all its words in a long chat (${skin})`, async ({ page }) => {
    if (test.info().project.name === 'phone') await page.setViewportSize({ width: 390, height: 844 });
    const errors = watch(page), chat = await freshChat();
    await page.addInitScript(([g, s]) => localStorage.setItem(`village:${g}:skin`, JSON.stringify(s)), [GAME, skin]);
    await fakeSignIn(page, 30);
    chat.messages = NOTES.flatMap(([, event], i): Msg[] => [
      { id: 900200 + i * 2, body: 'Eshmel: what the village says of it.', thread_key: `card:${chat.card}`, linked_draft_id: null, author_id: KESTREL, created_at: new Date(Date.now() - (40 - i) * 3600000).toISOString(), kind: 'system', event },
      { id: 900201 + i * 2, body: `And a word about it, ${i}.`, thread_key: `card:${chat.card}`, linked_draft_id: null, author_id: KESTREL, created_at: new Date(Date.now() - (40 - i) * 3600000 + 1000).toISOString(), kind: 'chat' },
    ]);
    await stand(page, chat);
    await page.goto(`/g/${GAME}/units?e=units.eshmel`);
    await openGhost(page);
    await card(page).getByRole('button', { name: /^Discussion/ }).click();
    const sheet = page.getByRole('dialog', { name: 'Discussion: Eshmel' }), list = sheet.locator('[data-chat-list]');
    await expect(list).toContainText('And a word about it, 10.');
    await page.waitForTimeout(500);
    expect(await list.evaluate((el) => el.scrollHeight > el.clientHeight * 1.5), 'longer than its box').toBe(true);
    for (const [name] of NOTES) await expect(list.getByText(name, { exact: true }).first(), name).toBeAttached();
    const cut = await list.evaluate((el) => [...el.children].filter((li) => li.scrollHeight > li.clientHeight + 1).map((li) => `${li.textContent!.slice(0, 40)}: ${li.clientHeight} of ${li.scrollHeight} px`));
    await list.evaluate((el) => { el.scrollTop = 0; });
    await page.waitForTimeout(300);
    await shoot(page, `note-not-cut-${skin}`);
    expect(cut).toEqual([]);
    expect(errors).toEqual([]);
  });
}
