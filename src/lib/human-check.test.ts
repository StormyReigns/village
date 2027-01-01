import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addressOf, formArgs, lookAtCheck, reportArgs, takeForm, takeReport } from './human-check.ts';

const keys = { site: '1x00000000000000000000AA', secret: '1x0000000000000000000000000000000AA' };
const DEVICE = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const form = { name: 'Rita', email: 'rita@example.test', work: 'A drawing', place: 'A page', statement: 'Mine.', device: DEVICE, ref: 'chat-images/a', card: null, message: 7, token: 'tok' };
/** Cloudflare, saying this; what it was asked is kept. */
function cloudflare(says: unknown, asked: { url: string; body: Record<string, unknown> }[] = []) {
  return (async (url: string, init: RequestInit) => { asked.push({ url, body: JSON.parse(String(init.body)) }); if (says instanceof Error) throw says; return new Response(typeof says === 'string' ? says : JSON.stringify(says)); }) as unknown as typeof fetch;
}
const no = (...codes: string[]) => ({ success: false, 'error-codes': codes });
/** The database, saying this; what it was given is kept. */
function database(says: { data: unknown; error: { code?: string; message: string } | null } | Error = { data: { id: 1, blurred: true }, error: null }) {
  const given: ReturnType<typeof formArgs>[] = [];
  return { given, send: async (a: ReturnType<typeof formArgs>) => { given.push(a); if (says instanceof Error) throw says; return says; } };
}
const quiet = async <T>(run: () => Promise<T>) => { const was = console.error; const said: string[] = []; console.error = (...a) => { said.push(a.join(' ')); }; try { return [await run(), said.join('\n')] as const; } finally { console.error = was; } };

test('a check that went through: the form is sent as checked, with the address', async () => {
  const db = database(), asked: { url: string; body: Record<string, unknown> }[] = [];
  const got = await takeForm(form, '203.0.113.9', keys, db.send, cloudflare({ success: true }, asked));
  assert.deepEqual(got, { status: 200, body: { blurred: true } });
  assert.deepEqual(asked, [{ url: 'https://challenges.cloudflare.com/turnstile/v0/siteverify', body: { secret: keys.secret, response: 'tok' } }]);
  assert.deepEqual(db.given, [{ p_name: 'Rita', p_email: 'rita@example.test', p_work: 'A drawing', p_place: 'A page', p_statement: 'Mine.', p_device: DEVICE, p_ref: 'chat-images/a', p_card: null, p_message: 7, p_address: '203.0.113.9', p_checked: true }]);
});

test('no check, a bad one or a used one: refused in plain words, and the database never hears of it', async () => {
  for (const [token, says] of [[undefined, no('missing-input-response')], ['', { success: true }], ['x'.repeat(3000), { success: true }], [{ a: 1 }, { success: true }], ['bad', no('invalid-input-response')], ['used', no('timeout-or-duplicate')]] as const) {
    const db = database(), got = await takeForm({ ...form, token }, null, keys, db.send, cloudflare(says));
    assert.equal(got.status, 400);
    assert.match(JSON.stringify(got.body), /didn’t go through/);
    assert.equal(db.given.length, 0);
  }
});

test('Cloudflare can’t be asked, or a setting is missing: it goes to staff as unchecked, whatever the browser says', async () => {
  for (const [k, says] of [[keys, new Error('down')], [keys, 'not json'], [keys, null], [keys, no('internal-error')], [keys, no('invalid-input-secret')], [keys, no()], [{}, { success: true }], [{ site: keys.site }, { success: true }], [{ secret: keys.secret }, { success: true }], [{ site: ' ', secret: ' ' }, { success: true }]] as const) {
    const db = database({ data: { id: 1, blurred: false }, error: null });
    const [got, said] = await quiet(() => takeForm({ ...form, checked: true, p_checked: true }, null, k, db.send, cloudflare(says)));
    assert.deepEqual(got, { status: 200, body: { blurred: false } });
    assert.equal(db.given[0].p_checked, false);
    assert.ok(!said.includes(keys.secret) && !said.includes('rita'));
  }
});

test('without both settings Cloudflare isn’t asked', async () => {
  const asked: { url: string; body: Record<string, unknown> }[] = [];
  assert.equal(await lookAtCheck('tok', { site: keys.site }, cloudflare({ success: true }, asked)), 'unknown');
  assert.equal(asked.length, 0);
});

test('what the database says in plain words is passed on; anything else isn’t', async () => {
  const yes = cloudflare({ success: true });
  assert.deepEqual(await takeForm(form, null, keys, database({ data: null, error: { code: 'P0001', message: 'You’ve sent 5 forms today.' } }).send, yes), { status: 400, body: { error: 'You’ve sent 5 forms today.' } });
  for (const send of [database({ data: null, error: { code: '42501', message: 'permission denied for function' } }).send, database(new Error('secret place')).send, null]) {
    const [got, said] = await quiet(() => takeForm(form, null, keys, send, yes));
    assert.equal(got.status, 503);
    assert.doesNotMatch(JSON.stringify(got.body) + said, /permission|secret place/);
  }
});

test('odd input is no crash', async () => {
  for (const b of [null, undefined, 'x', 3, []]) assert.equal((await takeForm(b, null, keys, database().send, cloudflare({ success: true }))).status, 400);
  assert.deepEqual(formArgs({ name: 1, device: 'x', card: 'y', message: 1.5, ref: {} }, null, false), { p_name: null, p_email: null, p_work: null, p_place: null, p_statement: null, p_device: null, p_ref: null, p_card: null, p_message: null, p_address: null, p_checked: false });
  assert.equal(addressOf(new Headers({ 'x-forwarded-for': '203.0.113.9, 10.0.0.1' })), '203.0.113.9');
  assert.equal(addressOf(new Headers()), null);
});

test('a message reported without an account goes the same way, with only what a report has', async () => {
  const db = database({ data: null, error: null });
  const sent = { message: 12, reason: 'rude', note: 'Mean', email: '', device: form.device, token: form.token, statement: 'x', p_checked: false };
  assert.deepEqual(await takeReport(sent, '203.0.113.9', keys, db.send as never, cloudflare({ success: true })), { status: 200, body: { sent: true } });
  assert.deepEqual(reportArgs({ ...sent, message: '12' }, null, false).p_message, null);
  assert.deepEqual(Object.keys(reportArgs(sent, null, true)).sort(), ['p_address', 'p_checked', 'p_device', 'p_email', 'p_message', 'p_note', 'p_reason']);
});
