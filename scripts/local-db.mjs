// The database on this PC: a whole Supabase in Docker, built from supabase/migrations and filled with made-up content
// (docs/local-database.md). Nothing here can reach the live project: the CLI is never linked to it.
//
//   npm run db:start     starts it (the first time it also builds and fills it), and runs any new migration. `npm run dev` does this too.
//   npm run db:reset     throws its content away, builds it again from the migrations and fills it again
//   npm run db:stop      stops it, keeping its content
//   npm run db:status    where everything is, and who you can sign in as
import { spawnSync } from 'node:child_process';
import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fill, PLAYERS, villagers, WORLD } from './local/fill.ts';
import { draw } from './local/pictures.ts';
import { lanAddress } from './local/only-local.mjs';

// The version is fixed here, not in package.json: Vercel has no use for it, and would install it on every deploy.
const CLI = 'supabase@3.8.0';
const HOME = '.local-db', FROM = 'supabase/migrations', TO = `${HOME}/supabase/migrations`;
/** Never run on the live database, on purpose (docs/hub.md), so the one here leaves them out too. */
const NOT_ON_LIVE = ['20261124000000_inbox_news.sql', '20261125000000_profile_pictures.sql'];
/** Parts of Supabase the site doesn't use. */
const WITHOUT = 'imgproxy,studio,postgres-meta,edge-runtime,logflare,vector,supavisor';

const say = (words) => console.log(words);
const stop = (words) => { console.error(words); process.exit(1); };

// Docker's own folder: a shell opened before it was installed doesn't know the way yet.
const DOCKER = 'C:\\Program Files\\Docker\\Docker\\resources\\bin';
const env = { ...process.env };
if (existsSync(DOCKER)) { const key = Object.keys(env).find((k) => k.toLowerCase() === 'path') ?? 'PATH'; env[key] = `${env[key]};${DOCKER}`; }
const run = (cmd, args, options = {}) => spawnSync(cmd, args, { env, encoding: 'utf8', ...options });

function needDocker() {
  if (run('docker', ['info', '--format', '{{.ServerVersion}}']).status === 0) return;
  if (run('docker', ['--version']).error) stop('Docker Desktop is not installed on this PC (docs/local-database.md).');
  say('Starting Docker Desktop (up to a minute)...');
  run('docker', ['desktop', 'start', '--timeout', '120']);
  if (run('docker', ['info']).status !== 0) stop('Docker Desktop is not running. Open it from the Start menu, wait until it says "Engine running", then try again.');
}

/** The CLI, in its own folder. Its answer when `quiet`, else what it says goes to the screen. */
function supabase(args, quiet) {
  const r = run(`npx -y ${CLI} ${args} --workdir ${HOME} --yes`, [], { shell: true, stdio: quiet ? 'pipe' : ['ignore', 'pipe', 'inherit'] });
  if (r.status !== 0 && !quiet) stop(`That didn't work: supabase ${args}\n${r.stdout?.slice(-3000) ?? ''}`);
  return r;
}

/** Puts the migrations and the settings where the CLI looks for them. */
function lay() {
  rmSync(TO, { recursive: true, force: true });
  mkdirSync(TO, { recursive: true });
  for (const f of readdirSync(FROM)) if (f.endsWith('.sql') && !NOT_ON_LIVE.includes(f)) copyFileSync(`${FROM}/${f}`, `${TO}/${f}`);
  cpSync('supabase/local/magic-link.html', `${HOME}/supabase/magic-link.html`);
  writeFileSync(`${HOME}/supabase/config.jsonc`, readFileSync('supabase/local/config.jsonc', 'utf8').replace('{{SITE}}', `http://${lanAddress() ?? 'localhost'}:3000`));
}

/** The addresses and keys of the running one, or null. */
function status() {
  const r = supabase('status --output json', true);
  if (r.status !== 0) return null;
  try { return JSON.parse(r.stdout.slice(r.stdout.indexOf('{'))); } catch { return null; }
}

/** Whether every part of it is up (the CLI knows too, but takes three seconds to say so). */
const PARTS = ['db', 'kong', 'auth', 'rest', 'realtime', 'storage', 'inbucket'];
const isUp = () => { const up = run('docker', ['ps', '--format', '{{.Names}}']).stdout ?? ''; return PARTS.every((p) => up.includes(`supabase_${p}_village`)); };

