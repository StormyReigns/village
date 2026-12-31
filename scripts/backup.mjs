// Our own copy of the live site: the whole database and every picture, into a dated folder outside the repo (docs/backups.md).
//   npm run backup:live
// It only reads. The rows are counted, the list of pictures taken and the database copied as of one and the same moment, so the
// counts are exact however busy the site is. The newest 8 copies stay. A copy that didn't finish is removed and never counts as one.
import { spawn } from 'node:child_process';
import { closeSync, mkdirSync, openSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createHash } from 'node:crypto';
import { connection, copiesIn, COUNT_ROWS, COUNT_RULES, counted, DUMP, fileFor, FOLDER, hide, KEEP, LIST, nameFor, PICTURES, refusedPlace, ROOT, secs, sha256, size, Stop, stream, sum, surroundings, TOOLS, toolsImage, tooOld } from './backup/parts.mjs';

const TOO_BIG = 2e9, AT_ONCE = 6, PAUSE_MS = 150;
const UNFINISHED = '.unfinished';
const say = (words) => console.log(words);
const wait = (ms) => new Promise((next) => setTimeout(next, ms));
let secrets = [], part = null, session = null;

/** One open conversation with the database, read-only, that sees it as of one moment. */
function open(env, names) {
  const p = spawn('docker', ['exec', '-i', ...names, TOOLS, 'psql', '-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1'], { env, stdio: 'pipe' });
  let out = '', said = '', waiting = null, over = false;
  const look = () => {
    if (!waiting) return;
    const at = out.indexOf(waiting.mark);
    if (at >= 0) { const text = out.slice(0, at); out = out.slice(at + waiting.mark.length).replace(/^\r?\n/, ''); const { done } = waiting; waiting = null; done(text); }
    else if (over) { const { fail } = waiting; waiting = null; fail(new Stop(`The live database didn't answer:\n${said.trim().slice(-1500)}`)); }
  };
  p.stdout.setEncoding('utf8').on('data', (d) => { out += d; look(); });
  p.stderr.on('data', (d) => { said += d; });
  p.stdin.on('error', () => {});
  p.on('error', (e) => { said += e.message; over = true; look(); });
  p.on('close', () => { over = true; look(); });
  let asked = 0;
  return {
    /** @returns {Promise<string>} */
    ask: (sql) => new Promise((done, fail) => { const mark = `--answered-${++asked}--`; waiting = { mark, done, fail }; p.stdin.write(`${sql}\n\\echo ${mark}\n`); look(); }),
    end: () => { if (!over) p.stdin.end('rollback;\n'); },
  };
}

