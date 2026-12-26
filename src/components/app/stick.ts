import { STICK } from '@/lib/home-motion';
import { spring, step, type Spring } from '@/lib/springs';

// Draws the smart Home button's motion (docs/home-button.md, "Motion"): the stick under a finger, the search sheet that
// comes up with it, and the hold menu. One loop, once a picture, and only while something moves. HomeStick.tsx says where
// each part should go.
//
// It moves things with a paused animation whose one picture is replaced (Web Animations), never by writing to their style
// or through React: on a phone that's the difference between under 1 ms and several for each part of each picture
// (measured on the Units Page, 2026-12-26).

export type Part = keyof typeof STICK.springs;

/** The parts of the button itself. */
export interface StickParts {
  face: HTMLElement; inner: HTMLElement; shine: HTMLElement; charge: HTMLElement; arrow: SVGElement; bend: SVGPathElement; chip: HTMLElement;
}
/** What opens over the page. */
export interface OverParts { sheet: HTMLElement; dim: HTMLElement; menu: HTMLElement }

const px = (n: number) => `${n.toFixed(2)}px`;
const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));
/** The rubber band: some of the way at first, never past `max`. */
export const band = (d: number, max: number) => max * Math.tanh((d * STICK.follow) / max);

/** Moves one element. `null` lets go of it: it's back where the stylesheet has it, sharp and without a layer of its own. */
function mover(el: Element) {
  let run: Animation | null = null, was = '';
  return (look: { transform?: string; opacity?: string } | null) => {
    const now = look ? `${look.transform}|${look.opacity}` : '';
    if (now === was) return;
    was = now;
    if (!look) { run?.cancel(); run = null; return; }
    if (!run) {
      run = new Animation(new KeyframeEffect(el, [look, look], { duration: 1, fill: 'both' }), document.timeline);
      run.pause();
      run.currentTime = 0;
      return;
    }
    (run.effect as KeyframeEffect).setKeyframes([look, look]);
  };
}
type Mover = ReturnType<typeof mover>;

export class Stick {
  private s = Object.fromEntries(Object.entries(STICK.springs).map(([k, n]) => [k, spring(n)])) as Record<Part, Spring>;
  private parts: StickParts;
  private move: Record<Exclude<keyof StickParts, 'bend'>, Mover>;
  private over: { parts: OverParts; sheet: Mover; dim: Mover; menu: Mover } | null = null;
  private frame = 0;
  private last = 0;
  private bent = '';
  private rested: ((up: boolean) => void) | null = null;
  private sheetWas = 0;
  /** Nothing moves for someone who asked for that (their system setting): parts are simply where they should be. */
  private still: () => boolean;

  constructor(parts: StickParts, still: () => boolean) {
    this.parts = parts;
    this.still = still;
    this.move = { face: mover(parts.face), inner: mover(parts.inner), shine: mover(parts.shine), charge: mover(parts.charge), arrow: mover(parts.arrow), chip: mover(parts.chip) };
  }

  /** The sheet and the menu, once they're in the page (and null when they leave it). */
  setOver(parts: OverParts | null) {
    this.cool();
    this.over = parts && { parts, sheet: mover(parts.sheet), dim: mover(parts.dim), menu: mover(parts.menu) };
    this.draw();
    if (parts && !this.frame) this.warm(parts.sheet.parentElement);
  }

  /** Draws them once, too faint to see, while nothing is going on: a phone takes several pictures' time over a shadow and a
   *  dim it has never drawn, and that would be the first hold's. */
  private warm(all: HTMLElement | null) {
    if (!all) return;
    all.dataset.warm = '';
    const t = setTimeout(() => this.cool(), 150);
    this.cool = () => { clearTimeout(t); delete all.dataset.warm; this.cool = () => {}; };
  }
  private cool = () => {};

  /** Calls `f` when the search sheet has come to rest up, and when it's as good as gone (so the page behind answers a finger
   *  again without waiting for the last of the spring). Gives back the way to stop. */
  onSheet(f: (up: boolean) => void) {
    this.rested = f;
    return () => { if (this.rested === f) this.rested = null; };
  }

  at(part: Part) { return this.s[part].x; }

  /** Sends a part somewhere. `v`: how fast it's already going that way (a second). */
  aim(part: Part, to: number, v?: number) {
    const s = this.s[part];
    s.to = to;
    s.held = false;
    if (v !== undefined) s.v = v;
    if (this.still()) { s.x = to; s.v = 0; }
    this.wake();
  }

