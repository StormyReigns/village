// A made-up game with a Planner of sheets and no party (docs/blocks/planner.md, "Sheets"; e2e/sheets.spec.ts). Like the ones in
// test-games.mjs, it lives in the stand-in's memory only: open by its address, never listed. Players' sheets are kept here too, for any
// game, so a test can make one, share it, and open its link as somebody else. The real rules are in supabase/tests/sheets-check.mjs.
export const SHEETS = 'made-up-sheets';
const at = '2026-12-01T12:00:00Z';

/** How many of the herd there are, for the speed check (scripts/perf-sheets.mjs). */
export const HERD = 160;
export const herdCard = (n) => `00000000-0000-4000-8000-0000005e${String(n).padStart(4, '0')}`;
const NAMES = ['Bramble', 'Clod', 'Dapple', 'Ember', 'Fern', 'Gust'], LIKES = ['Soft stuff', 'Pretty flowers', 'Lots of water', 'Shiny stuff', 'Wooden stuff', 'Lots of dirt', 'Cute stuff'], HOMES = ['Tall grass', 'Pond', 'Campfire', 'Windmill', 'Orchard'];
const pages = [['herd', 'Herd', 'Users', 'sky'], ['planner', 'Planner', 'ClipboardList', 'slate']].map(([page_key, title, icon, tint], position) => ({ page_key, title, short: title, icon, tint, blurb: '', position }));
const field = (key, kind, more = {}) => ({ key, label: key, kind, ...more });
const block = (block_key, page_key, title, type, position, icon, more) => ({ game_id: SHEETS, block_key, page_key, title, type, position, icon, look: null, intro: null, filters: [], by_route: false, ...more });
const blocks = [
  block('herd', 'herd', 'Herd', 'characters', 0, 'Users', { filters: ['Job', 'Likes'], fields: [field('Job', 'tag'), field('Likes', 'tag', { many: true }), field('Habitats', 'list'), field('Number', 'number'), field('True name', 'tag', { spoiler: true })] }),
  block('your-sheets', 'planner', 'Your sheets', 'planner', 1, 'ClipboardList', { plan_setup: { sheets: true } }),
];
const herd = Array.from({ length: HERD }, (_, i) => {
  const name = NAMES[i] ?? `Yak ${i + 1}`;
  return { updated_at: at, card: { id: herdCard(i + 1), game_id: SHEETS, block_key: 'herd', slug: name.toLowerCase().replaceAll(' ', '-'), position: i }, revision: { id: 903000 + i, content: {
    name, description: '', ...(i === HERD - 1 ? { spoiler: true } : {}), categories: { Job: ['Grow', 'Water', 'Dig'][i % 3], Likes: [0, 1, 2, 3].map((k) => LIKES[(i + k * (1 + (i % 2))) % LIKES.length]).filter((v, k, l) => l.indexOf(v) === k).join('\n'), 'True name': `The ${name}` },
    sections: [{ label: 'Habitats', text: [HOMES[i % 5], HOMES[(i * 2 + 1) % 5]].filter((v, k, l) => l.indexOf(v) === k).join('\n') }, { label: 'Number', text: String(i + 1) }] } } };
});

const who = (authorization) => { try { return JSON.parse(Buffer.from(authorization.split('.')[1] ?? '', 'base64url').toString('utf8')).sub ?? null; } catch { return null; } };

/** `game(id)`: a made-up game's row. */
export function sheetGames(game) {
  const sheets = new Map();
  const refuse = (message) => ({ status: 400, body: { code: 'P0001', message } }), no = (what) => ({ status: 401, body: { code: '42501', message: `permission denied for ${what}` } });
  return {
    games: () => [{ ...game(SHEETS), title: 'The Made-up Meadow', short_title: 'Meadow' }],
    answer(method, path, q, args, authorization) {
      const me = who(authorization), is = (key) => (q.get(key)?.startsWith('eq.') ? q.get(key).slice(3) : null);
      if (path === '/rest/v1/player_sheets') {
        if (!me) return no('table player_sheets');
        const mine = [...sheets.values()].filter((s) => s.profile_id === me && ['id', 'game_id'].every((k) => !is(k) || s[k] === is(k)) && (is('shared') !== 'true' || s.shared));
        if (method === 'GET') return mine.sort((a, b) => b.updated_at.localeCompare(a.updated_at));
        if (method === 'DELETE') { for (const s of mine) sheets.delete(s.id); return { status: 200, body: mine }; }
        return no('table player_sheets');
      }
      const fn = method === 'POST' && /^\/rest\/v1\/rpc\/(save_sheet|share_sheet|shared_sheet)$/.exec(path)?.[1];
      if (fn === 'shared_sheet') {
        const s = sheets.get(args.p_id);
        return { status: 200, body: s?.shared ? { id: s.id, game: s.game_id, block: s.block_key, title: s.title, sheet: s.sheet, updated_at: s.updated_at, maker: 'Newcomer' } : null };
      }
      if (fn) {
        if (!me) return no(`function ${fn}`);
        const had = sheets.get(args.p_id);
        if (had && had.profile_id !== me) return refuse("That sheet isn't there any more.");
        if (fn === 'share_sheet') {
          if (!had) return refuse("That sheet isn't there any more.");
          sheets.set(had.id, { ...had, shared: args.on_off === true });
          return { status: 204, body: null };
        }
        if (!had && args.p_version != null) return refuse("That sheet isn't there any more.");
        if (had && had.version !== args.p_version) return refuse('This sheet was changed on another device.');
        const now = new Date().toISOString(), { title, ...sheet } = args.p;
        sheets.set(args.p_id, { id: args.p_id, profile_id: me, game_id: args.g, block_key: args.b, title, sheet, version: (had?.version ?? 0) + 1, shared: had?.shared ?? false, hidden_at: null, created_at: had?.created_at ?? now, updated_at: now });
        return { status: 200, body: (had?.version ?? 0) + 1 };
      }
      if (method !== 'GET') return null;
      if (path === '/rest/v1/games') return is('id') === SHEETS ? this.games() : null;
      if ((is('game_id') ?? is('card.game_id')) !== SHEETS) return null;
      if (path === '/rest/v1/app_pages') return pages;
      if (path === '/rest/v1/game_blocks') return blocks;
      if (path === '/rest/v1/card_pointers') {
        const only = q.get('card.id') ?? q.get('card.slug');
        return herd.filter((c) => !only || only.includes(c.card.id) || new RegExp(`(^|[.,("])${c.card.slug}($|[,)"])`).test(only));
      }
      return null;
    },
  };
}
