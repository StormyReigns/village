import type { Tint } from '@/data/pages';
import { darkenTo, rgb, wash } from './contrast.ts';

// Genre shades (brand rules in CLAUDE.md): every game uses the same eight Page colors, and a
// game's genre nudges their shade and its corners. Each Page keeps its hue, so Units is
// always the pink-red family. Worked out from the site's colors on the "Block Silhouettes"
// canvas (board 16): saturation and lightness shifted per genre, then darkened only as far
// as white text on each solid needs. The ink bar and signal yellow never change.

export type Shade = 'standard' | 'cozy' | 'fantasy' | 'shooter' | 'openworld';

interface ShadeSet {
  /** Each Page color as [solid, tint]. */
  colors: Record<Tint, [string, string]>;
  /** Corner sizes, in place of Tailwind's rounded-xl / -2xl / -3xl. */
  radius: { xl: string; '2xl': string; '3xl': string };
}

/** The site's own colors (globals.css), for places CSS variables can't reach. */
const STANDARD: Record<Tint, [string, string]> = {
  berry: ['#c23a5c', '#fbeef2'], sun: ['#a85508', '#fbf1e4'], plum: ['#7c4bc0', '#f3eefb'],
  sky: ['#1a6bb8', '#e8f1fa'], teal: ['#0c7478', '#e4f3f3'], leaf: ['#1f7a43', '#e6f4ea'],
  indigo: ['#4549b8', '#ececfa'], slate: ['#4b5b6e', '#edf0f3'],
};

export const SHADES: Record<Exclude<Shade, 'standard'>, ShadeSet> = {
  // Farming and life sims: softer, lighter, warm cream fields, rounder corners.
  cozy: {
    colors: {
      berry: ['#bb506b', '#f6e4e0'], sun: ['#ab5f19', '#f4e6d6'], plum: ['#8660ba', '#efe6eb'],
      sky: ['#2d78be', '#e4e9eb'], teal: ['#1a8084', '#e1eae4'], leaf: ['#2c814e', '#e4eadd'],
      indigo: ['#5559b0', '#e7e6ee'], slate: ['#56677a', '#e6e8e8'],
    },
    radius: { xl: '0.9rem', '2xl': '1.25rem', '3xl': '1.75rem' },
  },
  // Rich jewel tones on clean, lightly warm fields, slightly tighter corners.
  fantasy: {
    colors: {
      berry: ['#b81f4a', '#f8e2e6'], sun: ['#9a4600', '#f7e7d2'], plum: ['#6a2cc6', '#eee4f8'],
      sky: ['#0a5cb8', '#e0eaf7'], teal: ['#00676c', '#dbefec'], leaf: ['#0d6e36', '#ddf0e0'],
      indigo: ['#3135b5', '#e3e3f7'], slate: ['#3d4f66', '#e3e8ee'],
    },
    radius: { xl: '0.6rem', '2xl': '0.75rem', '3xl': '1.15rem' },
  },
  // Duller, darker colors on cool gray fields, sharp corners.
  shooter: {
    colors: {
      berry: ['#9b4d60', '#e3dade'], sun: ['#7a4c22', '#dfdad6'], plum: ['#7556a0', '#dedbe7'],
      sky: ['#33608b', '#d5dde4'], teal: ['#1b5254', '#d1dbdd'], leaf: ['#2a5b3d', '#d3dcda'],
      indigo: ['#4d5086', '#dadae4'], slate: ['#4a5561', '#d8dcdf'],
    },
    radius: { xl: '0.3rem', '2xl': '0.4rem', '3xl': '0.6rem' },
  },
  // Earthy and muted on misty fields.
  openworld: {
    colors: {
      berry: ['#ad455f', '#ebdedb'], sun: ['#8f5117', '#e7e0d2'], plum: ['#7850b1', '#e4e0e6'],
      sky: ['#2865a0', '#d9e2e4'], teal: ['#156265', '#d7e2dc'], leaf: ['#256940', '#d9e3d7'],
      indigo: ['#494e98', '#e1e1e9'], slate: ['#4f5f6c', '#dee3e4'],
    },
    radius: { xl: '0.7rem', '2xl': '0.95rem', '3xl': '1.4rem' },
  },
};

/**
 * A Page color for words (docs/skins.md, "Words in a Page's color"): the same hue, darkened only as far as 4.5 to 1 takes on the hardest
 * ground words sit on: a box inside a card, the Page's tint, or the wash behind a tag. Pieces and tiles keep the solid. Fantasy is dark and
 * lifts its words instead (skins/fantasy.css). The grounds are globals.css's own colors; words.test.ts checks they still are.
 */
export function shadeWord(tint: Tint, shade: Shade | undefined, skin: 'clean' | 'pixel'): string {
  const solid = shadeHex(tint, shade), card = rgb(skin === 'pixel' ? '#fce6b4' : '#ffffff'), box = rgb(skin === 'pixel' ? '#f4cf8d' : '#f1f2f5');
  const field = skin === 'pixel' ? wash(rgb(solid), card, 0.16) : rgb(shadeTint(tint, shade));
  return darkenTo(solid, [card, box, field, wash(rgb(solid), card, 0.14)], 4.5);
}

const made = new Map<Shade, Record<string, string>>();

/**
 * A game's shade as CSS variables (its Page colors and corners), to set on the element that
 * holds the game's screens, so everything inside shifts at once and nothing outside does.
 * Empty for the standard shade.
 */
export function shadeVars(shade?: Shade): Record<string, string> {
  if (!shade || shade === 'standard') return {};
  const had = made.get(shade);
  if (had) return had;
  const s = SHADES[shade];
  const vars: Record<string, string> = {};
  for (const [t, [solid, tint]] of Object.entries(s.colors)) {
    vars[`--${t}`] = solid; vars[`--${t}-soft`] = tint;
    vars[`--${t}-word`] = shadeWord(t as Tint, shade, 'clean'); vars[`--${t}-word-pixel`] = shadeWord(t as Tint, shade, 'pixel');
  }
  vars['--radius-xl'] = s.radius.xl;
  vars['--radius-2xl'] = s.radius['2xl'];
  vars['--radius-3xl'] = s.radius['3xl'];
  made.set(shade, vars);
  return vars;
}

/** A Page color as plain hex in a game's shade, for previews and Discord's link color. */
export function shadeHex(tint: Tint, shade?: Shade): string {
  return (!shade || shade === 'standard' ? STANDARD : SHADES[shade].colors)[tint][0];
}

/** A Page's light tint as plain hex in a game's shade: the field behind its Blocks. */
export function shadeTint(tint: Tint, shade?: Shade): string {
  return (!shade || shade === 'standard' ? STANDARD : SHADES[shade].colors)[tint][1];
}

/** A shade's corner size for Blocks (rounded-2xl), for showing a game's look outside its own screens. */
export const shadeRadius = (shade?: Shade) => (!shade || shade === 'standard' ? '1rem' : SHADES[shade].radius['2xl']);
