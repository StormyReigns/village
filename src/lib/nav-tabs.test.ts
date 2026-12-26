import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FORUM_COLOR, NAV_COLOR, labelSize, tabMin, tabsRoom, tabWidths } from './nav-tabs.ts';
import { shadeHex, type Shade } from './shades.ts';
import type { Tint } from '../data/pages/types.ts';

const lin = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
const light = (h: string) => { const [r, g, b] = lin(h); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a: string, b: string) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
/** OKLab hue, in degrees. */
function hue(h: string) {
  const [r, g, b] = lin(h);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return (Math.atan2(0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s) * 180) / Math.PI;
}
const apart = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

// What a tab sits on: the Clean bar, Pixel's tile and Fantasy's glass (globals.css, skins/fantasy.css).
const BEHIND = { clean: '#ffffff', pixel: '#f4cf8d', fantasy: '#0e0b22' };

test('every tab color holds up on every skin (3:1 or more)', () => {
  for (const [name, color] of [...Object.entries(NAV_COLOR), ['forum', FORUM_COLOR]])
    for (const [skin, behind] of Object.entries(BEHIND)) assert.ok(contrast(color, behind) >= 3, `${name} on ${skin}: ${contrast(color, behind).toFixed(2)}`);
});

test('a tab keeps the hue of its Page\'s gem, whatever the game\'s shade', () => {
  for (const shade of ['standard', 'cozy', 'fantasy', 'shooter', 'openworld'] as Shade[])
    for (const t of Object.keys(NAV_COLOR) as Tint[]) {
      const d = apart(hue(NAV_COLOR[t]), hue(shadeHex(t, shade)));
      assert.ok(d < 15, `${t} in ${shade}: ${d.toFixed(0)} degrees off`);
    }
});

test('no two tabs share a color', () => {
  const all = [...Object.values(NAV_COLOR), FORUM_COLOR];
  assert.equal(new Set(all).size, all.length);
});

test('long labels are set smaller, never under 10 px', () => {
  assert.equal(labelSize('Units'), 12);
  assert.equal(labelSize('Dungeons'), 11.5);
  assert.equal(labelSize('Last chances'), 10);
});

test('a row shows whole tabs and half of the next, and one row once all fit', () => {
  const min = tabMin(['Units', 'Dungeons', 'Forum']);
  const css = tabWidths(6, min);
  assert.match(css, new RegExp(`min-width:${Math.ceil(4.5 * min)}px\\)\\{[^}]*100cqw/4.5`));
  assert.match(css, new RegExp(`min-width:${6 * min}px\\).*app-tab-copy\\{display:none`));
});

test("three and a half tabs or more beside Home's wide slot, in both launch games", () => {
  for (const labels of [['Units', 'Dungeons', 'Forum'], ['Units', 'Last chances', 'Forum']]) {
    const min = tabMin(labels);
    // Home's slot is 112 px (globals.css, .hb-slot) from a 360 px phone up; on a 320 px one it gives way, still a full tap.
    assert.ok(tabsRoom(min) <= 360 - 112);
    assert.ok(320 - tabsRoom(min) >= 64);
    assert.match(tabWidths(8, min), new RegExp(`min-width:${tabsRoom(min)}px\\)\\{[^}]*100cqw/3.5`));
  }
});
