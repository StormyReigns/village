import { test, expect, webkit, devices, type Page } from '@playwright/test';
import { WALKS, WALK_CARD, stepId, walkVideo, walkWords } from '../scripts/test-gallery.mjs';
import { findSpot, parseWalkthrough } from '../src/lib/guides';
import { message, stand, world } from './forum-world';
import { asksItself, fakeSignIn, json, shoot, supabaseUrl, watch } from './helpers';

// Walkthroughs (Build 59, docs/blocks/guides.md, "Walkthroughs"), on the made-up one of 6 sections and 60 steps
// (scripts/test-gallery.mjs). The database is this PC's stand-in; what would be written is caught here.
test.skip(() => !process.env.NEXT_PUBLIC_SUPABASE_URL, 'only the test copy of the site has the made-up games');
test.beforeEach(async ({ page }) => { if (test.info().project.name !== 'desktop') await page.setViewportSize({ width: 390, height: 844 }); });

const HOWTO = `/g/${WALKS}/guides?e=howto.the-long-tower`;
const bar = (page: Page) => page.locator('[data-walk-bar]').first();
const spot = (page: Page, id: string) => page.locator(`[data-spot="${id}"]`).first();
const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
/** Its top is just under the bar, and in place. */
const landed = (page: Page, id: string) => expect(async () => {
  const [b, s] = [(await bar(page).boundingBox())!, (await spot(page, id).boundingBox())!];
  expect(s.y - (b.y + b.height)).toBeGreaterThanOrEqual(-1);
  expect(s.y - (b.y + b.height)).toBeLessThan(24);
}).toPass({ timeout: 15_000 });
const wheelTo = async (page: Page, id: string) => {
  await page.mouse.move(180, 500);
  // A page still settling moves between the measuring and the turn of the wheel: then once more.
  await expect(async () => {
    const left = async () => {
      // Where the bar's bottom edge is once it sticks. Asked each time: until the page has measured the row of Blocks above it, it's 52 px too
      // high, and then the step stopped behind the bar, which rightly named the next one (this test failed now and then, 2026-12-31).
      const under = await bar(page).evaluate((el: HTMLElement) => parseFloat(getComputedStyle(el).top) + el.offsetHeight);
      return (await spot(page, id).boundingBox())!.y - under - 4;
    };
    await page.mouse.wheel(0, await left());
    await page.waitForTimeout(300);
    expect(Math.abs(await left())).toBeLessThan(3);
  }).toPass({ timeout: 15_000 });
};
/** YouTube, stood in for. */
async function noYouTube(page: Page) {
  await page.route(/youtube(-nocookie)?\.com|ytimg\.com|ggpht\.com/, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '' }));
  await page.route(`${supabaseUrl()}/rest/v1/rpc/count_video_play`, (r) => json(r, null));
}

test('a step link opens at that step, with the bar saying where you are', async ({ page }) => {
  const errors = watch(page);
  await noYouTube(page);
  await page.goto(`${HOWTO}&step=${stepId(4, 8)}`);
  await landed(page, stepId(4, 8));
  await expect(bar(page)).toContainText('Clockwork Hall');
  await expect(bar(page)).toContainText('Step 8 of 10');
  await fits(page);
  await shoot(page, 'walkthrough-step');
  // A section's link opens at its heading.
  await page.goto(`${HOWTO}&step=aa0300`);
  await landed(page, 'aa0300');
  await expect(bar(page)).toContainText('The Long Stairs');
  // A step that was taken out says so, and the whole walkthrough is there.
  await page.goto(`${HOWTO}&step=zz9999`);
  await expect(page.getByText('The step that link points at was taken out')).toBeVisible();
  await expect(bar(page)).toContainText('Step 1 of 10');
  expect(errors, 'console errors').toEqual([]);
});

