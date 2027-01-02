'use client';

import { useLayoutEffect } from 'react';
import { usePathname } from 'next/navigation';

/** Colors the phone's status bar like the header (CLAUDE.md, "Above the header"). The color is the bar's own
 *  (--bar-top, globals.css), read again when the page changes or the bar's look does (data-skin, GameShade), and given to
 *  the page's canvas too (--above-header). The tag goes first in <head>, where a browser takes it over a shared Page's own theme color; that one stays, for Discord's preview edge. */
export function HeaderColor() {
  const path = usePathname();
  useLayoutEffect(() => {
    paint();
    // The bar's own look, as it changes: it can be a moment after the pick, while the page is starting.
    const look = document.querySelector('.top-bar:not([data-away])')?.closest('[data-skin]');
    if (!look) return;
    const watch = new MutationObserver(paint);
    watch.observe(look, { attributeFilter: ['data-skin'] });
    return () => watch.disconnect();
  }, [path]);
  return null;
}

function paint() {
  const mine = document.head.querySelector<HTMLMetaElement>('meta[data-header]');
  const root = document.documentElement, bar = document.querySelector('.top-bar:not([data-away])');
  const color = bar ? getComputedStyle(bar).getPropertyValue('--bar-top').trim() : '';
  // No header bar here (the front page): the browser picks its own.
  if (!color) { mine?.remove(); root.style.removeProperty('--above-header'); return; }
  root.style.setProperty('--above-header', color);
  // The same tag from page to page, never a moment without one: the phone app would fall back to a color of its own.
  const tag = mine ?? document.createElement('meta');
  tag.name = 'theme-color';
  tag.content = color;
  tag.dataset.header = '';
  if (document.head.firstElementChild !== tag) document.head.prepend(tag);
}
