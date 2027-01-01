// Made-up games the browser tests may change (docs/test-database.md): the live database never hears of them. The
// stand-in (scripts/test-db.mjs) answers for them from memory, so a test can rename a Page for real, through the
// site's own screens and its server, and see the new name on pages the server draws (e2e/page-names.spec.ts).
//
// One for each browser size, so tests running side by side don't share one. They're "being built" (docs/games.md):
// open by their address, never listed.
import { CREATURES, creaturesAnswer } from './test-creatures.mjs';
import { galleryAnswer, galleryGames } from './test-gallery.mjs';
import { myMaps } from './test-mymap.mjs';
import { sheetGames } from './test-sheets.mjs';

export const MADE_UP = ['made-up-desktop', 'made-up-phone', 'made-up-iphone'];
/** The made-up player who moderates them. The site's server believes this one sign-in; it refuses every other. */
export const MADE_UP_PLAYER = 'aaaaaaaa-9999-4999-8999-aaaaaaaaaaaa';
/** Their one entry, Rowan, by game. */
export const cardOf = (game) => `00000000-0000-4000-8000-00000000a00${MADE_UP.indexOf(game) + 1}`;

/** A made-up game nobody changes, with a cast whose tags hold several values (src/lib/tags.ts, e2e/tags.spec.ts). */
export const CAST = 'made-up-cast';
const CAST_LIST = [['Ember', 'Burn\nFly', 'Warm'], ['Cinder', 'Burn', 'Dark'], ['Gale', 'Fly\nSearch', 'Bright'], ['Brook', 'Water', 'Dark'], ['Wick', 'Burn\nSearch', 'Dark'], ['Moss', '', 'Bright']];
const CAST_FIELDS = [
  { key: 'Job', label: 'Job', kind: 'tag', many: true, choices: ['Burn', 'Fly', 'Search', 'Water'].map((name) => ({ name })) },
  { key: 'Home', label: 'Home', kind: 'tag', shows: { block: 'gear', tag: 'Suits' } },
  { key: 'Likes', label: 'Likes', kind: 'tag', many: true, pairs: { label: 'Good neighbors', same: 'Home', most: 2 }, shows: { block: 'gear', tag: 'Type' } },
  { key: 'Flavor', label: 'Favorite flavor', kind: 'tag', shows: { block: 'meals', tag: 'Flavor' } },
  { key: 'Recruit', label: 'How to recruit', kind: 'longtext' },
  { key: 'Spots', label: 'Where they turn up', kind: 'links', to: 'spots', back: 'Who comes' },
];
/** What some of them like, by the gear's Type (e2e/goes-with.spec.ts). */
const CAST_LIKES = { Ember: 'Light', Cinder: 'Light', Brook: 'Toy\nLight', Wick: 'Toy\nLight' };
/** Its Checklist: spots to build, each bringing some of the cast (e2e/links-here.spec.ts). */
const CAST_SPOTS = { Ember: 'Campfire: at night\nTall Grass', Cinder: 'Campfire', Gale: 'Windmill', Brook: 'Pond' };
const SPOT_LIST = [['Tall Grass', 'Fields', 'Tall Grass ×4', '10'], ['Campfire', 'Fields', 'Logs ×3\nLantern', '2'], ['Pond', 'Shore', 'Water ×2\nLantern (any)'], ['Windmill', 'Shore', 'Windmill', '3']];
const SPOT_FIELDS = [
  { key: 'Group', label: 'Group', kind: 'tag', group: true, board: 'always', ticked: 'built', choices: [{ name: 'Fields' }, { name: 'Shore' }] },
  { key: 'No', label: 'No.', kind: 'number', tile: true },
  { key: 'Needs', label: 'What to place', kind: 'links', to: 'gear', back: 'Placed in', tile: true },
  { key: '@from:cast.Spots', label: 'Who comes', kind: 'links', left: 'to meet', leftChip: 'Brings someone new' },
  { key: 'Tips', label: 'Good to know', kind: 'longtext' },
];
/** Its items: what the spots ask for, and which homes each suits (e2e/tag-shows.spec.ts). */
const GEAR_LIST = [['Lantern', 'Light', 'Dark\nWarm'], ['Logs', 'Wood', 'Warm'], ['Kite', 'Toy', ''], ['Windmill', 'Toy', '']];
const GEAR_FIELDS = [
  { key: 'Type', label: 'Type', kind: 'tag' },
  { key: 'Suits', label: 'Suits', kind: 'tag', many: true, shows: { block: 'cast', tag: 'Home' } },
  { key: 'Where to get it', label: 'Where to get it', kind: 'list' },
  { key: 'Made from', label: 'Made from', kind: 'links' },
];
/** Its meals: a second Items Block, made from the gear and from each other (e2e/meals.spec.ts). */
const MEAL_LIST = [['Ash soup', 'Soup', '', 'Logs: 1\nAnything: 1'], ['Sweet stew', 'Soup', 'Sweet', 'Logs: 2', 'Ash soup', 'Baker']];
const MEAL_FIELDS = [
  { key: 'Type', label: 'Kind', kind: 'tag' },
  { key: 'Flavor', label: 'Flavor', kind: 'tag', shows: { block: 'cast', tag: 'Flavor' } },
  { key: 'Help', label: 'Needs help from', kind: 'tag', named: true },
  { key: 'What it does', label: 'What it does', kind: 'longtext' },
  { key: 'Made from', label: 'Made from', kind: 'links', to: 'gear', back: 'Cooked into' },
  { key: 'Dish', label: 'Uses a dish', kind: 'links', back: 'Goes into' },
  { key: 'Where', label: 'Where to get it', kind: 'list', sources: [{ name: 'Shop', symbol: 'Store' }] },
];
const meals = () => MEAL_LIST.map(([name, Type, Flavor, from, dish, Help], i) => ({ updated_at: at, card: { id: `00000000-0000-4000-8000-00000000f00${i + 1}`, game_id: CAST, block_key: 'meals', slug: name.toLowerCase().replace(' ', '-'), position: i },
  revision: { id: 900501 + i, content: { name, sections: [{ label: 'What it does', text: 'Warms you up for the climb.' }, { label: 'Made from', text: from }, ...(dish ? [{ label: 'Dish', text: dish }, { label: 'Where', text: 'Shop: behind the Windmill, from 5:00' }] : [])], categories: { Type, ...(Flavor ? { Flavor } : {}), ...(Help ? { Help } : {}) } } } }));
