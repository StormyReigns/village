// Run with: npm test
// Chat data helpers (Build 25, 20261222000000_chat_data.sql): what they send the database, and how they read its answers
// and errors. The database's own rules are checked in supabase/tests/chat-data-check.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addTopic, canNameTopic, chatError, followChat, gamePlace, isPostThread, listTopics, markChatRead, markMentionsRead,
  myChatCounts, myChats, placeArgs, placeOf, postChatMessage, postThread, SITE, TALK, topicKey, type ChatDb,
} from './chat-data.ts';

type Answer = { data: unknown; error: { message: string } | null };

/** A stand-in for the Supabase client: records every call and answers with `answer`. */
function fakeDb(answer: Answer) {
  const calls: { fn: string; args: unknown[] }[] = [];
  const chain: Record<string, unknown> = {};
  for (const fn of ['select', 'eq', 'or', 'is', 'order', 'insert', 'single']) {
    chain[fn] = (...args: unknown[]) => { calls.push({ fn, args }); return chain; };
  }
  chain.then = (resolve: (a: Answer) => unknown) => resolve(answer);
  const db = {
    from: (table: string) => { calls.push({ fn: 'from', args: [table] }); return chain; },
    rpc: (name: string, args?: unknown) => { calls.push({ fn: 'rpc', args: [name, args] }); return Promise.resolve(answer); },
  } as unknown as ChatDb;
  return { db, calls };
}

test('places become the database\'s scope and game, and come back the same', () => {
  assert.deepEqual(placeArgs(gamePlace('fw')), { p_scope: 'game', p_game: 'fw' });
  assert.deepEqual(placeArgs(SITE), { p_scope: 'site', p_game: null });
  assert.deepEqual(placeArgs(TALK), { p_scope: 'talk', p_game: null });
  assert.deepEqual(placeOf('game', 'fw'), gamePlace('fw'));
  assert.deepEqual(placeOf('talk', null), TALK);
  assert.equal(placeOf('game', null), null, 'a game chat with no game');
  assert.equal(placeOf('site', 'fw'), null, 'a site chat in a game');
  assert.equal(placeOf('elsewhere', null), null);
});

test('post threads are named after their first message', () => {
  assert.equal(postThread(42), 'post:42');
  assert.ok(isPostThread('post:42'));
  assert.ok(!isPostThread('card:1b2c'));
  assert.ok(!isPostThread(null));
});

test('topic keys follow the database\'s rule', () => {
  assert.equal(topicKey('Show and tell'), 'show-and-tell');
  assert.equal(topicKey('  Bugs!  '), 'bugs');
  assert.equal(topicKey('Café talk'), 'cafe-talk');
  assert.match(topicKey('A very long topic name that goes on and on'), /^[a-z0-9-]{2,24}$/);
  assert.ok(!topicKey('A very long topic name that goes on and on').endsWith('-'));
  assert.ok(canNameTopic('Ideas'));
  assert.ok(!canNameTopic('!'));
  assert.ok(!canNameTopic('x'.repeat(41)));
});

test('errors come back in plain words', () => {
  assert.equal(chatError('Slow down a little: 200 follows an hour at most.'), 'Slow down a little: 200 follows an hour at most.');
  assert.equal(chatError('permission denied for function follow_chat_thread'), 'Sign in first.');
  assert.equal(chatError('new row violates check constraint "chat_messages_scope_check"'), "That place isn't here.");
  assert.equal(chatError("That chat isn't here."), "That chat isn't here.");
});

test('following sends the place, the thread and on or off', async () => {
  const { db, calls } = fakeDb({ data: null, error: null });
  assert.deepEqual(await followChat(db, { place: SITE, thread: 'post:7' }, true), { ok: true, data: null });
  assert.deepEqual(calls[0], { fn: 'rpc', args: ['follow_chat_thread', { p_scope: 'site', p_game: null, p_thread: 'post:7', p_follow: true }] });
});

test('every database error is checked, never thrown', async () => {
  const { db } = fakeDb({ data: null, error: { message: 'Slow down a little: 200 follows an hour at most.' } });
  assert.deepEqual(await followChat(db, { place: SITE, thread: 'post:7' }, false), { ok: false, error: 'Slow down a little: 200 follows an hour at most.' });
  assert.equal((await markChatRead(db, { place: TALK, thread: null }, 3)).ok, false);
  assert.equal((await markMentionsRead(db)).ok, false);
  assert.equal((await myChatCounts(db)).ok, false);
  assert.equal((await myChats(db)).ok, false);
  assert.equal((await listTopics(db, SITE)).ok, false);
  assert.equal((await addTopic(db, SITE, 'Memes')).ok, false);
  assert.equal((await postChatMessage(db, { place: SITE, authorId: 'a', body: 'Hi' })).ok, false);
});

