// Three made-up games nobody changes, for setup defaults (Build 53; e2e/setup-defaults.spec.ts, scripts/perf-pictures.mjs) and
// walkthroughs (Build 59; e2e/walkthroughs.spec.ts, scripts/perf-walkthrough.mjs).
// Like the ones in test-games.mjs, they live in the stand-in's memory only: open by their address, never listed.
//
//   made-up-gallery    guides with pictures, and an Items and a Characters Block with Picture fields, small and full width
//   made-up-skinned    opens in the Pixel skin, and its Blocks each open in a view a builder picked
//   made-up-walks      a walkthrough of 6 sections and 60 steps, with 10 pictures and 5 videos, and a guide that links into it
import sharp from 'sharp';

export const GALLERY = 'made-up-gallery', SKINNED = 'made-up-skinned', WALKS = 'made-up-walks';
const PERSON = 'aaaaaaaa-9999-4999-8999-aaaaaaaaaaaa';
const at = '2026-12-01T12:00:00Z';

/** The pictures, by number: how big each is. The last is taller than it's wide. */
export const SIZES = [[1600, 900], [1600, 1000], [1440, 1080], [1600, 900], [900, 1600]];
/** Where one is kept, as the site names them (`isPicturePath`). */
export const picturePath = (n) => `${GALLERY}/${PERSON}/00000000-0000-4000-8000-0000000001${String(n).padStart(2, '0')}.webp`;
/** A walkthrough has ten different ones, the sizes above over again. */
const WALK_PICTURES = 10, sizeOf = (n) => SIZES[n % SIZES.length];
const mark = (n, sized) => `[picture:${picturePath(n)}${sized ? `#${sizeOf(n).join('x')}` : ''}]`;

/** One drawn at its size, with the detail (and so the weight) of a real screenshot. Its edges are red, so a cut one shows. */
const drawn = new Map();
export function draw(path) {
  const n = Array.from({ length: WALK_PICTURES }, (_, i) => i).findIndex((i) => path.endsWith(picturePath(i)));
  if (n < 0) return null;
  if (!drawn.has(n)) {
    const [w, h] = sizeOf(n);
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

// ---- A walkthrough ----

/** Its sections, and how one of its steps is named in links: "aa0103" is section 1's step 3. */
export const WALK_SECTIONS = ['The Gate', 'Water Temple', 'The Long Stairs', 'Clockwork Hall', 'The Roof', 'Home Again'];
export const stepId = (section, step) => `aa${String(section).padStart(2, '0')}${String(step).padStart(2, '0')}`;
export const walkVideo = (n) => `walkvideo0${n}`;
export const walkWords = (section, step) => `${['Find', 'Open', 'Cross', 'Light', 'Climb'][step % 5]} the ${['blue', 'iron', 'quiet', 'broken', 'tall'][(section + step) % 5]} ${['door', 'lamp', 'bridge', 'wheel', 'ladder'][(section * 2 + step) % 5]} in ${WALK_SECTIONS[section - 1]}, then wait until the water settles before going on.`;
/** Pictures in ten of the steps and videos in five, spread as somebody would put them. The third step of the last section is covered. */
const walkText = ['[walkthrough]', ...WALK_SECTIONS.flatMap((name, i) => [`## ${name} {aa${String(i + 1).padStart(2, '0')}00}`, ...Array.from({ length: 10 }, (_, k) => {
  const s = i + 1, n = k + 1, words = s === 6 && n === 3 ? '||The keeper was the king.||' : walkWords(s, n);
  const picture = n === 2 ? mark(i, true) : n === 7 && s <= 4 ? mark(6 + i, true) : '';
  return [words, `{${stepId(s, n)}}`, picture, n === 4 && s <= 5 ? `[video:${walkVideo(s)}@${s * 30}]` : ''].filter(Boolean).join(' ');
})])].join('\n');

const GAMES = {
  [WALKS]: {
    pages: [page('guides', 'Guides', 'BookOpen', 'teal', 0)],
    blocks: [block(WALKS, 'howto', 'guides', 'How to', 'guide', 0), block(WALKS, 'tours', 'guides', 'Tours', 'guide', 1, { fields: GUIDE.map((f) => (f.kind === 'longtext' ? f : { ...f, full: true })) })],
    cards: ['howto', 'tours'].map((b) => entry(WALKS, b, 'The long tower', 0, { description: 'From the gate to the roof and back.', sections: [{ label: 'Steps', text: walkText }], videos: [1, 2, 3, 4, 5].map((n) => ({ id: walkVideo(n), start: n * 30 })) })),
  },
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

// Someone the builders haven't filled in: no pictures, no words.
GAMES[GALLERY].cards.push(entry(GALLERY, 'cast', 'Wren', 1, { categories: { Type: 'Keeper' } }));

// A guide beside it, linking to a step of it.
export const WALK_CARD = GAMES[WALKS].cards[0].card.id;
GAMES[WALKS].cards.push(entry(WALKS, 'howto', 'Swim well', 1, { description: 'For the wet parts.', sections: [{ label: 'Steps', text: `Breathe in.\nDo [[Water Temple, step 3|card:${WALK_CARD}~${stepId(2, 3)}]] slowly.` }] }));
const walkVideos = (card) => [1, 2, 3, 4, 5].map((n) => ({ id: `00000000-0000-4000-8000-0000000b${card.slice(-3)}${n}`, game_id: WALKS, youtube_id: walkVideo(n), start_seconds: 0, added_by: null, created_at: at, score: 0, pinned: n }));
const walkDetails = (n) => ({ youtube_id: walkVideo(n), state: 'ok', title: `Tower film ${n}`, thumb_url: null, seconds: 600 + n, published_at: at, views: 1000 * n, likes: 10 * n, channel: { id: `UCwalk${n}`, name: `Maker ${n}`, handle: null, avatar_url: null, subscribers: 100 * n } });

const row = (id) => ({ id, title: { [GALLERY]: 'The Made-up Gallery', [SKINNED]: 'The Made-up Skin', [WALKS]: 'The Made-up Walks' }[id], short_title: id === WALKS ? 'Walks' : 'Gallery', platform: 'PC', release_date: '2027-06-01', status: 'draft', next: null, hue: 'plum',
  genre: 'Puzzle', shade: 'standard', cover: null, popularity: 9999, paths: null, moved_pages: null, aliases: null, created_by: PERSON, symbols: null, wiki: null, ...GAMES[id].more });

export const galleryGames = () => Object.keys(GAMES).map(row);

/** Their answers to the site's questions: rows, a picture's `file`, or null for a question that isn't about them. */
export function galleryAnswer(method, path, q) {
  if (method !== 'GET') return null;
  if (path.startsWith('/storage/v1/object/public/guide-pictures/')) { const file = draw(path); return file && { file, type: 'image/webp' }; }
  if (path === '/rest/v1/youtube_videos' && q.get('youtube_id')?.includes('walkvideo')) return [1, 2, 3, 4, 5].filter((n) => q.get('youtube_id').includes(walkVideo(n))).map(walkDetails);
  if (path === '/rest/v1/videos') { const c = GAMES[WALKS].cards.slice(0, 2).find((x) => q.get('card_id') === `eq.${x.card.id}`); return c ? walkVideos(c.card.id) : null; }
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
