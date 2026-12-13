// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanCrop, cleanSpot, clampView, fitView, frameToSpot, fromShown, groupPins, groupSymbol, groupsOf, inGroups, mapOf, shownSize, spotChange, spotOf, spotToFrame, toShown, turnRect, zoomAt } from './world-map.ts';

const U = '0b8d7c5e-1f2a-4b3c-9d4e-5f6a7b8c9d0e';
const PATH = `fortunes-weave/${U}/${U}.webp`;

test('a map is only one of our uploads, with a sensible size and a short credit', () => {
  assert.deepEqual(mapOf({ map: { picture: PATH, w: 4096, h: 3000, credit: '  Map:   Game8 ' } }), { picture: PATH, w: 4096, h: 3000, credit: 'Map: Game8' });
  assert.equal(mapOf({ map: { picture: 'https://evil.example/map.png', w: 10, h: 10 } }), null);
  assert.equal(mapOf({ map: { picture: `../${PATH}`, w: 10, h: 10 } }), null);
  assert.equal(mapOf({ map: { picture: PATH, w: 0, h: 10 } }), null);
  assert.equal(mapOf({ map: { picture: PATH, w: Number.NaN, h: 10 } }), null);
  assert.equal(mapOf({}), null);
  assert.equal(mapOf({ map: { picture: PATH, w: 10, h: 10, credit: 'x'.repeat(200) } })?.credit?.length, 80);
});

test('a pin is two finite numbers kept to 0–100, rounded to a tenth', () => {
  assert.deepEqual(cleanSpot({ x: 42.123, y: 61.98 }), { x: 42.1, y: 62 });
  assert.deepEqual(cleanSpot({ x: -5, y: 140 }), { x: 0, y: 100 });
  assert.equal(cleanSpot({ x: '4', y: 5 }), undefined);
  assert.equal(cleanSpot({ x: Infinity, y: 5 }), undefined);
  assert.equal(cleanSpot([1, 2]), undefined);
  assert.equal(cleanSpot(null), undefined);
  assert.equal(spotOf({}), null);
});

test('"What changes" says what happened to the pin', () => {
  assert.equal(spotChange(undefined, undefined), null);
  assert.equal(spotChange({ x: 1, y: 2 }, { x: 1, y: 2 }), null);
  assert.deepEqual(spotChange(undefined, { x: 1, y: 2 }), { after: 'Put on the map' });
  assert.deepEqual(spotChange({ x: 1, y: 2 }, { x: 3, y: 2 }), { before: 'On the map', after: 'Moved on the map' });
  assert.deepEqual(spotChange({ x: 1, y: 2 }, undefined), { before: 'On the map', after: 'Taken off the map' });
});

test('fitting, zooming and dragging keep the picture in the frame', () => {
  const frame = { w: 400, h: 300 }, pic = { w: 2000, h: 1000 };
  const fit = fitView(frame, pic);
  assert.equal(fit.scale, 0.2);
  assert.deepEqual(fit, { scale: 0.2, x: 0, y: 50 });
  // Can't zoom out past the whole picture, or drag it away.
  assert.deepEqual(clampView({ scale: 0.01, x: 999, y: -999 }, frame, pic), fit);
  // Zooming around a point keeps that point of the picture under it.
  const z = zoomAt(fit, 2, { x: 200, y: 150 }, frame, pic);
  assert.equal(z.scale, 0.4);
  const before = { x: (200 - fit.x) / fit.scale, y: (150 - fit.y) / fit.scale };
  assert.deepEqual({ x: (200 - z.x) / z.scale, y: (150 - z.y) / z.scale }, before);
});

test('a tap lands on the spot under it, and spots show where they sit', () => {
  const pic = { w: 1000, h: 500 }, v = { x: 10, y: 20, scale: 0.5 };
  assert.deepEqual(frameToSpot({ x: 260, y: 145 }, v, pic), { x: 50, y: 50 });
  assert.deepEqual(spotToFrame({ x: 50, y: 50 }, v, pic), { x: 260, y: 145 });
  assert.equal(frameToSpot({ x: 5, y: 145 }, v, pic), undefined);
});

test('pins that would touch become one group at their middle', () => {
  const g = groupPins([{ id: 'a', x: 0, y: 0 }, { id: 'b', x: 10, y: 0 }, { id: 'c', x: 100, y: 100 }], 30);
  assert.deepEqual(g, [{ ids: ['a', 'b'], x: 5, y: 0 }, { ids: ['c'], x: 100, y: 100 }]);
});

