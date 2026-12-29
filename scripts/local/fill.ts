// What fills the database on this PC after the migrations (docs/local-database.md), as SQL. The starter content (Fortune's Weave)
// comes from supabase/seed.sql and seed-app.sql; this adds a small Ocarina (ocarina.ts), made-up players, and what they've sent,
// said, voted and built. Every person here is invented, and their addresses go nowhere (example.com).
import { readdirSync, readFileSync } from 'node:fs';
import { buildSeed, type Entry as SeedEntry } from '../seed/build.ts';
import { BLOCKS } from './ocarina.ts';
import { FACES, MAP } from './pictures.ts';

const FW = 'fortunes-weave', OOT = 'ocarina-of-time';
const id = (n: number) => `10ca1000-0000-4000-8000-${String(n).padStart(12, '0')}`;
/** Who can sign in here: an email address, and the link lands in the local inbox. Juniper runs the village. */
export const PLAYERS = [
  { key: 'juniper', name: 'Juniper', about: 'runs the village (the Founder)', days: 400 },
  { key: 'barley', name: 'Barley', about: "a moderator of Fortune's Weave", days: 200 },
  { key: 'clover', name: 'Clover', about: 'a builder with entries in the app', days: 90 },
  { key: 'fennel', name: 'Fennel', about: 'a player who votes and chats', days: 40 },
  { key: 'thistle', name: 'Thistle', about: 'joined today, nothing done yet', days: 0 },
] as const;
type Who = (typeof PLAYERS)[number]['key'];
export const idOf = (who: Who) => id(PLAYERS.findIndex((p) => p.key === who) + 1);

const q = (v: unknown): string => (v == null ? 'null' : typeof v === 'number' || typeof v === 'boolean' ? String(v)
  : typeof v === 'object' ? `${q(JSON.stringify(v))}::jsonb` : `'${String(v).replace(/'/g, "''")}'`);
const ago = (hours: number) => `now() - interval '${hours} hours'`;
/** From here on, the SQL runs as this player, so the site's own rules and triggers see who it is. Null: as the owner. */
const as = (who: Who | null) => `select set_config('request.jwt.claims', ${q(who ? JSON.stringify({ sub: idOf(who), role: 'authenticated' }) : '')}, true);`;
const card = (game: string, block: string, slug: string) => `(select id from public.cards where game_id = ${q(game)} and block_key = ${q(block)} and slug = ${q(slug)})`;

function players() {
  const out = [];
  for (const [i, p] of PLAYERS.entries()) {
    const at = ago(p.days * 24), email = `${p.key}@example.com`;
    out.push(`insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, confirmation_token, recovery_token,
        email_change_token_new, email_change, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
      values ('00000000-0000-0000-0000-000000000000', ${q(id(i + 1))}, 'authenticated', 'authenticated', ${q(email)}, '', ${at}, '', '', '', '',
        '{"provider":"email","providers":["email"]}', ${q({ name: p.name })}, ${at}, now());`,
    `insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
      values (gen_random_uuid(), ${q(id(i + 1))}, ${q(id(i + 1))}, 'email', ${q({ sub: id(i + 1), email, email_verified: true })}, now(), ${at}, now());`,
    `update public.profiles set username = ${q(p.key)}, display_name = ${q(p.name)}, created_at = ${at}, is_founder = ${p.key === 'juniper'} where id = ${q(id(i + 1))};`);
  }
  out.push(`insert into public.moderators (profile_id, game_id) values (${q(idOf('juniper'))}, null), (${q(idOf('barley'))}, ${q(FW)});`);
  return out;
}