test('the bar follows as you read, and its list jumps', async ({ page }) => {
  const errors = watch(page);
  await noYouTube(page);
  await page.goto(HOWTO);
  await expect(bar(page)).toContainText('Step 1 of 10');
  await expect(page.getByRole('checkbox')).toHaveCount(0);
  await expect(page.locator('[data-step-video]')).toHaveCount(5);
  await wheelTo(page, stepId(1, 5));
  await expect(bar(page)).toContainText('Step 5 of 10');
  const button = bar(page).getByRole('button', { name: /^You are at/ });
  expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(43);
  await button.click();
  const list = page.getByRole('dialog', { name: 'Jump to' });
  await expect(list.locator('[aria-current="step"]')).toContainText('You’re here');
  await expect(list.getByRole('button', { name: /10 steps$/ })).toHaveCount(6);
  await shoot(page, 'walkthrough-jump-list');
  await list.getByRole('button', { name: /^The Roof/ }).click();
  await expect(list).toHaveCount(0);
  await landed(page, 'aa0500');
  await expect(bar(page)).toContainText('The Roof');
  // One tap back to where they were reading.
  await bar(page).getByRole('button', { name: 'Back to The Gate, step 5' }).click();
  await landed(page, stepId(1, 5));
  await expect(bar(page).getByRole('button', { name: /^Back to/ })).toHaveCount(0);
  // The very end is the last step, though it can't reach the top.
  await page.keyboard.press('End');
  await expect(bar(page)).toContainText('Home Again');
  await expect(bar(page)).toContainText('Step 10 of 10');
  // Escape closes the list and nothing else.
  await button.click();
  await page.keyboard.press('Escape');
  await expect(list).toHaveCount(0);
  await expect(bar(page)).toBeAttached();
  await fits(page);
  expect(errors, 'console errors').toEqual([]);
});

test('a step that only touches the line and goes back leaves the bar on the one before', async ({ page }) => {
  await noYouTube(page);
  await page.goto(HOWTO);
  await expect(bar(page)).toContainText('Step 1 of 10');
  await wheelTo(page, stepId(1, 5));
  await expect(bar(page)).toContainText('Step 5 of 10');
  // Step 6's edge onto the line (the bar, 48, and two gaps of 8 under where it sticks), a pixel at a time, then back off it.
  const line = await bar(page).evaluate((el: HTMLElement) => parseFloat(el.parentElement!.closest<HTMLElement>('[data-walkthrough]')!.style.getPropertyValue('--walk-land')) + 8);
  const off = async () => (await spot(page, stepId(1, 6)).boundingBox())!.y - line;
  for (const edge of [0, 0.5, 1]) {
    const by = await off() - edge;
    await page.evaluate((y) => scrollBy({ top: y, behavior: 'instant' }), by);
    await page.waitForTimeout(150);
    await page.evaluate(() => scrollBy({ top: -6, behavior: 'instant' }));
    await expect(bar(page)).toContainText('Step 5 of 10');
  }
});

test('coming back offers your last step', async ({ page }) => {
  const errors = watch(page);
  await noYouTube(page);
  await page.goto(HOWTO);
  await expect(bar(page)).toContainText('Step 1 of 10');
  await wheelTo(page, stepId(1, 7));
  await expect(bar(page)).toContainText('Step 7 of 10');
  await expect.poll(() => page.evaluate(() => Object.keys(localStorage).filter((k) => k.endsWith(':walk-places')).map((k) => localStorage[k]).join())).toContain(stepId(1, 7));
  await page.goto(`/g/${WALKS}/guides`);
  await expect(page.getByRole('button', { name: /The long tower/ }).first()).toContainText('Walkthrough · 6 sections · 60 steps');
  await page.getByRole('button', { name: /The long tower/ }).first().click();
  const back = bar(page).getByRole('button', { name: /^Back to/ });
  await expect(back).toContainText('Back to step 7');
  await shoot(page, 'walkthrough-back');
  await back.click();
  await landed(page, stepId(1, 7));
  await expect(back).toHaveCount(0);
  // A link to another step still offers it.
  await page.goto(`${HOWTO}&step=${stepId(5, 2)}`);
  await expect(back).toContainText('Back to step 7The Gate');
  await bar(page).getByRole('button', { name: 'Read on from here instead' }).click();
  await expect(back).toHaveCount(0);
  await fits(page);
  expect(errors, 'console errors').toEqual([]);
});

