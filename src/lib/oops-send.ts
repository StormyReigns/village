import { checkWebhook } from './discord.ts';
import { sameOops, type Oops } from './oops.ts';

// How an error reaches the team's own Discord channel (docs/errors.md), and how seldom. The counts are this server's own: Vercel can
// run a few at once, each with its own. What's sent and when are decided here; the channel's address is read in oops-server.ts.

const MIN = 60_000;
export const CAPS = {
  /** The same error, once in this long. */ again: 10 * MIN,
  /** In any hour, all told; and how many of those a browser may use, so made-up ones never keep the server's own out. */ hour: 30, browser: 20,
  /** One visitor's, in `again`. */ visitor: 10,
  /** How many things are remembered at once. */ kept: 500,
} as const;

export interface Counts { sent: { at: number; browser: boolean }[]; seen: Map<string, { at: number; more: number }>; visitors: Map<string, number[]>; quiet: number }
export const noCounts = (): Counts => ({ sent: [], seen: new Map(), visitors: new Map(), quiet: 0 });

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

/** In a code box, where nothing is a link, a mention or bold. */
const plain = (s: string) => s.replace(/`/g, "'");
export function words(o: Oops, browser: boolean, deploy: string, more: number): string {
  return [
    `**${browser ? 'In a browser' : 'On the server'}** · \`${plain(o.path)}\``,
    '```', plain(`${o.name}: ${o.line}`), ...(o.stack ? [plain(o.stack)] : []), '```',
    [`deploy ${o.build || deploy || 'unknown'}`, more && `${more} more like it since the last message`].filter(Boolean).join(' · '),
  ].join('\n').slice(0, 1900);
}

/** Sends one, or doesn't. Never throws, and never says the address. */
export async function sendOops(o: Oops | null, browser: boolean, { hook, deploy, counts, now = Date.now(), post = fetch }: {
  /** The channel's webhook; without one nothing is sent. */ hook: string | undefined; deploy: string; counts: Counts; now?: number; post?: typeof fetch;
}): Promise<boolean> {
  if (!o || !hook?.trim()) return false;
  const to = checkWebhook(hook);
  if (!to.ok) { console.error("Errors aren't sent: ERRORS_DISCORD_WEBHOOK isn't a Discord webhook link."); return false; }
  const go = take(counts, o, browser, now);
  if (!go) return false;
  try {
    const r = await post(to.url, {
      method: 'POST', headers: { 'content-type': 'application/json' }, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(4000),
      body: JSON.stringify({ username: 'Village errors', content: words(o, browser, deploy, go.more), allowed_mentions: { parse: [] }, flags: 4 }),
    });
    if (r.ok) return true;
    // Asked to slow down, or the channel is gone: quiet for a while either way.
    counts.quiet = now + CAPS.again;
    console.error(`An error couldn't be sent to Discord: it answered ${r.status}.`);
  } catch { counts.quiet = now + MIN; console.error("An error couldn't be sent: Discord couldn't be reached."); }
  return false;
}
