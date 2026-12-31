// What `npm run backup:live` and `npm run backup:try` share (docs/backups.md). The rules that decide something are plain functions, held by
// src/lib/backup.test.ts. Nothing here prints a row, a name or an address: the copies hold people's accounts.
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, relative, resolve, isAbsolute } from 'node:path';

export const KEEP = 8;
/** Where the copies go. One setting changes it: VILLAGE_BACKUPS. */
export const ROOT = resolve(process.env.VILLAGE_BACKUPS || join(homedir(), 'village-backups'));
/** What a copy holds. */
export const DUMP = 'database.dump', LIST = 'list.json', PICTURES = 'pictures.json', FOLDER = 'pictures';
/** The container that has pg_dump and pg_restore 17 (npm run db:start). Its own database is never touched. */
export const TOOLS = 'supabase_db_village';

/** Something went wrong in a way worth plain words, not a stack trace. */
export class Stop extends Error {}

const NAME = /^\d{4}-\d{2}-\d{2}-\d{4}$/;
/** A copy's folder name, in this PC's own time: 2026-12-31-0045. */
export function nameFor(date) {
  const two = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}-${two(date.getHours())}${two(date.getMinutes())}`;
}
/** Every finished copy among these names, newest first. Anything else in the folder isn't ours. */
export const copiesIn = (/** @type {string[]} */ names) => names.filter((n) => NAME.test(n)).sort().reverse();
/** The copies to remove, so the newest `keep` stay. */
export const tooOld = (/** @type {string[]} */ names, keep = KEEP) => copiesIn(names).slice(keep);

/** The database's address in the parts pg_dump takes from its surroundings, so the password is never in a command.
 *  @param {Record<string, string | undefined>} env */
export function connection(env) {
  if (env.VILLAGE_LIVE !== 'yes') throw new Stop('This copies the live site, so it needs .env.live, which isn\'t here (docs/local-database.md).');
  const line = env.SUPABASE_DB_URL?.trim();
  if (!line || /PUT-PASSWORD-HERE|YOUR-PASSWORD/i.test(line)) {
    throw new Stop('.env.live has no database password yet, so there is nothing to copy with.\n'
      + 'It needs one line, SUPABASE_DB_URL=, with the "Session pooler" address from the dashboard\'s Connect button.\n'
      + 'If the line is there without its password: node scripts/set-db-password.mjs');
  }
  let url;
  // The address itself must not reach the screen, and a URL error would carry it.
  try { url = new URL(line); } catch { throw new Stop('The SUPABASE_DB_URL line in .env.live isn\'t an address. Copy the "Session pooler" one again.'); }
  if (!/^postgres(ql)?:$/.test(url.protocol) || !url.password) throw new Stop('The SUPABASE_DB_URL line in .env.live isn\'t a database address with a password in it.');
  if (url.port === '6543') throw new Stop('The SUPABASE_DB_URL line in .env.live is the "Transaction pooler" address. A copy needs the "Session pooler" one.');
  const user = decodeURIComponent(url.username), password = decodeURIComponent(url.password);
  const site = env.NEXT_PUBLIC_SUPABASE_URL ?? '', project = /^postgres\.(.+)$/.exec(user)?.[1];
  if (project && !site.includes(`//${project}.`)) throw new Stop('In .env.live, the database and the site\'s address are two different projects.');
  return {
    settings: { PGHOST: url.hostname, PGPORT: url.port || '5432', PGUSER: user, PGPASSWORD: password, PGDATABASE: url.pathname.slice(1) || 'postgres', PGSSLMODE: 'require', PGCONNECT_TIMEOUT: '30' },
    secrets: [line, url.password, password, env.SUPABASE_SECRET_KEY ?? ''].filter(Boolean),
  };
}
/** Words that may hold a secret, without it. */
export const hide = (/** @type {string} */ words, /** @type {string[]} */ secrets) => secrets.reduce((w, s) => w.replaceAll(s, '(hidden)'), words);

const inside = (/** @type {string} */ path, /** @type {string} */ folder) => { const r = relative(resolve(folder), resolve(path)); return r === '' || (!r.startsWith('..') && !isAbsolute(r)); };
/** Why copies can't be kept here, or null. They hold people's accounts: never where git or a cloud would pick them up.
 *  @param {string} path @param {(string | undefined)[]} synced */
export function refusedPlace(path, synced = [process.env.OneDrive, process.env.OneDriveConsumer, process.env.OneDriveCommercial]) {
  for (let at = resolve(path); ; at = dirname(at)) {
    if (existsSync(join(at, '.git'))) return 'it is inside a folder git looks after';
    if (at === dirname(at)) break;
  }
  if (synced.some((s) => s && inside(path, s)) || /[\\/](OneDrive|Dropbox|Google Drive|My Drive|iCloudDrive)([\\/ ]|$)/i.test(resolve(path))) return 'it is inside a folder that syncs to the cloud';
  return null;
}