function ocarina() {
  const out = [
    `insert into public.app_pages (game_id, page_key, title, short, icon, tint, blurb, position)
      values (${q(OOT)}, 'characters', 'Characters', 'People', 'Users', 'plum', 'Who you meet, and when.', 9) on conflict (game_id, page_key) do nothing;`,
  ];
  for (const [i, b] of BLOCKS.entries()) {
    const fields = b.fields.length ? q(b.fields) : 'null';
    out.push(`insert into public.game_blocks (game_id, block_key, title, position, page_key, type, look, icon, filters, fields)
      values (${q(OOT)}, ${q(b.key)}, ${q(b.title)}, ${i}, ${q(b.page)}, ${q(b.type)}, ${q(b.look)}, ${q(b.icon)}, array[${(b.filters ?? []).map(q).join(', ')}]::text[], ${fields})
      on conflict (game_id, block_key) do update set type = excluded.type, look = excluded.look, filters = excluded.filters, fields = excluded.fields, position = excluded.position;`);
  }
  const entries = BLOCKS.flatMap((b) => b.entries.map(({ id: slug, ...content }, position) => ({ block: b.key, slug, position, content })));
  out.push(`do $$ declare e jsonb; cid uuid; rid bigint; begin
    for e in select * from jsonb_array_elements(${q(entries)}) loop
      insert into public.cards (game_id, block_key, slug, position) values (${q(OOT)}, e ->> 'block', e ->> 'slug', (e ->> 'position')::int) returning id into cid;
      insert into public.card_revisions (card_id, content, summary) values (cid, e -> 'content', 'Made up for testing') returning id into rid;
      insert into public.card_pointers (card_id, channel, revision_id) values (cid, 'stable', rid);
    end loop; end $$;`);
  return out;
}

let drafts = 0;
/** A suggestion by someone. With `slug`, a fix to that entry; else a new one. `ship`: a moderator publishes it. */
function draft(who: Who, hours: number, game: string, block: string, title: string, change: Record<string, unknown>, more: { slug?: string; ship?: boolean; votes?: [Who, 1 | -1][]; status?: string; reason?: string; theory?: boolean; remove?: boolean } = {}) {
  const me = id(1000 + ++drafts);
  const base = more.slug ? `(select revision_id from public.card_pointers where channel = 'stable' and card_id = ${card(game, block, more.slug)})` : null;
  const content = base ? `(select content || ${q(change)} from public.card_revisions where id = ${base})` : q({ name: title, sections: [], categories: {}, ...change });
  const out = [
    `insert into public.drafts (id, game_id, block_key, kind, title, content, source, author_id, card_id, base_revision_id, theory, action, created_at)
      values (${q(me)}, ${q(game)}, ${q(block)}, 'fact', ${q(title)}, ${content}, 'I saw it in my game', ${q(idOf(who))}, ${more.slug ? card(game, block, more.slug) : 'null'}, ${base ?? 'null'}, ${Boolean(more.theory)}, ${q(more.remove ? 'remove' : 'edit')}, ${ago(hours)});`,
    ...(more.votes ?? []).map(([v, value]) => `insert into public.draft_votes (draft_id, voter_id, value) values (${q(me)}, ${q(idOf(v))}, ${value});`),
  ];
  if (more.ship) out.push(as('juniper'), `select public.ship_draft(${q(me)}::uuid);`, as(null),
    `update public.drafts set decided_at = ${ago(Math.max(1, hours - 5))} where id = ${q(me)};`,
    `update public.chat_messages set created_at = ${ago(Math.max(1, hours - 5))} where event ->> 'draft' = ${q(me)};`);
  if (more.status) out.push(`update public.drafts set status = ${q(more.status)}, decided_by = ${q(idOf('barley'))}, decided_at = now(), decline_reason = ${q(more.reason)} where id = ${q(me)};`);
  return out;
}

/** The made-up map, and a pin on it for most places. Written into the starter content before anyone changes it. */
function world() {
  const slugs = ['collapsed-fort', 'heretics-cave', 'galen-fort-ruins', 'rubess-forest', 'nowahs-cave', 'shadowy-cave', 'corroios-fort-ruins', 'hundred-hole-cave', 'masked-woods',
    'coris-mine', 'fort-hayn', 'dione-fort', 'valhalla-mine', 'beasts-path', 'cougar-woodlands', 'enno-isle', 'nemea-cavern', 'iapetus-cavern'];
  // Six across, three down, each a little off its line.
  const pins = Object.fromEntries(slugs.map((s, i) => [s, { x: 11 + (i % 6) * 15.5 + (i % 4), y: 18 + Math.floor(i / 6) * 31 + (i % 5) * 2 }]));
  return [
    `update public.game_blocks set map = ${q(MAP)} where game_id = ${q(FW)} and block_key = 'dungeons-and-places';`,
    `update public.card_revisions r set content = r.content || jsonb_build_object('spot', p.value) from public.cards c, jsonb_each(${q(pins)}) p
      where r.card_id = c.id and c.game_id = ${q(FW)} and c.block_key = 'dungeons-and-places' and c.slug = p.key;`,
  ];
}

