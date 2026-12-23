// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COMMAND_BUTTONS, COMMANDS, commandsFor, typedCommand, type CommandChat } from './chat-commands.ts';

const off = { on: false };
const names = (c: CommandChat, typed?: string) => commandsFor(c, typed).map((x) => x.name);
const units = { page: 'units', id: 'units', title: 'Units' };

test('only what fits the chat is offered', () => {
  const game = { scope: 'game', game: 'oot' } as const;
  assert.deepEqual(names({ place: game, block: units, entry: 'Eshmel', buttons: { reply: off, entry: off, follow: off, chats: off } }),
    ['reply', 'entry', 'follow', 'chats', 'help', 'story', 'builds', 'feedback']);
  // A post isn't about a Block, and an empty chat has nothing to reply to.
  assert.deepEqual(names({ place: game, buttons: { follow: off } }), ['follow', 'help', 'story', 'builds']);
  assert.deepEqual(names({ place: { scope: 'site' }, buttons: {} }), ['post', 'idea']);
  assert.deepEqual(names({ place: { scope: 'talk' }, buttons: { chats: off } }), ['chats', 'idea', 'bug']);
});

test('typing narrows it, and only a lone word after a first "/" is a shortcut', () => {
  assert.deepEqual(names({ place: { scope: 'game', game: 'oot' }, buttons: { follow: off } }, 'fo'), ['follow']);
  assert.equal(typedCommand('/'), '');
  assert.equal(typedCommand('/Fo'), 'fo');
  for (const t of ['', 'a /fo', '/follow me', ' /fo', '/fo\n']) assert.equal(typedCommand(t), null);
});

test('each does what one button does, and goes where it goes', () => {
  for (const c of COMMANDS) {
    assert.ok(c.button);
    assert.equal(Boolean(c.press) !== Boolean(c.go), true, c.name);
    if (c.press) assert.ok(COMMAND_BUTTONS.some((b) => b.button === c.press));
  }
  const at: CommandChat = { place: { scope: 'game', game: 'oot' }, block: units, buttons: {} };
  const go = (name: string) => commandsFor(at, name)[0].go!(at);
  assert.equal(go('help'), '/g/oot/forum?topic=help&new=1');
  assert.equal(go('feedback'), '/talk?topic=blocks&about=oot/units/units');
});

test('follow says what it will do', () => {
  const at = (on: boolean): CommandChat => ({ place: { scope: 'site' }, buttons: { follow: { on } } });
  assert.match(commandsFor(at(false), 'follow')[0].says(at(false)), /^Follow/);
  assert.match(commandsFor(at(true), 'follow')[0].says(at(true)), /^Stop/);
});
