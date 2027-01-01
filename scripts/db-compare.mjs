// Does supabase/migrations build the live database? (docs/db-compare.md)
//   npm run db:compare                       the newest copy of live (npm run backup:live) beside a database built from the folder
//   npm run db:compare -- --from <folder>    another copy
//   npm run db:compare -- --with <folder>    other migrations: a branch's supabase/migrations, to see whether its new SQL would run on live
//   npm run db:compare -- --full             both texts' differing lines, for each difference
// Both are throwaways on this PC with no network, as in backup-try.mjs: the copy holds people's accounts and the live site's timers. Live
// itself is never asked anything, and the database the tests use is only where the tools come from.
import { randomBytes } from 'node:crypto';
import { closeSync, existsSync, openSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import './local/only-local.mjs';
import { copiesIn, docker, DUMP, LIST, ROOT, secs, sha256, Stop, stream, toolsImage } from './backup/parts.mjs';
import { ask, compare, KINDS, KNOWN, lines, read, real, standsAt } from './compare/schema.mjs';

const DB = 'village_copy', LIVE = 'village-compare-live', BUILT = 'village-compare-folder';
/** How many of the newest files the copy may be behind. */
const BEHIND = 15;
const say = (/** @type {string} */ words) => console.log(words);
const made = new Set();
const gone = (/** @type {string} */ box) => docker(['rm', '-f', '-v', box]);

/** @param {string} box @param {string} sql */
function psql(box, sql, { db = DB, user = 'supabase_admin', once = false } = {}) {
  const r = docker(['exec', '-i', box, 'psql', '-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=terse', ...(once ? ['-1'] : []), '-U', user, '-d', db, '-f', '-'], { input: sql });
  return { ok: r.status === 0, out: r.stdout ?? '', said: (r.stderr ?? '').trim() };
}
const must = (/** @type {Parameters<typeof psql>} */ ...a) => { const r = psql(...a); if (!r.ok) throw new Stop(`A throwaway database refused a question:\n${r.said.slice(-1500)}`); return r.out; };

/** An empty database like live's, by itself, with its timers off. */
async function start(/** @type {string} */ box, /** @type {string} */ image) {
  gone(box);
  made.add(box);
  const up = docker(['run', '-d', '--name', box, '--network', 'none', '-e', 'POSTGRES_PASSWORD', image, 'postgres', '-D', '/etc/postgresql', '-c', `cron.database_name=${DB}`, '-c', 'cron.launch_active_jobs=off'],
    { env: { ...process.env, POSTGRES_PASSWORD: randomBytes(24).toString('hex') } });
  if (up.status !== 0) throw new Stop(`A throwaway database didn't start:\n${(up.stderr ?? '').trim().slice(-1500)}`);
  for (let n = 0; docker(['exec', box, 'pg_isready', '-q', '-h', '127.0.0.1', '-U', 'supabase_admin']).status !== 0; n++) {
    if (n === 90) throw new Stop("A throwaway database didn't come up.");
    await new Promise((next) => setTimeout(next, 1000));
  }
  for (const role of ['supabase_realtime_admin', 'supabase_functions_admin']) {
    must(box, `do $$ begin if not exists (select 1 from pg_roles where rolname = '${role}') then create role ${role} noinherit nologin; end if; end $$;`, { db: 'postgres' });
  }
  must(box, `create database ${DB} template template0 owner postgres;`, { db: 'postgres' });
}

/** Restores the lines of the copy's contents that \`keep\` says. What owns the whole database's triggers makes them, last, as in backup-try.mjs. */
async function restore(/** @type {string} */ box, /** @type {string} */ dump, /** @type {(line: string) => boolean} */ keep) {
  const give = async (/** @type {string} */ args) => {
    const fd = openSync(dump, 'r');
    const r = await stream(['exec', '-i', box, 'sh', '-c', `pg_restore ${args}`], { stdin: fd }).finally(() => closeSync(fd));
    const errors = r.said.split('\n').filter((l) => /error:/.test(l));
    if (errors.length || r.code !== 0) throw new Stop(`The copy didn't go back whole:\n${(errors.length ? errors.slice(0, 8).join('\n') : r.said.slice(-800))}`);
  };
  await give('-l > /tmp/all');
  const all = docker(['exec', box, 'cat', '/tmp/all']).stdout.split('\n').filter((l) => l && !l.startsWith(';') && keep(l)), own = (/** @type {string} */ l) => / EVENT TRIGGER - \S+ postgres$/.test(l);
  for (const [name, list, user] of /** @type {[string, string[], string][]} */ ([['most', all.filter((l) => !own(l)), 'supabase_admin'], ['own', all.filter(own), 'postgres']])) {
    docker(['exec', '-i', box, 'sh', '-c', `cat > /tmp/${name}`], { input: `${list.join('\n')}\n` });
    if (list.length) await give(`-U ${user} -d ${DB} -L /tmp/${name}`);
  }
}

/** Supabase's own part of the copy, without a row and without what we added to it: where the folder's first file began. */
function theirs(/** @type {string} */ line) {
  const what = line.replace(/^\d+; \d+ \d+ /, '');
  if (/^(TABLE DATA|SEQUENCE SET|POLICY|DEFAULT ACL - |PUBLICATION TABLE) ?/.test(what) && !/^PUBLICATION TABLE realtime/.test(what)) return false;
  if (/^EVENT TRIGGER - \S+ postgres$/.test(what)) return false;
  return !/^([A-Z]+ )+public /.test(what) && !/^(ACL|COMMENT) - SCHEMA public/.test(what) && !OUR_TRIGGERS.some((t) => what.startsWith(`TRIGGER ${t} `));
}
/** Our triggers on Supabase's tables, as the contents list names them: read from the restored copy. @type {string[]} */
let OUR_TRIGGERS = [];

const shapeOf = (/** @type {string} */ box) => {
  const there = Object.entries(KINDS).filter(([, k]) => !('needs' in k) || must(box, `select to_regclass('${k.needs}') is not null`).trim() === 't').map(([k]) => k);
  return read(must(box, ask(there)));
};
/** Runs a file the way Supabase's SQL Editor does: as postgres, all of it or none of it. */
const runFile = (/** @type {string} */ box, /** @type {string} */ sql) => psql(box, sql, { user: 'postgres', once: true });
/** A rule on a table, as it's written once it has been copied and put back: live's has been, and Postgres drops a few brackets on the way. */
function settle(/** @type {ReturnType<typeof read>} */ s) {
  const rules = [...s.values()].filter((x) => x.kind === 'constraint' && x.what.startsWith('CHECK'));
  const again = must(BUILT, `begin; set local search_path = '';\n${rules.map(({ name, what }) => {
    const cut = name.lastIndexOf(': '), on = name.slice(0, cut);
    return `alter table ${on} add constraint zz_settle ${what.replace(' (not checked on old rows)', ' not valid')}; select json_build_array('constraint', $n$${name}$n$, pg_get_constraintdef(oid)) from pg_constraint where conname = 'zz_settle' and conrelid = '${on}'::regclass; alter table ${on} drop constraint zz_settle;`;
  }).join('\n')}\nrollback;`);
  for (const [key, x] of read(again)) { const was = s.get(key); if (was) was.what = was.what.endsWith('old rows)') ? `${x.what} (not checked on old rows)` : x.what; }
  return s;
}
const why = (/** @type {string} */ said) => (said.split('\n').find((l) => /ERROR|FATAL/.test(l)) ?? said).replace(/^psql:\S+ /, '').slice(0, 300);

async function main() {
  const began = Date.now(), { values } = parseArgs({ options: { from: { type: 'string' }, with: { type: 'string' }, full: { type: 'boolean' } } });
  const newest = existsSync(ROOT) ? copiesIn(readdirSync(ROOT))[0] : undefined;
  if (!values.from && !newest) throw new Stop(`There is no copy in ${ROOT} yet. Take one with: npm run backup:live`);
  const folder = values.from ? resolve(values.from) : join(ROOT, /** @type {string} */ (newest)), dump = join(folder, DUMP);
  for (const f of [LIST, DUMP]) if (!existsSync(join(folder, f))) throw new Stop(`${folder} isn't a finished copy: it has no ${f}.`);
  const list = JSON.parse(readFileSync(join(folder, LIST), 'utf8')), at = resolve(values.with ?? 'supabase/migrations');
  if (await sha256(dump) !== list.database.sha256) throw new Stop('The copy has changed since it was taken.');
  if (!existsSync(at)) throw new Stop(`There is no folder ${at}.`);
  const files = readdirSync(at).filter((f) => f.endsWith('.sql')).sort(), image = toolsImage();
  if (!files.length) throw new Stop(`${at} holds no migrations.`);
  say(`Live, as it was ${new Date(list.taken).toLocaleString()}, beside the ${files.length} files in ${at}.`);

  await Promise.all([start(LIVE, image), start(BUILT, image)]);
  await restore(LIVE, dump, () => true);
  const live = shapeOf(LIVE);
  say(`  Live's copy is back (${secs(began)})`);

  OUR_TRIGGERS = must(LIVE, `select n.nspname || ' ' || c.relname || ' ' || t.tgname from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_namespace n on n.oid = c.relnamespace
    join pg_proc p on p.oid = t.tgfoid where not t.tgisinternal and n.nspname <> 'public' and p.pronamespace = 'public'::regnamespace`).split('\n').filter(Boolean);
  await restore(BUILT, dump, (l) => theirs(l) && !/ DEFAULT ACL public /.test(l));
  // What a new Supabase project gives everyone on new things in public, as this image's own first database has it.
  must(BUILT, must(BUILT, `select format('alter default privileges for role %I in schema public grant %s on %s to %s;', pg_get_userbyid(d.defaclrole), a.privilege_type,
      case d.defaclobjtype when 'r' then 'tables' when 'S' then 'sequences' when 'f' then 'functions' end, case when a.grantee = 0 then 'public' else quote_ident(pg_get_userbyid(a.grantee)) end)
    from pg_default_acl d cross join aclexplode(d.defaclacl) a where d.defaclnamespace = 'public'::regnamespace and d.defaclobjtype in ('r', 'S', 'f') and a.grantee <> d.defaclrole`, { db: 'postgres' }));
  must(BUILT, must(BUILT, `select format('grant %s on schema public to %s;', a.privilege_type, case when a.grantee = 0 then 'public' else quote_ident(pg_get_userbyid(a.grantee)) end)
    from pg_namespace n cross join aclexplode(n.nspacl) a where n.nspname = 'public' and a.grantee <> n.nspowner`, { db: 'postgres' }));

  /** @type {{ file: string, off: number, shape: ReturnType<typeof read> }[]} */
  const steps = [];
  for (const [i, file] of files.entries()) {
    const r = runFile(BUILT, readFileSync(join(at, file), 'utf8'));
    if (!r.ok) throw new Stop(`The folder doesn't build a database by itself. It stops at ${file}:\n  ${why(r.said)}`);
    if (i < files.length - BEHIND) continue;
    const s = settle(shapeOf(BUILT));
    steps.push({ file, shape: s, off: real(compare(live, s)).length });
  }
  say(`  The folder's database is built (${secs(began)})`);

  const stands = standsAt(steps), later = steps.slice(steps.findIndex((s) => s.file === stands.file) + 1);
  const all = compare(live, /** @type {typeof steps[0]} */ (stands).shape);
  say(`\nThe copy fits the folder best after ${stands.file}.`);
  for (const side of ['only on live', 'only in the folder', 'different', 'comments', 'spacing', 'known']) {
    const these = all.filter((d) => d.side === side);
    if (!these.length) continue;
    say(`\n${{ comments: 'Only a comment differs', spacing: 'Only spacing differs', known: 'Only on live, known and fine' }[side] ?? side[0].toUpperCase() + side.slice(1)} (${these.length})`);
    for (const d of these) {
      say(`  ${d.kind}  ${d.name}${d.side === 'known' ? `: ${KNOWN.get(`${d.kind} ${d.name}`)}` : ''}`);
      if (values.full) for (const l of lines(d.live ?? '', d.folder ?? '')) say(`      ${l}`);
    }
  }

  let stuck = false;
  if (later.length) say('\nThe files after it, run on the copy in order:');
  for (const s of later) {
    const r = runFile(LIVE, readFileSync(join(at, s.file), 'utf8'));
    if (!r.ok) { stuck = true; say(`  STOPS    ${s.file}\n           ${why(r.said)}`); continue; }
    const now = real(compare(shapeOf(LIVE), s.shape)), before = new Set(real(all).map((d) => `${d.side} ${d.kind} ${d.name}`)), fresh = now.filter((d) => !before.has(`${d.side} ${d.kind} ${d.name}`));
    say(`  runs     ${s.file}${fresh.length ? `, and then differs in: ${fresh.map((d) => `${d.kind} ${d.name}`).join('; ')}` : ''}`);
    if (values.full) for (const d of fresh) for (const l of lines(d.live ?? '', d.folder ?? '')) say(`      ${l}`);
  }
  const off = real(all).length;
  say(`\n${off || stuck ? 'DIFFERENT' : 'SAME'} in ${secs(began)}: ${off} difference${off === 1 ? '' : 's'}.`);
  if (off || stuck) process.exitCode = 1;
}

/** One holds people's accounts, so they always go. */
const tidy = () => {
  for (const box of made) {
    gone(box);
    const left = docker(['ps', '-a', '-q', '--filter', `name=^${box}$`]);
    if (left.status !== 0 || left.stdout.trim()) { console.error(`A throwaway is still there. Remove it with: docker rm -f -v ${box}`); process.exitCode = 1; }
  }
  if (made.size) say('The throwaways are removed.');
};
process.on('SIGINT', () => { tidy(); process.exit(130); });
try { await main(); } catch (e) { console.error(`NOT DONE. ${e instanceof Stop ? e.message : /** @type {Error} */ (e)?.stack ?? e}`); process.exitCode = 2; } finally { tidy(); }
