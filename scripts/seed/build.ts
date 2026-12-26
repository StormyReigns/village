// Turns the conversations in scripts/seed/*.txt into what public.seed_add takes (20261226000000_seed_content.sql).
//
// == key | place/topic | started, hours ago | last message, hours ago     (place: oot, fw, site, talk; or a chat: oot/main,
//                                                                          oot/card:items/Hover Boots, fw/block:classes)
// who: words || more words ~~ 👍3 😂1      "||" ends a post's title; after "~~", its reactions,
//                                         and its votes: helped4 and best on an answer in Help, agree9 disagree2 on an opinion's post
// who>4: words                            a reply to the chat's 4th message (r234: to the real message 234)
// who!: words                             a spoiler. A line that starts with no name carries on the message above it
// In the words: @who tags someone (@MATT: Matt), #[Name] or #[block/Name] an entry, #[block:items] a Block; #[fw:...] from elsewhere
import { SEED_CAST, seedId } from '../../src/lib/seed-lines.ts';

export const GAMES = { oot: 'ocarina-of-time', fw: 'fortunes-weave' } as const;
type Short = keyof typeof GAMES;
export interface Entry { id: string; game: string; block: string; name: string; spoiler: boolean }
export interface World { matt: string; entries: Entry[]; blocks: { game: string; key: string }[]; /** The real chat 'matt/card' talks in; null leaves that chat out. */ card: string | null; now: number }
export interface Message { key: string; author: string; scope: string; game: string | null; topic: string | null; thread: string | null;
  reply: string | null; reply_id: number | null; body: string; spoiler: boolean; at: string }

const HOUR = 3600000;
const LINE = /^([a-z]+)(?:>(r?)(\d+))?(!?): (.*)$/;
const who = (key: string) => { const n = SEED_CAST.findIndex((c) => c.key === key); if (n < 0) throw new Error(`Nobody is called ${key}`); return seedId(n + 1); };
/** The same number from 0 to 1 for the same words, so every run reads the same. */
const dice = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0)!, 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822519); return ((h ^ (h >>> 13)) >>> 0) / 2 ** 32; };

/** When each message of a chat was said: spread over its days, mostly in the evenings, in order. */
function times(key: string, count: number, from: number, to: number, now: number): number[] {
  const first = now - from * HOUR, last = now - to * HOUR;
  const out = Array.from({ length: count }, (_, i) => {
    if (i === 0) return first;
    if (i === count - 1) return last;
    // Bunched: talk comes in bursts.
    const t = first + (last - first) * Math.min(1, (i + dice(`${key}${i}`) - 0.5) / (count - 1)), d = new Date(t);
    if (from - to > 30 && dice(`${key}${i}eve`) < 0.75) d.setHours(17 + Math.floor(dice(`${key}${i}h`) * 6), Math.floor(dice(`${key}${i}m`) * 60));
    return Math.min(Math.max(d.getTime(), first + i * 60000), last);
  }).sort((a, b) => a - b);
  // Never two at once.
  for (let i = 1; i < count; i++) out[i] = Math.max(out[i], out[i - 1] + 40000);
  return out;
}

