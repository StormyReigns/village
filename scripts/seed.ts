// Made-up forum and chat content for trying the site (Build 34; docs/forums.md, "Seed content").
// On the live site, on purpose, with the keys in .env.live. The database on this PC has it already (scripts/local/fill.ts).
//   npm run seed:live -- add       puts it in (nothing happens if it's already there)
//   npm run seed:live -- remove    takes all of it out, and nothing else
//   npm run seed:live -- counts    how many rows are seed, and how many are real
//   npm run seed:live -- show everyone | me      who sees it on the site: everyone, or only the Village's staff (as it starts)
//   npm run seed:live -- check     builds it and reads it back, without writing anything
// Needs SUPABASE_SECRET_KEY in .env.live (Supabase, Project Settings, API Keys). Never put that key in the site's code or on Vercel.
import { readdirSync, readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { SEED_CAST, seedId } from '../src/lib/seed-lines.ts';
import { onlyLocal } from './local/only-local.mjs';
import { buildSeed, GAMES, type Entry } from './seed/build.ts';

const MATT = 'stormyreigns';
/** The entry chat where someone answers a real message of Matt's ("Another test"). Once that's gone, so is the made-up chat about it. */
const CARD = 'card:7094d99d-ae4d-4e5a-931d-dfb95600eeeb', CARD_MESSAGE = 234;
/** The popular messages that make a system line, one a game. */
const BUSY = ['oot-run#22', 'fw-story-eshmel#10'];
/** A real update that went live: the win line is about it, and names whoever really built it. */
const WINS = ['9d5c0b35-3809-43f0-86c5-bdc190023702'];
/** What Matt follows, and how many messages wait for him in each. */
const FOLLOWS: [string, number][] = [['oot-tier-masks', 3], ['fw-recruit', 4], ['site-next', 5], ['oot-run', 0], ['talk-pins', 0]];

const [command = '', arg] = process.argv.slice(2);
const url = process.env.NEXT_PUBLIC_SUPABASE_URL, secret = process.env.SUPABASE_SECRET_KEY;
const key = command === 'check' ? secret || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY : secret;
const stop = (words: string): never => { console.log(words); process.exit(1); };
if (!url || !key) stop('Add SUPABASE_SECRET_KEY=... to .env.live first: Supabase, Project Settings, API Keys, a secret key.');
onlyLocal(url, 'This');
const db = createClient(url!, key!, { auth: { persistSession: false } });

type Counts = Record<string, { seed: number; real: number }>;
async function call<T>(fn: string, args?: object): Promise<T> {
  const { data, error } = await db.rpc(fn, args);
  if (error) stop(`${fn} failed, and nothing was changed: ${error.message}`);
  return data as T;
}
const table = (rows: Record<string, unknown>) => console.table(rows);

async function build() {
  const entries: Entry[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from('card_pointers').select('card:cards!inner(id,game_id,block_key),revision:card_revisions(content)')
      .eq('channel', 'stable').order('card_id').range(from, from + 999);
    if (error) stop('Could not read the entries: ' + error.message);
    for (const r of data as unknown as { card: { id: string; game_id: string; block_key: string }; revision: { content: { name: string; spoiler?: boolean } } }[]) {
      entries.push({ id: r.card.id, game: r.card.game_id, block: r.card.block_key, name: r.revision.content.name, spoiler: !!r.revision.content.spoiler });
    }
    if (data!.length < 1000) break;
  }
  const [blocks, matt, mine] = await Promise.all([
    db.from('game_blocks').select('game_id, block_key'), db.from('profiles').select('id').eq('username', MATT).single(),
    db.from('chat_messages').select('id').eq('id', CARD_MESSAGE).is('removed_at', null),
  ]);
  const failed = blocks.error ?? matt.error ?? mine.error;
  if (failed) stop('Could not read the Blocks, your profile or your message: ' + failed.message);
  const files = readdirSync('scripts/seed').filter((f) => f.endsWith('.txt')).sort().map((f) => readFileSync(`scripts/seed/${f}`, 'utf8'));
  const seed = buildSeed(files, { matt: matt.data!.id, entries, blocks: blocks.data!.map((b) => ({ game: b.game_id, key: b.block_key })), card: mine.data!.length ? CARD : null, now: Date.now() });
  const has = (k: string) => seed.messages.find((m) => m.key === k) ?? stop(`No message ${k}`)!;
  BUSY.forEach(has);
  return { ...seed, busy: BUSY, wins: WINS, follows: FOLLOWS.map(([k, unread]) => { const m = has(`${k}#1`); return { who: matt.data!.id, scope: m.scope, game: m.game, thread: `@${k}#1`, unread }; }) };
}

/** Messages and chats in each forum. */
function perForum(seed: Awaited<ReturnType<typeof build>>) {
  const out: Record<string, { chats: Set<string>; messages: number; reactions: number }> = {};
  const place = new Map(seed.messages.map((m) => [m.key, m.scope === 'game' ? Object.entries(GAMES).find(([, g]) => g === m.game)![1] : m.scope === 'site' ? 'Village forum' : 'Village talk']));
  const row = (k: string) => (out[place.get(k)!] ??= { chats: new Set(), messages: 0, reactions: 0 });
  for (const m of seed.messages) { row(m.key).messages++; row(m.key).chats.add(m.key.split('#')[0]); }
  for (const r of seed.reactions) row(r.key).reactions++;
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, { ...v, chats: v.chats.size }]));
}

if (command === 'add') {
  const seed = await build();
  const got = await call<{ added: boolean; after: Counts }>('seed_add', { data: seed });
  console.log(got.added ? 'Added. In each forum:' : 'Already there, so nothing was added.');
  if (got.added) table(perForum(seed));
  table(got.after);
} else if (command === 'remove') {
  const got = await call<{ before: Counts; after: Counts; real_replies_taken_back: number }>('seed_remove');
  table(Object.fromEntries(Object.entries(got.before).map(([k, b]) => [k, { 'seed before': b.seed, 'seed after': got.after[k].seed, 'real before': b.real, 'real after': got.after[k].real }])));
  if (got.real_replies_taken_back) console.log(`${got.real_replies_taken_back} real replies inside made-up posts were hidden, not deleted.`);
} else if (command === 'counts') table(await call<Counts>('seed_counts'));
else if (command === 'show') {
  if (arg !== 'everyone' && arg !== 'me') stop('Say who: npm run seed:live -- show everyone, or npm run seed:live -- show me');
  await call('seed_show', { to_everyone: arg === 'everyone' });
  console.log(arg === 'everyone' ? 'Everyone sees the seed content now.' : 'Only the Village\'s staff sees the seed content now.');
} else if (command === 'check') {
  const seed = await build(), name = new Map(SEED_CAST.map((c, i) => [seedId(i + 1), c.key as string]));
  table(perForum(seed));
  console.log(`${seed.accounts.length} accounts, ${seed.messages.length} messages, ${seed.reactions.length} reactions, ${seed.votes.length} votes, ${seed.answers.length} best answers`);
  if (arg === 'replies') for (const m of seed.messages) if (m.reply) {
    const to = seed.messages.find((x) => x.key === m.reply)!;
    console.log(`${m.key} ${name.get(m.author)}: ${m.body.slice(0, 70)}   <-   ${name.get(to.author)}: ${to.body.replace(/\s+/g, ' ').slice(0, 70)}`);
  }
  if (arg === 'times') for (const m of seed.messages) console.log(m.at, m.key);
  if (arg === 'busy') for (const b of seed.busy) console.log(seed.messages.find((m) => m.key === b)!.body);
} else stop('Say which: add, remove, counts, show or check.');
