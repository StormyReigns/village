import type { SupabaseClient } from '@supabase/supabase-js';
import { checkWebhook } from './discord.ts';

// Whether the phone alerts can reach Discord (docs/errors.md, "Is it working?"): one for errors, one for serious reports. Both are silent when
// they can't be sent, so the Staff room says it to the Admin. What's wrong is all that leaves the server: never the link, or a part of it.

export type PushTrouble = 'off' | 'wrong' | 'away' | /** What Discord answered. */ number;
/** Each alert's trouble; null where it works. */
export interface Pushes { errors: PushTrouble | null; reports: PushTrouble | null }

/** Asks Discord whether it knows the link, which posts nothing. Never throws, and never says the link. */
export async function checkPush(hook: string | undefined, ask: typeof fetch = fetch): Promise<PushTrouble | null> {
  if (!hook?.trim()) return 'off';
  const to = checkWebhook(hook);
  if (!to.ok) return 'wrong';
  try {
    const r = await ask(to.url, { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(4000) });
    // Its answer has the link in it: left unread.
    await r.body?.cancel().catch(() => {});
    return r.ok ? null : r.status;
  } catch { return 'away'; }
}

/** What /api/pushes answers. Who's asking is the database's word, as in may_appoint: the channels are the Admin's own, so nobody else is told. `live`: only
 *  the live site has the links, so anywhere else there's nothing to say, even to the Admin. */
export async function pushesFor(db: Pick<SupabaseClient, 'auth' | 'from'> | null, live: boolean, check: { errors: () => Promise<PushTrouble | null>; reports: () => Promise<PushTrouble | null> }): Promise<{ status: 200 | 403; pushes: Pushes | null }> {
  const { data: { user } } = await db?.auth.getUser() ?? { data: { user: null } };
  const { data: me } = user ? await db!.from('profiles').select('is_founder').eq('id', user.id).maybeSingle() : { data: null };
  if (me?.is_founder !== true) return { status: 403, pushes: null };
  if (!live) return { status: 200, pushes: null };
  const [errors, reports] = await Promise.all([check.errors(), check.reports()]);
  return { status: 200, pushes: { errors, reports } };
}

const WHY = (t: PushTrouble, name: string) => (t === 'off' ? `are off: the site has no Discord link (${name})`
  : t === 'wrong' ? `are off: the link isn’t a Discord webhook (${name})`
    : t === 'away' ? 'may not arrive: Discord can’t be reached right now'
      : t === 401 || t === 404 ? `are off: Discord doesn’t know the link any more (${t}, ${name})`
        : `may not arrive: Discord answered ${t} just now`);
/** What the Admin is told, a line for each that's wrong. None when both work. */
export const pushLines = (p: Pushes): string[] => ([['errors', 'errors', 'ERRORS_DISCORD_WEBHOOK'], ['reports', 'serious reports', 'REPORTS_DISCORD_WEBHOOK']] as const)
  .flatMap(([key, what, name]) => { const t = p[key]; return t === null ? [] : [`Phone alerts for ${what} ${WHY(t, name)}.`]; });
