// Our own copy of the live site (scripts/backup.mjs, docs/backups.md): what it keeps, where it refuses to go, and what it says when it can't.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { connection, copiesIn, counted, differences, fileFor, hide, KEEP, nameFor, refusedPlace, tooOld } from '../../scripts/backup/parts.mjs';

const folder = mkdtempSync(join(tmpdir(), 'village-backup-'));
after(() => rmSync(folder, { recursive: true, force: true }));
const live = { VILLAGE_LIVE: 'yes', NEXT_PUBLIC_SUPABASE_URL: 'https://abc.supabase.co', SUPABASE_DB_URL: 'postgresql://postgres.abc:p%40ss-word@pooler.test:5432/postgres' };

test('the last 8 copies stay, and nothing else in the folder is ever removed', () => {
  assert.equal(KEEP, 8);
  const ten = Array.from({ length: 10 }, (_, i) => nameFor(new Date(2026, 11, 22 + i, 3, 5)));
  assert.equal(ten[0], '2026-12-22-0305');
  const names = [...ten.slice(5), 'notes', '2026-12-01', '2026-12-01-0000.unfinished', 'my-2026-12-01-0000', ...ten.slice(0, 5)];
  assert.deepEqual(tooOld(names), ['2026-12-23-0305', '2026-12-22-0305']);
  assert.equal(copiesIn(names)[0], '2026-12-31-0305');
  assert.deepEqual(tooOld(ten.slice(0, 8)), []);
});

test('without the database line it says what to add, and stops', () => {
  for (const line of [undefined, '', 'postgresql://postgres.abc:PUT-PASSWORD-HERE@pooler.test:5432/postgres']) {
    assert.throws(() => connection({ ...live, SUPABASE_DB_URL: line }), /SUPABASE_DB_URL=[^]*Session pooler/);
  }
  assert.throws(() => connection({ ...live, VILLAGE_LIVE: undefined }), /\.env\.live/);
  const r = spawnSync(process.execPath, ['scripts/backup.mjs'], { encoding: 'utf8', env: { ...process.env, ...live, SUPABASE_DB_URL: '', VILLAGE_BACKUPS: folder } });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /^NOT DONE\. [^]*SUPABASE_DB_URL=/);
  assert.doesNotMatch(r.stderr, /\n\s+at /);
});

test('the password goes in the surroundings, and never into words', () => {
  const { settings, secrets } = connection(live);
  assert.equal(settings.PGPASSWORD, 'p@ss-word');
  assert.equal(settings.PGUSER, 'postgres.abc');
  assert.doesNotMatch(hide(`${live.SUPABASE_DB_URL} and p@ss-word and p%40ss-word`, secrets), /ss-word/);
  for (const bad of ['p@ss-word', 'postgresql://postgres.abc:p@ss-word@ho st/x', live.SUPABASE_DB_URL.replace('5432', '6543'), live.SUPABASE_DB_URL.replace('.abc', '.xyz')]) {
    assert.throws(() => connection({ ...live, SUPABASE_DB_URL: bad }), (e: Error) => !/ss-word/.test(`${e.stack}`));
  }
});

test('copies never go where git or a cloud would pick them up', () => {
  const repo = join(folder, 'repo'), cloud = join(folder, 'cloud');
  mkdirSync(join(repo, '.git'), { recursive: true });
  assert.match(refusedPlace(join(repo, 'a', 'b'), []) ?? '', /git/);
  assert.match(refusedPlace(join(cloud, 'copies'), [cloud]) ?? '', /cloud/);
  assert.match(refusedPlace(join(folder, 'OneDrive', 'copies'), []) ?? '', /cloud/);
  assert.equal(refusedPlace(join(folder, 'cloudy'), [cloud, undefined]), null);
});

test('a picture keeps its path, and a name Windows refuses still gets a file inside the copy', () => {
  assert.equal(fileFor('chat-images', 'a/b.webp'), 'chat-images/a/b.webp');
  assert.equal(fileFor('b', 'what?: 1.png'), 'b/what%3F%3A 1.png');
  assert.equal(fileFor('b', '../../x'), 'b/.%2E/.%2E/x');
  assert.equal(fileFor('b', 'con.png'), 'b/%63on.png');
  assert.notEqual(fileFor('b', 'a%3F'), fileFor('b', 'a?'));
});

test('one row fewer, or a table that never came back, is a difference', () => {
  const list = counted('table public.cards|3\r\ntable auth.users|2\n');
  assert.deepEqual(list, { 'table public.cards': 3, 'table auth.users': 2 });
  assert.deepEqual(differences(list, { ...list }), []);
  assert.deepEqual(differences(list, { 'table public.cards': 2 }), ['table auth.users: 2 in the list, not there after the restore', 'table public.cards: 3 in the list, 2 after the restore']);
});