  /** Puts a part right here, for as long as a finger has it. */
  put(part: Part, x: number) {
    const s = this.s[part];
    s.x = s.to = x;
    s.v = 0;
    s.held = true;
    this.wake();
  }

  /** The yellow behind the button: slowly while a hold goes through, quickly otherwise. */
  filling(slow: boolean) { [this.s.hold.k, this.s.hold.c] = slow ? STICK.fill : STICK.springs.hold; }

  /** Everything back in its place at once (its screen was left). */
  reset() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    for (const s of Object.values(this.s)) { s.x = s.to = s.v = 0; s.held = false; }
    this.draw();
    this.sheetWas = 0;
  }

  private wake() {
    if (this.frame) return;
    this.cool();
    this.last = 0;
    this.frame = requestAnimationFrame(this.tick);
  }

  private tick = (t: number) => {
    const dt = this.last ? (t - this.last) / 1000 : 1 / 60;
    this.last = t;
    let moving = false;
    for (const s of Object.values(this.s)) moving = step(s, dt) || moving;
    this.draw();
    this.frame = moving ? requestAnimationFrame(this.tick) : 0;
    const sheet = this.s.sheet;
    if (sheet.held) return;
    const is = sheet.to === 1 ? (sheet.x === 1 ? 1 : this.sheetWas) : sheet.x < 0.1 ? 0 : this.sheetWas;
    if (is !== this.sheetWas) { this.sheetWas = is; this.rested?.(is === 1); }
  };

  private draw() {
    const { x, y, press, hold, hop, chip, sheet, menu } = this.s, m = this.move;
    const rest = !x.x && !y.x && !press.x;
    m.face(rest ? null : { transform: `translate3d(${px(x.x)}, ${px(y.x)}, 0) scale(${(1 - press.x * STICK.press).toFixed(4)})` });
    m.inner(rest ? null : { transform: `translate3d(${px(x.x * STICK.inner)}, ${px(y.x * STICK.inner)}, 0)` });
    m.shine(rest ? null : { transform: `translate3d(${px(-x.x * STICK.shine)}, ${px(-y.x * STICK.shine)}, 0)` });
    m.charge(hold.x ? { opacity: clamp(hold.x * 2.5, 0, 1).toFixed(3), transform: `scale(${(0.94 + hold.x * 0.15).toFixed(4)})` } : null);
    // Pulled up, the arrow bends sharper and lifts; hopping, it only lifts.
    const pull = clamp(-y.x / STICK.maxY, 0, 1), sharp = 4 + pull * 2.5;
    m.arrow(pull || hop.x ? { transform: `translateY(${px(-hop.x * 3.5 - pull * 1.5)})` } : null);
    const bent = `M3 ${(4.5 + sharp / 2).toFixed(1)} 11 ${(4.5 - sharp / 2).toFixed(1)} 19 ${(4.5 + sharp / 2).toFixed(1)}`;
    if (bent !== this.bent) { this.bent = bent; this.parts.bend.setAttribute('d', bent); }
    m.chip(chip.x ? { opacity: clamp(chip.x, 0, 1).toFixed(3), transform: `translate3d(0, ${px((1 - chip.x) * 8)}, 0)` } : null);

    const o = this.over;
    if (!o) return;
    const off = (el: HTMLElement, is: boolean) => { if (is !== el.hasAttribute('data-off')) el.toggleAttribute('data-off', is); };
    off(o.parts.sheet, sheet.x < 0.002);
    o.sheet(sheet.x === 1 || sheet.x < 0.002 ? null : { transform: `translate3d(0, ${((1 - sheet.x) * 102).toFixed(3)}%, 0)` });
    off(o.parts.menu, menu.x < 0.02);
    o.menu(menu.x === 1 || menu.x < 0.02 ? null : { opacity: clamp(menu.x * 1.6, 0, 1).toFixed(3), transform: `scale(${(0.72 + menu.x * 0.28).toFixed(4)})` });
    const dark = clamp(Math.max(sheet.x * STICK.dimSheet, menu.x * STICK.dimMenu), 0, STICK.dimSheet);
    off(o.parts.dim, dark < 0.002);
    o.dim(dark < 0.002 ? null : { opacity: dark.toFixed(3) });
  }
}
