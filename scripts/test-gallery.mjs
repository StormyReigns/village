// Two made-up games nobody changes, for setup defaults (Build 53; e2e/setup-defaults.spec.ts, scripts/perf-pictures.mjs).
// Like the ones in test-games.mjs, they live in the stand-in's memory only: open by their address, never listed.
//
//   made-up-gallery    guides with pictures, and an Items and a Characters Block with Picture fields, small and full width
//   made-up-skinned    opens in the Pixel skin, and its Blocks each open in a view a builder picked
import sharp from 'sharp';

export const GALLERY = 'made-up-gallery', SKINNED = 'made-up-skinned';
const PERSON = 'aaaaaaaa-9999-4999-8999-aaaaaaaaaaaa';
const at = '2026-12-01T12:00:00Z';

/** The pictures, by number: how big each is. The last is taller than it's wide. */
export const SIZES = [[1600, 900], [1600, 1000], [1440, 1080], [1600, 900], [900, 1600]];
/** Where one is kept, as the site names them (`isPicturePath`). */
export const picturePath = (n) => `${GALLERY}/${PERSON}/00000000-0000-4000-8000-0000000001${String(n).padStart(2, '0')}.webp`;
const mark = (n, sized) => `[picture:${picturePath(n)}${sized ? `#${SIZES[n].join('x')}` : ''}]`;

