import { test, expect, type Page } from '@playwright/test';
import { author, GAME, KESTREL, ME, message, post, stand, world, type World } from './forum-world';
import { fakeSignIn, json, shoot, supabaseUrl, watch } from './helpers';

// Build 39 (docs/forums.md, "Votes"): This helped, best answers, and Agree or Disagree, over the stand-in in forum-world.ts.
// Who may do what is the database's, checked in supabase/tests/answers-check.mjs. The seed votes' removal is there too.
const ASHA = '66666666-6666-4666-8666-666666666666';
const who = (id: string) => (id === ASHA ? { id, username: 'asha', display_name: 'Asha' } : author(id));
const HELP = 800070, FIRST = 800071, BEST = 800072, MINE = 800073, IDEA = 800080, STORY = 800082;
const phone = () => test.info().project.name === 'phone';
const row = (page: Page, id: number) => page.locator(`[data-message="${id}"]`);
const helped = (page: Page, id: number) => row(page, id).getByRole('button', { name: /^This helped/ });
const agree = (page: Page, id: number) => row(page, id).getByRole('group', { name: 'What do you think?' });
const card = (page: Page, id: number) => page.locator(`[data-chat-row="post:${id}"]`);
const some = (n: number, id: number, value: 1 | -1 = 1) => Array.from({ length: n }, (_, i) => ({ message: id, who: `${value}-${i}`, value }));

/** Asha asks in Help, or you do; Kestrel and you answer. */
async function start(page: Page, { asker = ASHA, signedIn = true, more = () => {} }: { asker?: string; signedIn?: boolean; more?: (w: World) => void } = {}) {
  const w = await world();
  if (signedIn) await fakeSignIn(page, 30);
  await stand(page, w, who);
  const reply = (id: number, body: string, h: number, by: string) => message(id, body, h, { thread_key: `post:${HELP}`, author_id: by });
  w.rows.push(
    { ...post(HELP, 'How do I get the Iron Boots back?', 'I sold them, and now the lake is laughing at me.', 6, 'help'), author_id: asker },
    reply(FIRST, 'Have you tried asking nicely?', 5, KESTREL),
    reply(BEST, 'The shop in the square buys and sells: they have them, for double. Go at night and the price drops.', 4, KESTREL),
    reply(MINE, 'I had the same trouble last week.', 3, ME),
    post(IDEA, 'Compare two entries side by side', 'I keep flicking between tabs like it is a tennis match.', 5, 'ideas', 'talk'),
    message(IDEA + 1, 'Yes, and only the rows that differ.', 4, { thread_key: `post:${IDEA}`, scope: 'talk', game_id: null }),
    post(STORY, 'The narrator is the fourth lord', 'Listen to how they describe the banquet.', 5, 'story'),
  );
  more(w);
  return w;
}
test.use({ actionTimeout: 15_000 });
const openMenu = async (page: Page, id: number) => {
  // On the message's words, once it's in view and still.
  await page.addStyleTag({ content: 'nextjs-portal { display: none; }' });
  await row(page, id).locator('.whitespace-pre-wrap').first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(600);
  if (!phone()) await row(page, id).locator('.whitespace-pre-wrap').first().click({ button: 'right', position: { x: 10, y: 8 } });
  else {
    const at = (await row(page, id).locator('.whitespace-pre-wrap').first().boundingBox())!, touch = await page.context().newCDPSession(page);
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: at.x + 20, y: at.y + 8 }] });
    await page.waitForTimeout(700);
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
  const menu = page.getByRole('dialog', { name: 'Message options' });
  await expect(menu).toBeVisible();
  return menu;
};

