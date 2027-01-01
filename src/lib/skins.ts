// Skins (docs/skins.md): how a game's app is drawn, picked by each player for each game on their device. Until they
// pick one they see the game's default (Game settings, Build 53), which is the clean look unless it's set; a skin's styles live under [data-skin="..."], in globals.css (Pixel) or its own file in
// src/app/skins/ (Fantasy, docs/skins-fantasy.md). Pure, so the server and tests can use it.

export type Skin = 'clean' | 'pixel' | 'fantasy';

export const SKINS: { id: Skin; label: string; hint: string }[] = [
  { id: 'clean', label: 'Clean', hint: 'The standard look' },
  { id: 'pixel', label: 'Pixel', hint: 'A wooden menu over a pixel sky, for pixel-art games' },
  { id: 'fantasy', label: 'Fantasy', hint: 'Enchanted glass under a night sky, for fantasy adventures' },
];

const IDS = SKINS.map((s) => s.id) as string[];

/**
 * A color for words and small marks (a heading, an icon, a chip's text) given as a Page color or any CSS color.
 * A Page color becomes that Page's word color, the one `text-berry` and friends use: the same hue, as dark (or, in Fantasy, as light) as
 * the shade and the skin need for 4.5 to 1 (shadeWord in shades.ts; docs/skins.md, "Words in a Page's color"). Any other color stays as
 * it is, lifted toward white where a dark skin sets --words-lift. Use it wherever a component colors words inline with a Page color.
 */
export const wordColor = (color: string) => (PAGE_COLOR.test(color) ? color.replace(')', '-word)') : `color-mix(in oklab, ${color}, white var(--words-lift, 0%))`);
const PAGE_COLOR = /^var\(--(berry|sun|plum|sky|teal|leaf|indigo|slate)\)$/;

export const isSkin = (v: unknown): v is Skin => typeof v === 'string' && IDS.includes(v);

/** Where this device keeps its pick for a game. */
export const skinKey = (gameId: string) => `village:${gameId}:skin`;

/**
 * The tiny script that puts this device's pick on a game's screens while the page is still arriving, so the
 * clean look never flashes first. It runs as the first thing inside the element it marks. Only for game
 * addresses we make (letters, digits, dashes), so nothing typed into an address can reach the script. `as`: the mark it
 * leaves; the forums take only a skin's tint and accent, by 'data-look' (docs/forums.md, "One chat look"). `def`: the
 * game's default, which the page is already drawn in; a pick of anything else goes over it, Clean included.
 */
export function skinScript(gameId: string, as: 'data-skin' | 'data-look' = 'data-skin', def: Skin = 'clean'): string | null {
  if (!/^[a-z0-9-]{1,64}$/.test(gameId)) return null;
  return `(function(){try{var v=JSON.parse(localStorage.getItem(${JSON.stringify(skinKey(gameId))})||'null');`
    + `if(v!==${JSON.stringify(def)}&&${JSON.stringify(IDS)}.indexOf(v)>-1)document.currentScript.parentNode.setAttribute('${as}',v)}catch(e){}})()`;
}