const gear = () => GEAR_LIST.map(([name, Type, Suits], i) => ({ updated_at: at, card: { id: `00000000-0000-4000-8000-00000000d00${i + 1}`, game_id: CAST, block_key: 'gear', slug: name.toLowerCase(), position: i },
  revision: { id: 900301 + i, content: { name, sections: [{ label: 'Where to get it', text: name === 'Kite' ? 'Opens at 5:00\nComes with: Windmill, Kite' : 'The shop' }, ...(name === 'Lantern' ? [{ label: 'Made from', text: 'Logs: 3' }] : [])], categories: { Type, ...(Suits ? { Suits } : {}) } } } }));
const spots = () => SPOT_LIST.map(([name, Group, Needs, No], i) => ({ updated_at: at, card: { id: `00000000-0000-4000-8000-00000000c00${i + 1}`, game_id: CAST, block_key: 'spots', slug: name.toLowerCase().replace(' ', '-'), position: i },
  revision: { id: 900201 + i, content: { name, sections: [...(No ? [{ label: 'No', text: No }] : []), { label: 'Needs', text: Needs }, ...(i ? [] : [{ label: 'Tips', text: 'Any grass will do.' }])], categories: { Group } } } }));

/** Its guides: one to tick off, with a covered step, and one of a single step, naming the Windmill that is a spot and an item (e2e/guide-steps.spec.ts). */
const GUIDE_LIST = [['Light the tower', 'Find the oil.\nFill the Lantern.\n||Wake the old keeper.||\nClimb to the top.'], ['Ring the bell', 'Pull the rope at the Windmill spot.'], ['What each oil does', '[list]\nThin oil, for a quick light: the Lantern.\nThick oil, for a long night.\n||Black oil, for the keeper.||']];
const guides = () => GUIDE_LIST.map(([name, text], i) => ({ updated_at: at, card: { id: `00000000-0000-4000-8000-00000000e00${i + 1}`, game_id: CAST, block_key: 'howto', slug: name.toLowerCase().replaceAll(' ', '-'), position: i },
  revision: { id: 900401 + i, content: { name, description: 'It takes oil and a climb.', sections: [{ label: 'Steps', text }], categories: {} } } }));

