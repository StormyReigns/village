import test from 'node:test';
import assert from 'node:assert/strict';
import { checkPush, pushLines, type PushTrouble } from './push-check.ts';

const TOKEN = 'a'.repeat(68), HOOK = `https://discord.com/api/webhooks/${'1'.repeat(18)}/${TOKEN}`;

test('no link, a wrong one, and one that works', async () => {
  const asked: [string, string | undefined][] = [];
  const ask = (async (url: string, i?: RequestInit) => { asked.push([url, i?.method]); return Response.json({ token: TOKEN }); }) as typeof fetch;
  for (const none of [undefined, '', '  ']) assert.equal(await checkPush(none, ask), 'off');
  for (const wrong of ['https://discord.gg/abc', 'https://evil.example/api/webhooks/1/x', 'not a link']) assert.equal(await checkPush(wrong, ask), 'wrong');
  assert.deepEqual(asked, [], 'only a Discord webhook is ever asked');
  assert.equal(await checkPush(` ${HOOK} `, ask), null);
  assert.deepEqual(asked, [[HOOK, undefined]], 'a plain read, which posts nothing');
});

test('one Discord refuses, and Discord out of reach', async () => {
  const answers = (status: number) => (async () => new Response(null, { status })) as typeof fetch;
  assert.equal(await checkPush(HOOK, answers(404)), 404);
  assert.equal(await checkPush(HOOK, answers(429)), 429);
  assert.equal(await checkPush(HOOK, (async () => { throw new Error(HOOK); }) as typeof fetch), 'away');
});

test('a line for each that is wrong, none when both work, and never the link', () => {
  assert.deepEqual(pushLines({ errors: null, reports: null }), []);
  assert.deepEqual(pushLines({ errors: 'off', reports: null }), ['Phone alerts for errors are off: the site has no Discord link (ERRORS_DISCORD_WEBHOOK).']);
  assert.deepEqual(pushLines({ errors: null, reports: 'wrong' }), ['Phone alerts for serious reports are off: the link isn’t a Discord webhook (REPORTS_DISCORD_WEBHOOK).']);
  assert.match(pushLines({ errors: 404, reports: null })[0], /are off: Discord doesn’t know the link any more \(404, /);
  for (const t of [429, 503, 'away'] as PushTrouble[]) assert.match(pushLines({ errors: t, reports: null })[0], /^Phone alerts for errors may not arrive: Discord /);
  assert.equal(pushLines({ errors: 'off', reports: 'off' }).length, 2);
});
