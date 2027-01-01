// What `npm run db:compare` calls a difference (scripts/compare/schema.mjs, docs/db-compare.md), on small made-up databases in memory.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { ask, compare, how, KINDS, lines, read, real, standsAt } from '../../scripts/compare/schema.mjs';

const BASE = `
  do $$ begin create role reader; exception when duplicate_object then null; end $$;
  create table public.notes (id int primary key, words text not null default 'hi', constraint short check (length(words) < 10));
  alter table public.notes enable row level security;
  create policy "anyone reads" on public.notes for select to reader using (words <> 'secret');
  grant select on public.notes to reader;
  create index notes_words on public.notes (words);
  create function public.twice(n int) returns int language sql as $f$
    -- doubles it
    select n * 2
  $f$;
  create function public.keep() returns trigger language plpgsql as $f$ begin return new; end $f$;
  create trigger kept before update on public.notes for each row execute function public.keep();`;

async function shapeOf(...sql: string[]) {
  const db = new PGlite();
  for (const s of sql) await db.exec(s);
  const kinds = Object.entries(KINDS).filter(([, k]) => !('needs' in k)).map(([k]) => k);
  const answers = await db.exec(ask(kinds));
  await db.close();
  return read(answers.flatMap((a) => a.rows).map((r) => JSON.stringify(Object.values(r as object)[0])).join('\n'));
}
const named = (all: ReturnType<typeof compare>) => all.map((d) => `${d.side}: ${d.kind} ${d.name}`);

test('two databases built alike have no difference', async () => {
  const a = await shapeOf(BASE);
  assert.ok(a.size > 10);
  assert.deepEqual(compare(a, await shapeOf(BASE)), []);
});

test('each kind of drift is found, and named once', async () => {
  const live = await shapeOf(BASE, `
    alter table public.notes add column extra int;
    drop policy "anyone reads" on public.notes;
    create or replace function public.twice(n int) returns int language sql as $f$ select n * 3 $f$;
    alter table public.notes disable trigger kept;
    drop index public.notes_words;
    grant insert on public.notes to reader;
    revoke execute on function public.keep() from public;
    alter table public.notes drop constraint short;
    create function public.by_hand() returns int language sql as $f$ select 1 $f$;`);
  assert.deepEqual(named(compare(live, await shapeOf(BASE))), [
    'only on live: column public.notes.extra', 'only in the folder: constraint public.notes: short', 'only on live: function public.by_hand()', 'different: function public.twice(n integer)',
    'only in the folder: index public.notes_words', 'only in the folder: policy public.notes: anyone reads', 'different: trigger public.notes: kept', 'different: who may run public.keep()', 'different: who may use public.notes']);
});

test('row security switched off is a difference', async () => {
  assert.deepEqual(named(compare(await shapeOf(BASE, 'alter table public.notes disable row level security'), await shapeOf(BASE))), ['different: table public.notes']);
});

test('line endings are nothing; spacing and comments are said but not counted', async () => {
  const windows = await shapeOf(BASE.replace(/\n/g, '\r\n')), spaced = await shapeOf(BASE.replace('select n * 2', 'select  n * 2')), told = await shapeOf(BASE.replace('-- doubles it', '-- twice as much'));
  const base = await shapeOf(BASE);
  assert.deepEqual(compare(windows, base), []);
  assert.deepEqual(compare(spaced, base).map((d) => d.side), ['spacing']);
  assert.deepEqual(compare(told, base).map((d) => d.side), ['comments']);
  assert.deepEqual(real([...compare(spaced, base), ...compare(told, base)]), []);
  assert.equal(how("select 'a -- b'", "select 'a -- c'"), 'different');
});

test('the folder is taken as it stood when the copy was made: fewest differences, the later of equals', () => {
  assert.equal(standsAt([{ file: '1', off: 9 }, { file: '2', off: 1 }, { file: '3', off: 1 }, { file: '4', off: 30 }]).file, '3');
});

test('a difference can be read line by line', () => {
  assert.deepEqual(lines('a\nb\nc', 'a\nx\nc'), ['live   b', 'folder x']);
});
