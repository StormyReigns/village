// Pokopia's Pokémon pictures, all at once (Build 68, docs/build-log.md). A one-off: a picture for every entry of the Pokemon Block
// that has none, from the PokeAPI sprites repo (Pokémon HOME renders, else the official artwork). It touches nothing else.
//   node --env-file=.env.live scripts/pokopia-pictures.mjs plan          reads the entries, writes the list below. Changes nothing
//   node --env-file=.env.live scripts/pokopia-pictures.mjs upload --as <username>    adds the pictures on that list, 10 at a time
//   ... upload --as <username> --only "Bulbasaur, Shellos East Sea"      just those
//   ... undo                                                             takes back what `upload` did (kept in DONE)
// With --env-file=.env.local it's the database on this PC. Safe to run again: an entry with a picture is left alone.
//
// It does what the site does for an uploaded picture: 512 pixels, WebP, in guide-pictures under game/person/, its address as the
// entry's `icon`. The credit goes in the entry's Source, where the app shows it. Each entry gets a new version, so any one can be
// rolled back as usual.
import { randomUUID } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import sharp from 'sharp';
import { live, onlyLocal } from './local/only-local.mjs';

const GAME = 'pokopia', BLOCK = 'pokemon', BUCKET = 'guide-pictures';
const LIST = 'docs/drafts/pokopia-pictures.tsv', DONE = live ? 'docs/drafts/pokopia-pictures-added.jsonl' : 'test-results/pokopia-pictures-local.jsonl';
const CREDIT = 'Picture: PokeAPI sprites, image © Nintendo / The Pokémon Company';
/** Shown whole inside the piece, with the Pokémon itself in the middle (src/lib/framing.ts): the renders sit low in their square. */
async function framing(picture) {
  const { info } = await sharp(picture).trim().toBuffer({ resolveWithObject: true });
  const middle = (offset, size) => Math.round((1000 * (Math.abs(offset) + size / 2)) / 512) / 10;
  return { x: middle(info.trimOffsetLeft, info.width), y: middle(info.trimOffsetTop, info.height), zoom: 0.82, rotate: 0, fit: 'contain', ar: 1 };
}
const BATCH = 10, PAUSE = 3000, MOST_UNMATCHED = 0.1;

// One commit of each repo, so what's uploaded is what was on the list.
const SPRITES = '98a4cf94388cbe17071e060640be8a217a1c7a93', POKEAPI = 'acf7a9d3a061c6865648e8dc6ce970ae664962fc';
const FOLDERS = [['HOME', 'home'], ['Official artwork', 'official-artwork']];
const imageUrl = (folder, file) => `https://raw.githubusercontent.com/PokeAPI/sprites/${SPRITES}/sprites/pokemon/other/${folder}/${file}.png`;

/** Forms: the species, and the form's own file name in the repo. */
const FORMS = {
  'Shellos East Sea': ['Shellos', '422-east'], 'Gastrodon East Sea': ['Gastrodon', '423-east'],
  'Paldean Wooper': ['Wooper', '10253'],
  'Tatsugiri Curly Form': ['Tatsugiri', '978'], 'Tatsugiri Droopy Form': ['Tatsugiri', '10258'], 'Tatsugiri Stretchy Form': ['Tatsugiri', '10259'],
  'Toxtricity Amped Form': ['Toxtricity', '849'], 'Toxtricity Low Key Form': ['Toxtricity', '10184'],
  'Frillish Male Form': ['Frillish', '592'], 'Frillish Female Form': ['Frillish', 'female/592'],
  'Jellicent Male Form': ['Jellicent', '593'], 'Jellicent Female Form': ['Jellicent', 'female/593'],
};
/** Pokopia's own characters: the repo has only the ordinary Pokémon they're based on, which would be the wrong picture. */
const ONLY_IN_POKOPIA = { 'Professor Tangrowth': 'Tangrowth', Peakychu: 'Pikachu', Mosslax: 'Snorlax', 'Stereo Rotom': 'Rotom' };

const stop = (words) => { console.error(words); process.exit(1); };
const [command = '', ...rest] = process.argv.slice(2);
const option = (name) => { const i = rest.indexOf(name); return i < 0 ? undefined : rest[i + 1]; };
if (!['plan', 'upload', 'undo'].includes(command)) stop('Say plan, upload or undo (see the top of this file).');

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
// The list is made with the public key, which can't change anything.
const key = command === 'plan' ? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY : process.env.SUPABASE_SECRET_KEY;
if (!url || !key) stop('No database to ask: run it with --env-file=.env.local or --env-file=.env.live.');
onlyLocal(url, 'This');
const db = createClient(url, key, { auth: { persistSession: false } });
const must = ({ data, error }, what) => { if (error) throw new Error(`${what}: ${error.message}`); return data; };

