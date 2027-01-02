import test from 'node:test';
import assert from 'node:assert/strict';
import { OOPS_MAX, oopsOf, readOops, sameOops, tidyLine, tidyPath, tidyStack, type Oops } from './oops.ts';
import { CAPS, noCounts, sendOops, take, visitorMay, words } from './oops-send.ts';

const HOOK = `https://discord.com/api/webhooks/123456789012345678/${'t'.repeat(68)}`;
const one = (o: Partial<Oops> = {}): Oops => ({ name: 'TypeError', line: 'x is not a function', stack: 'go src/a.js:1:2', path: '/forums', build: '', ...o });

test("a page's path says where, never who or what was asked", () => {
  assert.equal(tidyPath('/g/hades/items/iron-sword?e=x&q=my+secret#y'), '/g/hades/items/iron-sword');
  assert.equal(tidyPath('/u/juniper'), '/u/…');
  assert.equal(tidyPath('/g/hades/plans/junipers-team'), '/g/hades/plans/…');
  assert.equal(tidyPath('/embed/tiers/../tiers/mine'), '/embed/tiers/…/tiers/…');
  assert.equal(tidyPath('/x/0b0f7f0e-1111-4222-8333-444455556666'), '/x/…');
  assert.equal(tidyPath('/`@everyone`'), '/everyone');
  assert.equal(tidyPath('?a=b'), '/');
  assert.ok(tidyPath('/' + 'a'.repeat(999)).length <= OOPS_MAX.path);
});
test("an error's line keeps the code's words and loses a person's", () => {
  assert.equal(tidyLine("Cannot read properties of undefined (reading 'name')"), "Cannot read properties of undefined (reading 'name')");
  assert.equal(tidyLine(`Unexpected token 'h', "hey it's me"... is not valid JSON`), 'Unexpected token "…" is not valid JSON');
  assert.equal(tidyLine('Unexpected token x, "{"said":"see you there" x}" is not valid JSON'), 'Unexpected token x, "…" is not valid JSON');
  assert.equal(tidyLine('duplicate key value violates unique constraint "profiles_username_key"'), "duplicate key value violates unique constraint 'profiles_username_key'");
  assert.equal(tidyLine('Key (username)=(juniper) already exists'), 'Key (username)=(…) already exists');
  assert.equal(tidyLine('no mail to someone+a@example.com today'), 'no mail to [email] today');
  assert.equal(tidyLine('Minified React error #418; visit https://react.dev/errors/418?args[]=hello for more'), 'Minified React error #418; visit [link] for more');
  assert.equal(tidyLine("Hydration failed\n+ what somebody wrote"), 'Hydration failed');
  assert.equal(tidyLine("It couldn't load the games' list"), "It couldn't load the games' list");
  assert.equal(tidyLine('Unexpected "the boys\' room" here'), 'Unexpected "…" here', 'only its own kind closes a quote');
  assert.equal(tidyLine("got 'say \"hi\" now' and `it's \"x\" ok` and “a 'b' c” and ‘d \"e\" f’ too"), 'got "…" and "…" and "…" and "…" too');
  assert.equal(tidyLine('never closed: "what they typed'), 'never closed: "…"');
  assert.equal(tidyLine('reading "two words"'), 'reading "…"', 'words after "reading" are not the code\'s');
});
test('the stack is its top, without addresses or folders', () => {
  assert.equal(tidyStack('TypeError: secret\n    at Row (https://village.example/_next/static/chunks/a1.js?dpl=x:1:20)\n    at C:\\Users\\someone\\src\\lib\\b.ts:3:4\n    at new Promise (<anonymous>)'), 'Row chunks/a1.js:1:20\nlib/b.ts:3:4');
  assert.equal(tidyStack('go@https://village.example/_next/static/chunks/a1.js:1:20\n@https://v.example/x/b.js:2:3'), 'go chunks/a1.js:1:20\nx/b.js:2:3');
  assert.equal(tidyStack('at a (/x/y.js:1:1)\n'.repeat(20)).split('\n').length, 4);
});
test('a very long error is read only so far, and quickly', () => {
  for (const long of ['a'.repeat(100_000), 'a.'.repeat(50_000), '"'.repeat(100_000), 'ab:/'.repeat(25_000)]) {
    const from = performance.now(), o = oopsOf({ name: 'Error', message: long, stack: `at ${long}` }, '/', '')!;
    assert.ok(performance.now() - from < 200, `${Math.round(performance.now() - from)} ms`);
    assert.ok(o.line.length <= OOPS_MAX.line && o.stack.length <= OOPS_MAX.stack);
  }
});
test("what isn't ours to mend is nothing", () => {
  const err = (name: string, message: string, stack = '') => oopsOf({ name, message, stack }, '/', '');
  for (const [n, m] of [['AbortError', 'x'], ['TypeError', 'Failed to fetch'], ['TypeError', 'Load failed'], ['Error', 'ResizeObserver loop completed with undelivered notifications.'], ['Error', 'Script error.'], ['Error', 'The operation was aborted.'], ['Error', 'aborted']]) assert.equal(err(n, m), null, m);
  assert.equal(err('TypeError', 'x', 'at a (chrome-extension://abc/x.js:1:1)'), null);
  assert.deepEqual(oopsOf('what somebody typed', '/me?x', 'abcdef0123456789'), { name: 'Error', line: 'It said nothing', stack: '', path: '/me', build: 'abcdef0' });
  assert.equal(err('<b>', 'x')?.name, 'Error');
});
test('only an Oops is read from a browser', () => {
  assert.deepEqual(readOops(one()), one());
  for (const bad of [null, [], 'x', {}, { ...one(), more: 'x' }, { ...one(), line: 1 }, { ...one(), line: 'x'.repeat(OOPS_MAX.line + 1) }, { ...one(), name: 'a b' }, { ...one(), build: 'see my site' }]) assert.equal(readOops(bad), null);
  assert.deepEqual(readOops(one({ line: 'mail a@b.co', stack: 'see https://bad.example `x` @everyone\ngo src/a.js:1:2', path: '/u/juniper?x' })), one({ line: 'mail [email]', path: '/u/…' }));
  const real = oopsOf(new TypeError('x is not a function'), '/forums', 'abcdef0')!;
  assert.deepEqual(readOops(JSON.parse(JSON.stringify(real))), real, 'what our own pages send comes through as it was');
});
test('a loop sends one in ten minutes, and says how many it held', () => {
  const c = noCounts();
  assert.deepEqual(take(c, one({ line: 'row 1' }), true, 0), { more: 0 });
  for (let i = 1; i < 1000; i++) assert.equal(take(c, one({ line: `row ${i}`, path: `/p${i}` }), true, i), null);
  assert.deepEqual(take(c, one({ line: 'row 7' }), true, CAPS.again), { more: 999 });
});
test('thirty an hour at most, and the browser leaves room for the server', () => {
  const c = noCounts(), word = (i: number) => String.fromCharCode(97 + (i % 26)).repeat(1 + Math.floor(i / 26));
  const go = (n: number, browser: boolean, at: number) => Array.from({ length: n }, (_, i) => take(c, one({ line: word(i) }), browser, at)).filter(Boolean).length;
  assert.equal(go(100, true, 0), CAPS.browser);
  assert.equal(go(100, false, 1), CAPS.hour - CAPS.browser);
  assert.equal(go(100, false, 59 * 60_000), 0);
  assert.equal(go(100, false, 61 * 60_000), CAPS.hour);
  for (let i = 0; i < 2000; i++) take(c, one({ name: 'E' + word(i) }), false, (100 + i * 3) * 60_000);
  assert.ok(c.seen.size <= CAPS.kept);
});
test('one visitor sends a few', () => {
  const c = noCounts();
  assert.equal(Array.from({ length: 50 }, () => visitorMay(c, 'a', 0)).filter(Boolean).length, CAPS.visitor);
  assert.equal(visitorMay(c, 'b', 0), true);
  assert.equal(visitorMay(c, 'a', CAPS.again), true);
});
test('kept: the database decides, a loop asks it once a minute, and without it this server counts', async () => {
  const counts = noCounts(), asked: [string, boolean, number, string][] = [], sent: string[] = [], quiet = console.error;
  const post = (async (_: string, i: RequestInit) => { sent.push((JSON.parse(String(i.body)) as { content: string }).content); return new Response(null, { status: 204 }); }) as typeof fetch;
  let says: number | null | Error = 4;
  const keep = async (o: Oops, browser: boolean, times: number) => { asked.push([o.line, browser, times, o.build]); if (says instanceof Error) throw says; return says; };
  const go = (o: Oops, now: number, hook: string | undefined = HOOK, browser = false) => sendOops(o, browser, { hook, keep, deploy: 'abc1234', counts, post, now });
  console.error = () => {};
  try {
    assert.equal(await go(one({ line: 'row 1' }), 0), true);
    assert.match(sent[0], /4 more like it/);
    for (let i = 1; i < 500; i++) assert.equal(await go(one({ line: `row ${i}` }), i), false);
    says = null;
    assert.equal(await go(one({ line: 'row 7' }), CAPS.write), false);
    assert.deepEqual(asked, [['row 1', false, 1, 'abc1234'], ['row 7', false, 500, 'abc1234']]);
    says = 0;
    assert.equal(await sendOops(one({ line: 'y' }), true, { hook: undefined, keep, deploy: '', counts, post, now: CAPS.write }), false, 'kept with no channel');
    assert.equal(asked.length, 3);
    says = new Error('x');
    assert.equal(await go(one({ line: 'z' }), CAPS.write + 1), true, "it can't be asked: this server's own count");
    assert.equal(await go(one({ line: 'w' }), CAPS.write + 2), true);
    assert.equal(asked.length, 4, 'and it is left alone for a minute');
    says = null;
    for (let i = 0; i < 200; i++) await go(one({ line: 'q'.repeat(i + 1) }), 10 * CAPS.write);
    assert.equal(asked.length, 4 + CAPS.writes);
    asked.length = 0;
    for (const browser of [true, false]) for (let i = 0; i < 200; i++) await go(one({ line: 'u'.repeat(i + 1) }), 20 * CAPS.write, HOOK, browser);
    assert.deepEqual([asked.filter((a) => a[1]).length, asked.filter((a) => !a[1]).length], [CAPS.browserWrites, CAPS.writes - CAPS.browserWrites], "a flood from browsers leaves the server's own room");
  } finally { console.error = quiet; }
});
test('with no channel on the live site, the log says so once', async () => {
  const quiet = console.error, said: string[] = [], keep = async () => 0;
  console.error = (...a) => { said.push(a.join(' ')); };
  try {
    const to = { hook: undefined, deploy: '', counts: noCounts(), now: 0 };
    // A preview or this PC keeps none, and misses no channel.
    await sendOops(one(), false, to);
    assert.deepEqual(said, []);
    for (const line of ['a', 'b', 'c']) await sendOops(one({ line }), false, { ...to, keep });
    assert.deepEqual(said, ["Errors aren't sent to Discord: ERRORS_DISCORD_WEBHOOK is missing on this server."]);
  } finally { console.error = quiet; }
});
test('sending: nothing without an address, no mentions, and quiet when Discord says no', async () => {
  const sent: { url: string; body: Record<string, unknown> }[] = [], quiet = console.error, said: string[] = [];
  let status = 204;
  const post = (async (url: string, i: RequestInit) => { sent.push({ url, body: JSON.parse(String(i.body)) }); return new Response(null, { status }); }) as typeof fetch;
  console.error = (...a) => { said.push(a.join(' ')); };
  try {
    const counts = noCounts(), to = { hook: HOOK, deploy: 'abc1234', counts, post, now: 0 };
    assert.equal(await sendOops(one(), true, { ...to, hook: undefined }), false);
    assert.equal(await sendOops(one(), true, { ...to, hook: 'https://evil.example/api/webhooks/1/x' }), false);
    assert.equal(await sendOops(null, true, to), false);
    assert.equal(sent.length, 0);
    assert.equal(await sendOops(one({ line: 'a `b` @everyone' }), true, to), true);
    assert.deepEqual(sent[0].body.allowed_mentions, { parse: [] });
    assert.equal(sent[0].body.content, "**In a browser** · `/forums`\n```\nTypeError: a 'b' @everyone\ngo src/a.js:1:2\n```\ndeploy abc1234");
    status = 429;
    assert.equal(await sendOops(one({ line: 'b' }), true, to), false);
    assert.equal(await sendOops(one({ line: 'c' }), false, to), false);
    assert.equal(sent.length, 2, 'no more asked for a while');
    assert.equal(await sendOops(one({ line: 'd' }), false, { ...to, now: CAPS.again, post: (async () => { throw new Error(HOOK); }) as typeof fetch }), false);
    assert.ok(!said.join().includes('webhooks/'), 'the address is never logged');
  } finally { console.error = quiet; }
  assert.ok(words(one({ line: 'x'.repeat(5000) }), false, '', 3).length <= 1900);
  assert.notEqual(sameOops(one()), sameOops(one({ line: 'y' })));
});
