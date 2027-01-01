// How well words read on what's behind them (WCAG's ratio: 4.5 to 1 for words, 3 to 1 for large words and for lines and marks), and the
// least a color has to darken to get there. Pure; colors are [r, g, b] of 0 to 255.

export type Rgb = [number, number, number];

export const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
export const hex = (c: Rgb) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');

const line = (v: number) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
const light = ([r, g, b]: Rgb) => 0.2126 * line(r) + 0.7152 * line(g) + 0.0722 * line(b);

export function contrast(a: Rgb, b: Rgb): number {
  const x = light(a), y = light(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** CSS's `color-mix(in srgb, a p, b)`, `p` from 0 to 1. */
export const wash = (a: Rgb, b: Rgb, p: number) => a.map((v, i) => v * p + b[i] * (1 - p)) as Rgb;

const toLab = (c: Rgb) => {
  const [r, g, b] = c.map(line);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
};
const fromLab = ([L, a, b]: number[]) => {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]
    .map((v) => Math.min(1, Math.max(0, v))).map((v) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)) as Rgb;
};

/** CSS's `color-mix(in oklab, a, b p)`: `b` is white or black here, so the hue stays. */
export function blend(a: Rgb, b: Rgb, p: number): Rgb {
  const x = toLab(a), y = toLab(b);
  return fromLab(x.map((v, i) => v * (1 - p) + y[i] * p));
}

/** The color, darkened at its own hue only as far as `need` to 1 takes on the hardest of `grounds`. Already there: as it was. */
export function darkenTo(color: string, grounds: Rgb[], need: number): string {
  const c = rgb(color);
  for (let p = 0; p < 1; p += 0.0025) {
    const out = p ? hex(blend(c, [0, 0, 0], p)) : color;
    if (grounds.every((g) => contrast(rgb(out), g) >= need)) return out;
  }
  return '#000000';
}
