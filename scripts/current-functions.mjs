// Every function the database has, as it is now, one file each in supabase/current/functions. A function's last text is often in no
// migration at all: some files change one by swapping lines in the text they find, others copy a whole one forward. So a fix starts from
// here, never from an old migration (docs/hub.md, "Reviewing a migration").
//   npm run db:current            writes the files, after a migration is added or changed
//   npm run db:current -- --check   says which don't match the migrations (part of npm test)
// It builds the migrations in order, once, in memory. It never asks a real database anything.
import { PGlite } from '@electric-sql/pglite';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..'), MIGRATIONS = join(ROOT, 'supabase/migrations'), OUT = join(ROOT, 'supabase/current/functions');
const check = process.argv.includes('--check');
const text = (/** @type {string} */ path) => readFileSync(path, 'utf8').replaceAll('\r\n', '\n');

// What Supabase has before the first migration, as far as the migrations look at it.
const db = new PGlite();
await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin;
  create schema auth; create schema realtime;
  create table auth.users (id uuid primary key, raw_user_meta_data jsonb default '{}');
  create table auth.identities (user_id uuid, provider text, provider_id text);
  create table realtime.messages (topic text, extension text, payload jsonb);
  create function realtime.topic() returns text language sql stable as $$ select current_setting('realtime.topic', true) $$;
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant all on sequences to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated;
`);

/** Each function by its name and what it takes: two can share a name. */
const functions = async () => /** @type {{ name: string, sign: string, def: string }[]} */ ((await db.query(`
  select p.proname as name, p.oid::regprocedure::text as sign, pg_get_functiondef(p.oid) as def
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prokind in ('f', 'p') and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')`)).rows)
  .sort((a, b) => (a.sign < b.sign ? -1 : 1));

/** @type {Map<string, { name: string, def: string, by: string[] }>} */
const now = new Map();
for (const file of readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql')).sort()) {
  try { await db.exec(text(join(MIGRATIONS, file))); } catch (e) { console.error(`${file} didn't run: ${e instanceof Error ? e.message : e}`); process.exit(1); }
  const here = await functions(), signs = new Set(here.map((f) => f.sign));
  for (const sign of now.keys()) if (!signs.has(sign)) now.delete(sign);
  for (const { name, sign, def } of here) {
    const had = now.get(sign);
    if (had?.def !== def) now.set(sign, { name, def, by: [...(had?.by ?? []), file] });
  }
}

/** What each file says. @type {Map<string, string>} */
const files = new Map();
for (const [, { name, def, by }] of [...now].sort(([a], [b]) => (a < b ? -1 : 1))) {
  const last = by.at(-1), before = by.slice(0, -1);
  const words = `-- Last changed by ${last}${before.length ? `\n-- Before that: ${before.join(', ')}` : ''}\n${def.replaceAll('\r\n', '\n').trimEnd()};\n`;
  files.set(`${name}.sql`, (files.has(`${name}.sql`) ? `${files.get(`${name}.sql`)}\n` : '') + words);
}
const there = existsSync(OUT) ? readdirSync(OUT) : [];
const extra = there.filter((f) => !files.has(f)), changed = [...files].filter(([f, words]) => !there.includes(f) || text(join(OUT, f)) !== words).map(([f]) => f);

if (check) {
  for (const f of changed) console.log(`  FAIL ${f} isn't what the migrations make`);
  for (const f of extra) console.log(`  FAIL ${f}: the migrations make no such function`);
  if (changed.length || extra.length) { console.log('  Run npm run db:current, and commit what it writes.'); process.exitCode = 1; }
  else console.log(`  ok   supabase/current has all ${now.size} functions as the migrations make them`);
} else {
  mkdirSync(OUT, { recursive: true });
  for (const f of extra) rmSync(join(OUT, f));
  for (const f of changed) writeFileSync(join(OUT, f), /** @type {string} */ (files.get(f)));
  console.log(`${now.size} functions in ${files.size} files: ${changed.length} written, ${extra.length} removed. ${[...now.values()].filter((f) => f.by.length > 1).length} were changed by more than one migration.`);
}
