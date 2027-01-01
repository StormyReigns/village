// Made-up games where players keep their own pins (docs/blocks/world.md, "My map" and "Your pins"; e2e/my-map.spec.ts, own-pins.spec.ts). Like the ones in test-games.mjs, they live
// in the stand-in's memory only: open by their address, never listed. Players' maps are kept here too, one per made-up player and
// game, so a test can save one, share it, and open its link as somebody else. The real rules are in supabase/tests/my-map-check.mjs.
//
//   made-up-map     a community map with a picture and places, spots and folk to pin, one of them a spoiler
//   made-up-bare    a World Page with nothing on it yet, as Pokopia's starts
//   made-up-over    My map off, as in most games: the community map has a picture, so players' pins go over it
//   made-up-maps    as made-up-over, with a second map in the same Block, a place on it, and one not on any map yet (e2e/more-maps.spec.ts)
import { randomUUID } from 'node:crypto';
import { draw, picturePath, SIZES } from './test-gallery.mjs';

export const MAPPED = 'made-up-map', BARE = 'made-up-bare', OVER = 'made-up-over', MAPS = 'made-up-maps', CAVE = 'm-cave';
const OURS = [MAPPED, BARE, OVER, MAPS], at = '2026-12-01T12:00:00Z';

/** How many spots there are to pin, for the speed check. */
export const SPOTS = 60;
export const spotCard = (n) => `00000000-0000-4000-8000-0000000b${String(n).padStart(4, '0')}`;
const page = (page_key, title, icon, tint, position) => ({ page_key, title, short: title, icon, tint, blurb: '', position });
const pages = [page('spots', 'Habitats', 'Trees', 'leaf', 0), page('folk', 'Folk', 'Users', 'sky', 1), page('world', 'World', 'MapPin', 'slate', 2)];
const block = (game_id, block_key, page_key, title, type, position, icon, more = {}) => ({ game_id, block_key, page_key, title, type, position, icon, look: null, intro: null, filters: [], by_route: false, ...more });
const blocks = (id) => [
  block(id, 'spots', 'spots', 'Habitats', 'checklist', 0, 'Trees', { filters: ['Group'], symbols: { Fields: 'Trees', Shore: 'Waves' } }),
  block(id, 'folk', 'folk', 'Folk', 'characters', 1, 'Users'),
  block(id, 'places', 'world', 'Places', 'collection', 2, 'MapPin', { look: 'map', filters: ['Region', 'Group'], ...(id !== BARE ? { map: { picture: picturePath(1), w: SIZES[1][0], h: SIZES[1][1] } } : {}),
    ...(id === MAPS ? { maps: [{ id: CAVE, name: 'The cave', picture: picturePath(2), w: SIZES[2][0], h: SIZES[2][1] }] } : {}) }),
];
let rows = 0;
const entry = (game_id, block_key, id, name, position, content) => ({ updated_at: at, card: { id, game_id, block_key, slug: name.toLowerCase().replaceAll(' ', '-'), position },
  revision: { id: 902000 + ++rows, content: { name, description: `About ${name}.`, sections: [], categories: {}, ...content } } });
const n4 = (k, n) => `00000000-0000-4000-8000-0000000${k}${String(n).padStart(4, '0')}`;
// The games have the same things under different ids, as real games would.
const cards = (id) => {
  const own = (card) => (id === MAPPED ? card : card.replace('-8000-', id === MAPS ? '-8003-' : id === OVER ? '-8002-' : '-8001-'));
  return [
    ...Array.from({ length: SPOTS }, (_, i) => entry(id, 'spots', own(spotCard(i + 1)), ['Tall Grass', 'Campfire', 'Windmill'][i] ?? `Garden ${i + 1}`, i, { categories: { Group: i % 2 ? 'Shore' : 'Fields' } })),
    ...['Moss', 'Ember', 'Gale'].map((name, i) => entry(id, 'folk', own(n4('c', i + 1)), name, i, {})),
    entry(id, 'folk', own(n4('c', 9)), 'The Traitor', 3, { spoiler: true }),
    ...(id !== BARE ? [['Harbor', 20, 30], ['Old Mill', 70, 60]].map(([name, x, y], i) => entry(id, 'places', own(n4('d', i + 1)), name, i, { spot: { x, y }, categories: { Region: 'Coast', Group: 'Town' } })) : []),
    ...(id === MAPS ? [['Crystal Hall', { x: 40, y: 40, map: CAVE }], ['Lost Shrine', undefined]].map(([name, spot], i) => entry(id, 'places', own(n4('d', i + 5)), name, i + 2, { ...(spot ? { spot } : {}), categories: { Region: 'Below', Group: 'Dungeon' } })) : []),
  ];
};
const content = Object.fromEntries(OURS.map((id) => [id, cards(id)]));

