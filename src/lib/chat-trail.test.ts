import { test } from 'node:test';
import assert from 'node:assert/strict';
import { around, chatId, isPage, listId, pageId, stepTo, type Stop } from './chat-trail.ts';

const stop = (key: string, id: string): Stop => ({ key, id, label: id, href: `/${key}` });

test('the way back goes from one stop to the next, past steps that are only a sheet', () => {
  const stops = [stop('a', 'site'), stop('c', 'entry'), stop('d', 'other')];
  const t = around(['a', 'menu', 'c', 'sheet', 'd'], stops, 'c');
  assert.equal(t.prev?.key, 'a');
  assert.equal(t.next?.key, 'd');
});

test('steps within one chat count as one, going to the nearest step of the other chat', () => {
  const stops = [stop('a', 'site'), stop('b', 'site'), stop('c', 'entry'), stop('d', 'entry')];
  assert.equal(around(['a', 'b', 'c', 'd'], stops, 'd').prev?.key, 'b');
  assert.equal(around(['a', 'b', 'c', 'd'], stops, 'a').next?.key, 'c');
});

test('nothing before the first chat, and nothing ahead of the newest', () => {
  const stops = [stop('a', 'site'), stop('b', 'entry')];
  assert.equal(around(['a', 'b'], stops, 'a').prev, null);
  assert.equal(around(['a', 'b'], stops, 'b').next, null);
  assert.equal(around(['a', 'b'], stops, 'gone').here, null);
});

test('where the browser does not name its steps, a new jump drops what was ahead', () => {
  assert.deepEqual(stepTo([], null, 'a'), ['a']);
  assert.deepEqual(stepTo(['a', 'b', 'c'], 'a', 'd'), ['a', 'd']);
  assert.deepEqual(stepTo(['a', 'b', 'c'], 'c', 'a'), ['a', 'b', 'c']);
});

test('a page between two chats is a stop too; a sheet on it with the same address is not', () => {
  const units = pageId('/g/fw/units'), stops = [stop('a', 'site'), stop('b', units), stop('c', units), stop('d', 'entry')];
  assert.equal(around(['a', 'b', 'c', 'd'], stops, 'd').prev?.key, 'c');
  assert.equal(around(['a', 'b', 'c', 'd'], stops, 'c').prev?.key, 'a');
  assert.deepEqual([units, listId('/forum'), chatId('fw', 'post:1')].map(isPage), [true, false, false]);
});

test('the same Block in two games is two chats', () => {
  assert.notEqual(chatId('one', 'block:units'), chatId('two', 'block:units'));
  assert.notEqual(listId('/forum'), listId('/talk'));
});