test('This helped counts, and a second tap takes it back', async ({ page }) => {
  const errors = watch(page), w = await start(page, { more: (x) => x.taps.push(...some(2, BEST), ...some(3, MINE)) });
  await page.goto(`/g/${GAME}/forum?chat=post:${HELP}`);
  await expect(helped(page, BEST)).toHaveText('This helped· 2');
  await expect(helped(page, FIRST)).toHaveText('This helped');
  await helped(page, BEST).click();
  await expect(helped(page, BEST)).toHaveText('This helped· 3');
  await expect(helped(page, BEST)).toHaveAttribute('aria-pressed', 'true');
  expect(w.taps.filter((t) => t.message === BEST && t.who === ME)).toHaveLength(1);
  await helped(page, BEST).click();
  await expect(helped(page, BEST)).toHaveText('This helped· 2');
  await expect(helped(page, BEST)).toHaveAttribute('aria-pressed', 'false');
  // Not on the question, nor your own answer, which only says how many it helped. Nothing votes a reply down.
  await expect(helped(page, HELP)).toHaveCount(0);
  await expect(helped(page, MINE)).toHaveCount(0);
  await expect(row(page, MINE)).toContainText('Helped 3 people');
  await expect(page.getByRole('button', { name: /Disagree/ })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('the asker marks the best answer: it pins under the question, and lists say Answered', async ({ page }) => {
  const errors = watch(page), w = await start(page, { asker: ME, more: (x) => x.taps.push(...some(4, BEST)) });
  await page.goto(`/g/${GAME}/forum?chat=post:${HELP}`);
  await expect(helped(page, BEST)).toBeVisible();
  await expect(page.locator('[data-best-answer]')).toHaveCount(0);
  await (await openMenu(page, BEST)).getByRole('button', { name: 'Best answer' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const pinned = page.locator(`[data-best-answer="${BEST}"]`);
  await expect(pinned).toContainText('Best answer');
  await expect(pinned).toContainText('The shop in the square');
  // Right under the question, before the first reply.
  const order = await page.locator(`#msg-${HELP}, [data-best-answer], #msg-${FIRST}`).evaluateAll((all) => all.map((e) => e.id || 'pinned'));
  expect(order).toEqual([`msg-${HELP}`, 'pinned', `msg-${FIRST}`]);
  await expect(row(page, BEST)).toContainText('Best answer');
  expect(w.best[HELP]).toBe(BEST);
  await page.locator(`#msg-${HELP}`).scrollIntoViewIfNeeded();
  await shoot(page, 'answers-best');

  await page.goto(`/g/${GAME}/forum?topic=help`);
  await expect(card(page, HELP)).toContainText('Answered');
  await expect(card(page, 800001)).not.toContainText('Answered');
  await shoot(page, 'answers-list');

  await page.goto(`/g/${GAME}/forum?chat=post:${HELP}`);
  await expect(pinned).toBeVisible();
  await (await openMenu(page, BEST)).getByRole('button', { name: 'Not the best answer' }).click();
  await expect(pinned).toHaveCount(0);
  expect(w.best[HELP]).toBeUndefined();
  expect(errors).toEqual([]);
});

test('someone else can\'t mark a best answer; a moderator can', async ({ page }) => {
  const errors = watch(page), w = await start(page);
  await page.goto(`/g/${GAME}/forum?chat=post:${HELP}`);
  await expect(helped(page, BEST)).toBeVisible();
  const menu = await openMenu(page, BEST);
  await expect(menu.getByRole('button', { name: 'Copy link' })).toBeVisible();
  await expect(menu.getByRole('button', { name: 'Best answer' })).toHaveCount(0);
  await page.route(`${supabaseUrl()}/rest/v1/moderators*`, (r) => json(r, [{ game_id: null, profile_id: ME }]));
  await page.goto(`/g/${GAME}/forum?chat=post:${HELP}`);
  await expect(helped(page, FIRST)).toBeVisible();
  await (await openMenu(page, FIRST)).getByRole('button', { name: 'Best answer' }).click();
  // Already right under the question: marked where it is, not shown twice.
  await expect(row(page, FIRST)).toContainText('Best answer');
  await expect(page.locator('[data-best-answer]')).toHaveCount(0);
  expect(w.best[HELP]).toBe(FIRST);
  expect(errors).toEqual([]);
});

test('Agree and Disagree: only on opinion posts, the bar once you vote, one vote each', async ({ page }) => {
  const errors = watch(page), w = await start(page, { more: (x) => x.taps.push(...some(2, IDEA), ...some(1, IDEA, -1)) });
  await page.goto(`/talk?chat=post:${IDEA}`);
  await expect(agree(page, IDEA).getByRole('button')).toHaveText(['Agree', 'Disagree']);
  await expect(page.locator('[data-split]')).toHaveCount(0);
  await expect(agree(page, IDEA + 1)).toHaveCount(0);
  await shoot(page, 'agree-before');
  await agree(page, IDEA).getByRole('button', { name: 'Agree', exact: true }).click();
  await expect(page.locator('[data-split]')).toHaveAttribute('data-split', '75');
  await shoot(page, 'agree-after');
  // No numbers on it; a tap says how many.
  await expect(page.locator('[data-split]')).toHaveText('');
  const bar = agree(page, IDEA).getByRole('button', { name: /How it's split/ });
  if (phone()) await bar.tap(); else await bar.hover();
  await expect(page.getByRole('tooltip')).toHaveText('3 agree · 1 disagree');
  // Changing sides moves the one vote; the same side again takes it back, and the bar hides.
  await agree(page, IDEA).getByRole('button', { name: 'Disagree', exact: true }).click();
  await expect(page.locator('[data-split]')).toHaveAttribute('data-split', '50');
  expect(w.taps.filter((t) => t.who === ME)).toEqual([{ message: IDEA, who: ME, value: -1 }]);
  await agree(page, IDEA).getByRole('button', { name: 'Disagree', exact: true }).click();
  await expect(page.locator('[data-split]')).toHaveCount(0);

  // Story is for opinions too; Help, General and Bugs aren't.
  for (const [at, id, there] of [[`/g/${GAME}/forum`, STORY, 1], [`/g/${GAME}/forum`, HELP, 0], ['/forum', 800005, 0], ['/talk', 800006, 0]] as const) {
    await page.goto(`${at}?chat=post:${id}`);
    await expect(row(page, id)).toBeVisible();
    if (there) await expect(agree(page, id)).toBeVisible(); else { await page.waitForTimeout(500); await expect(agree(page, id)).toHaveCount(0); }
  }
  expect(errors).toEqual([]);
});

test('a question gets no Agree or Disagree, in the chat or the list, even in a topic for opinions', async ({ page }) => {
  const ASK = 800090, w = await start(page);
  w.rows.push(post(ASK, "Who's the one unit you'd never bench?", 'Type # to link them.', 5, 'story'));
  w.taps.push(...some(5, ASK));
  await page.goto(`/g/${GAME}/forum`);
  await expect(card(page, ASK)).toBeVisible();
  await expect(card(page, STORY)).toBeVisible();
  await expect(card(page, ASK).locator('[data-split]')).toHaveCount(0);
  await page.goto(`/g/${GAME}/forum?chat=post:${ASK}`);
  await expect(row(page, ASK)).toBeVisible();
  await page.waitForTimeout(500);
  await expect(agree(page, ASK)).toHaveCount(0);
});

test('with five votes everyone sees the bar, in the list too; signed out, a tap asks to sign in', async ({ page }) => {
  const errors = watch(page), w = await start(page, { signedIn: false, more: (x) => x.taps.push(...some(4, IDEA), ...some(1, IDEA, -1), ...some(4, STORY)) });
  await page.goto('/talk');
  await expect(card(page, IDEA).locator('[data-split]')).toHaveAttribute('data-split', '80');
  await expect(card(page, IDEA).locator('[data-split]')).toHaveAttribute('aria-label', '4 agree · 1 disagree');
  await shoot(page, 'agree-list');
  await page.goto(`/talk?chat=post:${IDEA}`);
  await expect(agree(page, IDEA).locator('[data-split]')).toBeVisible();
  await agree(page, IDEA).getByRole('button', { name: 'Agree', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('Sign in');
  expect(w.taps.filter((t) => t.who === ME)).toEqual([]);
  // Four isn't enough.
  await page.goto(`/g/${GAME}/forum?topic=story`);
  await expect(card(page, STORY)).toBeVisible();
  await expect(card(page, STORY).locator('[data-split]')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('helpful answers show with the rest of someone\'s credit', async ({ page }) => {
  await fakeSignIn(page, 30);
  await page.route(`${supabaseUrl()}/rest/v1/rpc/builder_credit`, (r) => json(r, [{ game_id: GAME, profile_id: ME, entries: 0, fixes: 1, confirmed: 0, answers: 0, helpful: 2, week: 0, moderator: false }]));
  await page.goto('/u/newcomer');
  await expect(page.locator('[data-helpful]')).toHaveText('Helpful answers: 2');
});
