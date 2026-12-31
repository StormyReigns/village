// A made-up game with one long Page: 394 creatures, as many as Pokopia's Pokémon Page has, for the speed of a long list and
// what a crawler reads of it (e2e/link-previews.spec.ts, scripts/perf-first-entry.mjs). Like the other made-up games it lives in the
// stand-in's memory only (scripts/test-games.mjs): open by its address, never listed. Names and pictures as in /lab/long-list.
export const CREATURES = 'made-up-creatures';
const at = '2026-12-01T12:00:00Z';
const FIRST = ['Al', 'Am', 'Bra', 'Bel', 'Cor', 'Cin', 'Dro', 'Du', 'El', 'Em', 'Fen', 'Fla', 'Gri', 'Glo', 'Har', 'Hol', 'Ivi', 'Jun', 'Jas', 'Kel', 'Lum', 'Lo', 'Mar', 'Mo', 'Nim', 'Nor', 'Ol', 'Or', 'Pel', 'Pum', 'Pi', 'Qui', 'Ros', 'Ru', 'Sab', 'Sne', 'Stu', 'Tar', 'Tim', 'Ulu', 'Vel', 'Vo', 'Wig', 'Wo', 'Yar', 'Zef'];
const LAST = ['bat', 'dillo', 'fin', 'gora', 'ling', 'mander', 'puff', 'rook', 'tail', 'wick', 'zorn'];
const ART = ['1f409', '1f41b', '1f47b', '1f480', '1f44b', '1f3f0', '1f525', '1f48e', '1f451', '1f3f9', '1f4a1', '1f579'];
const JOBS = ['Burn', 'Fly', 'Chop', 'Water', 'Search', 'Trade', 'Litter'], HOMES = ['Bright', 'Dark', 'Warm', 'Humid', 'Dry'];
const FIELDS = [
  { key: 'No', label: 'No.', kind: 'number' }, { key: 'Job', label: 'Specialty', kind: 'tag', many: true }, { key: 'Home', label: 'Ideal habitat', kind: 'tag' },
  { key: 'Recruit', label: 'How to recruit', kind: 'longtext' }, { key: 'Tips', label: 'Good to know', kind: 'longtext' },
];
const rows = Array.from({ length: 394 }, (_, i) => {
  // 11 and 46 share nothing, so every pair comes up once before any repeats.
  const name = FIRST[(i * 17) % FIRST.length] + LAST[(i * 5 + Math.floor(i / 46) * 3) % LAST.length], n = String(i + 1).padStart(4, '0');
  return { updated_at: at, card: { id: `00000000-0000-4000-8000-0000000c${n}`, game_id: CREATURES, block_key: 'creatures', slug: name.toLowerCase(), position: i },
    revision: { id: 903000 + i, content: { name, ...(i % 8 === 3 ? {} : { icon: `/reactions/${ART[i % ART.length]}.svg?n=${i}` }),
      ...(i === 5 ? { spoiler: true } : {}),
      sections: [{ label: 'No', text: String(i + 1) }, { label: 'Recruit', text: `Turns up by the ${HOMES[i % 5].toLowerCase()} pond at night.` }, { label: 'Tips', text: 'Likes a quiet corner and something warm.' }],
      categories: { Job: JOBS[i % 7] + (i % 3 ? '' : `\n${JOBS[(i + 3) % 7]}`), Home: HOMES[i % 5] } } } };
});

// Chats in its forum, for what a pasted link to one says: a post with a tag, a covered word and a picture in it, a reply, and a post marked
// as a spoiler. A removed one (979) is asked for and not found, as the database answers.
const said = (id, thread, body, more = {}) => ({ id, scope: 'game', game_id: CREATURES, thread_key: thread, body, spoiler: false, topic: null, ...more });
const CHATS = [
  said(970, 'post:970', 'Where does the first one sleep?\n\nI looked by <#made-up-creatures:entry:creatures.albat> and the ||secret|| pond.\n<pic:1>', { topic: { name: 'Help' } }),
  said(971, 'post:970', 'Under the bridge, at night.'),
  said(972, 'post:972', 'The ending explained\n\nThe king was the bat all along.', { spoiler: true, topic: { name: 'Story' } }),
];

/** Its answers, or null for a question that isn't about it. `game` makes a game's row. */
export function creaturesAnswer(game, method, path, q) {
  const is = (key) => (q.get(key)?.startsWith('eq.') ? q.get(key).slice(3) : null);
  if (method !== 'GET') return null;
  const asked = path === '/rest/v1/chat_messages' && Number(is('id'));
  if (asked && asked >= 970 && asked <= 979) return CHATS.filter((m) => m.id === asked);
  if (path === '/rest/v1/games') return is('id') === CREATURES ? [game(CREATURES)] : null;
  if ((is('game_id') ?? is('card.game_id')) !== CREATURES) return null;
  if (path === '/rest/v1/app_pages') return [{ page_key: 'creatures', title: 'Creatures', short: 'Creatures', icon: 'Users', tint: 'sky', blurb: 'Every creature, and how to get it.', position: 0 }];
  if (path === '/rest/v1/game_blocks') return [{ game_id: CREATURES, block_key: 'creatures', page_key: 'creatures', title: 'Creatures', type: 'characters', position: 0, icon: 'Users', look: null, intro: null, filters: ['Job'], by_route: false, fields: FIELDS }];
  if (path === '/rest/v1/card_pointers') {
    const only = q.get('card.id') ?? q.get('card.slug');
    return rows.filter((r) => !only || only.includes(r.card.id) || only.includes(r.card.slug));
  }
  return null;
}