/** Its list for every day, starting over at 5:00 by the player's clock (e2e/starts-over.spec.ts). */
const TODAY_LIST = [['Get your stamp', 'At the gate'], ['Read the notice board', 'At the gate'], ['Feed the owl', 'Out and about']];
const TODAY_FIELDS = [
  { key: 'Before', label: 'Deadline', kind: 'when', off: true, over: { every: 'day', at: 5 } },
  { key: 'Where', label: 'Where', kind: 'tag', group: true, choices: [{ name: 'At the gate' }, { name: 'Out and about' }] },
];
const today = () => TODAY_LIST.map(([name, Where], i) => ({ updated_at: at, card: { id: `00000000-0000-4000-8000-00000000f00${i + 1}`, game_id: CAST, block_key: 'today', slug: name.toLowerCase().replaceAll(' ', '-'), position: i },
  revision: { id: 900501 + i, content: { name, sections: [], categories: { Where } } } }));

/** Its kits: two kinds a builder listed, one of them small, and two small ones nobody listed (e2e/small-sections.spec.ts). */
const KIT_LIST = [...['Hut', 'Cottage', 'Cabin', 'House', 'Den'].map((name) => [name, 'Homes']), ['Fire altar', 'For a legend'], ['Ice altar', 'For a legend'], ['Odd shed', 'Shed'], ['Lost sign', 'Sign']];
const KIT_FIELDS = [{ key: 'Type', label: 'Kind', kind: 'tag', choices: [{ name: 'Homes', symbol: 'Glasses' }, { name: 'For a legend' }] }, { key: 'Where to get it', label: 'Where to get it', kind: 'list' }];
const kits = () => KIT_LIST.map(([name, Type], i) => ({ updated_at: at, card: { id: `00000000-0000-4000-8000-00000000f10${i + 1}`, game_id: CAST, block_key: 'kits', slug: name.toLowerCase().replaceAll(' ', '-'), position: i },
  revision: { id: 900601 + i, content: { name, sections: [{ label: 'Where to get it', text: 'The shop' }], categories: { Type } } } }));

/** Its crafts: a Checklist that shows as recipes, long enough to scroll (e2e/recipes.spec.ts). TEST_CRAFTS=275: as many as Pokopia's Habitats,
 *  each with more on it, for the speed check (scripts/perf-items-scroll.mjs). */
const MANY = Number(process.env.TEST_CRAFTS ?? 0);
const CRAFT_LIST = [['Brazier', '1', 'By hand', 'Logs ×3\nLantern', 'Ember\nCinder', 'Stack the logs, then light the Lantern under them.'], ['Signal fire', '2', 'By hand', 'Lantern\nKite', 'Gale'], ['Weather vane', '12', 'At a bench', 'Windmill\nOld rope', ''],
  ...Array.from({ length: MANY ? MANY - 3 : 60 }, (_, i) => [`Plan ${String.fromCharCode(65 + Math.floor(i / 10) % 26)}${i % 10}${i < 260 ? '' : ' again'}`, String(20 + i), 'At a bench', MANY ? 'Logs ×2\nLantern\nKite' : 'Logs ×2', MANY ? 'Ember\nGale' : ''])];
const CRAFT_FIELDS = [
  { key: 'Kind', label: 'Made', kind: 'tag', group: true, choices: [{ name: 'By hand' }, { name: 'At a bench' }] },
  { key: 'No', label: 'No.', kind: 'number', part: 'number' },
  { key: 'Picture', label: 'Picture', kind: 'picture', full: true, part: 'picture' },
  { key: 'Needs', label: 'What to bring', kind: 'links', to: 'gear', part: 'needs' },
  { key: '@description', label: 'How to make it', kind: 'longtext', part: 'how', recipes: true, ticked: 'built' },
  { key: 'Gives', label: 'Who comes', kind: 'links', to: 'cast', part: 'gives' },
];
const crafts = () => CRAFT_LIST.map(([name, No, Kind, Needs, Gives, how], i) => ({ updated_at: at, card: { id: `00000000-0000-4000-8000-00000000f2${String(i + 1).padStart(2, '0')}`, game_id: CAST, block_key: 'crafts', slug: name.toLowerCase().replaceAll(' ', '-'), position: i },
  revision: { id: 900701 + i, content: { name, ...(how ? { description: how } : {}), sections: [{ label: 'No', text: No }, { label: 'Needs', text: Needs }, ...(Gives ? [{ label: 'Gives', text: Gives }] : [])], categories: { Kind } } } }));

