import assert from 'node:assert/strict';
import { test } from 'node:test';
import { asVisitor } from './plain-read.ts';

const URL_ = 'https://x.supabase.co/rest/v1/games?select=id';
const ours = (more: Record<string, string> = {}) => new Headers({ apikey: 'pub', authorization: 'Bearer pub', 'x-client-info': 'supabase-ssr', 'accept-profile': 'public', ...more });

test('a signed-out read goes plain, with the key in its address', () => {
  assert.deepEqual(asVisitor(URL_, ours(), 'pub'), { url: `${URL_}&apikey=pub`, headers: {} });
  assert.equal(asVisitor('https://x.supabase.co/rest/v1/games', ours(), 'pub')?.url, 'https://x.supabase.co/rest/v1/games?apikey=pub');
});

test('asking for one row still says so', () => {
  assert.deepEqual(asVisitor(URL_, ours({ accept: 'application/vnd.pgrst.object+json' }), 'pub')?.headers, { accept: 'application/vnd.pgrst.object+json' });
});

test('someone signed in keeps their own sign-in, and never has it in an address', () => {
  assert.equal(asVisitor(URL_, ours({ authorization: 'Bearer their.own.token' }), 'pub'), null);
});

test('a read that asks for more than an address can say goes as it is', () => {
  assert.equal(asVisitor(URL_, ours({ prefer: 'count=exact' }), 'pub'), null);
  assert.equal(asVisitor(URL_, ours({ range: '0-9' }), 'pub'), null);
  assert.equal(asVisitor(URL_, ours({ 'accept-profile': 'other' }), 'pub'), null);
  assert.equal(asVisitor('https://x.supabase.co/auth/v1/user', ours(), 'pub'), null);
});
