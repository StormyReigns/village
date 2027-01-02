import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { seriousWords, tellOfSerious, type Waiting } from './serious.ts';

const HOOK = `https://discord.com/api/webhooks/${'1'.repeat(18)}/${'a'.repeat(68)}`;
const r = (flag_id: number, reason: string): Waiting => ({ flag_id, reason });

test('a serious report is one line: that it waits, why, and where', () => {
  assert.match(seriousWords([r(1, 'threat')]), /^A serious report is waiting: \*\*Threat or harassment\*\* · https:\/\/[^ ]+\/staff$/);
  assert.match(seriousWords([r(1, 'private'), r(2, 'threat'), r(3, 'private')]), /^3 serious reports are waiting: \*\*Threat or harassment, Private information \(2\)\*\* · /);
});

test('told once it is sent, tried twice, and never says the address', async () => {
  const told: number[][] = [], sent: string[] = [], said: string[] = [], real = console.error;
  let status = [204], list = [r(7, 'child')], claims = 0;
  const desk = { claim: async () => { claims++; return list; }, told: async (ids: number[]) => { told.push(ids); } };
  const post = (async (_: string, i: RequestInit) => { sent.push(String(i.body)); const s = status.shift()!; if (!s) throw new Error(HOOK); return new Response(null, { status: s }); }) as typeof fetch;
  const go = (hook: string | undefined = HOOK) => tellOfSerious({ hook, desk, post, wait: 0 });
  console.error = (...a) => { said.push(a.join(' ')); };
  try {
    assert.equal(await tellOfSerious({ hook: undefined, desk, post }), 0);
    assert.equal(await tellOfSerious({ hook: ' ', desk, post }), 0);
    assert.deepEqual(said, ["Serious reports aren't told: REPORTS_DISCORD_WEBHOOK is missing on this server."], 'said once');
    assert.equal(await go('https://evil.example/x'), 0);
    assert.equal(claims, 0, 'without a channel none is taken');
    assert.equal(await go(), 1);
    assert.deepEqual(told, [[7]]);
    assert.deepEqual(JSON.parse(sent[0]).allowed_mentions, { parse: [] });
    status = [500, 204];
    assert.equal(await go(), 1);
    status = [0, 404];
    assert.equal(await go(), 0);
    assert.equal(told.length, 2, "one that couldn't be sent isn't marked");
    list = [];
    assert.equal(await go(), 0);
    assert.equal(sent.length, 5);
    assert.ok(said.length && !said.join().includes('webhooks/'));
  } finally { console.error = real; }
});

test('every place a report is sent from calls the staff', () => {
  const src = new URL('../', import.meta.url), sends = /from\('flags'\)\.insert\(/g;
  const files = (readdirSync(src, { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f) && !f.endsWith('.test.ts')).map((f) => f.replaceAll('\\', '/'));
  const found = files.flatMap((f) => { const code = readFileSync(new URL(encodeURI(f), src), 'utf8'), n = code.match(sends)?.length ?? 0; return n ? [{ f, n, calls: code.match(/callStaff\(reason\)/g)?.length ?? 0 }] : []; });
  assert.ok(found.length >= 7);
  for (const { f, n, calls } of found) assert.equal(calls, n, f);
});