test('pictures and videos sit in their steps, in the size the builder picked, and covered steps stay covered', async ({ page }) => {
  const errors = watch(page);
  await noYouTube(page);
  const width = async (block: string) => {
    await page.goto(`/g/${WALKS}/guides?e=${block}.the-long-tower&step=${stepId(1, 2)}`);
    const pic = spot(page, stepId(1, 2)).locator('img').first();
    await expect(pic).toBeVisible();
    return (await pic.boundingBox())!.width;
  };
  expect(await width('tours')).toBeGreaterThan((await width('howto')) * 1.1);
  const film = spot(page, stepId(1, 4)).locator(`[data-step-video="${walkVideo(1)}"]`);
  await expect(film).toContainText('Tower film 1');
  await expect(film).toContainText('Maker 1');
  await film.getByRole('button', { name: /play/i }).first().click();
  await expect(page.locator(`iframe[src*="${walkVideo(1)}"]`)).toHaveAttribute('src', /start=30/);
  await expect(page.getByText('The keeper was the king.')).toHaveCount(0);
  await spot(page, stepId(6, 3)).getByRole('button', { name: /spoiler/i }).click();
  await expect(page.getByText('The keeper was the king.')).toBeVisible();
  expect(errors, 'console errors').toEqual([]);
});

test('another guide links to a step: its live card opens the walkthrough there', async ({ page }) => {
  const errors = watch(page);
  await noYouTube(page);
  await page.goto(`/g/${WALKS}/guides?e=howto.swim-well`);
  const card = page.locator('[data-link-card]').filter({ hasText: 'Water Temple' }).first();
  await expect(card).toContainText('Water Temple, step 3');
  await shoot(page, 'walkthrough-guide-card');
  await card.click();
  const sheet = page.getByRole('dialog').filter({ has: page.locator('[data-walkthrough]') });
  await expect(sheet.locator('[data-walk-bar]')).toContainText('Step 3 of 10');
  await expect(sheet.locator('[data-walk-bar]')).toContainText('Water Temple');
  // In place under the bar, there too.
  await expect(async () => {
    const [b, s] = [(await sheet.locator('[data-walk-bar]').boundingBox())!, (await sheet.locator(`[data-spot="${stepId(2, 3)}"]`).boundingBox())!];
    expect(Math.abs(s.y - (b.y + b.height) - 4)).toBeLessThan(6);
  }).toPass({ timeout: 15_000 });
  await shoot(page, 'walkthrough-peek');
  expect(errors, 'console errors').toEqual([]);
});

test('# in chat finds a step, and its card opens it', async ({ page }) => {
  const errors = watch(page), w = await world();
  await noYouTube(page);
  w.rows = [message(800004, 'Anyone past the temple?', 3, { thread_key: `card:${WALK_CARD}`, game_id: WALKS })];
  await fakeSignIn(page, 30);
  await stand(page, w);
  await page.goto(`/g/${WALKS}/forum?chat=card:${WALK_CARD}`);
  const box = page.getByRole('combobox', { name: /^(Reply|Message)/ }).last();
  await box.click();
  await page.keyboard.type('Look at #Water Temple 3', { delay: 15 });
  const rows = page.getByRole('listbox', { name: 'Point at something' }).getByRole('option');
  await expect(rows.first()).toContainText('Water Temple, step 3');
  await shoot(page, 'walkthrough-pick');
  await rows.first().click();
  await page.keyboard.press('Control+End');
  await page.getByRole('button', { name: 'Send', exact: true }).last().click();
  await expect.poll(() => w.rows.at(-1)!.body).toContain(`<#${WALKS}:card:${WALK_CARD}~${stepId(2, 3)}>`);
  const card = page.locator('[data-link-card]').filter({ hasText: 'Water Temple' }).last();
  await expect(card).toContainText('Water Temple, step 3');
  await expect(card).toContainText('The long tower');
  await fits(page);
  await shoot(page, 'walkthrough-chat-card');
  await card.click();
  await expect(page).toHaveURL(new RegExp(`e=howto\\.the-long-tower&step=${stepId(2, 3)}`));
  await landed(page, stepId(2, 3));
  expect(errors, 'console errors').toEqual([]);
});

