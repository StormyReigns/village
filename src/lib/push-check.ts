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

const WHY = (t: PushTrouble, name: string) => (t === 'off' ? `are off: the site has no Discord link (${name})`
  : t === 'wrong' ? `are off: the link isn’t a Discord webhook (${name})`
    : t === 'away' ? 'may not arrive: Discord can’t be reached right now'
      : t === 401 || t === 404 ? `are off: Discord doesn’t know the link any more (${t}, ${name})`
        : `may not arrive: Discord answered ${t} just now`);
/** What the Admin is told, a line for each that's wrong. None when both work. */
export const pushLines = (p: Pushes): string[] => ([['errors', 'errors', 'ERRORS_DISCORD_WEBHOOK'], ['reports', 'serious reports', 'REPORTS_DISCORD_WEBHOOK']] as const)
  .flatMap(([key, what, name]) => { const t = p[key]; return t === null ? [] : [`Phone alerts for ${what} ${WHY(t, name)}.`]; });
