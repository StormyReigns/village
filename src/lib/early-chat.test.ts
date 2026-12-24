import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { earlyReads, earlyScript, readName, takeEarly, type Early } from './early-chat.ts';

const BASE = 'https://x.supabase.co';
/** Runs the page's script at an address and says what it asked. */
function run(path: string, search: string) {
  const window: { villageEarly?: Early[] } = {}, asked: string[] = [];
  vm.runInNewContext(earlyScript(BASE, 'k'), { window, location: { pathname: path, search }, URLSearchParams, performance, encodeURIComponent,
    fetch: (u: string) => { asked.push(u); return Promise.resolve({ ok: true, text: () => Promise.resolve('[]') }); } });
  return { window, asked };
}

test("the page's script asks exactly what earlyReads says", () => {
  for (const [path, search, n] of [['/forum', '?chat=post:225&msg=232', 1], ['/talk', '?chat=post:9', 1], ['/g/fortunes-weave/forum', '?chat=post:7', 1], ['/g/fortunes-weave/forum', '', 2],
    ['/forum', '?topic=general', 2], ['/talk', '', 2], ['/forum', '?msg=4', 0], ['/g/fortunes-weave/forum', '?chat=card:abc', 0], ['/g/fortunes-weave/units', '', 0], ['/forum', '?chat=post:1);drop', 0]] as const) {
    const { asked } = run(path, search);
    assert.deepEqual(asked.map(readName), earlyReads(BASE, path, search).map(readName), path + search);
    assert.equal(asked.length, n, path + search);
    for (const a of asked) assert.equal(new URL(a).searchParams.get('apikey'), 'k');
  }
});

test('an answer is handed out once, to the same question in any order', async () => {
  const { window } = run('/forum', '?chat=post:225');
  Object.defineProperty(globalThis, 'window', { configurable: true, value: window });
  const [url] = earlyReads(BASE, '/forum', '?chat=post:225');
  const u = new URL(url), turned = `${u.origin}${u.pathname}?${new URLSearchParams([...u.searchParams].reverse())}`;
  assert.equal(takeEarly(url.replace('225', '226')), null);
  assert.equal(await takeEarly(turned), '[]');
  assert.equal(takeEarly(turned), null);
});