test('a # card for a whole guide opens the guide, and so does search', async ({ page }) => {
  const errors = watch(page), w = await world();
  await noYouTube(page);
  // In the list's own chat: a guide's chat doesn't show its own card again.
  w.rows = [message(800004, `Start with <#${WALKS}:card:${WALK_CARD}>`, 3, { thread_key: 'block:howto', game_id: WALKS })];
  await fakeSignIn(page, 30);
  await stand(page, w);
  await page.goto(`/g/${WALKS}/forum?chat=block:howto`);
  await page.locator('[data-link-card]').filter({ hasText: 'The long tower' }).last().click();
  const open = async () => {
    await expect(page).toHaveURL(/\/guides\?e=howto\.the-long-tower$/);
    await expect(bar(page)).toBeVisible();
    await expect(page.getByRole('button', { name: 'All guides' })).toBeInViewport();
  };
  await open();
  await page.goto(`/g/${WALKS}`);
  const found = page.locator('[data-found-group]', { hasText: 'How to' }).locator(`a[href="${HOWTO}"]`).first();
  // Typing before the page has started up is lost, so type until the results show.
  await expect(async () => {
    await page.getByRole('searchbox', { name: 'Search the app' }).fill('long tower');
    await expect(found).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  await found.click();
  await open();
  expect(errors, 'console errors').toEqual([]);
});

test('a guide opened from a link stops just under the top bar, whatever settles above it', async ({ page }) => {
  test.skip(test.info().project.name === 'desktop', 'on a computer the guide is near the top already, and left there');
  // A real game's: it has routes to pick from above the guide, which are drawn a moment later.
  for (const at of ['/g/fortunes-weave/guides/carry-progress-between-routes', `/g/${WALKS}/guides/howto.the-long-tower`]) {
    await page.goto(at);
    const top = page.locator('[data-capture]').filter({ has: page.getByRole('button', { name: 'All guides' }) }).last();
    await expect(page).toHaveURL(/\?e=/);
    const off = () => top.evaluate((el) => Math.round(el.getBoundingClientRect().top - document.querySelector<HTMLElement>('.top-bar')!.offsetHeight));
    await page.waitForTimeout(2500);
    expect(await off(), `${at}: not under the bar`).toBeGreaterThanOrEqual(-3);
    expect(await off(), at).toBeLessThanOrEqual(3);
    // And it lets go: scrolling away stays away.
    await page.mouse.move(180, 500);
    await page.mouse.wheel(0, 200);
    await expect.poll(off).toBeLessThan(-60);
  }
});

type Sent = { content: { sections: { label: string; text: string }[]; videos?: { id: string; start: number }[] } };
async function builder(page: Page) {
  const sent: Sent[] = [], base = supabaseUrl();
  await fakeSignIn(page, 30);
  await asksItself(page);
  await page.route(`${base}/rest/v1/drafts*`, (route) => {
    if (route.request().method() !== 'POST') return json(route, []);
    sent.push(route.request().postDataJSON());
    return json(route, { id: '00000000-0000-4000-8000-0000000000d2' }, 201);
  });
  for (const x of ['draft_credits', 'draft_scores', 'draft_votes']) await page.route(`${base}/rest/v1/${x}*`, (route) => json(route, []));
  // The picture it just sent, shown back.
  await page.route('**/_next/image?url=*99999999*', (r) => r.fulfill({ path: 'src/app/icon.png' }));
  await page.route(`${base}/storage/v1/object/public/guide-pictures/**/99999999-*/**`, (r) => r.fulfill({ path: 'src/app/icon.png' }));
  await page.route(`${base}/storage/v1/object/guide-pictures/**`, (r) => (r.request().method() === 'POST' ? json(r, { Key: 'x' }) : r.fallback()));
  return sent;
}
const steps = (s: Sent) => s.content.sections.find((x) => x.label === 'Steps')!.text;

test('writing one: sections, steps, a picture, a video and a link to another step', async ({ page }) => {
  const errors = watch(page);
  await noYouTube(page);
  const sent = await builder(page);
  await page.goto(`/g/${WALKS}/guides`);
  await page.getByRole('link', { name: /^Add/ }).or(page.getByRole('button', { name: /^Add/ })).first().click();
  await page.getByRole('textbox', { name: /^Name/ }).first().fill('The short tower');
  await page.getByRole('button', { name: /^Walkthrough/ }).click();
  await page.getByRole('textbox', { name: 'Name of section 1' }).fill('Water Temple');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Lower the water.');
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-step-row]')).toHaveCount(2);
  await page.waitForTimeout(50);
  await page.keyboard.type('Then see #Water Temple 3', { delay: 15 });
  await page.getByRole('listbox', { name: 'Link to' }).getByRole('option').first().click();
  const two = page.locator('[data-step-row]').nth(1);
  await two.getByRole('button', { name: 'Video', exact: true }).click();
  await two.getByRole('textbox', { name: 'YouTube link for this step' }).fill(`https://youtu.be/${walkVideo(2)}?t=95`);
  await expect(two).toContainText('Tower film 2');
  const chooser = page.waitForEvent('filechooser');
  await two.getByRole('button', { name: 'Picture', exact: true }).click();
  await (await chooser).setFiles('src/app/icon.png');
  await expect(two.getByRole('button', { name: 'Change picture' })).toBeVisible();
  await page.getByRole('button', { name: 'Add a section' }).click();
  await expect(page.getByRole('textbox', { name: 'Name of section 2' })).toBeFocused();
  await page.keyboard.type('The Roof');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('textbox', { name: 'The Roof: step 1' })).toBeFocused();
  await page.keyboard.type('Climb up.');
  await fits(page);
  await shoot(page, 'walkthrough-editor');
  await page.getByRole('button', { name: /^(Send|Post)/ }).last().click();
  await expect.poll(() => sent.length).toBe(1);
  const [one, roof] = parseWalkthrough(steps(sent[0]));
  expect([one.heading, roof.heading, one.steps.length, roof.steps[0].text]).toEqual(['Water Temple', 'The Roof', 2, 'Climb up.']);
  expect(one.steps[1].text).toContain(`card:${WALK_CARD}~${stepId(2, 3)}]]`);
  expect(one.steps[1].picture).toContain(`${WALKS}/`);
  expect(one.steps[1].video).toEqual({ id: walkVideo(2), start: 95 });
  expect(sent[0].content.videos).toEqual([{ id: walkVideo(2), start: 95 }]);
  expect(errors, 'console errors').toEqual([]);
});