async function get(address, tries = 3) {
  const r = await fetch(address).catch((e) => ({ ok: false, status: e.message }));
  if (r.ok) return r;
  if (r.status === 404 || tries <= 1) throw new Error(`${address} answered ${r.status}`);
  await new Promise((done) => setTimeout(done, 1500));
  return get(address, tries - 1);
}
const there = async (address) => (await fetch(address, { method: 'HEAD' })).status === 200;

/** Every entry of the Block: its place, live version, name and picture. */
async function entries() {
  const rows = must(await db.from('card_pointers')
    .select('card_id, revision_id, card:cards!inner(id), revision:card_revisions(name:content->>name, icon:content->>icon)')
    .eq('channel', 'stable').eq('card.game_id', GAME).eq('card.block_key', BLOCK).limit(1000), 'Reading the entries');
  if (rows.length === 1000) stop('1,000 entries or more: this reads one page only.');
  return rows.map((r) => ({ card: r.card_id, revision: r.revision_id, name: r.revision.name, icon: r.revision.icon })).sort((a, b) => a.name.localeCompare(b.name));
}

/** English species names to National Dex numbers, from PokeAPI's own table. */
async function dexNumbers() {
  const text = await (await get(`https://raw.githubusercontent.com/PokeAPI/pokeapi/${POKEAPI}/data/v2/csv/pokemon_species_names.csv`)).text();
  return new Map(text.split(/\r?\n/).map((l) => l.split(',')).filter((c) => c[1] === '9').map((c) => [plain(c[2]), Number(c[0])]));
}
const plain = (name) => name.trim().replaceAll('’', "'").toLowerCase();

async function plan() {
  const [list, dex] = await Promise.all([entries(), dexNumbers()]);
  if (!list.length) stop('No Pokémon entries here.');
  const rows = new Array(list.length);
  let next = 0;
  await Promise.all(Array.from({ length: 16 }, async () => {
    while (next < list.length) {
      const i = next++, e = list[i], [species, own] = FORMS[e.name] ?? [ONLY_IN_POKOPIA[e.name] ?? e.name];
      const no = dex.get(plain(species)), row = { name: e.name, dex: no ?? '', style: '', image: '', note: '' };
      rows[i] = row;
      if (!no) { row.note = 'Unmatched: no Pokémon by this name'; continue; }
      if (ONLY_IN_POKOPIA[e.name]) { row.note = `Unmatched: only in Pokopia, no picture of this ${species}`; continue; }
      for (const [style, folder] of FOLDERS) {
        const address = imageUrl(folder, own ?? no);
        if (await there(address)) { Object.assign(row, { style, image: address }); break; }
      }
      row.note = !row.image ? 'Unmatched: no picture in the repo' : e.icon ? 'Skipped: has a picture' : own ? 'Its own form' : '';
    }
  }));
  rows.sort((a, b) => (a.dex || 0) - (b.dex || 0) || a.name.localeCompare(b.name));
  writeFileSync(LIST, [['Name', 'Dex number', 'Style', 'Image', 'Note'], ...rows.map((r) => [r.name, r.dex, r.style, r.image, r.note])].map((r) => r.join('\t')).join('\n') + '\n');
  const lost = rows.filter((r) => !r.image), has = rows.filter((r) => r.note.startsWith('Skipped'));
  console.log(`${rows.length} entries (${live ? 'live' : 'this PC'}). To add: ${rows.length - lost.length - has.length}. Have a picture already: ${has.length}. Unmatched: ${lost.length} (${(100 * lost.length / rows.length).toFixed(1)}%).`);
  for (const [style] of FOLDERS) console.log(`  ${style}: ${rows.filter((r) => r.style === style).length}`);
  for (const r of rows.filter((r) => r.note)) console.log(`  ${r.name} (${r.dex}): ${r.note}`);
  console.log(`The whole list: ${LIST}`);
  if (lost.length > rows.length * MOST_UNMATCHED) stop('More than 10% unmatched: stop here.');
}

const readList = () => readFileSync(LIST, 'utf8').trim().split(/\r?\n/).slice(1).map((l) => { const [name, dex, style, image] = l.split('\t'); return { name, dex, style, image }; });