const at = '2026-12-01T12:00:00Z';
const game = (id) => ({ id, title: 'The Made-up Tower', short_title: 'Tower', platform: 'PC', release_date: '2027-06-01', status: 'draft', next: null, hue: 'plum',
  genre: 'Puzzle', shade: 'standard', cover: null, popularity: 9999, paths: null, moved_pages: null, aliases: null, created_by: MADE_UP_PLAYER, symbols: null, wiki: null });
const pages = () => [
  { page_key: 'units', title: 'Units', short: 'Units', icon: 'Users', tint: 'berry', blurb: '', position: 0 },
  { page_key: 'world', title: 'World', short: 'World', icon: 'MapPin', tint: 'teal', blurb: '', position: 1 },
];
const block = (game_id, block_key, page_key, title, type, position) => ({ game_id, block_key, page_key, title, type, position, icon: 'Users', look: null, intro: null, filters: [], by_route: false });
const blocks = (id) => [block(id, 'heroes', 'units', 'Heroes', 'characters', 0), block(id, 'places', 'world', 'Places', 'guide', 1)];
const cast = () => CAST_LIST.map(([name, Job, Home], i) => ({ updated_at: at, card: { id: `00000000-0000-4000-8000-00000000b00${i + 1}`, game_id: CAST, block_key: 'cast', slug: name.toLowerCase(), position: i },
  revision: { id: 900101 + i, content: { name, sections: CAST_SPOTS[name] ? [{ label: 'Spots', text: CAST_SPOTS[name] }] : [], categories: { ...(Job ? { Job } : {}), Home, ...(CAST_LIKES[name] ? { Likes: CAST_LIKES[name] } : {}), ...(name === 'Moss' ? { Flavor: 'Sweet' } : {}) } } } }));
const pointer = (id) => ({ updated_at: at, card: { id: cardOf(id), game_id: id, block_key: 'heroes', slug: 'rowan', position: 0 },
  revision: { id: 900001 + MADE_UP.indexOf(id), content: { name: 'Rowan', description: 'Keeps the tower.', sections: [], categories: {} } } });

