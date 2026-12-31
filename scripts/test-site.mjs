// The copy of the site the browser tests run on (playwright.config.ts starts it): a real build, like the live site, on
// its own port. Not `next dev`: the tests stand in for some answers (page.route), which makes the browser ask for every
// page fresh, and dev answers that by skipping the site's cache. Each page view then read the live database again
// (20 reads for the front page, not 0) and full suites froze it for everyone (2026-12-25, docs/build-log.md).
// It reads the database on this PC (docs/local-database.md), through saved answers (scripts/test-db.mjs, docs/test-database.md),
// and starts that database first when it isn't running. Nothing here can reach the live one (scripts/local/only-local.mjs).
//
//   node scripts/test-site.mjs [port]     builds if needed, then serves on the port (3200), its database 1000 above
//
// It builds only when a file that goes into the site changed since its last build, or the saved answers were started
// again (the pages carry the database's content from when they were built). The build has a folder of its own: the
// database's address is baked into it, so a site started from the usual .next must never be this one.
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { onlyLocal } from './local/only-local.mjs';
import { dbPort, freshCopy, startTestDb } from './test-db.mjs';

const port = process.argv[2] ?? '3200';
const NEXT = 'node_modules/next/dist/bin/next';
const DIST = `.next-test-${port}`, TSCONFIG = `tsconfig.next-test-${port}.json`;
const STAMP = `${DIST}/test-site.json`;
const say = (words) => console.error(`[test site] ${words}`);
const read = (file) => (existsSync(file) ? readFileSync(file, 'utf8') : '');

/** One fingerprint of everything that goes into a build: each file's name, size and time. */
function fingerprint() {
  const hash = createHash('sha1');
  const add = (path) => {
    if (!existsSync(path) || path.endsWith('.test.ts')) return;
    const s = statSync(path);
    if (s.isDirectory()) for (const name of readdirSync(path).sort()) add(join(path, name));
    else hash.update(`${path}|${s.size}|${s.mtimeMs}\n`);
  };
  ['src', 'public', 'package.json', 'package-lock.json', 'next.config.ts', 'postcss.config.mjs', 'tsconfig.json', '.env.local', 'scripts/test-games.mjs', 'scripts/test-gallery.mjs', 'scripts/test-creatures.mjs', 'scripts/test-mymap.mjs', 'scripts/test-sheets.mjs'].forEach(add);
  return hash.digest('hex');
}

// Running, and up to date with the migrations.
if (spawnSync(process.execPath, ['--disable-warning=MODULE_TYPELESS_PACKAGE_JSON', 'scripts/local-db.mjs', 'start'], { stdio: ['ignore', 'ignore', 'inherit'] }).status !== 0) process.exit(1);
// Its address comes from the file: in the tests' own environment it's already the stand-in's.
const env = read('.env.local');
const live = /^NEXT_PUBLIC_SUPABASE_URL=(\S+)/m.exec(env)?.[1], key = /^NEXT_PUBLIC_SUPABASE_(?:PUBLISHABLE|ANON)_KEY=(\S+)/m.exec(env)?.[1];
if (!live || !key) { say('needs NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in .env.local.'); process.exit(1); }
onlyLocal(live, 'The browser tests');
const copy = freshCopy();
await startTestDb({ port: dbPort(port), live: new URL(live).origin, key });
// Every program the site starts closes the door to the live database too.
const shut = `--import=${pathToFileURL('scripts/local/only-local.mjs').href}`;
const site = { ...process.env, NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ''} ${shut}`.trim(), NEXT_PUBLIC_SUPABASE_URL: `http://localhost:${dbPort(port)}`, VILLAGE_TEST_DIST: DIST, VILLAGE_TEST_TSCONFIG: TSCONFIG };

const now = fingerprint();
const last = JSON.parse(read(STAMP) || '{}');
if (last.files !== now || last.build !== read(`${DIST}/BUILD_ID`) || last.copy !== copy) {
  say('building the site first (about a minute)...');
  // Saved database answers and pages from an older build would show old content.
  for (const old of [STAMP, `${DIST}/cache/fetch-cache`, `${DIST}/server/route-cache`]) rmSync(old, { recursive: true, force: true });
  // Its own TypeScript settings too, or the build would write its folder's name into the shared file.
  const shared = JSON.parse(read('tsconfig.json'));
  writeFileSync(TSCONFIG, JSON.stringify({ extends: './tsconfig.json', include: shared.include.map((p) => p.replace(/^\.next\//, `${DIST}/`)), exclude: shared.exclude }, null, 2));
  // Not spawnSync: the build asks the stand-in, which runs in this process.
  const said = [];
  const built = spawn(process.execPath, [NEXT, 'build'], { env: site });
  for (const out of [built.stdout, built.stderr]) out.on('data', (d) => said.push(d));
  const code = await new Promise((done) => built.on('close', done));
  if (code !== 0) {
    say(`the build failed:\n${Buffer.concat(said).toString('utf8').slice(-4000)}`);
    process.exit(1);
  }
  writeFileSync(STAMP, JSON.stringify({ files: now, build: read(`${DIST}/BUILD_ID`), copy }));
}
const running = spawn(process.execPath, [NEXT, 'start', '-p', port], { stdio: 'inherit', env: site });
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => running.kill());
running.on('exit', (code) => process.exit(code ?? 0));