/** One entry's picture: fetched, uploaded, then a new version of the entry with it. */
async function add(e, image, who) {
  const png = Buffer.from(await (await get(image)).arrayBuffer());
  const webp = await sharp(png).resize(512, 512, { fit: 'inside' }).webp({ quality: 85 }).toBuffer({ resolveWithObject: true });
  if (webp.info.width !== webp.info.height) throw new Error(`the picture isn't square (${webp.info.width} by ${webp.info.height})`);
  const old = must(await db.from('card_revisions').select('content, game_version').eq('id', e.revision).single(), 'Reading it');
  if (old.content.name !== e.name || old.content.icon) throw new Error('it changed while this ran');
  const path = `${GAME}/${who}/${randomUUID()}.webp`;
  must(await db.storage.from(BUCKET).upload(path, webp.data, { contentType: 'image/webp', upsert: false }), 'Uploading');
  const icon = db.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  const source = [old.content.source?.trim(), CREDIT].filter(Boolean).join(' · ');
  let made;
  try {
    made = must(await db.from('card_revisions').insert({ card_id: e.card, content: { ...old.content, icon, iconFrame: await framing(webp.data), source }, game_version: old.game_version,
      summary: 'Added a picture (PokeAPI sprites)', created_by: who }).select('id').single(), 'Saving it');
    // Only if nobody published over it meanwhile.
    const moved = must(await db.from('card_pointers').update({ revision_id: made.id, updated_by: who, updated_at: new Date().toISOString() })
      .eq('card_id', e.card).eq('channel', 'stable').eq('revision_id', e.revision).select('card_id'), 'Publishing it');
    if (moved.length !== 1) throw new Error('someone published a change to it meanwhile');
  } catch (problem) {
    // Nothing shows it: take back the version and the file.
    const now = made && (await db.from('card_pointers').select('revision_id').eq('card_id', e.card).eq('channel', 'stable').single()).data;
    if (!made || (now && now.revision_id !== made.id)) {
      if (made) await db.from('card_revisions').delete().eq('id', made.id);
      await db.storage.from(BUCKET).remove([path]);
    }
    throw problem;
  }
  appendFileSync(DONE, JSON.stringify({ name: e.name, card: e.card, from: e.revision, to: made.id, path }) + '\n');
  return webp.data.length;
}

async function upload() {
  const as = option('--as');
  if (!as) stop('Say whose upload it is: --as <username>.');
  const who = must(await db.from('profiles').select('id').eq('username', as).maybeSingle(), 'Finding you')?.id;
  if (!who) stop(`Nobody here is called ${as}.`);
  const list = new Map(readList().map((r) => [r.name, r]));
  if (list.size !== readList().length) stop('Two entries on the list have the same name.');
  const only = option('--only')?.split(',').map((s) => s.trim());
  const all = await entries();
  const strangers = (only ?? []).filter((n) => !all.some((e) => e.name === n));
  if (strangers.length) stop(`Not here: ${strangers.join(', ')}.`);
  if (all.filter((e) => !list.get(e.name)?.image).length > all.length * MOST_UNMATCHED) stop('More than 10% unmatched: stopping.');
  const wanted = all.filter((e) => !only || only.includes(e.name));
  const has = wanted.filter((e) => e.icon), lost = wanted.filter((e) => !e.icon && !list.get(e.name)?.image), todo = wanted.filter((e) => !e.icon && list.get(e.name)?.image);
  console.log(`${live ? 'LIVE' : 'This PC'}: ${todo.length} to add, ${has.length} have a picture, ${lost.length} unmatched.`);
  mkdirSync('test-results', { recursive: true });
  let added = 0, bytes = 0;
  const failed = [];
  for (let i = 0; i < todo.length; i += BATCH) {
    if (i) await new Promise((done) => setTimeout(done, PAUSE));
    const batch = todo.slice(i, i + BATCH);
    const got = await Promise.allSettled(batch.map((e) => add(e, list.get(e.name).image, who)));
    got.forEach((r, k) => { if (r.status === 'fulfilled') { added++; bytes += r.value; } else failed.push(`${batch[k].name}: ${r.reason.message}`); });
    console.log(`  ${Math.min(i + BATCH, todo.length)} of ${todo.length}`);
    // Something's wrong beyond one entry: stop, and look.
    if (failed.length >= 5) { console.error('Five failed: stopping here.'); break; }
  }
  console.log(`Added ${added} (${Math.round(bytes / 1024)} KB). Skipped, have a picture: ${has.length}. Unmatched: ${lost.length}${lost.length ? ` (${lost.map((e) => e.name).join(', ')})` : ''}. Failed: ${failed.length}.`);
  if (failed.length) stop(failed.join('\n'));
}

async function undo() {
  if (!existsSync(DONE)) stop('Nothing to take back.');
  const kept = [];
  for (const d of readFileSync(DONE, 'utf8').trim().split('\n').map((l) => JSON.parse(l))) {
    const moved = must(await db.from('card_pointers').update({ revision_id: d.from, updated_at: new Date().toISOString() }).eq('card_id', d.card).eq('channel', 'stable').eq('revision_id', d.to).select('card_id'), d.name);
    if (moved.length) must(await db.storage.from(BUCKET).remove([d.path]), d.name);
    else kept.push(d.name);
  }
  rmSync(DONE);
  console.log(`Taken back${kept.length ? `, except where someone changed the entry since: ${kept.join(', ')}` : ''}.`);
}

await { plan, upload, undo }[command]();
