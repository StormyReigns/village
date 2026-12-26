// After the last test: how much the live database was asked (scripts/test-db.mjs), and a failed run if a test tried to
// change it. The change itself was refused.
export default async function check() {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const res = await fetch(`${base}/test-db-status`).catch(() => null);
  if (!res) return;  // the site never started: that's its own failure
  const { saved, live, changes } = await res.json() as { saved: number; live: number; changes: string[] };
  console.log(`\nDatabase: ${saved} answers from the saved copy, ${live} asked live.`);
  if (changes.length) throw new Error(`Tests tried to change the live database, and were refused. Stand in for these (page.route):\n  ${[...new Set(changes)].join('\n  ')}`);
}
