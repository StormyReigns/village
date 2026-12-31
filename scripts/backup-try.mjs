// Proves a copy can be rebuilt from (docs/backups.md): restores it into a throwaway database on this PC, compares everything with the
// list written when it was taken, checks every picture, says PASS or FAIL, and removes the throwaway.
//   npm run backup:try -- <folder>     (no folder: the newest copy)
// The throwaway is its own container with no network at all: the copy holds the live site's timers, and one of those would post to
// Discord. It never touches the database the tests use, nor the live one.
import { randomBytes } from 'node:crypto';
import { closeSync, existsSync, openSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import './local/only-local.mjs';
import { copiesIn, COUNT_ROWS, COUNT_RULES, counted, differences, docker, DUMP, FOLDER, LIST, PICTURES, ROOT, secs, sha256, Stop, stream, sum, toolsImage } from './backup/parts.mjs';

const BOX = 'village-backup-try', DB = 'village_copy';
const say = (words) => console.log(words);
const remove = () => docker(['rm', '-f', '-v', BOX]);
let made = false;

const psql = (sql, db = DB) => {
  const r = docker(['exec', '-i', BOX, 'psql', '-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-U', 'supabase_admin', '-d', db], { input: sql });
  if (r.status !== 0) throw new Stop(`The throwaway database refused a question:\n${(r.stderr ?? '').trim().slice(-1500)}`);
  return r.stdout;
};

async function main() {
  const from = Date.now(), asked = process.argv[2];
  const newest = existsSync(ROOT) ? copiesIn(readdirSync(ROOT))[0] : undefined;
  if (!asked && !newest) throw new Stop(`There is no copy in ${ROOT} yet. Take one with: npm run backup:live`);
  const folder = asked ? resolve(asked) : join(ROOT, newest);
  for (const f of [LIST, PICTURES, DUMP]) if (!existsSync(join(folder, f))) throw new Stop(`${folder} isn't a finished copy: it has no ${f}.`);
  const list = JSON.parse(readFileSync(join(folder, LIST), 'utf8')), pictures = JSON.parse(readFileSync(join(folder, PICTURES), 'utf8'));
  const image = toolsImage();
  say(`Trying the copy in ${folder}, taken ${new Date(list.taken).toLocaleString()}.`);
  const wrong = [];
  if (await sha256(join(folder, DUMP)) !== list.database.sha256) wrong.push(`${DUMP} has changed since it was taken`);

  // 1. An empty database of the same kind as live's.
  remove();
  made = true;
  const up = docker(['run', '-d', '--name', BOX, '--network', 'none', '-e', 'POSTGRES_PASSWORD', image, 'postgres', '-D', '/etc/postgresql', '-c', `cron.database_name=${DB}`, '-c', 'cron.launch_active_jobs=off'],
    { env: { ...process.env, POSTGRES_PASSWORD: randomBytes(24).toString('hex') } });
  if (up.status !== 0) throw new Stop(`The throwaway database didn't start:\n${(up.stderr ?? '').trim().slice(-1500)}`);
  // Its first start sets itself up, then starts again. Only the second one counts, and only that one listens beyond the container's own socket.
  for (let n = 0; docker(['exec', BOX, 'pg_isready', '-q', '-h', '127.0.0.1', '-U', 'supabase_admin']).status !== 0; n++) {
    if (n === 90) throw new Stop(`The throwaway database didn't come up:\n${(docker(['logs', '--tail', '15', BOX]).stderr ?? '').slice(-1500)}`);
    await new Promise((next) => setTimeout(next, 1000));
  }
  // Roles that Supabase's own services make when they first start, and the copy's rules name. Those services don't run here.
  for (const role of ['supabase_realtime_admin', 'supabase_functions_admin']) {
    psql(`do $$ begin if not exists (select 1 from pg_roles where rolname = '${role}') then create role ${role} noinherit nologin; end if; end $$;`, 'postgres');
  }
  psql(`create database ${DB} template template0;`, 'postgres');
  say(`  Throwaway   ready (${secs(from)})`);

  // 2. The restore. Every complaint counts: a copy that only mostly comes back isn't one.
  const restored = Date.now(), complaints = [];
  const pgRestore = async (args) => {
    const fd = openSync(join(folder, DUMP), 'r');
    const r = await stream(['exec', '-i', BOX, 'sh', '-c', `pg_restore ${args}`], { stdin: fd }).finally(() => closeSync(fd));
    const errors = r.said.split('\n').filter((l) => /error:/.test(l));
    complaints.push(...errors, ...(r.code !== 0 && !errors.length ? [`pg_restore stopped with ${r.code}: ${r.said.trim().slice(-500)}`] : []));
  };
  // A trigger on the whole database has to be made by the one who owns it (live's "ensure_rls" is postgres's), so those come last, as postgres.
  const OWN = "' EVENT TRIGGER - [^ ]+ postgres$'";
  await pgRestore(`-l > /tmp/all && { grep -vE ${OWN} /tmp/all > /tmp/most; grep -E ${OWN} /tmp/all > /tmp/own; true; }`);
  await pgRestore(`-U supabase_admin -d ${DB} -L /tmp/most`);
  await pgRestore(`-U postgres -d ${DB} -L /tmp/own`);
  if (complaints.length) wrong.push(`the restore complained ${complaints.length} times:\n    ${[...new Set(complaints)].slice(0, 10).join('\n    ')}`);
  say(`  Database    restored (${secs(restored)})`);

  // 3. The same counts, asked the same way.
  const rows = Object.fromEntries(Object.entries(list.tables).map(([k, n]) => [`table ${k}`, n])), found = counted(psql(COUNT_ROWS + COUNT_RULES));
  const off = differences({ ...rows, ...list.rules }, found), tables = Object.keys(rows);
  wrong.push(...off);
  say(`  Tables      ${tables.filter((t) => found[t] === rows[t]).length} of ${tables.length} equal, ${sum(tables.map((t) => found[t] ?? 0)).toLocaleString('en')} rows`);
  say(`  Accounts    ${found['table auth.users'] ?? 'none'} (list: ${rows['table auth.users']})`);
  say(`  Rules       ${Object.keys(list.rules).filter((k) => found[k] === list.rules[k]).length} of ${Object.keys(list.rules).length} counts equal (functions, policies, triggers, row security)`);

  // 4. Every picture the restored database lists is here, whole and unchanged.
  const checked = Date.now(), here = new Map(pictures.map((p) => [`${p.bucket}/${p.name}`, p]));
  const wanted = JSON.parse(psql(`select coalesce(json_agg(bucket_id || '/' || name), '[]') from storage.objects;`));
  let good = 0;
  for (const w of wanted) {
    const p = here.get(w), at = p && join(folder, FOLDER, p.file);
    if (at && existsSync(at) && statSync(at).size === p.size && await sha256(at) === p.sha256) good++;
  }
  if (good !== wanted.length || wanted.length !== pictures.length) wrong.push(`pictures: ${good} good, ${wanted.length} in the restored database, ${pictures.length} in the copy's list`);
  say(`  Pictures    ${good} of ${wanted.length} there and unchanged (${secs(checked)})`);

  if (wrong.length) { say(`FAIL in ${secs(from)}:\n  ${wrong.slice(0, 30).join('\n  ')}`); process.exitCode = 1; }
  else say(`PASS in ${secs(from)}. This copy can be rebuilt from.`);
}

/** The throwaway holds people's accounts too, so it always goes. */
const tidy = () => {
  if (!made) return;
  remove();
  const left = docker(['ps', '-a', '-q', '--filter', `name=^${BOX}$`]);
  if (left.status !== 0 || left.stdout.trim()) { console.error(`The throwaway is still there. Remove it with: docker rm -f -v ${BOX}`); process.exitCode = 1; } else say('The throwaway is removed.');
};
process.on('SIGINT', () => { tidy(); process.exit(130); });
try { await main(); } catch (e) { console.error(`FAIL. ${e instanceof Stop ? e.message : e?.stack ?? e}`); process.exitCode = 1; } finally { tidy(); }