test('moving a step keeps its link', async ({ page }) => {
  const errors = watch(page);
  await noYouTube(page);
  const sent = await builder(page);
  await page.goto(HOWTO);
  await expect(bar(page)).toBeVisible();
  await page.getByRole('link', { name: 'Fix', exact: true }).first().click();
  const section = page.getByRole('group', { name: 'Section: Water Temple' });
  await section.getByRole('button', { name: 'Open Water Temple' }).click();
  await section.getByRole('textbox', { name: 'Name of section 2' }).fill('Fire Temple');
  const fire = page.getByRole('group', { name: 'Section: Fire Temple' }), row = fire.locator(`[data-step-row="${stepId(2, 3)}"]`);
  await row.getByRole('button', { name: 'Move step 3 down' }).click();
  await row.getByRole('button', { name: 'Move step 4 down' }).click();
  await fits(page);
  await shoot(page, 'walkthrough-fix');
  await page.getByRole('button', { name: /^Post my update/ }).click();
  await expect.poll(() => sent.length).toBe(1);
  const spotNow = findSpot(parseWalkthrough(steps(sent[0])), stepId(2, 3))!;
  expect([spotNow.name, spotNow.n, spotNow.step!.text]).toEqual(['Fire Temple', 5, walkWords(2, 3)]);
  expect(steps(sent[0])).toContain(`[video:${walkVideo(2)}@60]`);
  expect(sent[0].content.videos).toHaveLength(5);
  expect(errors, 'console errors').toEqual([]);
});

// Chrome on an iPhone is WebKit underneath: this is that engine at an iPhone's size, not a real phone.
test('iPhone Chrome’s engine: a step link, the list and the way back', async ({ baseURL }) => {
  test.skip(test.info().project.name === 'desktop', 'a phone');
  const browser = await webkit.launch({ channel: undefined, args: [] });
  try {
    const page = await (await browser.newContext({ ...devices['iPhone 14'], baseURL, serviceWorkers: 'block', userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/140.0.0.0 Mobile/15E148 Safari/604.1' })).newPage();
    await page.setViewportSize({ width: 390, height: 664 });
    const errors = watch(page);
    await noYouTube(page);
    await page.goto(`${HOWTO}&step=${stepId(4, 8)}`);
    await landed(page, stepId(4, 8));
    await expect(bar(page)).toContainText('Step 8 of 10');
    await bar(page).getByRole('button', { name: /^You are at/ }).tap();
    await page.getByRole('dialog', { name: 'Jump to' }).getByRole('button', { name: /^Water Temple/ }).tap();
    await landed(page, 'aa0200');
    await expect(bar(page)).toContainText('Water Temple');
    await fits(page);
    await page.screenshot({ path: 'test-results/smoke/iphone-walkthrough.png' });
    await bar(page).getByRole('button', { name: 'Back to Clockwork Hall, step 8' }).tap();
    await landed(page, stepId(4, 8));
    expect(errors, 'console errors').toEqual([]);
  } finally { await browser.close(); }
});