/** Asks Storage, trying again a few times when it's busy. */
async function storage(path, tries = 4) {
  const key = process.env.SUPABASE_SECRET_KEY;
  for (let n = 1; ; n++) {
    const r = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/${path}`, { headers: { apikey: key, authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(60_000) })
      .then(async (x) => ({ status: x.status, body: Buffer.from(await x.arrayBuffer()) }), () => ({ status: 0, body: Buffer.alloc(0) }));
    if (r.status === 200) return r.body;
    if (n === tries || (r.status >= 400 && r.status < 500 && r.status !== 429)) throw new Stop(`Storage answered ${r.status || 'nothing'}`);
    await wait(1000 * n);
  }
}

async function main() {
  const from = Date.now(), { settings, secrets: hidden } = connection(process.env);
  secrets = hidden;
  if (!process.env.SUPABASE_SECRET_KEY) throw new Stop('.env.live has no SUPABASE_SECRET_KEY line, so the pictures can\'t be copied.');
  const no = refusedPlace(ROOT);
  if (no) throw new Stop(`Copies can't go in ${ROOT}: ${no}, and they hold people's accounts. Change VILLAGE_BACKUPS.`);
  toolsImage();
  mkdirSync(ROOT, { recursive: true });
  // Left by a run that was cut off (never one from today's: it may still be going).
  for (const d of readdirSync(ROOT)) if (d.endsWith(UNFINISHED) && copiesIn([d.slice(0, -UNFINISHED.length)]).length && Date.now() - statSync(join(ROOT, d)).mtimeMs > 864e5) rmSync(join(ROOT, d), { recursive: true });
  const name = nameFor(new Date()), done = join(ROOT, name);
  if (readdirSync(ROOT).some((d) => d === name || d === name + UNFINISHED)) throw new Stop('There is a copy from this very minute already.');
  mkdirSync(part = done + UNFINISHED);
  say(`Copying the live site into ${done}. It only reads.`);

  // 1. The counts and the list of pictures, as of one moment, which stays open for the copy.
  const env = surroundings(settings), names = Object.keys(settings).flatMap((k) => ['-e', k]);
  session = open(env, names);
  await session.ask('begin transaction isolation level repeatable read, read only;');
  const moment = (await session.ask('select pg_export_snapshot();')).trim();
  const counts = counted(await session.ask(COUNT_ROWS + COUNT_RULES));
  const listed = JSON.parse(await session.ask(`select coalesce(json_agg(json_build_object('bucket', bucket_id, 'name', name, 'size', (metadata->>'size')::bigint) order by bucket_id, name), '[]') from storage.objects;`));
  const tables = Object.entries(counts).filter(([k]) => k.startsWith('table '));
  if (!tables.length) throw new Stop('The live database answered with no tables at all.');
  say(`  Counted     ${tables.length} tables, ${sum(tables.map(([, n]) => n)).toLocaleString('en')} rows (${secs(from)})`);

  const buckets = JSON.parse((await storage('bucket')).toString()).map((b) => b.id).sort();
  const stray = listed.find((p) => !buckets.includes(p.bucket));
  if (stray) throw new Stop(`The database lists pictures in "${stray.bucket}", a bucket Storage doesn't name.`);
  const big = buckets.map((b) => [b, sum(listed.filter((p) => p.bucket === b).map((p) => p.size ?? 0))]).find(([, n]) => n > TOO_BIG);
  if (big) throw new Stop(`The bucket "${big[0]}" holds ${size(big[1])}. That's more than this was made for, so nothing was copied.`);

  // 2. The database: everything in it, sign-in accounts included.
  const dumped = Date.now(), file = join(part, DUMP), fd = openSync(file, 'wx');
  const r = await stream(['exec', ...names, TOOLS, 'pg_dump', '--format=custom', '--no-password', '--lock-wait-timeout=30s', `--snapshot=${moment}`], { env, stdout: fd }).finally(() => closeSync(fd));
  if (r.code !== 0) throw new Stop(`The database could not be copied:\n${r.said.trim().slice(-2000)}`);
  session.end();
  const dumpSize = statSync(file).size;
  say(`  Database    ${size(dumpSize)} (${secs(dumped)})`);

  // 3. The pictures, a few at a time.
  const fetched = Date.now(), pictures = [], taken = new Set();
  for (const p of listed) {
    const at = fileFor(p.bucket, p.name);
    if (taken.has(at.toLowerCase())) throw new Stop('Two pictures would get the same file name on this PC.');
    taken.add(at.toLowerCase());
    pictures.push({ ...p, file: at });
  }
  const missing = [];
  for (let i = 0; i < pictures.length; i += AT_ONCE) {
    await Promise.all(pictures.slice(i, i + AT_ONCE).map(async (p) => {
      const body = await storage(`object/authenticated/${encodeURIComponent(p.bucket)}/${p.name.split('/').map(encodeURIComponent).join('/')}`).catch((e) => { missing.push(`${p.bucket}: ${e.message}`); });
      if (!body) return;
      if (p.size != null && body.length !== p.size) { missing.push(`${p.bucket}: a file came with the wrong size`); return; }
      const to = join(part, FOLDER, p.file);
      mkdirSync(dirname(to), { recursive: true });
      writeFileSync(to, body);
      Object.assign(p, { size: body.length, sha256: createHash('sha256').update(body).digest('hex') });
    }));
    await wait(PAUSE_MS);
  }
  if (missing.length) throw new Stop(`${missing.length} of ${pictures.length} pictures could not be copied, so this copy isn't kept:\n  ${missing.slice(0, 5).join('\n  ')}`);
  const perBucket = Object.fromEntries(buckets.map((b) => { const own = pictures.filter((p) => p.bucket === b); return [b, { files: own.length, bytes: sum(own.map((p) => p.size)) }]; }));
  for (const [b, x] of Object.entries(perBucket)) say(`  Pictures    ${b}: ${x.files} files, ${size(x.bytes)}`);
  say(`              all in ${secs(fetched)}`);

  // 4. The list of what's in it, and only then its real name.
  writeFileSync(join(part, PICTURES), JSON.stringify(pictures, null, 1));
  writeFileSync(join(part, LIST), JSON.stringify({
    taken: new Date(from).toISOString(), database: { file: DUMP, bytes: dumpSize, sha256: await sha256(file) }, buckets: perBucket,
    tables: Object.fromEntries(tables.map(([k, n]) => [k.slice(6), n])), rules: Object.fromEntries(Object.entries(counts).filter(([k]) => !k.startsWith('table '))),
  }, null, 2));
  renameSync(part, done);
  part = null;
  const old = tooOld(readdirSync(ROOT));
  for (const d of old) rmSync(join(ROOT, d), { recursive: true });
  say(`DONE in ${secs(from)}: ${size(dumpSize + sum(pictures.map((p) => p.size)))} in ${done}`);
  say(`Copies kept: ${copiesIn(readdirSync(ROOT)).length} of at most ${KEEP}${old.length ? `, ${old.length} older removed` : ''}. They hold people's accounts: never put one in git, a chat or a cloud folder.`);
  say(`To check it: npm run backup:try -- "${done}"`);
}

const tidy = () => { session?.end(); if (part) rmSync(part, { recursive: true, force: true }); part = null; };
process.on('SIGINT', () => { tidy(); console.error('Stopped. The unfinished copy was removed.'); process.exit(130); });
try { await main(); } catch (e) {
  tidy();
  console.error(`NOT DONE. ${hide(e instanceof Stop ? e.message : `${e?.stack ?? e}`, secrets)}`);
  process.exitCode = 1;
}
