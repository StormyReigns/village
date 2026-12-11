// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { METALS, NEUTRAL, metalKey, rankStep } from './rank-colors.ts';

const lum = (h: string) => {
  const n = parseInt(h.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255]
    .map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; })
    .reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0);
};
const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const all = { ...Object.fromEntries(Object.entries(METALS).map(([k, m]) => [k.toLowerCase(), m])), n: NEUTRAL };

test('every metal\'s text reads at both ends of its gradient (WCAG AA, 4.5:1)', () => {
  for (const [k, m] of Object.entries(all)) {
    for (const stop of [m.from, m.to]) assert.ok(contrast(m.ink, stop) >= 4.5, `${k} (${m.name}): ${m.ink} on ${stop} is ${contrast(m.ink, stop).toFixed(2)}`);
  }
});

test('the CSS variables in globals.css are the same colors', () => {
  const css = readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8');
  for (const [k, m] of Object.entries(all)) {
    for (const part of ['from', 'to', 'ink'] as const) {
      const found = css.match(new RegExp(`--metal-${k}-${part}:\\s*(#[0-9a-fA-F]{6})`))?.[1]?.toLowerCase();
      assert.equal(found, m[part], `--metal-${k}-${part}`);
    }
  }
});

test('ranks pick their metal, anything else the neutral one, and the ladder runs E to S', () => {
  assert.equal(metalKey('E'), 'e');
  assert.equal(metalKey(' s '), 's');
  assert.equal(metalKey('Unlisted'), 'n');
  assert.equal(metalKey(undefined), 'n');
  assert.deepEqual(['S', 'E', 'B', 'x'].sort((a, b) => rankStep(a) - rankStep(b)), ['E', 'B', 'S', 'x']);
});