const who = (authorization) => { try { return JSON.parse(Buffer.from(authorization.split('.')[1] ?? '', 'base64url').toString('utf8')).sub ?? null; } catch { return null; } };

/** `game(id)`: a made-up game's row. */
export function myMaps(game) {
  const maps = new Map(); // "<game>|<player>" -> its row
  const refuse = (message) => ({ status: 400, body: { code: 'P0001', message } });
  return {
    games: () => OURS.map((id) => ({ ...game(id), title: 'The Made-up Isles', short_title: 'Isles', my_map: id !== OVER && id !== MAPS })),
    answer(method, path, q, args, authorization) {
      if (method === 'GET' && path.startsWith('/storage/v1/object/public/map-pictures/')) { const file = draw(path); if (file) return { file, type: 'image/webp' }; }
      const me = who(authorization), is = (key) => (q.get(key)?.startsWith('eq.') ? q.get(key).slice(3) : null);
      if (path === '/rest/v1/player_maps' && method === 'GET') {
        if (!me) return { status: 401, body: { code: '42501', message: 'permission denied for table player_maps' } };
        return [...maps.values()].filter((m) => m.profile_id === me && (!is('game_id') || m.game_id === is('game_id')) && (is('shared') !== 'true' || m.shared));
      }
      const fn = method === 'POST' && /^\/rest\/v1\/rpc\/(save_my_map|share_my_map|shared_map)$/.exec(path)?.[1];
      if (fn === 'shared_map') {
        const m = [...maps.values()].find((x) => x.id === args.p_map && x.shared);
        return { status: 200, body: m ? { id: m.id, game: m.game_id, updated_at: m.updated_at, base: m.layout.base ?? null, maker: 'Newcomer', pins: m.layout.pins.filter((p) => !p.note).map(({ x, y, card, block: b, on }) => ({ x, y, ...(on ? { on } : {}), ...(card ? { card } : { block: b }) })) } : null };
      }
      if (fn) {
        if (!me) return { status: 401, body: { code: '42501', message: `permission denied for function ${fn}` } };
        if (!OURS.includes(args.g)) return refuse("My map isn't on for this game.");
        const key = `${args.g}|${me}`, had = maps.get(key);
        if (fn === 'share_my_map') {
          if (!had) return refuse('Put a pin on your map first.');
          maps.set(key, { ...had, shared: args.on_off === true });
          return { status: 200, body: had.id };
        }
        if (args.p.pins.some((p) => p.on && p.on !== 'places')) return refuse("One of those pins isn't on a map of this game.");
        const now = new Date().toISOString();
        maps.set(key, { id: had?.id ?? randomUUID(), game_id: args.g, profile_id: me, layout: args.p, shared: had?.shared ?? false, updated_at: now });
        return { status: 200, body: now };
      }
      if (method !== 'GET') return null;
      if (path === '/rest/v1/games') return OURS.includes(is('id')) ? this.games().filter((g) => g.id === is('id')) : null;
      const id = is('game_id') ?? is('card.game_id');
      if (!OURS.includes(id)) return null;
      if (path === '/rest/v1/app_pages') return pages;
      if (path === '/rest/v1/game_blocks') return blocks(id).filter((b) => !is('look') || b.look === is('look'));
      if (path === '/rest/v1/card_pointers') {
        const only = q.get('card.id') ?? q.get('card.slug');
        return content[id].filter((c) => !only || only.includes(c.card.id) || new RegExp(`(^|[.,("])${c.card.slug}($|[,)"])`).test(only));
      }
      return null;
    },
  };
}
