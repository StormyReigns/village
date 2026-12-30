import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBody, dropMedia, hasMedia, moveMedia, placeMedia, plainMedia, slotsOf, splitMedia, stepMedia, takeMedia } from './post-media.ts';
import { mentionsIn, plainRefs, refsIn, splitRefs } from './refs.ts';

const VIDEO = 'dQw4w9WgXcQ';

test('a message without codes is one block of words, as it was', () => {
  assert.equal(hasMedia('Just words\nand more'), false);
  assert.deepEqual(splitMedia('Just words\nand more'), [{ text: 'Just words\nand more' }]);
  assert.equal(dropMedia('a <b> c'), 'a <b> c');
  assert.equal(plainMedia('<pic:0> <pic:x> <yt:short>'), '<pic:0> <pic:x> <yt:short>');
});

test('words, picture, words, video, words keep their order', () => {
  const { body, pictures } = buildBody([{ text: 'Step 1' }, { picture: 0 }, { text: 'Step 2\n\nwith a gap' }, { video: { id: VIDEO, start: 90 } }, { text: 'Done' }]);
  assert.equal(body, `Step 1\n<pic:1>\nStep 2\n\nwith a gap\n<yt:${VIDEO}:90>\nDone`);
  assert.deepEqual(pictures, [0]);
  assert.deepEqual(splitMedia(body), [{ text: 'Step 1' }, { picture: 0 }, { text: 'Step 2\n\nwith a gap' }, { video: { id: VIDEO, start: 90 } }, { text: 'Done' }]);
});

test('pictures after the last word go the old way, with no code', () => {
  assert.deepEqual(buildBody([{ text: 'Look at this' }, { picture: 0 }, { text: '  ' }, { picture: 1 }]), { body: 'Look at this', pictures: [0, 1] });
  assert.deepEqual(buildBody([{ picture: 0 }]), { body: '', pictures: [0] });
  assert.deepEqual(buildBody([{ text: '' }, { video: { id: VIDEO, start: 0 } }, { picture: 0 }]), { body: `<yt:${VIDEO}>`, pictures: [0] });
});

test('one picture with something under it, and every picture is placed, in the order they read', () => {
  // The second one picked sits first.
  const { body, pictures } = buildBody([{ picture: 1 }, { text: 'then' }, { picture: 0 }]);
  assert.equal(body, '<pic:1>\nthen\n<pic:2>');
  assert.deepEqual(pictures, [1, 0]);
  assert.equal(buildBody([{ picture: 0 }, { video: { id: VIDEO, start: 0 } }]).body, `<pic:1>\n<yt:${VIDEO}>`);
});

test('two in a row, and one at either end', () => {
  assert.deepEqual(splitMedia(`<pic:1>\n<pic:2>\nwords\n<yt:${VIDEO}>`), [{ picture: 0 }, { picture: 1 }, { text: 'words' }, { video: { id: VIDEO, start: 0 } }]);
});

test('plain words: a picture leaves nothing behind, a video its address', () => {
  const body = `Step 1\n<pic:1>\nStep 2\n<yt:${VIDEO}:90>`;
  assert.equal(dropMedia(body), 'Step 1\nStep 2\n');
  assert.equal(plainMedia(body), `Step 1\nStep 2\nhttps://www.youtube.com/watch?v=${VIDEO}&t=90s`);
  assert.equal(plainRefs(body, () => 'x'), plainMedia(body));
});

test('the codes are never taken for a "#" or an "@", and those still work beside them', () => {
  const id = '5f3a1b2c-0000-4000-8000-000000000001';
  const body = `<pic:1>\nAsk <@${id}> about <#fortunes-weave:card:abc>\n<yt:${VIDEO}>`;
  assert.deepEqual(mentionsIn(body), [id]);
  assert.deepEqual(refsIn(body), [{ game: 'fortunes-weave', key: 'card:abc' }]);
  assert.equal(splitRefs(body).some((p) => 'text' in p && p.text.includes('<pic')), false);
});

