import { checkWebhook } from './discord.ts';
import { sameOops, type Oops } from './oops.ts';

// How an error reaches the Staff room and the team's own Discord channel (docs/errors.md), and how seldom. The database keeps one count for
// every server Vercel runs (20270201000000_trouble.sql); the counts here are this server's own, for when it can't be asked. The channel's
// address and the database's key are read in oops-server.ts.

const MIN = 60_000;
export const CAPS = {
  /** The same error, once in this long. */ again: 10 * MIN,
  /** In any hour, all told; and how many of those a browser may use, so made-up ones never keep the server's own out. */ hour: 30, browser: 20,
  /** One visitor's, in `again`. */ visitor: 10,
  /** The database is asked about the same error once in this long, the rest counted here; and how many times in any minute, and how many
   *  of those for a browser, so made-up ones never keep the server's own from being written down. */ write: MIN, writes: 30, browserWrites: 20,
  /** How many things are remembered at once. */ kept: 500,
} as const;

export interface Counts { sent: { at: number; browser: boolean }[]; seen: Map<string, { at: number; more: number }>; visitors: Map<string, number[]>; quiet: number;
  /** What the database was last given, and how many since. */ kept: Map<string, { at: number; more: number }>; writes: { at: number; browser: boolean }[]; /** It couldn't be reached: not asked until then. */ away: number;
  /** The log was told there's no channel. */ saidOff?: boolean }
export const noCounts = (): Counts => ({ sent: [], seen: new Map(), visitors: new Map(), quiet: 0, kept: new Map(), writes: [], away: 0 });

const trim = (m: Map<string, unknown>) => { for (const k of m.keys()) { if (m.size <= CAPS.kept) break; m.delete(k); } };

/** May this visitor send another? */
export function visitorMay(c: Counts, who: string, now: number): boolean {
  const had = (c.visitors.get(who) ?? []).filter((at) => now - at < CAPS.again);
  if (had.length >= CAPS.visitor) return false;
  c.visitors.delete(who);
  c.visitors.set(who, [...had, now]);
  trim(c.visitors);
  return true;
}

/** Whether to send it now, and how many like it weren't since the last that was. Counted as sent when it's yes. */
export function take(c: Counts, o: Oops, browser: boolean, now: number): { more: number } | null {
  const key = `${browser} ${sameOops(o)}`, had = c.seen.get(key);
  c.sent = c.sent.filter((s) => now - s.at < 60 * MIN);
  const full = now < c.quiet || c.sent.length >= CAPS.hour || (browser && c.sent.filter((s) => s.browser).length >= CAPS.browser);
  if (full || (had && now - had.at < CAPS.again)) { if (had) had.more += 1; return null; }
  c.seen.delete(key);
  c.seen.set(key, { at: now, more: 0 });
  trim(c.seen);
  c.sent.push({ at: now, browser });
  return { more: had?.more ?? 0 };
}

/** Gives it to the database, which counts it and says whether Discord is told (a number: how many like it weren't). Null: not now. */
export type Keep = (o: Oops, browser: boolean, times: number) => Promise<number | null>;
/** Kept, and what the database says; or what this server's own counts say, where it can't be asked. */
async function decide(c: Counts, o: Oops, browser: boolean, now: number, keep: Keep | null): Promise<{ more: number } | null> {
  if (!keep || now < c.away) return take(c, o, browser, now);
  const key = `${browser} ${sameOops(o)}`, had = c.kept.get(key);
  c.writes = c.writes.filter((w) => now - w.at < MIN);
  // A loop: counted here, and given with the next one.
  const full = c.writes.length >= CAPS.writes || (browser && c.writes.filter((w) => w.browser).length >= CAPS.browserWrites);
  if (full || (had && now - had.at < CAPS.write)) { if (had) had.more += 1; return null; }
  c.kept.delete(key);
  c.kept.set(key, { at: now, more: 0 });
  trim(c.kept);
  c.writes.push({ at: now, browser });
  try {
    const more = await keep(o, browser, 1 + (had?.more ?? 0));
    return more === null ? null : { more };
  } catch {
    c.away = now + MIN;
    console.error("An error couldn't be kept for the Staff room.");
    return take(c, o, browser, now);
  }
}

/** In a code box, where nothing is a link, a mention or bold. */
const plain = (s: string) => s.replace(/`/g, "'");
export function words(o: Oops, browser: boolean, deploy: string, more: number): string {
  return [
    `**${browser ? 'In a browser' : 'On the server'}** · \`${plain(o.path)}\``,
    '```', plain(`${o.name}: ${o.line}`), ...(o.stack ? [plain(o.stack)] : []), '```',
    [`deploy ${o.build || deploy || 'unknown'}`, more && `${more} more like it since the last message`].filter(Boolean).join(' · '),
  ].join('\n').slice(0, 1900);
}

/** Posts to a webhook of the team's own. It never says the address. */
export const postTo = (url: string, username: string, content: string, post: typeof fetch = fetch) => post(url, {
  method: 'POST', headers: { 'content-type': 'application/json' }, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(4000),
  body: JSON.stringify({ username, content, allowed_mentions: { parse: [] }, flags: 4 }),
});

/** Keeps one for the Staff room and sends it, or doesn't. Never throws. True when Discord has it. */
export async function sendOops(o: Oops | null, browser: boolean, { hook, keep = null, deploy, counts, now = Date.now(), post = fetch }: {
  /** The channel's webhook; without one nothing is sent. */ hook: string | undefined; /** Null where errors aren't kept. */ keep?: Keep | null; deploy: string; counts: Counts; now?: number; post?: typeof fetch;
}): Promise<boolean> {
  const to = hook?.trim() ? checkWebhook(hook) : null;
  // Once, not with every error. Only the live site keeps them, and only it has a channel to miss.
  if (!to && keep && !counts.saidOff) { counts.saidOff = true; console.error("Errors aren't sent to Discord: ERRORS_DISCORD_WEBHOOK is missing on this server."); }
  if (!o || (!to && !keep)) return false;
  if (to && !to.ok) console.error("Errors aren't sent: ERRORS_DISCORD_WEBHOOK isn't a Discord webhook link.");
  const go = await decide(counts, { ...o, build: o.build || deploy }, browser, now, keep);
  if (!go || !to?.ok || now < counts.quiet) return false;
  try {
    const r = await postTo(to.url, 'Village errors', words(o, browser, deploy, go.more), post);
    if (r.ok) return true;
    // Asked to slow down, or the channel is gone: quiet for a while either way.
    counts.quiet = now + CAPS.again;
    console.error(`An error couldn't be sent to Discord: it answered ${r.status}.`);
  } catch { counts.quiet = now + MIN; console.error("An error couldn't be sent: Discord couldn't be reached."); }
  return false;
}
