import type { Block, Entry, Page } from '@/data/pages';

// The made-up creatures of /lab/long-list: always the same ones, in no order, about one in eight without a picture.

const FIRST = ['Al', 'Am', 'Bra', 'Bel', 'Cor', 'Cin', 'Dro', 'Du', 'El', 'Em', 'Fen', 'Fla', 'Gri', 'Glo', 'Har', 'Hol', 'Ivi', 'Jun', 'Jas', 'Kel', 'Lum', 'Lo', 'Mar', 'Mo', 'Nim', 'Nor', 'Ol', 'Or', 'Pel', 'Pum', 'Pi', 'Qui', 'Ros', 'Ru', 'Sab', 'Sne', 'Stu', 'Tar', 'Tim', 'Ulu', 'Vel', 'Vo', 'Wig', 'Wo', 'Yar', 'Zef'];
const LAST = ['bat', 'dillo', 'fin', 'gora', 'ling', 'mander', 'puff', 'rook', 'tail', 'wick', 'zorn'];
/** Pictures already on the site, see-through like most games' portraits. */
const ART = ['1f409', '1f41b', '1f47b', '1f480', '1f44b', '1f3f0', '1f525', '1f48e', '1f451', '1f3f9', '1f4a1', '1f579'];
const JOBS = ['Burn', 'Fly', 'Chop', 'Water', 'Search', 'Trade', 'Litter'];
const HOMES = ['Bright', 'Dark', 'Warm', 'Humid', 'Dry'];

const cast = (n: number, bare: boolean): Entry[] => Array.from({ length: n }, (_, i): Entry => {
  // 11 and 46 share nothing, so every pair comes up once before any repeats.
  const name = i === 7 ? 'Highland Woolly Marmot' : FIRST[(i * 17) % FIRST.length] + LAST[(i * 5 + Math.floor(i / 46) * 3) % LAST.length];
  // Each asks for a file of its own, as 394 real pictures would. One is wide, one a photo.
  const icon = bare || i % 8 === 3 ? undefined : i === 10 ? '/lab/table-map.jpg' : i === 20 ? '/lab/table-map.jpg?n=20' : `/reactions/${ART[i % ART.length]}.svg?n=${i}`;
  return {
    id: `c${i + 1}`, name, ...(icon ? { icon } : {}),
    sections: [{ label: 'No', text: String(i + 1) }, { label: 'Tips', text: 'Likes a quiet corner and something warm.' }],
    categories: { Job: JOBS[i % 7] + (i % 3 ? '' : `\n${JOBS[(i + 3) % 7]}`), Home: HOMES[i % 5] },
  };
});

export function samplePage({ n, two, view, bare }: { n: number; two: boolean; view?: string; bare: boolean }): Page {
  const block = (id: string, title: string, entries: Entry[], more: Partial<Block> = {}): Block => ({
    id, title, type: 'characters', icon: 'Users', filters: ['Job'], entries, ...more,
    fields: [
      { key: 'No', label: 'No.', kind: 'number' }, { key: 'Job', label: 'Specialty', kind: 'tag', many: true },
      { key: 'Home', label: 'Ideal habitat', kind: 'tag' }, { key: 'Recruit', label: 'How to recruit', kind: 'longtext' }, { key: 'Tips', label: 'Good to know', kind: 'longtext' },
    ],
  });
  return {
    id: 'creatures', title: 'Creatures', short: 'Creatures', icon: 'Users', tint: 'sky', blurb: 'A made-up list',
    blocks: [block('creatures', 'Creatures', cast(n, bare), view ? { defaultView: view } : {}), ...(two ? [block('keepers', 'Keepers', cast(8, true))] : [])],
  };
}
