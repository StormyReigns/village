// Copies the outlines of every symbol the app can show (the ICONS list in src/components/Icon.tsx)
// into src/lib/og-icons.ts as plain SVG parts, so share pictures (next/og) can draw a weapon type
// or a faction the same way the app does. Rerun it after adding a symbol to Icon.tsx:
//   node scripts/build-og-icons.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const src = readFileSync(new URL('../src/components/Icon.tsx', import.meta.url), 'utf8');
const body = src.match(/const ICONS: Record<string, LucideIcon> = \{([\s\S]*?)\n\};/)?.[1];
if (!body) throw new Error('No ICONS list found in Icon.tsx');
const names = body.replace(/\/\/.*$/gm, '').replace(/(\w+): \w+/g, '$1').split(/[\s,]+/).filter(Boolean);

type Node = [string, Record<string, string | number>][];
const kebab = (n: string) => n.replace(/([a-z0-9])([A-Z])/g, '$1-$2').replace(/([a-zA-Z])([0-9])/g, '$1-$2').toLowerCase();

// The spear is drawn in Icon.tsx itself (Lucide has none): read its parts from there.
function own(name: string): Node | null {
  const m = src.match(new RegExp(`const ${name} = createLucideIcon\\('[^']+', \\[([\\s\\S]*?)\\]\\);`));
  if (!m) return null;
  return [...m[1].matchAll(/\['(\w+)', \{ d: '([^']+)'/g)].map((x) => [x[1], { d: x[2] }]);
}

const out: Record<string, Node> = {};
for (const name of names) {
  const mine = own(name);
  if (mine) { out[name] = mine; continue; }
  let file = new URL(`../node_modules/lucide-react/dist/esm/icons/${kebab(name)}.mjs`, import.meta.url);
  // An old name (CircleHelp) only points at the icon's current file.
  const alias = readFileSync(file, 'utf8').match(/export \{ default \} from '(\.\/[\w-]+\.mjs)'/)?.[1];
  if (alias) file = new URL(alias, file);
  const mod = await import(pathToFileURL(file.pathname.replace(/^\/([A-Z]:)/, '$1')).href);
  // React's "key" isn't a drawing attribute.
  out[name] = (mod.__iconData.node as Node).map(([tag, attrs]) => [tag, Object.fromEntries(Object.entries(attrs).filter(([k]) => k !== 'key'))]);
}

writeFileSync(new URL('../src/lib/og-icons.ts', import.meta.url),
  `// Made by scripts/build-og-icons.ts from Lucide (ISC license) and Icon.tsx: don't edit by hand.\n` +
  `// Each symbol's SVG parts, drawn on a 24 by 24 grid with a 2-wide round stroke.\n` +
  `export const OG_ICONS: Record<string, [string, Record<string, string | number>][]> = ${JSON.stringify(out)};\n`);
console.log(`Wrote ${Object.keys(out).length} symbols`);
