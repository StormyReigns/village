// The copy of the site the browser tests run on (playwright.config.ts starts it): a real build, like the live site, on
// its own port. Not `next dev`: the tests stand in for some answers (page.route), which makes the browser ask for every
// page fresh, and dev answers that by skipping the site's cache. Each page view then read the live database again
// (20 reads for the front page, not 0) and full suites froze it for everyone (2026-12-25, docs/build-log.md).
//
//   node scripts/test-site.mjs [port]     builds if needed, then serves on the port (3200)
//
// It builds only when a file that goes into the site changed since its last build, or that build is over 6 hours old
// (the pages carry the database's content from when they were built).
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const port = process.argv[2] ?? '3200';
const NEXT = 'node_modules/next/dist/bin/next';
const STAMP = '.next/test-site.json';
const MAX_AGE = 6 * 60 * 60 * 1000;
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
  ['src', 'public', 'package.json', 'package-lock.json', 'next.config.ts', 'postcss.config.mjs', 'tsconfig.json', '.env.local'].forEach(add);
  return hash.digest('hex');
}

const now = fingerprint();
const last = JSON.parse(read(STAMP) || '{}');
const fresh = last.files === now && last.build === read('.next/BUILD_ID') && Date.now() - last.at < MAX_AGE;
if (!fresh) {
  say('building the site first (about a minute)...');
  // Saved database answers and pages from an older build would show old content.
  for (const old of [STAMP, '.next/cache/fetch-cache', '.next/server/route-cache']) rmSync(old, { recursive: true, force: true });
  const built = spawnSync(process.execPath, [NEXT, 'build'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (built.status !== 0) {
    say(`the build failed:\n${`${built.stdout ?? ''}${built.stderr ?? ''}`.slice(-4000)}`);
    process.exit(1);
  }
  writeFileSync(STAMP, JSON.stringify({ files: now, build: read('.next/BUILD_ID'), at: Date.now() }));
}
const site = spawn(process.execPath, [NEXT, 'start', '-p', port], { stdio: 'inherit' });
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => site.kill());
site.on('exit', (code) => process.exit(code ?? 0));
