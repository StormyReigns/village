// Copies the pictures chat reactions are drawn from (src/lib/reactions.ts) out of Twemoji into public/reactions, so they
// look the same on every phone and computer. Run it again after adding an emoji to reactions.ts:
//   npm pack @twemoji/svg@15.0.0, unpack it somewhere outside the project, then
//   node scripts/build-reactions.mjs <that folder>/package
// Twemoji's graphics are CC BY 4.0 (Twitter, Inc and other contributors); credited in the front page's footer.
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { findReactions, QUICK, reactionFile } from '../src/lib/reactions.ts';

const from = process.argv[2], to = 'public/reactions';
if (!from) { console.error('Say where Twemoji is unpacked.'); process.exit(1); }
mkdirSync(to, { recursive: true });
const all = [...new Set([...QUICK, ...findReactions('')])];
const missing = all.filter((e) => !existsSync(join(from, `${reactionFile(e)}.svg`)));
for (const e of all) if (!missing.includes(e)) copyFileSync(join(from, `${reactionFile(e)}.svg`), join(to, `${reactionFile(e)}.svg`));
console.log(`${all.length - missing.length} pictures in ${to}${missing.length ? `; not in Twemoji: ${missing.join(' ')}` : ''}`);
if (missing.length) process.exitCode = 1;
