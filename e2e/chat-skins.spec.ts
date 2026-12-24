import { test, expect } from '@playwright/test';
import { GAME, ME, message, stand, world } from './forum-world';
import { mentionToken } from '../src/lib/refs';
import { fakeSignIn, shoot, watch } from './helpers';

// A chat's words read in every look (2026-12-23: in Fantasy, names and messages were near black on dark glass). Every
// piece of text in an open chat, its header and box included, stands out from what's behind it.
const PAGES = [['post', 'forum?chat=post:800001', 800002], ['entry', 'forum?chat=card', 800004], ['workshop', 'workshop?tab=chat', 842000]] as const;

for (const skin of ['clean', 'pixel', 'fantasy']) for (const [name, path, id] of PAGES) {
  test(`${skin}: every word in a chat reads (${name})`, async ({ page }) => {
    const errors = watch(page), w = await world();
    const post = { thread_key: 'post:800001' };
    w.rows.push(
      message(842000, 'Hello from the main chat', 2),
      message(842001, 'My own words', 1.5, { ...post, author_id: ME }),
      message(842002, `Look here ${mentionToken(ME)}: https://example.com/a-guide`, 1, { ...post, reply_to: 800002 }),
      message(842003, 'The ending', 0.5, { ...post, spoiler: true }),
    );
    await fakeSignIn(page, 30);
    await stand(page, w);
    await page.addInitScript(([g, s]) => localStorage.setItem(`village:${g}:skin`, JSON.stringify(s)), [GAME, skin]);
    await page.goto(`/g/${GAME}/${path.replace('=card', `=card:${w.card}`)}`);
    await expect(page.locator(`#msg-${id}:visible`)).toBeVisible();
    await page.waitForTimeout(600);
    await shoot(page, `chat-${name}-${skin}`);
    const faint = await page.locator('section:has(> [data-chat-list]):visible').first().evaluate((box) => {
      const ctx = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true })!;
      // Colors drawn over each other as the browser would, whatever way they're written.
      const over = (colors: string[]) => {
        ctx.clearRect(0, 0, 1, 1);
        for (const c of colors) { ctx.fillStyle = c; ctx.fillRect(0, 0, 1, 1); }
        return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3);
      };
      const light = (rgb: number[]) => rgb.map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }).reduce((t, v, i) => t + v * [0.2126, 0.7152, 0.0722][i], 0);
      const out: string[] = [];
      const walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
      while (walk.nextNode()) {
        const el = walk.currentNode.parentElement!, words = walk.currentNode.textContent!.trim();
        if (!words || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || el.closest('[aria-hidden="true"], :disabled, .sr-only')) continue;
        const behind: string[] = [];
        for (let e: Element | null = el; e; e = e.parentElement) behind.unshift(getComputedStyle(e).backgroundColor);
        const a = light(over(behind)), b = light(over([...behind, getComputedStyle(el).color]));
        const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
        if (ratio < 3) out.push(`${ratio.toFixed(1)} "${words.slice(0, 40)}"`);
      }
      return out;
    });
    expect(faint, 'words too close to what is behind them').toEqual([]);
    expect(errors).toEqual([]);
  });
}
