import type { Tint } from '@/data/pages';

// The game app's bottom bar on phones (Build 46, docs/home-button.md, "The bar"): the color of each tab, and how wide a
// tab is. The bar is two parts, the tabs and Home's slot, with one thin divider between them.

/**
 * The tabs' colors while you're not on them: one Village set, the same in every game and every skin. Each is its Page
 * color (src/lib/shades.ts) a bit muted: the same hue, all brought to one lightness that reads on a white bar (Clean), a
 * parchment tile (Pixel) and dark glass (Fantasy) alike, at least 3:1 on each (nav-tabs.test.ts). The tab you're on
 * wears the Page's own gem color instead.
 */
export const NAV_COLOR: Record<Tint, string> = {
  berry: '#c24d63', sun: '#ad6134', plum: '#8162ca', sky: '#4176be', teal: '#218187', leaf: '#34844e', indigo: '#5b6dcf', slate: '#697687',
};
/** The gem behind the white chat bubble when you're on Forum: the header bubble's green, dark enough for white. Elsewhere it's
 *  the green bubble itself (`.forum-bubble`, globals.css). */
export const CHAT_GREEN = '#1c9850';
/** The site's own forums' gem in a list of forums (ForumMark): olive gold, a color no Page uses. */
export const FORUM_COLOR = '#837800';

/** A tab's label, in px: 12, and a little smaller for a long name ("Last chances") so it always shows whole. */
export const labelSize = (label: string) => Math.max(10, Math.min(12, Math.round((label.length > 10 ? 1080 : 920) / label.length) / 10));
/** Room around the widest label: the tab's own padding, and Pixel's tile edges. */
const ROOM = 8;
/** The narrowest a tab may be for its label to show whole. A little over Rubik bold's average letter. */
const labelRoom = (label: string) => label.length * labelSize(label) * (label.length > 10 ? 0.51 : 0.64) + ROOM;

/** The narrowest a tab may be in this row: its widest label, never under 60 px (a comfortable tap). */
export const tabMin = (labels: string[]) => Math.ceil(Math.max(60, ...labels.map(labelRoom)));

/** The room the tabs keep, in px, however wide Home's slot would like to be: three and a half of them (Matt, 2026-12-26). */
export const tabsRoom = (min: number) => Math.ceil(3.5 * min);

/** Once every tab fits, none grows past this. */
const TAB_MAX = 88;

/** Marks a row (`data-fit`) so its widths are its own: Next keeps the last game's screens, and their styles, in the page. */
export const tabFit = (count: number, min: number) => `t${count}-${min}`;

/**
 * How wide the tabs are, as CSS: as many whole tabs as fit plus exactly half of the next one, so the last one is always
 * cut in the middle and it's plain the row goes on. Measured against the tabs' own part of the bar, so it's right on
 * any phone. Once every tab fits, they share the room and the loop's copies go.
 */
export function tabWidths(count: number, min: number): string {
  const row = `.app-tabs[data-fit=${tabFit(count, min)}]`;
  const steps = [`${row}>li{width:calc(100cqw/2.5)}`];
  for (let whole = 3; whole < count; whole++) steps.push(`@container (min-width:${Math.ceil((whole + 0.5) * min)}px){${row}>li{width:calc(100cqw/${whole + 0.5})}}`);
  steps.push(`@container (min-width:${count * min}px){${row}>li{width:min(${TAB_MAX}px,calc(100cqw/${count}))}${row}>.app-tab-copy{display:none}${row}{--under:0px}}`);
  return steps.join('');
}
