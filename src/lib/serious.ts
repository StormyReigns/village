import { checkWebhook } from './discord.ts';
import { postTo } from './oops-send.ts';
import { SERIOUS } from './reports.ts';
import { SITE_URL } from './site.ts';

// A serious report, told in the team's own Discord channel (docs/staff.md, "Serious reports"): that it's waiting, its reason and the way to
// the Staff room. Never the words, a name or a picture: the database gives a number and a reason, and nothing else (claim_serious).

export interface Waiting { flag_id: number; reason: string }
export interface Desk { claim: () => Promise<Waiting[]>; told: (ids: number[]) => Promise<void> }

/** One line, however many there are. */
export function seriousWords(list: Waiting[]): string {
  const kinds = SERIOUS.flatMap(({ key, label }) => { const n = list.filter((r) => r.reason === key).length; return n ? [n > 1 && list.length > n ? `${label} (${n})` : label] : []; });
  return `${list.length === 1 ? 'A serious report is waiting' : `${list.length} serious reports are waiting`}: **${kinds.join(', ')}** · ${SITE_URL}/staff`;
}

/** The log was told there's no channel: once, not every ten minutes. */
let saidOff = false;

/** Tells of the ones nobody was told of. One that can't be sent is taken up again by the next call, from five minutes on. Never throws. */
export async function tellOfSerious({ hook, desk, post = fetch, wait = 2000 }: { hook: string | undefined; desk: Desk | null; post?: typeof fetch; wait?: number }): Promise<number> {
  if (!hook?.trim()) {
    if (!saidOff) { saidOff = true; console.error("Serious reports aren't told: REPORTS_DISCORD_WEBHOOK is missing on this server."); }
    return 0;
  }
  const to = checkWebhook(hook);
  if (!to.ok) { console.error("Serious reports aren't told: REPORTS_DISCORD_WEBHOOK isn't a Discord webhook link."); return 0; }
  if (!desk) { console.error("Serious reports aren't told: SUPABASE_SECRET_KEY is missing on this server."); return 0; }
  try {
    const list = await desk.claim();
    if (!list.length) return 0;
    let said = 'it couldn\'t be reached';
    for (const last of [false, true]) {
      const r = await postTo(to.url, 'Village reports', seriousWords(list), post).catch(() => null);
      if (r?.ok) { await desk.told(list.map((x) => x.flag_id)); return list.length; }
      if (r) said = `it answered ${r.status}`;
      if (!last) await new Promise((done) => setTimeout(done, wait));
    }
    console.error(`A serious report couldn't be told to Discord: ${said}.`);
  } catch { console.error("Serious reports couldn't be told: the database couldn't be asked."); }
  return 0;
}
