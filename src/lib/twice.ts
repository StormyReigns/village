// Asking the database a second time before saying something couldn't load (docs/rewards.md, "When a profile can't load").
// A busy moment can time an answer out; a failed answer must never read as "nothing there" (2026-12-26: a profile said
// "Nothing of theirs is in an app yet" about someone with hundreds of entries live).

/** The function asked for isn't in the database: its SQL hasn't been run. Asking again won't help. */
export const notThere = (error: unknown) => (error as { code?: string } | null)?.code === 'PGRST202';

/** Asks, and once more after a moment if that failed. The second answer stands, failed or not. On the server, `ask` needs
 *  a signal of its own each time, or Next repeats the first reply (`really` in home-read.ts). */
export async function twice<T extends { error: unknown }>(ask: () => PromiseLike<T>, wait = 800): Promise<T> {
  const first = await ask();
  if (!first.error || notThere(first.error)) return first;
  await new Promise((ok) => setTimeout(ok, wait));
  return ask();
}
