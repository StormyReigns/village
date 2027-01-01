// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mapIdOf, mapsOf, basePicture, cleanCrop, cleanPinStyle, cleanLabels, cleanSpot, cleanStraight, cleanZones, clampView, fitView, flatSize, frameToSpot, fromShown, goodQuad, groupPins, groupSymbol, groupsOf, guessRatio, inGroups, inZone, mapOf, offMap, onMap, shownSize, spotChange, spotOf, spotToFrame, straightener, toShown, turnRect, WHOLE_CORNERS, ZONE_POINTS_MAX, zoneArea, zoomAt } from './world-map.ts';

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
  assert.deepEqual(spotChange({ x: 1, y: 2 }, { x: 1, y: 2, map: 'm-cave' }), { before: 'On the map', after: 'Moved to another map' });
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

test('straightening maps the four corners onto the flat copy and back, and leaves maps without corners as they were', () => {
  const corners = [{ x: 30, y: 20 }, { x: 70, y: 20 }, { x: 95, y: 90 }, { x: 5, y: 90 }];
  const s = straightener(corners);
  const flatCorners = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }];
  corners.forEach((c, i) => {
    const f = s.toFlat(c)!;
    assert.ok(Math.abs(f.x - flatCorners[i].x) < 1e-6 && Math.abs(f.y - flatCorners[i].y) < 1e-6, `corner ${i}`);
  });
  // A spot goes there and back to itself.
  const back = s.toOrig(s.toFlat({ x: 41, y: 63 })!);
  assert.ok(Math.abs(back.x - 41) < 1e-9 && Math.abs(back.y - 63) < 1e-9);
  // The middle of the real map sits nearer the far (narrow) edge than halfway, as it does in a photo.
  const mid = s.toOrig({ x: 50, y: 50 });
  assert.ok(mid.y > 20 && mid.y < 55, `perspective middle ${mid.y}`);
  // No corners: a pin shows exactly where it did.
  assert.deepEqual(onMap({ x: 12, y: 34 }, {}), { x: 12, y: 34 });
  assert.deepEqual(offMap({ x: 12, y: 34 }, {}), { x: 12, y: 34 });
  // Straightened and framed: there and back.
  const m = { straight: { corners: corners as never, picture: PATH, w: 1000, h: 700 }, crop: { x: 10, y: 10, w: 80, h: 80, turn: 90 as const } };
  const shown = onMap({ x: 50, y: 60 }, m)!;
  const again = offMap(shown, m);
  assert.ok(Math.abs(again.x - 50) < 1e-6 && Math.abs(again.y - 60) < 1e-6);
  // Outside the map's corners: not on the map.
  assert.equal(onMap({ x: 2, y: 5 }, m), null);
  assert.deepEqual(shownSize({ w: 4000, h: 3000, straight: { w: 1000, h: 700 } }), { w: 1000, h: 700 });
});

test('straightening is only kept for a proper shape and one of our uploads', () => {
  const corners = [{ x: 30, y: 20 }, { x: 70, y: 20 }, { x: 95, y: 90 }, { x: 5, y: 90 }];
  assert.deepEqual(cleanStraight({ corners, picture: PATH, w: 1000.4, h: 700 }), { corners, picture: PATH, w: 1000, h: 700 });
  assert.equal(cleanStraight({ corners, picture: 'https://x.example/a.png', w: 10, h: 10 }), undefined);
  // Twisted (corners in the wrong order) or flat: no.
  assert.equal(goodQuad([corners[0], corners[2], corners[1], corners[3]]), false);
  assert.equal(goodQuad([{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 100, y: 0 }, { x: 0, y: 1 }]), false);
  assert.equal(goodQuad(WHOLE_CORNERS), true);
  const map = mapOf({ map: { picture: PATH, w: 4000, h: 3000, straight: { corners, picture: PATH, w: 1000, h: 700 } } as never })!;
  assert.deepEqual(map.straight?.corners, corners);
  assert.deepEqual(basePicture(map), { picture: PATH, w: 1000, h: 700 });
});

test('the guessed shape of a straightened map', () => {
  // Straight on, the plain side lengths.
  assert.equal(guessRatio(WHOLE_CORNERS, 1600, 1000), 1.6);
  // A square photographed at a slant, symmetric about the middle: the guess comes out near square, where the
  // plain lengths would make it far too wide.
  const r = guessRatio([{ x: 35, y: 30 }, { x: 65, y: 30 }, { x: 80, y: 70 }, { x: 20, y: 70 }], 1000, 1000);
  assert.ok(r > 0.6 && r < 1.6, `ratio ${r}`);
  assert.deepEqual(flatSize(WHOLE_CORNERS, 3000, 2000, 1.5, 4096), { w: 3000, h: 2000 });
  assert.deepEqual(flatSize(WHOLE_CORNERS, 8000, 2000, 2, 4096), { w: 4096, h: 2048 });
});