test('the map can be dragged a little past its edges, so pins under a button come out', () => {
  const frame = { w: 400, h: 300 }, pic = { w: 2000, h: 1000 };
  assert.deepEqual(clampView({ scale: 0.2, x: 999, y: 999 }, frame, pic, 50), { scale: 0.2, x: 50, y: 100 });
  assert.deepEqual(clampView({ scale: 0.2, x: -999, y: -999 }, frame, pic, 50), { scale: 0.2, x: -50, y: 0 });
});

test('groups: most places first, "No group" last, symbols from the name or the Block', () => {
  const p = (g?: string) => ({ categories: (g ? { Group: g } : {}) as Record<string, string> });
  assert.deepEqual(groupsOf([p('Cave'), p('Fort'), p('Cave'), p()]), [{ name: 'Cave', count: 2 }, { name: 'Fort', count: 1 }, { name: '', count: 1 }]);
  assert.deepEqual(groupsOf([p(), p()]), []);
  assert.equal(groupSymbol('Cave'), 'Mountain');
  assert.equal(groupSymbol('Hidden Grotto'), 'Mountain');
  assert.equal(groupSymbol('Cave', { Cave: 'Gem' }), 'Gem');
  assert.equal(groupSymbol('Something else'), undefined);
  assert.equal(inGroups(p('Cave'), []), true);
  assert.equal(inGroups(p('Cave'), ['Fort']), false);
  assert.equal(inGroups(p(), ['']), true);
});

test("a map's framing is kept sensible, and the whole picture is no framing", () => {
  assert.equal(cleanCrop({ x: 0, y: 0, w: 100, h: 100 }), undefined);
  assert.equal(cleanCrop('crop'), undefined);
  assert.deepEqual(cleanCrop({ x: 0, y: 0, w: 100, h: 100, turn: 90 }), { x: 0, y: 0, w: 100, h: 100, turn: 90 });
  assert.deepEqual(cleanCrop({ x: -5, y: 98, w: 200, h: 1, turn: 45 }), { x: 0, y: 95, w: 100, h: 5 });
  assert.deepEqual(cleanCrop({ x: 10.04, y: 20, w: 50.06, h: 30 }), { x: 10, y: 20, w: 50.1, h: 30 });
  assert.deepEqual(mapOf({ map: { picture: PATH, w: 400, h: 200, crop: { x: 10, y: 0, w: 50, h: 100, turn: 270 } } })?.crop, { x: 10, y: 0, w: 50, h: 100, turn: 270 });
  assert.equal(mapOf({ map: { picture: PATH, w: 400, h: 200, crop: { x: 0, y: 0, w: 100, h: 100 } } })?.crop, undefined);
});

test('a framed map shows its part, turned, and pins keep their place on the picture', () => {
  const crop = { x: 25, y: 0, w: 50, h: 100, turn: 90 as const };
  assert.deepEqual(shownSize({ w: 400, h: 200, crop }), { w: 200, h: 200 });
  assert.deepEqual(shownSize({ w: 400, h: 200, crop: { ...crop, turn: undefined } }), { w: 200, h: 200 });
  assert.deepEqual(shownSize({ w: 400, h: 300, crop: { x: 0, y: 0, w: 100, h: 100, turn: 270 } }), { w: 300, h: 400 });
  // The framing's top-left corner turns to the top right.
  assert.deepEqual(toShown({ x: 25, y: 0 }, crop), { x: 100, y: 0 });
  assert.deepEqual(toShown({ x: 50, y: 50 }, crop), { x: 50, y: 50 });
  assert.equal(toShown({ x: 10, y: 50 }, crop), null);
  for (const turn of [undefined, 90, 180, 270] as const) {
    const c = { x: 10, y: 20, w: 60, h: 50, ...(turn ? { turn } : {}) };
    const back = fromShown(toShown({ x: 33, y: 41 }, c)!, c);
    assert.ok(Math.abs(back.x - 33) < 1e-9 && Math.abs(back.y - 41) < 1e-9, `turn ${turn}`);
    // A box turned and turned back is itself.
    const r = { x: 10, y: 20, w: 60, h: 50 };
    assert.deepEqual(turnRect(turnRect(r, turn ?? 0), (360 - (turn ?? 0)) % 360), r);
  }
  assert.deepEqual(turnRect({ x: 10, y: 20, w: 60, h: 50 }, 90), { x: 30, y: 10, w: 50, h: 60 });
});