/** The made-up games' answers: a list of rows (or { status, body }), or null for a question that isn't about them. */
export function madeUpGames() {
  const named = new Map([...MADE_UP.map((id) => [id, pages()]), [CAST, [{ page_key: 'cast', title: 'Cast', short: 'Cast', icon: 'Users', tint: 'sky', blurb: '', position: 0 }, { page_key: 'spots', title: 'Spots', short: 'Spots', icon: 'MapPin', tint: 'leaf', blurb: '', position: 1 }, { page_key: 'gear', title: 'Gear', short: 'Gear', icon: 'Backpack', tint: 'sun', blurb: '', position: 2 }, { page_key: 'guides', title: 'Guides', short: 'Guides', icon: 'BookOpen', tint: 'plum', blurb: '', position: 3 }, { page_key: 'meals', title: 'Meals', short: 'Meals', icon: 'Utensils', tint: 'teal', blurb: '', position: 4 }, { page_key: 'today', title: 'Today', short: 'Today', icon: 'Clock', tint: 'indigo', blurb: '', position: 5 }, { page_key: 'kits', title: 'Kits', short: 'Kits', icon: 'Castle', tint: 'slate', blurb: '', position: 6 }, { page_key: 'crafts', title: 'Crafts', short: 'Crafts', icon: 'ScrollText', tint: 'berry', blurb: '', position: 7 }, { page_key: 'party', title: 'Party', short: 'Party', icon: 'ClipboardList', tint: 'berry', blurb: '', position: 8 }]]]);
  const is = (q, key) => (q.get(key)?.startsWith('eq.') ? q.get(key).slice(3) : null);
  const mapped = myMaps(game), sheeted = sheetGames(game);
  return {
    /** Added to the list of every game. */
    games: () => [...[...MADE_UP, CAST, CREATURES].map(game), ...galleryGames(), ...mapped.games(), ...sheeted.games()],
    answer(method, url, body, authorization = '') {
      const u = new URL(url, 'http://x'), q = u.searchParams, path = u.pathname;
      const gallery = galleryAnswer(method, path, q) ?? creaturesAnswer(game, method, path, q);
      if (gallery) return gallery;
      let sent = {};
      try { sent = JSON.parse(body || '{}'); } catch { /* not a function's arguments */ }
      const maps = mapped.answer(method, path, q, sent, authorization) ?? sheeted.answer(method, path, q, sent, authorization);
      if (maps) return maps;
      if (path === '/auth/v1/user' && method === 'GET') {
        let who;
        try { who = JSON.parse(Buffer.from(authorization.split('.')[1] ?? '', 'base64url').toString('utf8')).sub; } catch { /* not one of ours */ }
        return who === MADE_UP_PLAYER ? { status: 200, body: { id: who, aud: 'authenticated', role: 'authenticated', email: 'tower@example.test', app_metadata: {}, user_metadata: {}, created_at: at } } : null;
      }
      if (method === 'POST' && path.startsWith('/rest/v1/rpc/')) {
        let args = {};
        try { args = JSON.parse(body || '{}'); } catch { return null; }
        if (path.endsWith('/is_moderator') && named.has(args.g)) return { status: 200, body: true };
        if (path.endsWith('/rename_pages') && named.has(args.p_game)) {
          // The real one's rules are checked in supabase/tests/page-names-check.mjs; this one only keeps the names, and
          // refuses a Page renamed since, as it does.
          const list = named.get(args.p_game), was = new Map((args.p_before ?? []).map((p) => [p.key, p]));
          const stale = (args.p_pages ?? []).some((p) => { const now = list.find((x) => x.page_key === p.key), w = was.get(p.key); return !now || !w || now.title !== w.title || now.short !== w.short; });
          if (stale) return { status: 400, body: { code: 'P0001', message: 'That Page was renamed since this was sent. Open the settings and send yours again.' } };
          named.set(args.p_game, list.map((x) => { const p = args.p_pages.find((y) => y.key === x.page_key); return p ? { ...x, title: p.title, short: p.short } : x; }));
          return { status: 204, body: null };
        }
        return null;
      }
      if (method !== 'GET') return null;
      if (path === '/rest/v1/games') { const id = is(q, 'id'); return named.has(id) ? [game(id)] : null; }
      const id = is(q, 'game_id') ?? is(q, 'card.game_id');
      if (!named.has(id)) return null;
      if (path === '/rest/v1/app_pages') return named.get(id);
      if (path === '/rest/v1/game_blocks') return id === CAST ? [{ ...block(CAST, 'cast', 'cast', 'Cast', 'characters', 0), filters: ['Job'], fields: CAST_FIELDS }, { ...block(CAST, 'spots', 'spots', 'Spots', 'checklist', 1), fields: SPOT_FIELDS }, { ...block(CAST, 'gear', 'gear', 'Gear', 'items', 2), filters: ['Type'], fields: GEAR_FIELDS }, block(CAST, 'howto', 'guides', 'How to', 'guide', 3), { ...block(CAST, 'meals', 'meals', 'Dishes', 'items', 4), filters: ['Type', 'Flavor'], fields: MEAL_FIELDS }, { ...block(CAST, 'today', 'today', 'Today', 'checklist', 5), fields: TODAY_FIELDS }, { ...block(CAST, 'kits', 'kits', 'Kits', 'items', 6), filters: ['Type'], fields: KIT_FIELDS }, { ...block(CAST, 'crafts', 'crafts', 'Crafts', 'checklist', 7), fields: CRAFT_FIELDS },
        // Its party: who's in the cast, each with one thing from the gear ("Use with…" on a recipe's pieces, e2e/recipes.spec.ts).
        { ...block(CAST, 'party', 'party', 'Your party', 'planner', 8), plan_setup: { roster: 'cast', size: 3, slots: [{ key: 'carries', label: 'Carries', from: 'gear', count: 1 }] } }] : blocks(id);
      if (path === '/rest/v1/card_pointers') {
        const only = q.get('card.id') ?? q.get('card.slug'), row = pointer(id);
        if (id === CAST) return [...cast(), ...spots(), ...gear(), ...guides(), ...meals(), ...today(), ...kits(), ...crafts()].filter((c) => !only || only.includes(c.card.id) || only.includes(c.card.slug));
        return !only || only.includes(row.card.id) || /\browan\b/.test(only) ? [row] : [];
      }
      return null;
    },
  };
}
