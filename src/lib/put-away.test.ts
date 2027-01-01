import { test } from 'node:test';
import assert from 'node:assert/strict';
import { picturesIn, settle, type HeldRow, type Places } from './put-away.ts';

const WHO = '11111111-1111-4111-8111-111111111111', OTHER = '22222222-2222-4222-8222-222222222222';
const pic = (n: number, who = WHO, folder = 'fw') => `${folder}/${who}/${n}0000000-0000-4000-8000-000000000000.webp`;
const row = (over: Partial<HeldRow> = {}): HeldRow => ({ id: 1, author_id: WHO, game_id: 'fw', attachments: [{ path: pic(1) }], poll: null, held_at: null, removed_at: null, ...over });
const T = '2027-01-01T00:00:00Z';

function places(m: HeldRow | null, over: { reported?: boolean; hidden?: HeldRow[]; kept?: string[] } = {}) {
  const moves: [string, boolean][] = [];
  const at: Places = {
    message: async () => m, reported: async () => over.reported ?? true, hidden: async () => over.hidden ?? [], kept: async () => over.kept ?? [],
    move: async (p, away) => { moves.push([p, away]); return true; },
  };
  return { at, moves };
}

test('a message that waits puts its pictures away, its poll’s too, and only its author’s own', async () => {
  const m = row({ held_at: T, removed_at: T, attachments: [{ path: pic(1) }, { path: pic(2, OTHER) }, { path: pic(3, WHO, 'oot') }, { path: 7 }], poll: { options: [{ image: { path: pic(4) } }, {}, { image: null }] } });
  assert.deepEqual(picturesIn(m), [pic(1), pic(4)]);
  const { at, moves } = places(m);
  assert.equal(await settle(1, at), 2);
  assert.deepEqual(moves, [[pic(1), true], [pic(4), true]]);
});

test('kept hidden after a serious report stays away; brought back comes back', async () => {
  const hidden = places(row({ removed_at: T }));
  await settle(1, hidden.at);
  assert.deepEqual(hidden.moves, [[pic(1), true]]);
  const back = places(row());
  await settle(1, back.at);
  assert.deepEqual(back.moves, [[pic(1), false]]);
});

test('a message never seriously reported, one without pictures and one that isn’t there are left alone', async () => {
  for (const [m, reported] of [[row(), false], [row({ removed_at: T }), false], [row({ attachments: null, held_at: T }), true], [null, true]] as const) {
    const { at, moves } = places(m, { reported });
    assert.equal(await settle(1, at), 0);
    assert.deepEqual(moves, []);
  }
});

test('a picture that another hidden message or a concern keeps out of sight doesn’t come back with this one', async () => {
  const two = row({ attachments: [{ path: pic(1) }, { path: pic(2) }, { path: pic(3) }] });
  const { at, moves } = places(two, { hidden: [row({ id: 2, removed_at: T })], kept: [`chat-images/${pic(2)}`] });
  await settle(1, at);
  assert.deepEqual(moves, [[pic(3), false]]);
});
