// Pokopia in the database on this PC: its 394 Pokémon and 275 habitats from the lists it was published from (docs/drafts), its Blocks
// set up as on the live site, and its Planner Page. For looking at sheets on real entries (docs/blocks/planner.md, "Sheets"). Not part
// of the filling (fill.ts), so the browser tests' content stays as it is.
//   node scripts/local/pokopia.ts            adds it (does nothing when it's there)
//   node scripts/local/pokopia.ts --remove   takes it out again, only what this file put in
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { readTable } from '../../src/lib/paste.ts';

const GAME = 'pokopia', MARK = 'Local copy (scripts/local/pokopia.ts)';
const q = (v: unknown) => `'${String(typeof v === 'string' ? v : JSON.stringify(v)).replaceAll("'", "''")}'`;
/** The container on this PC, by name: there's no address here that could be the live database's. */
function sql(text: string) {
  const r = spawnSync('docker', ['exec', '-i', 'supabase_db_village', 'psql', '-U', 'postgres', '-d', 'postgres', '-q', '-v', 'ON_ERROR_STOP=1', '-1', '-t', '-A', '-f', '-'], { input: text, encoding: 'utf8', maxBuffer: 64 << 20 });
  if (r.status !== 0) { console.error(`The database on this PC refused it:\n${(r.stderr || String(r.error)).slice(-2000)}`); process.exit(1); }
  return r.stdout.trim();
}
const there = sql(`select platform from public.games where id = ${q(GAME)}`);
if (process.argv.includes('--remove')) {
  if (!there) console.log('No Pokopia here.');
  else if (there !== MARK) { console.error('The Pokopia here was not made by this file: not touching it.'); process.exit(1); }
  else {
    sql(`delete from public.player_sheets where game_id = ${q(GAME)}; delete from public.drafts where game_id = ${q(GAME)};
      delete from public.card_pointers where card_id in (select id from public.cards where game_id = ${q(GAME)});
      delete from public.pointer_events where card_id in (select id from public.cards where game_id = ${q(GAME)});
      delete from public.card_revisions where card_id in (select id from public.cards where game_id = ${q(GAME)}); delete from public.cards where game_id = ${q(GAME)};
      delete from public.game_blocks where game_id = ${q(GAME)}; delete from public.app_pages where game_id = ${q(GAME)}; delete from public.games where id = ${q(GAME)};`);
    console.log('Pokopia is out of the database on this PC.');
  }
  process.exit(0);
}
if (there) { console.log('Pokopia is here already.'); process.exit(0); }

type Row = Record<string, string>;
const list = (name: string): Row[] => { const [head, ...rows] = readTable(readFileSync(`docs/drafts/${name}.tsv`, 'utf8')); return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]?.trim() ?? '']))); };
const slugs = new Map<string, number>();
const slug = (name: string) => {
  const s = name.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''), n = (slugs.get(s) ?? 0) + 1;
  slugs.set(s, n);
  return n > 1 ? `${s}-${n}` : s;
};
const entries = (block: string, rows: Row[], tags: string[], words: string[]) => rows.map((r, position) => ({ block, slug: slug(r.Name), position, content: {
  name: r.Name, description: '', source: r.Source, categories: Object.fromEntries(tags.filter((t) => r[t]).map((t) => [t, r[t]])), sections: words.filter((w) => r[w]).map((label) => ({ label, text: r[label] })) } }));
const MON = { tags: ['Specialty', 'Favorites', 'Pokédex', 'Ideal habitat', 'Flavor'], words: ['Number', 'Goes underwater', 'Where they appear', 'How to recruit'] };
const HOME = { tags: ['Group'], words: ['No.', 'What to place'] };
const field = (key: string, kind: string, more = {}) => ({ key, label: key, kind, ...more });
const all = [...entries('pokemon', list('pokopia-pokemon'), MON.tags, MON.words), ...entries('habitats', list('pokopia-habitats'), HOME.tags, HOME.words)];
sql(`insert into public.games (id, title, short_title, platform, status, preset, made_by) values (${q(GAME)}, 'Pokémon Pokopia', 'Pokopia', ${q(MARK)}, 'draft', 'cozy', 'KOEI TECMO GAMES, published by Nintendo');
insert into public.app_pages (game_id, page_key, title, short, icon, tint, blurb, position) values
  (${q(GAME)}, 'pokemon', 'Pokemon', 'Pokemon', 'Users', 'sky', '', 0), (${q(GAME)}, 'habitats', 'Habitats', 'Habitats', 'Trees', 'leaf', '', 1);
insert into public.game_blocks (game_id, block_key, page_key, title, type, icon, position, filters, fields) values
  (${q(GAME)}, 'pokemon', 'pokemon', 'Pokemon', 'characters', 'Users', 0, array['Specialty', 'Favorites', 'Ideal habitat', 'Flavor', 'Pokédex'], ${q([field('Specialty', 'tag', { many: true }), field('Favorites', 'tag', { many: true }),
    field('Pokédex', 'tag'), field('Ideal habitat', 'tag'), field('Flavor', 'tag'), field('Number', 'number'), field('Goes underwater', 'yesno'), field('Where they appear', 'links', { to: 'habitats', back: 'Who comes' }), field('How to recruit', 'longtext')])}),
  (${q(GAME)}, 'habitats', 'habitats', 'Habitats', 'checklist', 'Trees', 1, array['Group'], ${q([field('Group', 'tag', { group: true, ticked: 'built' }), field('No.', 'number'), field('What to place', 'list')])});
do $$ declare e jsonb; cid uuid; rid bigint; begin
  for e in select * from jsonb_array_elements(${q(all)}) loop
    insert into public.cards (game_id, block_key, slug, position) values (${q(GAME)}, e ->> 'block', e ->> 'slug', (e ->> 'position')::int) returning id into cid;
    insert into public.card_revisions (card_id, content, summary) values (cid, e -> 'content', 'Pokopia''s own lists') returning id into rid;
    insert into public.card_pointers (card_id, channel, revision_id) values (cid, 'stable', rid);
  end loop; end $$;
${readFileSync('supabase/migrations/20270112100000_pokopia_planner.sql', 'utf8')}`);
console.log(`Pokopia is in the database on this PC: ${all.length} entries, and its Planner.`);
