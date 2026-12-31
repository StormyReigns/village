import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CUTS, gemCss, gemSvg } from './gem-cut.ts';

test('the cut gem: six facets, a sheen once marked, and the light turned round when held', () => {
  assert.equal(gemSvg(CUTS.rest).match(/<path/g)?.length, 6);
  assert.equal(gemSvg(CUTS.rest, true).match(/<path/g)?.length, 7);
  // Opposite facets trade their light.
  CUTS.rest.forEach((shade, i) => assert.deepEqual(CUTS.held[(i + 3) % 6], shade));
  for (const name of ['rest', 'held', 'on', 'pale', 'fx', 'fx-on']) assert.match(gemCss, new RegExp(`--gem-${name}:url\\("data:image/svg\\+xml,`));
});
