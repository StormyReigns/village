'use client';

import { useEffect, useState } from 'react';

/**
 * Where the pinned rows sit: under the app's top bar (its height changes with the skin and the screen), and above
 * the phone's bottom bar. Measured, then kept as CSS variables, so scrolling costs nothing.
 */
export function useOffsets() {
  const [o, setO] = useState({ top: 56, bottom: 0 });
  useEffect(() => {
    const bar = document.querySelector<HTMLElement>('.top-bar');
    // The phone's bottom bar (the computer's side list has the same name but isn't fixed).
    const nav = [...document.querySelectorAll<HTMLElement>('nav[aria-label="Pages"]')].find((n) => getComputedStyle(n).position === 'fixed');
    const measure = () => {
      const top = bar && getComputedStyle(bar).position === 'sticky' ? bar.offsetHeight : 0;
      // The bottom bar is fixed (so it has no offsetParent): it counts while it's drawn.
      const bottom = nav && getComputedStyle(nav).display !== 'none' ? nav.offsetHeight : 0;
      setO((p) => (p.top === top && p.bottom === bottom ? p : { top, bottom }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (bar) ro.observe(bar);
    if (nav) ro.observe(nav);
    window.addEventListener('resize', measure);
    return () => { ro.disconnect(); window.removeEventListener('resize', measure); };
  }, []);
  return o;
}
