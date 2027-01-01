// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { Tint } from '@/data/pages';
import { blend, contrast, rgb, wash, type Rgb } from './contrast.ts';
import { SHADES, shadeHex, shadeTint, shadeVars, shadeWord, type Shade } from './shades.ts';

// Words in a Page's color, on everything they sit on, in every shade and skin (docs/skins.md, "Words in a Page's color"). The grounds are
// read from the stylesheets, so a skin that changes its parchment is measured again.
const css = (f: string) => readFileSync(new URL(`../app/${f}`, import.meta.url), 'utf8');
const site = css('globals.css'), fantasy = css('skins/fantasy.css');
const inside = (text: string, start: string) => { const at = text.indexOf(`${start} {`); assert.ok(at >= 0, start); return text.slice(at, text.indexOf('\n}', at)); };
const ROOT = inside(site, ':root'), PIXEL = inside(site, '[data-skin="pixel"]'), FANTASY = inside(fantasy, '[data-skin="fantasy"]');
const value = (block: string, name: string) => { const m = block.match(new RegExp(`${name}: *(#[0-9a-f]{6})`)); assert.ok(m, `${name} is a plain color`); return m[1]; };

const ALL: Shade[] = ['standard', ...(Object.keys(SHADES) as Exclude<Shade, 'standard'>[])];
const TINTS: Tint[] = ['berry', 'sun', 'plum', 'sky', 'teal', 'leaf', 'indigo', 'slate'];
const hue = ([r, g, b]: Rgb) => {
  const top = Math.max(r, g, b), d = top - Math.min(r, g, b);
  return d ? (60 * (top === r ? (g - b) / d : top === g ? 2 + (b - r) / d : 4 + (r - g) / d) + 360) % 360 : 0;
};

/** What a skin draws words in, and every ground they sit on: a card, a box inside it, the Page's tint, and the 14% wash behind tags and tiles. */
const LOOKS: Record<string, (t: Tint, s: Shade) => { word: Rgb; grounds: Record<string, Rgb> }> = {
  clean: (t, s) => {
    const card = rgb(value(ROOT, '--card')), solid = rgb(shadeHex(t, s));
    return { word: rgb(shadeWord(t, s, 'clean')), grounds: { card, 'card-2': rgb(value(ROOT, '--card-2')), paper: rgb(value(ROOT, '--paper')), tint: rgb(shadeTint(t, s)), wash: wash(solid, card, 0.14) } };
  },
  pixel: (t, s) => {
    const card = rgb(value(PIXEL, '--parchment')), solid = rgb(shadeHex(t, s));
    return { word: rgb(shadeWord(t, s, 'pixel')), grounds: { card, 'card-2': rgb(value(PIXEL, '--parchment-2')), sky: rgb(value(PIXEL, '--sky-bot')), tint: wash(solid, card, 0.16), wash: wash(solid, card, 0.14) } };
  },
  fantasy: (t, s) => {
    const card = rgb(value(FANTASY, '--card')), dark = rgb(value(FANTASY, '--card-2')), solid = rgb(shadeHex(t, s));
    return { word: blend(solid, [255, 255, 255], 0.5), grounds: { card, 'card-2': dark, tint: wash(solid, dark, 0.26), wash: wash(solid, card, 0.14) } };
  },
};

for (const [skin, look] of Object.entries(LOOKS)) {
  test(`words in a Page's color read at 4.5 to 1 on all they sit on: ${skin}`, () => {
    const low: string[] = [];
    for (const s of ALL) for (const t of TINTS) {
      const { word, grounds } = look(t, s);
      for (const [where, ground] of Object.entries(grounds)) { const r = contrast(word, ground); if (r < 4.5) low.push(`${s} ${t} on ${where}: ${r.toFixed(2)}`); }
    }
    assert.deepEqual(low, []);
  });
}

test('a word keeps its Page color’s hue, and darkens no further than it has to', () => {
  for (const s of ALL) for (const t of TINTS) for (const skin of ['clean', 'pixel'] as const) {
    const solid = shadeHex(t, s), word = shadeWord(t, s, skin);
    const turned = Math.abs(hue(rgb(solid)) - hue(rgb(word)));
    assert.ok(Math.min(turned, 360 - turned) <= 8, `${s} ${t} ${skin}: ${solid} to ${word}`);
    if (word === solid) continue;
    const worst = Math.min(...Object.values(LOOKS[skin](t, s).grounds).map((g) => contrast(rgb(word), g)));
    assert.ok(worst < 4.6, `${s} ${t} ${skin}: ${worst.toFixed(2)} is darker than it needs`);
  }
});

test('the site’s own word colors in globals.css are the standard shade’s', () => {
  for (const t of TINTS) {
    assert.equal(value(ROOT, `--${t}-word`), shadeWord(t, 'standard', 'clean'), t);
    assert.equal(value(ROOT, `--${t}-word-pixel`), shadeWord(t, 'standard', 'pixel'), t);
    assert.match(PIXEL, new RegExp(`--${t}-word: var\\(--${t}-word-pixel\\) !important`));
    assert.match(FANTASY, new RegExp(`--${t}-word: color-mix\\(in oklab, var\\(--${t}\\), white var\\(--words-lift\\)\\) !important`));
    assert.match(site, new RegExp(`--text-color-${t}: var\\(--${t}-word\\)`));
    assert.equal(shadeVars('cozy')[`--${t}-word`], shadeWord(t, 'cozy', 'clean'));
    assert.equal(shadeVars('cozy')[`--${t}-word-pixel`], shadeWord(t, 'cozy', 'pixel'));
  }
  assert.match(FANTASY, /--words-lift: 50%/);
});

test('the amber "you can edit this" outline reads at 3 to 1 in every skin', () => {
  const amber = rgb(value(site, '--editable'));
  const grounds = { card: value(ROOT, '--card'), paper: value(ROOT, '--paper'), parchment: value(PIXEL, '--parchment'), glass: value(FANTASY, '--card'), 'ink bar': value(ROOT, '--ink') };
  for (const [where, g] of Object.entries(grounds)) assert.ok(contrast(amber, rgb(g)) >= 3, `${where}: ${contrast(amber, rgb(g)).toFixed(2)}`);
});