const place = (Where: string) => [{ label: 'Where to get it', text: Where }];
function sent(pictures: string) {
  const face = (who: keyof typeof FACES) => ({ icon: `${pictures}/guide-pictures/${FACES[who]}` });
  return [
    // In the app already, oldest first (its lines in the chat go by when they were written): what makes a builder's page, the credits
    // and Just built. The one added and taken out again is from another week than the updates.
    ...draft('clover', 250, FW, 'items', 'Doubled Ladle', { sections: place('Shop: The test market') }, { ship: true }),
    ...draft('clover', 240, FW, 'items', 'Doubled Ladle', {}, { slug: 'doubled-ladle', remove: true, ship: true }),
    ...draft('clover', 60, FW, 'units', 'Alexandra', { description: 'Hits first and asks later. Bring someone who can heal.', ...face('alexandra') }, { slug: 'alexandra', ship: true, votes: [['fennel', 1], ['barley', 1]] }),
    ...draft('clover', 52, FW, 'items', 'Test Kitchen Ladle', { sections: place('Shop: The test market') }, { ship: true }),
    ...draft('juniper', 40, FW, 'units', 'Eshmel', { description: 'Stands in front, and stays there.', ...face('eshmel') }, { slug: 'eshmel', ship: true, votes: [['fennel', 1]] }),
    ...draft('juniper', 36, FW, 'classes', 'Diviner', face('diviner'), { slug: 'diviner', ship: true }),
    ...draft('juniper', 30, FW, 'items', 'Spare Button', { sections: place('Chest: A made-up cave') }, { ship: true }),
    ...draft('juniper', 26, FW, 'units', 'Sirocco', { description: 'Fast, and knows it.' }, { slug: 'sirocco', ship: true }),
    ...draft('clover', 24, FW, 'how-to', 'Recruitment', { name: 'Recruitment' }, { slug: 'recruit-a-unit', ship: true }),
    ...draft('juniper', 22, FW, 'classes', 'Dancer', face('dancer'), { slug: 'dancer', ship: true }),
    ...draft('fennel', 20, OOT, 'items', 'Bottle', { categories: { Type: 'Item' }, sections: [{ label: 'What it does', text: 'Holds one of anything.' }, ...place('Quest: Many places')], ...face('bottle') }, { ship: true }),
    ...draft('clover', 18, FW, 'dungeons-and-places', 'Niraga Mine', { spot: { x: 88, y: 88 } }, { slug: 'niraga-mine', ship: true, votes: [['fennel', 1]] }),
    ...draft('clover', 14, OOT, 'foes', 'Wolfos', { categories: { 'Role or class': 'Enemy' }, sections: [{ label: 'Location', text: 'Lost Woods' }], description: 'Circles you, then turns its back.', ...face('wolfos') }, { ship: true }),
    // Waiting for votes.
    ...draft('fennel', 9, FW, 'units', 'Anna', { description: 'Always has something to sell. This is a suggestion waiting for votes.' }, { slug: 'anna', votes: [['clover', 1], ['barley', 1]] }),
    ...draft('clover', 6, FW, 'items', 'Left-Handed Ladle', { sections: place('Shop: The test market') }, { votes: [['fennel', -1]] }),
    ...draft('fennel', 5, FW, 'last-chances', 'The market packs up', { description: 'Buy what you need before the tents go.', sections: [{ label: 'Before', text: 'Chapter 5' }] }, { theory: true }),
    ...draft('fennel', 4, OOT, 'people', 'Fishing Pond Owner', { categories: { 'Role or class': 'Challenge' }, sections: [{ label: 'Age', text: 'Child and adult' }, { label: 'Location', text: 'Lake Hylia' }], description: 'Keeps a record of the biggest fish.' }),
    // Not added.
    ...draft('fennel', 100, FW, 'items', 'Invisible Hat', {}, { status: 'declined', reason: "Nobody else could find it. Send it again with where you were?" }),
  ];
}

