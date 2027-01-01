import { mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { catchUp } from './catch-up.ts';

function setUp(t: { after: (fn: () => void) => void }) {
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_000_000 });
  t.after(() => mock.timers.reset());
  const doc = Object.assign(new EventTarget(), { visibilityState: 'visible' as DocumentVisibilityState }), win = new EventTarget();
  let reads = 0;
  const line = catchUp(() => { reads++; }, { doc, win, now: Date.now } as unknown as Parameters<typeof catchUp>[1]);
  const pass = (ms: number) => mock.timers.tick(ms);
  const show = (to: DocumentVisibilityState) => { doc.visibilityState = to; doc.dispatchEvent(new Event('visibilitychange')); };
  return { line, pass, show, online: () => win.dispatchEvent(new Event('online')), reads: () => { pass(4_000); const n = reads; reads = 0; return n; } };
}

test('a page opening on a good line asks nothing more, nor does a quick look away', (t) => {
  const { line, pass, show, reads } = setUp(t);
  line.heard('SUBSCRIBED');
  assert.equal(reads(), 0);
  show('hidden'); pass(20_000); show('visible');
  assert.equal(reads(), 0);
});

test('a line that drops and comes back is caught up once', (t) => {
  const { line, reads } = setUp(t);
  line.heard('SUBSCRIBED');
  line.heard('CHANNEL_ERROR');
  assert.equal(reads(), 0);
  line.heard('SUBSCRIBED');
  assert.equal(reads(), 1);
});

test('waking: the page, the network and the line all at once are one read', (t) => {
  const { line, pass, show, online, reads } = setUp(t);
  line.heard('SUBSCRIBED');
  show('hidden'); pass(600_000); show('visible'); online(); line.heard('SUBSCRIBED');
  assert.equal(reads(), 1);
});

test('a line back later than the page is read for again: more may have been said between', (t) => {
  const { line, pass, show, reads } = setUp(t);
  line.heard('SUBSCRIBED');
  show('hidden'); pass(600_000); show('visible'); pass(1_000); line.heard('SUBSCRIBED');
  assert.equal(reads(), 2);
});

test('a hidden tab waits until it is seen', (t) => {
  const { line, pass, show, reads } = setUp(t);
  line.heard('SUBSCRIBED');
  show('hidden'); pass(2_000); line.heard('SUBSCRIBED');
  assert.equal(reads(), 0);
  show('visible');
  assert.equal(reads(), 1);
});

test('a line that first joins late is caught up; one put away asks nothing', (t) => {
  const { line, pass, online, reads } = setUp(t);
  pass(9_000); line.heard('SUBSCRIBED');
  assert.equal(reads(), 1);
  line.stop(); online();
  assert.equal(reads(), 0);
});
