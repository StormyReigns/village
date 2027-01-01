import { test, expect, type Page, type Route } from '@playwright/test';
import { GAME, KESTREL, ME, message, stand, world, type World } from './forum-world';
import { fakeSignIn, json, shoot, supabaseUrl, watch } from './helpers';

// Chat polls (docs/chat.md, "Step 5: polls"): one card, its choices as bands of one chart; voting, moving and taking back a
// vote; who voted; pictures side by side; the ended card; and writing one.
const HOUR = 3600e3, soon = (h: number) => new Date(Date.now() + h * HOUR).toISOString();
const VOTERS = ['Theo', 'Kai', 'Ana', 'Mo', 'Rin'].map((name, i) => ({ id: `6666666${i}-7777-4777-8777-777777777777`, name })).concat({ id: ME, name: 'Newcomer' });
const art = (n: string) => ({ path: `${GAME}/${KESTREL}/${n}.png`, w: 800, h: 600 });
type Vote = { message_id: number; choice: number; profile_id: string; voted_at: string };

/** Votes in the stand-in database: `picks` is the choice of each made-up voter in turn; the sixth is you. */
async function votes(page: Page, w: World, start: Record<number, number[]>) {
  const list: Vote[] = Object.entries(start).flatMap(([id, picks]) => picks.map((choice, i) => ({ message_id: Number(id), choice, profile_id: VOTERS[i].id, voted_at: soon(-1) })));
  const sent: string[] = [], named = (v: Vote) => { const p = VOTERS.find((x) => x.id === v.profile_id); return { ...v, profile: { username: p?.name.toLowerCase() ?? 'newcomer', display_name: p?.name ?? 'Newcomer' } }; };
  w.pollVotes = list.map(named);
  await page.route(`${supabaseUrl()}/rest/v1/chat_poll_votes*`, (r) => {
    const q = r.request(), how = q.method();
    if (how === 'GET') return json(r, list.map(named));
    sent.push(how === 'DELETE' ? 'DELETE' : `${how} ${q.postDataJSON().choice}`);
    return json(r, [], how === 'DELETE' ? 200 : 201);
  });
  return sent;
}
async function open(page: Page, w: World, start: Record<number, number[]>) {
  await fakeSignIn(page, 30);
  await stand(page, w);
  const sent = await votes(page, w, start);
  const pics: Record<string, string> = { a: '#7a3b52,#e9a26b', b: '#1d4e63,#7fd1c0', c: '#3d2f72,#c99bf0', d: '#4a5a22,#e8d36a' };
  const draw = (r: Route) => {
    const [from, to] = (pics[/(\w)\.png/.exec(r.request().url())?.[1] ?? 'a'] ?? pics.a).split(',');
    return r.fulfill({ contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><rect width="800" height="600" fill="url(#g)"/><circle cx="400" cy="270" r="120" fill="#fff" opacity=".35"/><path d="M160 600q240-330 480 0z" fill="#fff" opacity=".35"/></svg>` });
  };
  // The picture itself, and the shrunk copy the chat asks for.
  await page.route(`${supabaseUrl()}/storage/v1/object/public/chat-images/**`, draw);
  await page.route(/\/_next\/image\?url=[^&]*chat-images/, draw);
  await page.goto(`/g/${GAME}/forum?chat=post:800001`);
  return sent;
}
const inPost = { thread_key: 'post:800001' };
const poll = (id: number, q: string, labels: string[], h: number, pictures = '') => message(id, q, h > 0 ? 3 : 30, {
  ...inPost, poll: { options: labels.map((label, i) => ({ label, ...(pictures[i] ? { image: art(pictures[i]) } : {}) })), ends_at: soon(h) },
});

const card = (page: Page, id: number) => page.locator(`#msg-${id}`).getByRole('group', { name: /^Poll/ });
/** Nothing in the card runs past the screen (2026-12-23: on phones the counts were cut off). */
const inside = async (page: Page, id: number) => expect(await card(page, id).evaluate((el) => {
  const r = el.getBoundingClientRect();
  return r.left >= 0 && r.right <= innerWidth && [...el.querySelectorAll('.poll-band')].every((b) => b.getBoundingClientRect().right <= r.right + 1);
})).toBe(true);
const settle = (page: Page) => page.waitForTimeout(900);

test('a poll of words: vote, move it, take it back, and see who voted', async ({ page }) => {
  const errors = watch(page), w = await world(), long = 'The long way round, through the marsh and the old mill';
  w.rows.push(poll(860001, 'Which route should the guide cover first?', ['Flame Lords', long, 'Whatever is fastest'], 21));
  const sent = await open(page, w, { 860001: [0, 0, 1, 0, 0] });
  const box = card(page, 860001);
  await expect(box.getByRole('button', { name: 'Flame Lords: 4 votes' })).toBeVisible();
  await settle(page);
  await inside(page, 860001);
  await shoot(page, 'poll-open');
  await box.getByRole('button', { name: /^Flame Lords/ }).click();
  await expect(box.getByRole('button', { name: 'Flame Lords: 5 votes, your vote' })).toHaveAttribute('aria-pressed', 'true');
  await settle(page);
  await shoot(page, 'poll-voted');
  await box.getByRole('button', { name: /^The long way/ }).click();
  await expect(box.getByRole('button', { name: `${long}: 2 votes, your vote` })).toBeVisible();
  await settle(page);
  await shoot(page, 'poll-moved');
  await box.getByRole('button', { name: '6 votes: see who voted' }).click();
  const who = page.getByRole('dialog', { name: 'Who voted' });
  await expect(who.getByText('You', { exact: true })).toBeVisible();
  await expect(who.getByText('Theo')).toBeVisible();
  await settle(page);
  await shoot(page, 'poll-who');
  await who.getByRole('button', { name: 'Close' }).click();
  await expect(who).toBeHidden();
  await box.getByRole('button', { name: /^The long way/ }).click();
  await expect(box.getByRole('button', { name: `${long}: 1 vote`, exact: true })).toBeVisible();
  await expect.poll(() => sent).toEqual(['POST 0', 'PATCH 1', 'DELETE']);
  await expect(box.getByRole('button', { name: /End poll/ })).toHaveCount(0);
  expect(errors).toEqual([]);
});

for (const [n, names, pics] of [[2, ['Head only', 'Shoulders'], 'ab'], [3, ['Head only', 'Head and shoulders', 'Full body'], 'abc'], [4, ['Head only', 'Shoulders', 'Full body', 'No picture'], 'abd']] as const) {
  test(`a poll of ${n} pictures: a tap on the picture votes, its corner opens it`, async ({ page }) => {
    const errors = watch(page), w = await world();
    w.rows.push(poll(860002, 'Which portrait reads best?', [...names], 21, pics));
    await open(page, w, { 860002: [0, 0, 1, 0, n - 1] });
    const box = card(page, 860002);
    await box.locator('.poll-picture').nth(1).scrollIntoViewIfNeeded();
    const tile = (await box.locator('.poll-picture').nth(1).boundingBox())!;
    await page.mouse.click(tile.x + tile.width / 2, tile.y + tile.height / 2);
    await expect(box.getByRole('button', { name: new RegExp(`^${names[1]}: \\d votes, your vote`) })).toBeVisible();
    await settle(page);
    await inside(page, 860002);
    await shoot(page, `poll-pictures-${n}`);
    await box.getByRole('button', { name: /See the picture for Head only/ }).click();
    await expect(page.getByRole('dialog', { name: /Picture shared by/ })).toBeVisible();
    expect(errors).toEqual([]);
  });
}

test('ended polls: a winner, your vote on the losing side, a tie, and no votes', async ({ page }) => {
  const errors = watch(page), w = await world();
  w.rows.push(poll(860003, 'Keep the old map?', ['Keep it', 'Use the new one'], -2), poll(860004, 'Pick a color', ['Teal', 'Plum'], -2), poll(860005, 'Anyone there?', ['Yes', 'No'], -2));
  await open(page, w, { 860003: [0, 0, 1, 0], 860004: [0, 1] });
  await expect(card(page, 860003).getByRole('button', { name: 'Keep it: 3 votes, the winner' })).toBeDisabled();
  await expect(card(page, 860004).getByText('Ended in a tie')).toBeVisible();
  await expect(card(page, 860005).getByText('No votes', { exact: true })).toBeVisible();
  await settle(page);
  await shoot(page, 'poll-ended');
  expect(errors).toEqual([]);
});

test('writing a poll, and ending your own takes two taps', async ({ page }) => {
  const errors = watch(page), w = await world();
  await open(page, w, {});
  await page.route(`${supabaseUrl()}/rest/v1/rpc/close_poll*`, (r) => json(r, null));
  await page.getByRole('button', { name: 'Poll', exact: true }).click();
  await page.getByLabel('The poll question').fill('Which boss next?');
  await page.getByLabel('Choice 1', { exact: true }).fill('The Miller');
  await page.getByLabel('Choice 1', { exact: true }).press('Enter');
  await page.getByLabel('Choice 2', { exact: true }).fill('The Marsh King');
  await page.getByRole('button', { name: 'Add a choice' }).click();
  await settle(page);
  await shoot(page, 'poll-writing');
  await page.getByRole('button', { name: 'Post poll' }).click();
  const box = page.getByRole('group', { name: 'Poll' }).last();
  await expect(box.getByText('No votes yet')).toBeVisible();
  expect(w.rows.at(-1)).toMatchObject({ body: 'Which boss next?', author_id: ME, poll: { options: [{ label: 'The Miller' }, { label: 'The Marsh King' }] } });
  await settle(page);
  await shoot(page, 'poll-new');
  await box.getByRole('button', { name: 'End poll' }).click();
  await box.getByRole('button', { name: 'Tap again to end it' }).click();
  await expect(box.getByText('Ended', { exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

for (const skin of ['pixel', 'fantasy']) {
  test(`${skin}: a forum post's poll, its title the question, and an ended one you lost`, async ({ page }) => {
    const errors = watch(page), w = await world();
    await page.addInitScript(([g, v]) => localStorage.setItem(`village:${g}:skin`, JSON.stringify(v)), [GAME, skin]);
    const first = w.rows.find((r) => r.id === 800001)!;
    first.poll = { options: [{ label: 'Behind the statue' }, { label: 'In the well' }], ends_at: soon(40) };
    w.rows.push(poll(860006, 'Keep the old map?', ['Keep it', 'Use the new one', 'Both'], -0.1), poll(860007, 'And the icons?', ['Keep them', 'New ones'], -0.1));
    await open(page, w, { 800001: [0, 0, 1, 0, 1, 1], 860006: [0, 0, 1, 0, 0, 1], 860007: [0, 1, 0, 0, 0, 0] });
    await expect(page.getByRole('group', { name: 'Poll: Where do I find the second key?' })).toBeVisible();
    await expect(card(page, 860006).getByRole('button', { name: 'Use the new one: 2 votes, your vote' })).toBeDisabled();
    await expect(card(page, 860007).getByRole('button', { name: 'Keep them: 5 votes, your vote, the winner' })).toBeDisabled();
    await settle(page);
    await inside(page, 860006);
    await page.locator('[data-chat-list]:visible').first().evaluate((el) => { el.scrollTop = 0; });
    await shoot(page, `poll-${skin}-top`);
    await card(page, 860007).scrollIntoViewIfNeeded();
    await shoot(page, `poll-${skin}`);
    expect(errors).toEqual([]);
  });
}
