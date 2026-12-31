// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanFrame, dragFrame, frameBox, type Frame, turnedScale } from './framing.ts';

const f = (o: Partial<Frame>): Frame => ({ x: 50, y: 50, zoom: 1, rotate: 0, fit: 'cover', ar: 1, ...o });

test('centered framing is nothing to keep, so old pictures stay as they were', () => {
  assert.equal(cleanFrame({ x: 50, y: 50, zoom: 1, rotate: 0, fit: 'cover', ar: 1.5 }), undefined);
  assert.equal(cleanFrame(null), undefined);
  assert.equal(cleanFrame({ x: 20 }), undefined, 'no aspect, nothing to draw with');
  assert.deepEqual(cleanFrame({ x: 140, y: -5, zoom: 99, rotate: 400, fit: 'odd', ar: 2 }), { x: 100, y: 0, zoom: 5, rotate: 180, fit: 'cover', ar: 2 });
});

test('cover fills the box and contain fits inside it, either way round', () => {
  // A wide picture (2:1) in a square box.
  assert.deepEqual(frameBox(f({ ar: 2 }), 1), { left: -50, top: 0, width: 200, height: 100 });
  assert.deepEqual(frameBox(f({ ar: 2, fit: 'contain' }), 1), { left: 0, top: 25, width: 100, height: 50 });
  // A tall picture (1:2) in a square box.
  assert.deepEqual(frameBox(f({ ar: 0.5 }), 1), { left: 0, top: -50, width: 100, height: 200 });
});

test('the focal point sits in the middle of the box, whatever its shape', () => {
  for (const boxAspect of [1, 1.1, 0.7, 2]) {
    const b = frameBox(f({ x: 30, y: 70, zoom: 1.6, ar: 1.3 }), boxAspect);
    assert.ok(Math.abs(b.left + (b.width * 30) / 100 - 50) < 1e-9);
    assert.ok(Math.abs(b.top + (b.height * 70) / 100 - 50) < 1e-9);
  }
});

test('dragging moves the picture with the finger, also when it is turned', () => {
  // Dragging right shows more of the left of the picture: the focal point moves left.
  assert.ok(dragFrame(f({ zoom: 2 }), 20, 0, 200, 1).x < 50);
  // Turned half way round, dragging right moves the focal point right.
  assert.ok(dragFrame(f({ zoom: 2, rotate: 180 }), 20, 0, 200, 1).x > 50);
});

test('a turned picture shown whole keeps its corners in the box', () => {
  assert.equal(turnedScale(0, 2, 1), 1);
  assert.equal(turnedScale(180, 0.5, 1.1).toFixed(3), '1.000');
  // A wide one stood on end in a square is exactly as tall as it was wide.
  assert.equal(turnedScale(90, 2, 1).toFixed(3), '1.000');
  assert.equal(turnedScale(45, 1, 1).toFixed(3), Math.SQRT1_2.toFixed(3));
});
