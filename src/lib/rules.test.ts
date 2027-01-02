import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

// Rules that make the whole site slow, however small they look (docs/home-button.md, "Why it was choppy").
const app = new URL('../app/', import.meta.url);
const sheets = ['globals.css', ...readdirSync(new URL('skins/', app)).filter((f) => f.endsWith('.css')).map((f) => `skins/${f}`)];

test('no rule asks :has() about a style: every move of anything would recheck the page (AwayMark.tsx)', () => {
  for (const f of sheets) {
    const css = readFileSync(new URL(f, app), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const bad = css.split('\n').filter((l) => l.includes(':has(') && l.includes('[style'));
    assert.deepEqual(bad, [], f);
  }
});

test("a Page's search row asks nothing of :has(): it had a long grid's styles all worked out again as it scrolled (docs/blocks/characters.md, \"A long cast\")", () => {
  const css = readFileSync(new URL('globals.css', app), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(css.includes('.find-row'), 'the row is still there to look at');
  assert.deepEqual(css.split('\n').filter((l) => l.includes(':has(') && (l.includes('.find-row') || l.includes('[data-page-search]'))), []);
});

test("holding an entry brings up nothing of an iPhone's own: one rule for everything held (docs/blocks/my-play.md, \"On an iPhone\")", () => {
  const css = readFileSync(new URL('globals.css', app), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const rule = css.split('\n').find((l) => l.trimStart().startsWith('[data-holds], [data-hold-too], [data-own-menu]'));
  for (const said of ['-webkit-touch-callout: none', '-webkit-user-select: none', ' user-select: none']) assert.ok(rule?.includes(said), said);
  assert.match(css, /:is\(\[data-holds\], \[data-hold-too\], \[data-own-menu\]\) :is\(\.entry-tile, \.piece\) img \{ pointer-events: none;/);
  assert.match(css, /\[data-own-menu="marks"\] :is\(a, button\) \{ -webkit-touch-callout: none; -webkit-user-drag: none; \}/);
  // Whatever listens for a hold: a new one is added here once what it holds carries one of those marks, or has a rule of its own (a
  // message: .msg; a Block's name: .block-tab).
  const src = new URL('../', app), holds = (readdirSync(src, { recursive: true }) as string[]).map((f) => f.replaceAll('\\', '/'))
    .filter((f) => f.endsWith('.tsx') && /\buseHold\(/.test(readFileSync(new URL(encodeURI(f), src), 'utf8')));
  assert.deepEqual(holds.sort(), ['app/g/[game]/workshop/chat/Chat.tsx', 'components/app/MyPlay.tsx', 'components/app/PageView.tsx', 'components/app/Talk.tsx']);
});

test("a game's entries and votes are read page by page: one request stops at 1000 without a word (review-load.ts)", () => {
  for (const [f, table] of [['../lib/app-read.ts', 'card_pointers'], ['g/[game]/workshop/useWorkshop.ts', 'draft_scores']]) {
    const code = readFileSync(new URL(f, app), 'utf8');
    const reads = code.split(`from('${table}')`).slice(1).map((s) => s.split(/\n\s*(?:\]|allPages|db\.)/)[0]);
    assert.ok(reads.length, `${f} reads ${table}`);
    for (const read of reads) assert.match(read, /\.order\([\s\S]*\.range\(from, to\)/, `${f}: ${table}`);
  }
});

test('who is signed in is asked once for the whole page: useAccount, never a read of its own (docs/database-use.md)', () => {
  const src = new URL('../', import.meta.url);
  const asks = (readdirSync(src, { recursive: true }) as string[]).map((f) => f.replaceAll('\\', '/'))
    .filter((f) => /\.tsx?$/.test(f) && !f.endsWith('.test.ts') && /auth\.getUser\(|from\('moderators'\)\.select/.test(readFileSync(new URL(encodeURI(f), src), 'utf8')));
  // On the server there is no useAccount: what an action or the Admin's check of the phone alerts may do is asked there.
  assert.deepEqual(asks.filter((f) => !['app/actions.ts', 'components/useVillager.ts', 'lib/asked-user.ts', 'lib/push-check.ts'].includes(f)), []);
});

test("nothing in the page is level with the header: being later, it would cover the header's menus (CLAUDE.md, \"Layers\")", () => {
  const src = new URL('../', import.meta.url);
  const level = (readdirSync(src, { recursive: true }) as string[]).map((f) => f.replaceAll('\\', '/'))
    .filter((f) => f.endsWith('.tsx') && /z-\(--z-sticky\)/.test(readFileSync(new URL(encodeURI(f), src), 'utf8')));
  // The header, and the My play hint, which takes no taps and goes by itself.
  assert.deepEqual(level.sort(), ['components/Logo.tsx', 'components/app/MyPlay.tsx']);
});

test('"village" as a logo is one drawing, the slice and all: Wordmark, never the word set by hand (CLAUDE.md, "The slice")', () => {
  const src = new URL('../', import.meta.url);
  const byHand = (readdirSync(src, { recursive: true }) as string[]).map((f) => f.replaceAll('\\', '/'))
    .filter((f) => /\.tsx?$/.test(f) && !f.endsWith('.test.ts') && />village<\/|words\('village'/.test(readFileSync(new URL(encodeURI(f), src), 'utf8')));
  // A copied picture's footer is built outside React, from the same cut.
  assert.deepEqual(byHand.sort(), ['components/Logo.tsx', 'components/capture/capture.ts']);
  assert.match(readFileSync(new URL('components/capture/capture.ts', src), 'utf8'), /WORD_PARTS\.map/);
});

test('one logo: header-mark.svg, everywhere. The six-gem hive and its badge are gone for good (Matt, 2027-01-01)', () => {
  const root = new URL('../../', import.meta.url), old = /gem-?hive|fused-?badge/i;
  const bad = ['public', 'src', 'scripts', 'e2e'].flatMap((dir) => (readdirSync(new URL(`${dir}/`, root), { recursive: true }) as string[])
    .map((f) => `${dir}/${f.replaceAll('\\', '/')}`)
    .filter((f) => f !== 'src/lib/rules.test.ts' && (old.test(f) || (/\.(tsx?|css|m?js|json|svg)$/.test(f) && old.test(readFileSync(new URL(encodeURI(f), root), 'utf8'))))));
  assert.deepEqual(bad, []);
  assert.deepEqual(readdirSync(new URL('public/brand/', root)).sort(), ['header-mark.svg', 'house-icon.svg']);
  assert.deepEqual(readdirSync(new URL('src/lib/og-art/', root)), ['header-mark.png']);
});

test("a game's screens don't fetch other parts of the site ahead: those links are SoonLink, or a plain one a sheet catches (audit A9-2)", () => {
  const src = new URL('../', import.meta.url);
  // Where a link leads, as it's written in the code.
  const AWAY = /\/workshop\b|fixHref|forums?Href\(|data-forum-tab|href="\/(me|inbox|staff)?"/;
  const game = /^(components\/(app|chat|fix|planner|questions|sheets|tiers|videos|world)\/|app\/g\/\[game\]\/\(app\)\/|components\/(PageLinks|PageLine|Logo|AccountButton|ModPowers|Inbox)\.tsx$)/;
  const ahead = (readdirSync(src, { recursive: true }) as string[]).map((f) => f.replaceAll('\\', '/')).filter((f) => f.endsWith('.tsx') && game.test(f))
    .flatMap((f) => readFileSync(new URL(encodeURI(f), src), 'utf8').split(/<Link\b/).slice(1)
      // Up to what's inside the link. An arrow function's ">" isn't the tag's end.
      .map((s) => s.split(/(?<!=)>/)[0]).filter((tag) => AWAY.test(tag) && !tag.includes('prefetch={false}')).map((tag) => `${f}: <Link${tag.slice(0, 80)}`));
  assert.deepEqual(ahead, []);
});

test('a watcher of the screen reads the last report, not the first: a busy browser hands over several at once, oldest first (2027-01-02)', () => {
  const src = new URL('../', import.meta.url);
  const first = (readdirSync(src, { recursive: true }) as string[]).map((f) => f.replaceAll('\\', '/'))
    .filter((f) => /\.tsx?$/.test(f) && !f.endsWith('.test.ts') && /new IntersectionObserver\(\s*\(?\s*\[/.test(readFileSync(new URL(encodeURI(f), src), 'utf8')));
  assert.deepEqual(first, []);
});