const say = (who: Who, hours: number, body: string, more: { game?: string | null; scope?: string; topic?: string; thread?: string; name?: string } = {}) => {
  const scope = more.scope ?? 'game', game = scope === 'game' ? more.game ?? FW : null;
  return `with m as (insert into public.chat_messages (scope, game_id, author_id, body, thread_key, topic_id, created_at)
    select ${q(scope)}, ${q(game)}, ${q(idOf(who))}, ${q(body)}, ${more.thread ?? 'null'},
      ${more.topic ? `(select id from public.chat_topics where scope = ${q(scope)} and key = ${q(more.topic)} order by game_id nulls first limit 1)` : 'null'}, ${ago(hours)} returning id)
    ${more.name ? `insert into local_said select ${q(more.name)}, id from m;` : 'select count(*) from m;'}`;
};
const under = (name: string) => `'post:' || (select id from local_said where name = ${q(name)})`;
function chat() {
  const eshmel = `'card:' || ${card(FW, 'units', 'eshmel')}`;
  return [
    'create temp table local_said (name text primary key, id bigint);',
    say('fennel', 70, 'Is the second cave worth it before chapter 4?\n\nI only have one healer.', { topic: 'help', name: 'cave' }),
    say('clover', 69, 'Yes, but go in with a full party.', { thread: under('cave') }),
    say('barley', 66, 'And save first. The door closes behind you.', { thread: under('cave') }),
    say('clover', 50, 'Two healers is one too many\n\nOne healer and one more sword got me through every map.', { topic: 'builds', name: 'healers' }),
    say('fennel', 49, 'I tried it. It works until it does not.', { thread: under('healers') }),
    say('barley', 44, 'Morning, everyone.'),
    say('fennel', 43, 'Morning! Who is on their second run?'),
    say('clover', 26, 'Does anyone bring Eshmel all the way to the end?', { thread: eshmel }),
    say('fennel', 25, 'I did. No regrets.', { thread: eshmel }),
    say('clover', 24, 'Which temple first?\n\nI always end up in the same one.', { game: OOT, topic: 'builds', name: 'temple' }),
    say('fennel', 22, 'Forest, for the bow.', { game: OOT, thread: under('temple') }),
    say('fennel', 21, 'What are you playing this week?\n\nI am between games.', { scope: 'site', topic: 'general', name: 'week' }),
    say('barley', 18, 'Something with a farm in it.', { scope: 'site', thread: under('week') }),
    say('clover', 16, 'A Block for recipes?\n\nWhat goes in, what comes out, and who likes it.', { scope: 'talk', topic: 'ideas', name: 'recipes' }),
    say('juniper', 15, 'I like it. What would the first three fields be?', { scope: 'talk', thread: under('recipes') }),
    `insert into public.chat_reactions (message_id, profile_id, emoji) select id, ${q(idOf('juniper'))}, '👍' from local_said where name in ('cave', 'week', 'recipes');`,
  ];
}