test('labels and zones are kept sensible, and a spot can be found inside a zone', () => {
  assert.deepEqual(cleanLabels([
    { id: 'l-1', text: '  The   Ashpeaks ', x: 120, y: 40.04, size: 'l', angle: 12.6, color: 'berry', extra: 1 },
    { id: 'l-1', text: 'Same id again', x: 1, y: 1 },
    { id: 'l-2', text: '', x: 1, y: 1 },
    { id: 'BAD ID', text: 'x', x: 1, y: 1 },
    { id: 'l-3', text: 'Note', x: 5, y: 5, size: 'huge', angle: 0, color: 'neon' },
  ]), [
    // An old color name is read as its nearest new one (berry: red).
    { id: 'l-1', text: 'The Ashpeaks', x: 100, y: 40, size: 'l', angle: 13, color: 'red' },
    { id: 'l-3', text: 'Note', x: 5, y: 5, size: 'm' },
  ]);
  // A label's own look: font, effect, capitals; the usual ones (Outline) aren't kept.
  assert.deepEqual(cleanLabels([{ id: 'l-4', text: 'Kokiri', x: 1, y: 1, size: 'xl', font: 'fantasy', effect: 'glow', caps: true, color: 'yellow' },
    { id: 'l-5', text: 'Plain', x: 1, y: 1, size: 'xs', font: 'comic', effect: 'outline', caps: 'yes' }]), [
    { id: 'l-4', text: 'Kokiri', x: 1, y: 1, size: 'xl', color: 'yellow', font: 'fantasy', effect: 'glow', caps: true },
    { id: 'l-5', text: 'Plain', x: 1, y: 1, size: 'xs' },
  ]);
  assert.deepEqual(cleanPinStyle({ color: 'red', size: 'l' }), { color: 'red', size: 'l' });
  assert.equal(cleanPinStyle({ color: 'yellow', size: 'm' }), undefined);
  assert.equal(cleanPinStyle({ color: 'sun' }), undefined);
  const zone = { id: 'z-1', name: 'Greenmere', points: [{ x: 10, y: 10 }, { x: 50, y: 10 }, { x: 50, y: 50 }, { x: 10, y: 50 }], color: 'green', link: { page: 'world', block: 'regions', entry: 'greenmere' } };
  assert.deepEqual(cleanZones([zone, { id: 'z-2', name: 'Two points', points: [{ x: 1, y: 1 }, { x: 2, y: 2 }] },
    { ...zone, id: 'z-3', link: { page: '../x', block: 'b', entry: 'e' } }]), [zone, { ...zone, id: 'z-3', link: undefined }].map((z) => { const c = { ...z }; if (!c.link) delete (c as { link?: unknown }).link; return c; }));
  assert.equal(inZone({ x: 30, y: 30 }, zone), true);
  assert.equal(inZone({ x: 60, y: 30 }, zone), false);
  assert.equal(zoneArea(zone), 1600);
  assert.equal(cleanZones([{ ...zone, color: 'leaf' }])[0].color, 'green');
  for (const c of ['constructor', 'toString', '__proto__']) assert.equal(cleanZones([{ ...zone, color: c }])[0].color, undefined, c);
  // A winding region needs many points: up to ZONE_POINTS_MAX (300) are kept, past that they're cut.
  const ring = (n: number) => Array.from({ length: n }, (_, i) => ({ x: Math.round((50 + 40 * Math.cos((i / n) * 2 * Math.PI)) * 10) / 10, y: Math.round((50 + 40 * Math.sin((i / n) * 2 * Math.PI)) * 10) / 10 }));
  assert.equal(cleanZones([{ ...zone, points: ring(250) }])[0].points.length, 250);
  assert.equal(cleanZones([{ ...zone, points: ring(320) }])[0].points.length, ZONE_POINTS_MAX);
});

test('a Block with several maps: the first goes by its Block, and only whole ones count', () => {
  const pic = (n: number) => `world/11111111-1111-1111-1111-111111111111/${String(n).repeat(8)}-2222-2222-2222-222222222222.webp`;
  const first = { picture: pic(1), w: 100, h: 80 }, cave = { id: 'm-cave', name: ' The  cave ', picture: pic(2), w: 50, h: 50 };
  assert.deepEqual(mapsOf({ title: 'Places', map: undefined, maps: [cave] }), []);
  assert.deepEqual(mapsOf({ title: 'Places', map: first }).map((m) => [m.id, m.name]), [['', 'Places']]);
  const maps = mapsOf({ title: 'Places', map: { ...first, name: 'Overworld' }, maps: [cave, { ...cave, name: 'Twice' }, { ...cave, id: 'm-b', name: '' }, { ...cave, id: 'No!' }, null as never] });
  assert.deepEqual(maps.map((m) => [m.id, m.name]), [['', 'Overworld'], ['m-cave', 'The cave']]);
  assert.equal(mapIdOf(maps, { spot: { x: 1, y: 2 } }), '');
  assert.equal(mapIdOf(maps, { spot: { x: 1, y: 2, map: 'm-cave' } }), 'm-cave');
  assert.equal(mapIdOf(maps, { spot: { x: 1, y: 2, map: 'm-gone' } }), null);
  assert.equal(mapIdOf(maps, {}), null);
});
