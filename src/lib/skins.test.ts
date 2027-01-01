// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isSkin, skinKey, skinScript, wordColor } from './skins.ts';
import { PIXEL_PIECES } from './piece-pixel.ts';

test('only our skins count', () => {
  assert.ok(isSkin('pixel'));
  assert.ok(isSkin('clean'));
  assert.ok(isSkin('fantasy'));
  assert.ok(!isSkin('dark'));
  assert.ok(!isSkin(null));
});

test('the page script reads this game\'s pick and only for addresses we make', () => {
  const script = skinScript('fortunes-weave');
  assert.ok(script?.includes(JSON.stringify(skinKey('fortunes-weave'))));
  assert.equal(skinScript('</script><script>alert(1)'), null);
  assert.equal(skinScript('Fortunes Weave'), null);
});

test('the page script marks the screen with a stored skin, and leaves it for clean or junk', () => {
  const run = (stored: string | null, def?: 'clean' | 'pixel') => {
    const el = { attrs: {} as Record<string, string>, setAttribute(k: string, v: string) { this.attrs[k] = v; } };
    const localStorage = { getItem: () => stored };
    const document = { currentScript: { parentNode: el } };
    new Function('localStorage', 'document', skinScript('g', 'data-skin', def)!)(localStorage, document);
    return el.attrs['data-skin'];
  };
  assert.equal(run(JSON.stringify('pixel')), 'pixel');
  assert.equal(run(JSON.stringify('clean')), undefined);
  assert.equal(run(JSON.stringify('neon')), undefined);
  assert.equal(run('not json'), undefined);
  assert.equal(run(null), undefined);
  // A game with a default is already drawn in it: the player's own pick goes over it, Clean included.
  assert.equal(run(JSON.stringify('clean'), 'pixel'), 'clean');
  assert.equal(run(JSON.stringify('fantasy'), 'pixel'), 'fantasy');
  assert.equal(run(JSON.stringify('pixel'), 'pixel'), undefined);
  assert.equal(run(null, 'pixel'), undefined);
});

test('pixel pieces are closed outlines on whole pixels, with the v as a second loop', () => {
  for (const p of Object.values(PIXEL_PIECES)) {
    for (const d of [p.path, p.cutout, p.from, p.over]) {
      assert.match(d, /^(M\d+ \d+([hv]-?\d+)+z)+$/, `${p.cols}: whole-pixel steps only`);
      // Every loop gets back to its start in a straight line (the z), so no edge runs on a slant.
      for (const loop of d.split('z').filter(Boolean)) {
        let x = 0, y = 0;
        for (const [, c, n] of loop.matchAll(/([hv])(-?\d+)/g)) {
          if (c === 'h') x += Number(n); else y += Number(n);
        }
        assert.ok(x === 0 || y === 0, `${p.cols}: loop closes square`);
      }
    }
    assert.equal(p.path.split('M').length - 1, 1, `${p.cols}: the piece is one shape`);
    assert.equal(p.cutout.split('M').length - 1, 2, `${p.cols}: the cutout adds one hole`);
  }
});

test('words in a Page color take its word color; any other is lifted only where a skin sets --words-lift', () => {
  assert.equal(wordColor('var(--berry)'), 'var(--berry-word)');
  for (const c of ['#8b3dff', 'var(--muted)', 'color-mix(in srgb, var(--berry) 70%, var(--ink))']) assert.equal(wordColor(c), `color-mix(in oklab, ${c}, white var(--words-lift, 0%))`);
});