/** .env.local: what `npm run dev`, the builds and the tests here read. Only ever this PC's. */
function writeEnv() {
  const url = `http://${lanAddress() ?? 'localhost'}:54321`, now = existsSync('.env.local') ? readFileSync('.env.local', 'utf8') : '';
  if (now.includes(`URL=${url}\n`) && /SUPABASE_SECRET_KEY=\S/.test(now) && now.includes('TURNSTILE_SECRET_KEY=')) return url;
  // An entry keeps its picture's whole address, so they follow when this PC's address on the Wi-Fi changes.
  sql(`update public.card_revisions set content = regexp_replace(content::text, 'http://[^/"]+:54321/', '${url}/', 'g')::jsonb where content::text like '%:54321/%'`);
  const s = status();
  if (!s) stop('The database on this PC is not running. Start it with: npm run db:start');
  writeFileSync('.env.local', [
    '# The database on this PC, written by scripts/local-db.mjs (docs/local-database.md). The live keys are in .env.live.',
    `NEXT_PUBLIC_SUPABASE_URL=${url}`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${s.PUBLISHABLE_KEY}`, `SUPABASE_SECRET_KEY=${s.SECRET_KEY}`,
    '# Cloudflare’s published test keys: a check that always goes through. Never the real ones.',
    'NEXT_PUBLIC_TURNSTILE_SITE_KEY=1x00000000000000000000AA', 'TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA', ''].join('\n'));
  return url;
}

/** Runs SQL as the owner, all of it or none of it. */
function sql(text) {
  const r = run('docker', ['exec', '-i', 'supabase_db_village', 'psql', '-U', 'postgres', '-d', 'postgres', '-q', '-v', 'ON_ERROR_STOP=1', '-1', '-t', '-A', '-f', '-'], { input: text, maxBuffer: 64 << 20 });
  if (r.status !== 0) stop(`The database refused it:\n${r.stderr.slice(-3000)}`);
  return r.stdout.trim();
}
/** The live gateway takes the public key out of an address (the site puts it there, so the browser needn't ask permission first:
 *  src/lib/supabase/plain-read.ts). The one here passes it on, and the database takes it for a column. This teaches it. */
function openGate() {
  const at = '/home/kong/kong.yml', yml = run('docker', ['exec', 'supabase_kong_village', 'cat', at]).stdout ?? '';
  if (yml.includes('- apikey # taken out')) return;
  const told = yml.replace(/(- name: rest-v1\n[\s\S]*?- name: request-transformer\n\s+config:\n)(\s+)(add:)/, '$1$2remove:\n$2  querystring:\n$2    - apikey # taken out\n$2$3');
  const wrote = told !== yml && run('docker', ['exec', '-i', '-u', 'root', 'supabase_kong_village', 'sh', '-c', `cat > ${at}`], { input: told }).status === 0;
  if (!wrote || run('docker', ['restart', 'supabase_kong_village']).status !== 0) stop("Supabase's local gateway has changed, so openGate in scripts/local-db.mjs needs another look.");
}
const seeded = () => sql("select to_regclass('public.games') is not null and exists (select 1 from auth.users)") === 't';
const secs = (from) => `${Math.round((Date.now() - from) / 1000)} s`;

const command = process.argv[2];
if (!['start', 'reset', 'stop', 'status'].includes(command)) stop('Say which: start, reset, stop or status.');
if (command === 'stop') { needDocker(); supabase('stop'); say('Stopped. Its content is kept for next time.'); process.exit(0); }
needDocker();
const from = Date.now();
// A rebuild takes the database away for a minute and gives every entry a new id: browser tests running now would fail for no reason.
if (command === 'reset') {
  const sites = readdirSync('.').flatMap((d) => /^\.next-test-(\d+)$/.exec(d)?.[1] ?? []);
  const busy = (await Promise.all(sites.map((port) => fetch(`http://localhost:${Number(port) + 1000}/test-db-status`).then(() => port, () => null)))).filter(Boolean);
  if (busy.length) stop(`Browser tests, or a test copy of the site, are running on port ${busy.join(' and ')}, maybe from another chat. Nothing was changed. Try again when they're done.`);
}
if (command === 'start' || command === 'reset') {
  if (!existsSync('.env.live') && /supabase\.co/.test(existsSync('.env.local') ? readFileSync('.env.local', 'utf8') : '')) stop('.env.local still holds the live keys. Move them to .env.live first (docs/local-database.md).');
  lay();
  const running = isUp();
  if (!running) { say('Starting the database on this PC (about a minute; the first time ever, it downloads for a few)...'); supabase(`start -x ${WITHOUT}`); }
  if (command === 'reset' && running) { say('Building it again from the migrations...'); supabase('db reset --no-seed'); }
  // Migrations added since it was built.
  const done = new Set(sql('select version from supabase_migrations.schema_migrations').split(/\s+/));
  const fresh = readdirSync(TO).filter((f) => !done.has(f.split('_')[0]));
  if (fresh.length) { say(`New here: ${fresh.join(', ')}`); supabase('migration up --local --include-all'); }
  sql(readFileSync('supabase/local/after.sql', 'utf8'));
  openGate();
}
if (!isUp()) stop('The database on this PC is not running. Start it with: npm run db:start');
if (command !== 'status' && !seeded()) {
  say('Filling it with made-up content...');
  const store = `http://${lanAddress() ?? 'localhost'}:54321/storage/v1/object`, key = status().SECRET_KEY;
  // The pictures first: a start that stops here is filled by the next one. The store takes a few seconds to answer after a rebuild.
  await Promise.all((await draw()).map(async (p) => {
    for (let tries = 1; ; tries++) {
      const r = await fetch(`${store}/${p.bucket}/${p.path}`, { method: 'POST', headers: { apikey: key, authorization: `Bearer ${key}`, 'content-type': 'image/webp', 'x-upsert': 'true' }, body: p.body }).catch((e) => new Response(String(e), { status: 503 }));
      if (r.ok) return;
      if (r.status < 500 || tries === 30) stop(`A made-up picture could not be stored: ${r.status} ${(await r.text()).slice(0, 300)}`);
      await new Promise((next) => setTimeout(next, 1000));
    }
  }));
  sql(`${readFileSync('supabase/seed.sql', 'utf8')}\n${readFileSync('supabase/seed-app.sql', 'utf8')}\n${fill(`${store}/public`)}`);
  sql(villagers(JSON.parse(sql(WORLD))));
  // The browser tests' saved answers were about the content before this.
  rmSync('.test-db', { recursive: true, force: true });
}
const url = writeEnv();
say(`${command === 'status' ? 'Running' : `Ready in ${secs(from)}`}.
  Site      ${url.replace(':54321', ':3000')}   (with npm run dev; this is the address for your phone)
  Database  ${url}
  Emails    ${url.replace(':54321', ':54324')}   (sign-in links land here, not in a real inbox)
  Sign in as ${PLAYERS.map((p) => `\n    ${`${p.key}@example.com`.padEnd(22)} ${p.about}`).join('')}`);