export function buildSeed(files: string[], w: World) {
  const messages: Message[] = [], reactions: { key: string; profile: string; emoji: string; at: string }[] = [];
  const votes: { key: string; profile: string; value: 1 | -1; at: string }[] = [], answers: { key: string; at: string }[] = [];
  const said = (g: string | null, words: string, key: string) => words
    .replace(/#\[([^\]]+)\]/g, (_, name: string) => {
      const m = /^(oot|fw):(.+)$/.exec(name), game = m ? GAMES[m[1] as Short] : g, what = m ? m[2] : name;
      if (what.startsWith('block:')) {
        if (!w.blocks.some((b) => b.game === game && b.key === what.slice(6))) throw new Error(`${key}: no Block ${name}`);
        return `<#${game}:${what}>`;
      }
      const cut = what.indexOf('/'), hits = w.entries.filter((e) => e.game === game && (cut < 0 ? e.name === what : e.block === what.slice(0, cut) && e.name === what.slice(cut + 1)));
      if (hits.length !== 1) throw new Error(`${key}: ${hits.length} entries for ${name}`);
      if (hits[0].spoiler) throw new Error(`${key}: ${name} is a spoiler entry`);
      return `<#${game}:card:${hits[0].id}>`;
    })
    .replace(/@([A-Za-z]+)/g, (_, p: string) => `<@${p === 'MATT' ? w.matt : who(p)}>`);

  for (const file of files) for (const chat of file.split(/^== /m).slice(1)) {
    const [head, ...lines] = chat.split(/\r?\n/);
    const [key, where, from, to] = head.split('|').map((s) => s.trim());
    const cut = where.indexOf('/'), place = where.slice(0, cut), spot = where.slice(cut + 1);
    let game: string | null = GAMES[place as Short] ?? null, scope = game ? 'game' : place, topic: string | null = null, thread: string | null = null;
    if (place === 'matt') {
      if (!w.card) continue;
      scope = 'game'; game = GAMES.fw; thread = w.card;
    } else if (spot.startsWith('card:')) thread = /card:[^>]+/.exec(said(game, `#[${spot.slice(5)}]`, key))![0];
    else if (spot.startsWith('block:')) thread = /block:[^>]+/.exec(said(game, `#[${spot}]`, key))![0];
    else if (spot !== 'main') topic = spot;

    const rows: { m: RegExpExecArray; words: string }[] = [];
    for (const line of lines) {
      const m = LINE.exec(line);
      if (m) rows.push({ m, words: m[5] });
      else if (rows.length) rows.at(-1)!.words += `\n${line}`;
    }
    const at = times(key, rows.length, Number(from), Number(to), w.now);
    rows.forEach(({ m, words }, i) => {
      const [text, likes = ''] = words.trim().split(' ~~ '), id = `${key}#${i + 1}`, author = who(m[1]);
      if (m[3] && !m[2] && Number(m[3]) > i) throw new Error(`${id} answers a later message`);
      messages.push({
        key: id, author, scope, game, topic: i === 0 ? topic : null, thread: thread ?? (topic && i > 0 ? `@${key}#1` : null),
        reply: m[3] && !m[2] ? `${key}#${m[3]}` : null, reply_id: m[2] ? Number(m[3]) : null,
        body: said(game, text.replace(' || ', '\n\n').trim(), id), spoiler: !!m[4], at: new Date(at[i]).toISOString(),
      });
      // Everyone but the author, in an order of their own for each message and each kind of tap.
      const others = (kind: string) => SEED_CAST.map((c) => who(c.key)).filter((p) => p !== author).sort((a, b) => dice(id + kind + a) - dice(id + kind + b));
      const when = (profile: string) => new Date(Math.min(at[i] + dice(id + profile) * 5 * HOUR, w.now - 60000)).toISOString();
      let voted = 0;
      for (const like of likes.trim().split(/\s+/).filter(Boolean)) {
        if (like === 'best') { answers.push({ key: id, at: new Date(Math.min(at[i] + HOUR, w.now - 60000)).toISOString() }); continue; }
        const vote = /^(helped|agree|disagree)(\d+)$/.exec(like);
        if (vote) {
          const list = others('vote').slice(voted, voted += Number(vote[2]));
          for (const profile of list) votes.push({ key: id, profile, value: vote[1] === 'disagree' ? -1 : 1, at: when(profile) });
          continue;
        }
        const [, emoji, n] = /^(\D+)(\d+)$/.exec(like) ?? []; if (!emoji) throw new Error(`${id}: ${like}?`);
        others(emoji).slice(0, Number(n)).forEach((profile) => reactions.push({ key: id, profile, emoji, at: when(profile) }));
      }
    });
  }
  messages.sort((a, b) => a.at.localeCompare(b.at) || a.key.localeCompare(b.key, 'en', { numeric: true }));
  const accounts = SEED_CAST.map((c, i) => ({ id: seedId(i + 1), username: c.name.toLowerCase(), name: c.name, at: new Date(w.now - (24 + dice(c.key) * 30) * 24 * HOUR).toISOString() }));
  return { accounts, messages, reactions, votes, answers };
}