// In the box ------------------------------------------------------------------------------------------------------------

test('something is put between two lines, where the cursor was', () => {
  assert.deepEqual(placeMedia({ texts: ['one\ntwo\nthree'], media: [] }, 0, 1, 'P'), { texts: ['one', 'two\nthree'], media: ['P'] });
  assert.deepEqual(placeMedia({ texts: [''], media: [] }, 0, 0, 'P'), { texts: ['', ''], media: ['P'] });
  assert.deepEqual(placeMedia({ texts: ['a', 'b'], media: ['P'] }, 1, 1, 'Q'), { texts: ['a', 'b', ''], media: ['P', 'Q'] });
});

test('taking one out joins the words around it', () => {
  assert.deepEqual(takeMedia({ texts: ['one', 'two'], media: ['P'] }, 0), { texts: ['one\ntwo'], media: [] });
  assert.deepEqual(takeMedia({ texts: ['', 'two', ''], media: ['P', 'Q'] }, 0), { texts: ['two', ''], media: ['Q'] });
  assert.deepEqual(takeMedia({ texts: ['', ''], media: ['P'] }, 0), { texts: [''], media: [] });
});

test('moving one keeps every word and every other thing in order', () => {
  const d = { texts: ['one\ntwo', 'three', ''], media: ['P', 'Q'] };
  // Up a line.
  assert.deepEqual(moveMedia(d, 0, 0, 1), { texts: ['one', 'two\nthree', ''], media: ['P', 'Q'] });
  // To the very top, and past the other to the end.
  assert.deepEqual(moveMedia(d, 0, 0, 0), { texts: ['', 'one\ntwo\nthree', ''], media: ['P', 'Q'] });
  assert.deepEqual(moveMedia(d, 0, 2, 0), { texts: ['one\ntwo\nthree', '', ''], media: ['Q', 'P'] });
  // The second above the first.
  assert.deepEqual(moveMedia(d, 1, 0, 2), { texts: ['one\ntwo', '', 'three'], media: ['Q', 'P'] });
  // Dropped where it is: nothing changes.
  assert.equal(moveMedia(d, 0, 0, 2), d);
  assert.equal(moveMedia(d, 0, 1, 0), d);
  assert.equal(moveMedia(d, 1, 2, 0), d);
});

test('the keys move it one place at a time, and stop at the ends', () => {
  let d: { texts: string[]; media: string[] } = { texts: ['one\ntwo', ''], media: ['P'] };
  assert.deepEqual(slotsOf(d.texts), [[0, 0], [0, 1], [0, 2], [1, 0]]);
  d = stepMedia(d, 0, -1);
  assert.deepEqual(d, { texts: ['one', 'two'], media: ['P'] });
  d = stepMedia(d, 0, -1);
  assert.deepEqual(d, { texts: ['', 'one\ntwo'], media: ['P'] });
  assert.equal(stepMedia(d, 0, -1), d);
  d = stepMedia(stepMedia(d, 0, 1), 0, 1);
  assert.deepEqual(d, { texts: ['one\ntwo', ''], media: ['P'] });
  assert.equal(stepMedia(d, 0, 1), d);
  // Past another one.
  assert.deepEqual(stepMedia({ texts: ['', '', ''], media: ['P', 'Q'] }, 0, 1), { texts: ['', '', ''], media: ['Q', 'P'] });
});

test('changing a sent message: its pictures keep their numbers, wherever they are moved', () => {
  // Still under the words, in their order: the old way.
  assert.equal(buildBody([{ text: 'words' }, { picture: 0 }, { picture: 1 }], true).body, 'words');
  // Swapped, or one moved up: placed, by the numbers they were attached with.
  assert.equal(buildBody([{ text: 'words' }, { picture: 1 }, { picture: 0 }], true).body, 'words\n<pic:2>\n<pic:1>');
  assert.equal(buildBody([{ picture: 1 }, { text: 'words' }, { picture: 0 }], true).body, '<pic:2>\nwords\n<pic:1>');
});