function rest() {
  const list = (who: Who, order: [string, string][]) => [
    `insert into public.tier_lists (id, game_id, block_key, profile_id, kind, shared, submitted_at) values (${q(id(2000 + PLAYERS.findIndex((p) => p.key === who)))}, ${q(FW)}, 'units', ${q(idOf(who))}, 'main', true, now());`,
    ...order.map(([slug, tier], i) => `insert into public.tier_placements (list_id, card_id, tier_key, position) values (${q(id(2000 + PLAYERS.findIndex((p) => p.key === who)))}, ${card(FW, 'units', slug)}, ${q(tier)}, ${i});`),
  ];
  return [
    ...list('clover', [['eshmel', 's'], ['alexandra', 'a'], ['anna', 'b']]),
    ...list('fennel', [['alexandra', 's'], ['eshmel', 'a'], ['anna', 'a']]),
    `insert into public.questions (game_id, page_key, body, asked_by, created_at) values (${q(FW)}, 'world', 'What opens the locked gate by the river?', ${q(idOf('fennel'))}, ${ago(33)});`,
    // YouTube's own test video, so there's always one that plays.
    `insert into public.videos (game_id, youtube_id, card_id, added_by) values (${q(FW)}, 'M7lc1UVf-VE', ${card(FW, 'units', 'eshmel')}, ${q(idOf('clover'))});`,
    // What YouTube says about it, with made-up numbers: there's no YouTube key on this PC.
    `insert into public.youtube_channels (id, name, handle, subscribers) values ('UC_x5XG1OV2P6uZZ5FSM9Ttw', 'Google for Developers', '@GoogleDevelopers', 2500000) on conflict do nothing;`,
    `insert into public.youtube_videos (youtube_id, channel_id, title, thumb_url, seconds, published_at, views, likes) values ('M7lc1UVf-VE', 'UC_x5XG1OV2P6uZZ5FSM9Ttw', 'YouTube Developers Live: Embedded Web Player Customization', 'https://i.ytimg.com/vi/M7lc1UVf-VE/hqdefault.jpg', 1344, '2013-04-10T17:25:04Z', 1234567, 8900) on conflict do nothing;`,
    `insert into public.communities (game_id, kind, name, url, pitch, status, listed_by) values
      (${q(FW)}, 'link', 'The Test Market', 'https://example.com/market', 'Made up: people who swap maps.', 'live', ${q(idOf('clover'))}),
      (${q(FW)}, 'link', 'The Second Test Market', 'https://example.com/second', 'Made up: waiting for a moderator.', 'waiting', ${q(idOf('fennel'))});`,
  ];
}

/** Everything but the forum's made-up villagers, which need the entries' ids (`villagers`). `pictures`: the address of the picture store here. */
export function fill(pictures: string) {
  // The forums' starter posts are the Founder's, and there was no Founder yet when the migrations ran.
  const starters = ['20261231000000_starter_threads.sql', '20261231900000_starter_questions.sql'].map((f) => readFileSync(`supabase/migrations/${f}`, 'utf8'));
  return [...players(), ...ocarina(), ...world(), ...sent(pictures), ...starters, ...chat(), ...rest()].join('\n');
}

/** The made-up villagers' conversations (scripts/seed/*.txt), as on the live site: only the village's staff sees them. */
export function villagers(world: { entries: SeedEntry[]; blocks: { game: string; key: string }[] }) {
  const files = readdirSync('scripts/seed').filter((f) => f.endsWith('.txt')).sort().map((f) => readFileSync(`scripts/seed/${f}`, 'utf8'));
  const seed = buildSeed(files, { matt: idOf('juniper'), ...world, card: null, now: Date.now() });
  const follows = [['oot-tier-masks', 3], ['fw-recruit', 4], ['site-next', 5]].map(([k, unread]) => {
    const m = seed.messages.find((x) => x.key === `${k}#1`)!;
    return { who: idOf('juniper'), scope: m.scope, game: m.game, thread: `@${k}#1`, unread };
  });
  return `select public.seed_add(${q({ ...seed, busy: ['oot-run#22', 'fw-story-eshmel#10'], wins: [], follows })}) ->> 'added';`;
}
/** What `villagers` needs to know, as one JSON answer. */
export const WORLD = `select json_build_object(
  'entries', (select json_agg(json_build_object('id', c.id, 'game', c.game_id, 'block', c.block_key, 'name', r.content ->> 'name', 'spoiler', coalesce((r.content ->> 'spoiler')::boolean, false)))
    from public.cards c join public.card_pointers p on p.card_id = c.id and p.channel = 'stable' join public.card_revisions r on r.id = p.revision_id),
  'blocks', (select json_agg(json_build_object('game', game_id, 'key', block_key)) from public.game_blocks));`;
