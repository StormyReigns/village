import { expect, test, type Page } from '@playwright/test';
import { fakeSignIn } from './helpers';

// A phone's controls take a 44 px touch, whatever their size on screen (docs/app-design.md, "Tap room"). Each pressable thing is
// measured with the room `.tap` (globals.css) gives it.
const GAME = 'fortunes-weave';
test.beforeEach(({}, info) => { test.skip(info.project.name !== 'phone', 'touch screens only'); });

/** What stays small on purpose (docs/app-design.md says why): a map's pins, the letter rail (dragged), the pinned row of Blocks (40 px, the
 *  row's own height), dropdowns (the phone's own control can't hold a room), names and words in a line of text, a card's tags, chips in a sheet's cells, the bell (44 px tall, 36 wide, between two others), the Workshop's view switch (44 px tall,
 *  28 wide: more would cut the Page's name). */
const SMALL = '[data-pin], .leaflet-container, [aria-label="Jump to a letter"], .block-tab, select, a[href^="/u/"], .decoration-dotted, p .underline, [data-tag-pill], [data-match], [aria-label="Show"] > span > [role="tab"], .bar-path [aria-current="page"], header [aria-label^="Inbox"]';

const small = (page: Page, root = 'body') => page.evaluate(([root, SMALL]) => {
  const out = new Set<string>();
  for (const el of document.querySelectorAll<HTMLElement>(['a[href]', 'button', '[role="button"]', '[role="switch"]', 'summary', 'select', 'label[for]'].map((s) => `${root} ${s}`).join(','))) {
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
    if (!r.width || !r.height || cs.visibility === 'hidden' || cs.pointerEvents === 'none' || +cs.opacity === 0) continue;
    if (el.closest(`[aria-hidden="true"], [inert], .sr-only, .skip-link, [data-away], ${SMALL}`) || cs.position === 'absolute' && cs.clip !== 'auto') continue;
    let w = r.width, h = r.height;
    const a = getComputedStyle(el, '::after');
    if (a.content !== 'none' && a.position === 'absolute') {
      w = Math.max(w, parseFloat(a.width) || 0); h = Math.max(h, parseFloat(a.height) || 0);
    }
    // A box that scrolls or cuts cuts the room too. What's half scrolled out of a row isn't small.
    const mid = r.top + r.height / 2;
    let top = mid - h / 2, foot = mid + h / 2, out_ = false;
    for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) {
      const c = getComputedStyle(e);
      if (c.overflowY === 'visible' && c.overflowX === 'visible') continue;
      const box = e.getBoundingClientRect();
      if (r.left < box.left || r.right > box.right + 1 || r.bottom < box.top || r.top > box.bottom) { out_ = true; break; }
      if (e.scrollHeight > e.clientHeight + 1 && c.overflowY !== 'hidden') continue;
      top = Math.max(top, box.top); foot = Math.min(foot, box.bottom);
    }
    if (out_) continue;
    h = foot - top;
    if (w >= 43.5 && h >= 43.5) continue;
    // A link among words.
    const words = (el.innerText ?? '').trim();
    if (el.tagName === 'A' && cs.display === 'inline' && (el.parentElement?.innerText.trim().length ?? 0) > words.length + 12) continue;
    out.add(`${(el.getAttribute('aria-label') || words || el.tagName).replace(/\s+/g, ' ').slice(0, 50)} · ${Math.round(w)}x${Math.round(h)} · ${el.tagName.toLowerCase()}.${String(el.className).slice(0, 60)}`);
  }
  return [...out];
}, [root, SMALL]);

/** Controls whose own middle or edge belongs to a neighbour's room: a room never takes a tap from what's drawn beside it. */
const taken = (page: Page) => page.evaluate(() => {
  const out = new Set<string>(), name = (e: Element) => (e.getAttribute('aria-label') || (e as HTMLElement).innerText || e.tagName).replace(/\s+/g, ' ').slice(0, 40);
  // What's pinned lies over what scrolls under it, and a row's arrows over the row: that's drawn so, not a room's doing.
  const pinned = (e: Element | null): Element | null => { for (; e; e = e.parentElement) if (/sticky|fixed/.test(getComputedStyle(e).position)) return e; return null; };
  for (const el of document.querySelectorAll<HTMLElement>('a[href], button, select')) {
    if (el.closest('[aria-hidden="true"], [inert], .sr-only, .skip-link, [data-away]') || !el.getClientRects().length || getComputedStyle(el).visibility === 'hidden') continue;
    let seen = 1;
    for (let e: Element | null = el; e; e = e.parentElement) seen *= +getComputedStyle(e).opacity;
    if (!seen) continue;
    el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    for (const [px, py] of [[x, y], [x, r.top + 3], [x, r.bottom - 3], [r.left + 4, y], [r.right - 4, y]]) {
      const hit = document.elementFromPoint(px, py)?.closest('a[href], button, select');
      if (hit && hit !== el && hit.classList.contains('tap') && pinned(hit) === pinned(el) && !/^Scroll (left|right)$/.test(name(hit)) && !el.contains(hit) && !hit.contains(el)) {
        const h = hit.getBoundingClientRect();
        if (px < h.left || px > h.right || py < h.top || py > h.bottom) out.add(`${name(hit)} over ${name(el)}`);
      }
    }
  }
  return [...out];
});

const PAGES = ['', '/forums', '/forum', '/units', '/units?e=units.anna', '/items', '/classes', '/last-chances', '/party', '/guides', '/workshop'];
for (const path of PAGES) {
  test(`every control on ${path || 'the home'} takes 44 px`, async ({ page }) => {
    if (path === '/workshop' || path === '/units') await fakeSignIn(page, 90);
    await page.goto(`/g/${GAME}${path}`);
    await page.waitForLoadState('networkidle').catch(() => {});
    await page.waitForTimeout(800);
    expect.soft(await small(page), 'under 44 px').toEqual([]);
    expect.soft(await taken(page), "a room over a neighbour's own spot").toEqual([]);
  });
}
