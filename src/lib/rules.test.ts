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
