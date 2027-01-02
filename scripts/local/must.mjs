// For the speed checks: one that can't find what it drives says so and stops, instead of hanging or printing a gap. The site moves on
// under these scripts, and a number that's quietly missing looks like a good one.
/**
 * `step(what)`: what the script is doing now. If nothing new is said for `limit` ms, the run stops with those words.
 * `must(value, what)`: the value, or a stop that names what wasn't there.
 */
export function loud(script, limit = 60_000) {
  let now = 'starting', timer;
  const stop = (why) => { console.error(`\n${script} stopped while ${now}:\n  ${why}\nIf the site has changed, mend the script (scripts/${script}.mjs); no numbers were printed.`); process.exit(1); };
  const step = (what, ms = limit) => { now = what; clearTimeout(timer); timer = setTimeout(() => stop(`nothing happened for ${Math.round(ms / 1000)} seconds.`), ms); timer.unref(); };
  step(now);
  process.on('uncaughtException', (e) => stop(String(e?.message ?? e).replace(/\x1b\[\d+m/g, '').split('\n').filter((l) => l.trim()).slice(0, 6).join('\n  ')));
  return { step, must: (value, what) => { if (value === null || value === undefined || value === false || Number.isNaN(value)) throw new Error(`not found: ${what}`); return value; } };
}
/** How long a script looks for one thing on a page. */
export const LOOK_MS = 15_000;