/** One drawn at its size, with the detail (and so the weight) of a real screenshot. Its edges are red, so a cut one shows. */
const drawn = new Map();
export function draw(path) {
  const n = SIZES.findIndex((_, i) => path.endsWith(picturePath(i)));
  if (n < 0) return null;
  if (!drawn.has(n)) {
    const [w, h] = SIZES[n];
    const tiles = Array.from({ length: 900 }, (_, i) => `<circle cx="${(i * 173) % w}" cy="${(i * 97) % h}" r="${6 + (i * 7) % 26}" fill="hsl(${(i * 41 + n * 70) % 360} 45% ${35 + (i % 5) * 8}%)"/>`).join('');
    drawn.set(n, (async () => {
      const grain = await sharp({ create: { width: w, height: h, channels: 3, background: '#808080', noise: { type: 'gaussian', mean: 128, sigma: 14 } } }).png().toBuffer();
      const shapes = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="hsl(${n * 70} 40% 45%)"/>${tiles}<rect x="10" y="10" width="${w - 20}" height="${h - 20}" fill="none" stroke="red" stroke-width="20"/></svg>`);
      return sharp(shapes).composite([{ input: grain, blend: 'soft-light' }]).webp({ quality: 85 }).toBuffer();
    })());
  }
  return drawn.get(n);
}

const block = (game_id, block_key, page_key, title, type, position, more = {}) => ({ game_id, block_key, page_key, title, type, position, icon: 'Users', look: null, intro: null, filters: [], by_route: false, ...more });
const page = (page_key, title, icon, tint, position) => ({ page_key, title, short: title, icon, tint, blurb: '', position });
let rows = 0;
const entry = (game_id, block_key, name, position, content) => ({ updated_at: at,
  card: { id: `00000000-0000-4000-8000-0000000a${String(++rows).padStart(4, '0')}`, game_id, block_key, slug: name.toLowerCase().replaceAll(' ', '-'), position },
  revision: { id: 901000 + rows, content: { name, sections: [], categories: {}, ...content } } });

const GUIDE = [
  { key: '@description', label: 'In short', kind: 'longtext' },
  { key: 'Steps', label: 'Steps', kind: 'steps' },
  { key: 'Write-up', label: 'Write-up', kind: 'writeup' },
];
const steps = ['Take the left stairs.', 'Pull the third lever.', 'Cross the bridge.', 'Light the lamp.', 'Climb out.'];
const guides = (block_key) => [
  // Marks as they were before a picture's size was kept with it: the guides already live have these.
  entry(GALLERY, block_key, 'Cross the tower', 0, { description: 'Five rooms, one picture each.', sections: [{ label: 'Steps', text: steps.map((s, i) => `${s} ${mark(i)}`).join('\n') }] }),
  entry(GALLERY, block_key, 'About the tower', 1, { description: 'What it is.', sections: [{ label: 'Write-up', text: `It stands alone.\n## The gate\nTwo doors.\n${mark(1, true)}\n## The well\nDeep and dark.\n${mark(4, true)}` }] }),
];

const PICTURES = [
  { key: 'Type', label: 'Type', kind: 'tag' },
  { key: 'Map', label: 'Where it is', kind: 'picture', full: true },
  { key: 'Shape', label: 'Up close', kind: 'picture' },
  { key: 'What it does', label: 'What it does', kind: 'longtext' },
];
const shown = (big, small) => [{ label: 'Map', text: mark(big, true) }, { label: 'Shape', text: mark(small, true) }, { label: 'What it does', text: 'Opens a door.' }];
const NAMES = ['Rowan', 'Sable', 'Tamsin'];

const GAMES = {
  [GALLERY]: {
    pages: [page('guides', 'Guides', 'BookOpen', 'plum', 0), page('gear', 'Gear', 'Backpack', 'sun', 1), page('cast', 'Cast', 'Users', 'sky', 2)],
    blocks: [
      block(GALLERY, 'howto', 'guides', 'How to', 'guide', 0),
      block(GALLERY, 'tours', 'guides', 'Tours', 'guide', 1, { fields: GUIDE.map((f) => (f.kind === 'longtext' ? f : { ...f, full: true })) }),
      block(GALLERY, 'gear', 'gear', 'Gear', 'items', 2, { filters: ['Type'], fields: PICTURES }),
      block(GALLERY, 'cast', 'cast', 'Cast', 'characters', 3, { fields: PICTURES }),
    ],
    cards: [...guides('howto'), ...guides('tours'),
      entry(GALLERY, 'gear', 'Brass key', 0, { sections: shown(0, 2), categories: { Type: 'Key' } }), entry(GALLERY, 'gear', 'Iron key', 1, { sections: shown(4, 1), categories: { Type: 'Key' } }),
      entry(GALLERY, 'cast', 'Rowan', 0, { sections: shown(3, 0), categories: { Type: 'Keeper' } })],
  },
  [SKINNED]: {
    more: { default_skin: 'pixel' },
    pages: [page('cast', 'Cast', 'Users', 'sky', 0), page('jobs', 'Jobs', 'GraduationCap', 'indigo', 1), page('gear', 'Gear', 'Backpack', 'sun', 2)],
    blocks: [
      block(SKINNED, 'cast', 'cast', 'Cast', 'characters', 0, { default_view: 'list' }),
      block(SKINNED, 'crew', 'cast', 'Crew', 'characters', 1),
      block(SKINNED, 'jobs', 'jobs', 'Jobs', 'classes', 2, { default_view: 'list' }),
      block(SKINNED, 'gear', 'gear', 'Gear', 'items', 3, { filters: ['Type'], default_view: 'table', stats: [{ key: 'might', label: 'Might', better: 'high' }], fields: [{ key: 'Type', label: 'Type', kind: 'tag' }, { key: '@stats', label: 'Stats', kind: 'chart' }] }),
    ],
    cards: [...['cast', 'crew'].flatMap((b) => NAMES.map((n, i) => entry(SKINNED, b, `${n}${b === 'crew' ? ' the Second' : ''}`, i, { description: 'Keeps the tower.' }))),
      ...['Squire', 'Knight'].map((n, i) => entry(SKINNED, 'jobs', n, i, { categories: { Tier: i ? 'Second' : 'First' } })),
      ...['Short sword', 'Long sword', 'Axe'].map((n, i) => entry(SKINNED, 'gear', n, i, { categories: { Type: 'Weapon' }, stats: { might: 5 + i } }))],
  },
};

const row = (id) => ({ id, title: id === GALLERY ? 'The Made-up Gallery' : 'The Made-up Skin', short_title: 'Gallery', platform: 'PC', release_date: '2027-06-01', status: 'draft', next: null, hue: 'plum',
  genre: 'Puzzle', shade: 'standard', cover: null, popularity: 9999, paths: null, moved_pages: null, aliases: null, created_by: PERSON, symbols: null, wiki: null, ...GAMES[id].more });

export const galleryGames = () => Object.keys(GAMES).map(row);

/** Their answers to the site's questions: rows, a picture's `file`, or null for a question that isn't about them. */
export function galleryAnswer(method, path, q) {
  if (method !== 'GET') return null;
  if (path.startsWith('/storage/v1/object/public/guide-pictures/')) { const file = draw(path); return file && { file, type: 'image/webp' }; }
  const is = (key) => (q.get(key)?.startsWith('eq.') ? q.get(key).slice(3) : null);
  if (path === '/rest/v1/games') { const id = is('id'); return GAMES[id] ? [row(id)] : null; }
  const g = GAMES[is('game_id') ?? is('card.game_id')];
  if (!g) return null;
  if (path === '/rest/v1/app_pages') return g.pages;
  if (path === '/rest/v1/game_blocks') return g.blocks;
  if (path === '/rest/v1/card_pointers') {
    const only = q.get('card.id') ?? q.get('card.slug'), of = is('card.block_key');
    return g.cards.filter((c) => (!only || only.includes(c.card.id) || only.includes(c.card.slug)) && (!of || c.card.block_key === of));
  }
  return null;
}
