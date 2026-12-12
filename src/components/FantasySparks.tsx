'use client';

import { useEffect, useRef } from 'react';

/**
 * The Fantasy skin's rare magic (docs/skins-fantasy.md): now and then, at no set time, light lands on one heading in
 * view: a little star that blooms and turns, or a few motes that rise off the letters. One at a time, every 8 to 18
 * seconds; never with reduced motion or in a hidden tab. Drawn in a layer of its own (styles in
 * src/app/skins/fantasy.css), so the headings themselves are never touched. GameShade mounts it in this skin only.
 */
export function FantasySparks() {
  const layer = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let timer: ReturnType<typeof setTimeout>;
    const wait = (from: number, to: number) => { timer = setTimeout(spark, (from + Math.random() * (to - from)) * 1000); };
    function spark() {
      const el = layer.current;
      const root = el?.closest('[data-skin="fantasy"]');
      if (el && root && document.visibilityState === 'visible') {
        const pick = headingInView(root);
        if (pick) burst(el, pick.box, pick.size);
      }
      wait(8, 18);
    }
    wait(4, 9);
    return () => clearTimeout(timer);
  }, []);
  return <div ref={layer} aria-hidden="true" className="fx-sparks" />;
}

/** A random heading whose words are fully on screen: below the top bar, above a phone's Page bar. */
function headingInView(root: Element) {
  const top = (document.querySelector('.top-bar')?.getBoundingClientRect().bottom ?? 0) + 8;
  const bottom = innerHeight - 90;
  const found = [...root.querySelectorAll<HTMLElement>('h1, h2, h3')].flatMap((h) => {
    // The words' own box (a heading can be much wider than its name), cut to what the heading shows.
    const range = document.createRange();
    range.selectNodeContents(h);
    const words = range.getBoundingClientRect(), own = h.getBoundingClientRect();
    const box = { left: words.left, right: Math.min(words.right, own.right), top: words.top, bottom: words.bottom };
    return box.right - box.left > 16 && box.top > top && box.bottom < bottom
      ? [{ box, size: parseFloat(getComputedStyle(h).fontSize) || 16 }] : [];
  });
  return found[Math.floor(Math.random() * found.length)];
}

/** One glint, placed on the page (so it scrolls with the heading), gone when its animation ends. */
function burst(layer: HTMLElement, box: { left: number; right: number; top: number; bottom: number }, size: number) {
  const motes = Math.random() < 0.4;
  const s = document.createElement('span');
  s.className = motes ? 'fx-spark fx-spark-motes' : 'fx-spark fx-spark-star';
  s.style.left = `${box.left + scrollX + (box.right - box.left) * (0.08 + Math.random() * 0.84)}px`;
  s.style.top = `${box.top + scrollY + (box.bottom - box.top) * (0.2 + Math.random() * 0.4)}px`;
  s.style.setProperty('--fx-s', `${Math.round(Math.min(18, Math.max(9, size * 0.8)))}px`);
  if (motes) {
    for (let i = 0; i < 4; i++) {
      const m = document.createElement('i');
      m.style.setProperty('--dx', `${Math.round((Math.random() - 0.5) * size * 1.6)}px`);
      m.style.animationDelay = `${i * 140}ms`;
      s.append(m);
    }
  }
  layer.append(s);
  setTimeout(() => s.remove(), 2600);
}