test('marking read sends a whole message id and refuses nonsense', async () => {
  const { db, calls } = fakeDb({ data: null, error: null });
  assert.equal((await markChatRead(db, { place: gamePlace('fw'), thread: 'card:1' }, 12.7)).ok, true);
  assert.deepEqual(calls[0].args[1], { p_scope: 'game', p_game: 'fw', p_thread: 'card:1', p_upto: 12 });
  assert.deepEqual(await markChatRead(db, { place: SITE, thread: null }, -1), { ok: false, error: 'Say which message was read.' });
  assert.equal(calls.length, 1, 'nothing sent for a bad id');
});

test('the badge reads the counts, numbers or not', async () => {
  const { db } = fakeDb({ data: [{ threads: '2', mentions: 1, total: 3 }], error: null });
  assert.deepEqual(await myChatCounts(db), { ok: true, data: { threads: 2, mentions: 1, total: 3 } });
});

test('your chats come back placed, and anything unplaceable is left out', async () => {
  const { db, calls } = fakeDb({
    data: [
      { scope: 'site', game_id: null, thread_key: 'post:9', follow: 'auto', posted: true, last_read_id: '9', unread: 2, last_id: '11', last_at: '2026-12-22T10:00:00Z' },
      { scope: 'game', game_id: 'fw', thread_key: null, follow: null, posted: true, last_read_id: 4, unread: 0, last_id: null, last_at: null },
      { scope: 'game', game_id: null, thread_key: null, follow: null, posted: true, last_read_id: 0, unread: 0, last_id: null, last_at: null },
    ],
    error: null,
  });
  const r = await myChats(db, 20);
  assert.deepEqual(calls[0].args, ['my_chats', { max_rows: 20 }]);
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(r.data.length, 2);
  assert.deepEqual(r.data[0], {
    ref: { place: SITE, thread: 'post:9' }, follow: 'auto', following: true, posted: true, lastReadId: 9, unread: 2, lastId: 11, lastAt: '2026-12-22T10:00:00Z',
  });
  assert.equal(r.data[1].following, false);
  assert.deepEqual(r.data[1].ref, { place: gamePlace('fw'), thread: null });
});

test('topics for a game include every game\'s, marked as such', async () => {
  const { db, calls } = fakeDb({
    data: [
      { id: 't1', scope: 'game', game_id: null, key: 'help', name: 'Help', position: 1 },
      { id: 't2', scope: 'game', game_id: 'fw', key: 'lore', name: 'Lore', position: 4 },
    ],
    error: null,
  });
  const r = await listTopics(db, gamePlace('fw'));
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.deepEqual(r.data.map((t) => [t.key, t.everyGame, t.place]), [['help', true, gamePlace('fw')], ['lore', false, gamePlace('fw')]]);
  assert.ok(calls.some((c) => c.fn === 'or' && c.args[0] === 'game_id.is.null,game_id.eq.fw'));
});

test('adding a topic sends its key and name; every game drops the game', async () => {
  const { db, calls } = fakeDb({ data: 'new-id', error: null });
  assert.deepEqual(await addTopic(db, gamePlace('fw'), ' Show and tell '), { ok: true, data: 'new-id' });
  assert.deepEqual(calls[0].args[1], { p_scope: 'game', p_game: 'fw', p_key: 'show-and-tell', p_name: 'Show and tell' });
  await addTopic(db, gamePlace('fw'), 'Memes', { everyGame: true });
  assert.equal((calls[1].args[1] as { p_game: string | null }).p_game, null);
  assert.deepEqual(await addTopic(db, SITE, '!'), { ok: false, error: 'Give the topic a name of 2 to 40 letters.' });
});

test('posting outside a game sends the place, and a post can\'t also name a thread', async () => {
  const { db, calls } = fakeDb({ data: { id: 31, thread_key: 'post:31' }, error: null });
  const r = await postChatMessage(db, { place: TALK, authorId: 'me', body: '  Ties in tier lists?  ', topicId: 'blocks-id' });
  assert.deepEqual(r, { ok: true, data: { id: 31, threadKey: 'post:31' } });
  const insert = calls.find((c) => c.fn === 'insert');
  assert.deepEqual(insert?.args[0], { scope: 'talk', game_id: null, author_id: 'me', body: 'Ties in tier lists?', topic_id: 'blocks-id', thread_key: null, reply_to: null, spoiler: false });
  assert.deepEqual(await postChatMessage(db, { place: SITE, authorId: 'me', body: 'x', topicId: 't', thread: 'post:1' }), { ok: false, error: 'A post starts its own thread.' });
  assert.deepEqual(await postChatMessage(db, { place: SITE, authorId: 'me', body: '   ' }), { ok: false, error: 'Write something first.' });
});
