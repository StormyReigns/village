'use client';

import { useLayoutEffect } from 'react';
import { usePathname } from 'next/navigation';
import { useSkin } from '@/components/useSkin';

/** Colors the phone's status bar like the header (CLAUDE.md, "Above the header"). The color is the stylesheet's own
 *  (--above-header, globals.css), read again when the page or the skin changes. The tag goes first in <head>, where a
 *  browser takes it over a shared Page's own theme color; that one stays, for Discord's preview edge. */
export function HeaderColor() {
  const path = usePathname();
  const [skin] = useSkin(/^\/g\/([^/]+)/.exec(path)?.[1] ?? '');
  useLayoutEffect(() => {
    const mine = document.head.querySelector<HTMLMetaElement>('meta[data-header]');
    const color = getComputedStyle(document.documentElement).getPropertyValue('--above-header').trim();
    // No header bar here (the front page): the browser picks its own.
    if (!color) { mine?.remove(); return; }
    // The same tag from page to page, never a moment without one: the phone app would fall back to a color of its own.
    const tag = mine ?? document.createElement('meta');
    tag.name = 'theme-color';
    tag.content = color;
    tag.dataset.header = '';
    if (document.head.firstElementChild !== tag) document.head.prepend(tag);
  }, [path, skin]);
  return null;
}