/** Where a picture goes inside the copy: its own path, with whatever Windows can't have in a file's name written as %XX. */
export function fileFor(/** @type {string} */ bucket, /** @type {string} */ name) {
  const code = (/** @type {string} */ c) => `%${c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`;
  return [bucket, ...name.split('/')].map((part) => part.replace(/[<>:"\\|?*%\x00-\x1f]/g, code).replace(/[. ]$/, code)
    .replace(/^(con|prn|aux|nul|com\d|lpt\d)(?=\.|$)/i, (w) => code(w[0]) + w.slice(1)) || '%').join('/');
}

/** What differs between the list written with the copy and what came back. Empty means equal.
 *  @param {Record<string, number>} listed @param {Record<string, number>} found */
export function differences(listed, found) {
  return [...new Set([...Object.keys(listed), ...Object.keys(found)])].sort()
    .filter((k) => listed[k] !== found[k]).map((k) => `${k}: ${listed[k] ?? 'not there'} in the list, ${found[k] ?? 'not there'} after the restore`);
}

/** How many rows every table has that a copy holds: all of them, but for an extension's own workings, which pg_dump leaves to it. */
export const COUNT_ROWS = String.raw`
select format('select %L, count(*) from %I.%I', 'table ' || n.nspname || '.' || c.relname, n.nspname, c.relname)
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where c.relkind = 'r' and n.nspname !~ '^pg_' and n.nspname <> 'information_schema'
  and (not exists (select 1 from pg_depend d where d.classid = 'pg_class'::regclass and d.objid = c.oid and d.deptype = 'e')
    or exists (select 1 from pg_extension e where c.oid = any (e.extconfig)))
order by 1 \gexec
`;
/** The code and the safety rules, counted too: rows alone would be a site with its doors open. */
export const COUNT_RULES = `
select 'functions in ' || n.nspname, count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'auth', 'storage') group by 1;
select 'policies in ' || schemaname, count(*) from pg_policies where schemaname in ('public', 'storage') group by 1;
select 'triggers in ' || n.nspname, count(*) from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_namespace n on n.oid = c.relnamespace where not t.tgisinternal and n.nspname in ('public', 'auth', 'storage') group by 1;
select 'tables with row security in ' || n.nspname, count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where c.relrowsecurity and n.nspname in ('public', 'auth', 'storage') group by 1;
`;
/** psql's answer to the two above, by name. */
export const counted = (/** @type {string} */ text) => Object.fromEntries(text.trim().split(/\r?\n/).filter(Boolean).map((l) => { const at = l.lastIndexOf('|'); return [l.slice(0, at), Number(l.slice(at + 1))]; }));

// ---- Docker ----
const DOCKER = 'C:\\Program Files\\Docker\\Docker\\resources\\bin';
/** This program's surroundings, with Docker's folder on the way (a shell opened before it was installed doesn't know it). */
export function surroundings(more = {}) {
  const env = { ...process.env, ...more };
  if (existsSync(DOCKER)) { const key = Object.keys(env).find((k) => k.toLowerCase() === 'path') ?? 'PATH'; env[key] = `${env[key]};${DOCKER}`; }
  return env;
}
/** Runs docker and waits. */
export const docker = (/** @type {string[]} */ args, options = {}) => spawnSync('docker', args, { env: surroundings(), encoding: 'utf8', maxBuffer: 256 << 20, ...options });
/** The image the tools are in, or a plain stop. */
export function toolsImage() {
  const r = docker(['inspect', '-f', '{{.State.Running}} {{.Config.Image}}', TOOLS]);
  const [running, image] = (r.stdout ?? '').trim().split(' ');
  if (r.status !== 0 || running !== 'true') throw new Stop('The backup tools are in this PC\'s own database container, which isn\'t running. Start it with: npm run db:start');
  return image;
}
/** Runs docker with a file (or nothing) going in and a file coming out. Answers with what it said and its exit code.
 *  @param {string[]} args @param {{ env?: NodeJS.ProcessEnv, stdin?: number | 'ignore', stdout?: number | 'ignore' }} options
 *  @returns {Promise<{ code: number | null, said: string }>} */
export const stream = (args, { env = surroundings(), stdin = 'ignore', stdout = 'ignore' } = {}) => new Promise((done, fail) => {
  const p = spawn('docker', args, { env, stdio: [stdin, stdout, 'pipe'] });
  let said = '';
  p.stderr?.on('data', (d) => { said += d; });
  p.on('error', fail);
  p.on('close', (code) => done({ code, said }));
});

/** @param {string} file @returns {Promise<string>} */
export async function sha256(file) {
  const h = createHash('sha256');
  for await (const piece of createReadStream(file)) h.update(piece);
  return h.digest('hex');
}
export const size = (/** @type {number} */ bytes) => bytes < 1e6 ? `${Math.ceil(bytes / 1e3)} KB` : bytes < 1e9 ? `${(bytes / 1e6).toFixed(1)} MB` : `${(bytes / 1e9).toFixed(2)} GB`;
export const secs = (/** @type {number} */ from) => `${((Date.now() - from) / 1000).toFixed(1)} s`;
export const sum = (/** @type {number[]} */ all) => all.reduce((a, b) => a + b, 0);
