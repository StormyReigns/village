'use client';

import { useLayoutEffect } from 'react';

// The phone's keyboard, for a chat's reply box (docs/forums.md, "The reply box"). Android Chrome makes the page shorter
// when it opens (interactive-widget=resizes-content), so the box is above it already. iPhone Safari doesn't: it lays the
// keyboard over the page and slides the page up. The visual viewport says what's really in view, so an open chat is
// made exactly that tall and put exactly there (--vv-h, --vv-top on <html>, used in globals.css). Without a keyboard
// neither is set, and the chat is simply as tall as the screen.

/** Less than this and it's the browser's own bars coming and going, not a keyboard. */
const KEYBOARD_PX = 120;

const NOT_TYPED = /^(checkbox|radio|button|submit|reset|file|range|color)$/;
/** The text box being typed in, if there is one. */
export function typingIn(): HTMLElement | null {
  const el = document.activeElement;
  return el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && !NOT_TYPED.test(el.type)) ? el : null;
}

let users = 0, riders = 0, fitters = 0, look: (() => void) | null = null, stop: (() => void) | null = null;

function start() {
  const vv = window.visualViewport, root = document.documentElement;
  if (!vv) return;
  let width = window.innerWidth, tallest = vv.height, open = false, closing: ReturnType<typeof setTimeout> | undefined;
  const clear = () => {
    delete root.dataset.keyboard;
    root.style.removeProperty('--vv-h');
    root.style.removeProperty('--vv-top');
  };
  const isUp = () => Boolean(typingIn()) && Math.max(tallest, window.innerHeight) - vv.height > KEYBOARD_PX;
  look = () => {
    // Pinched in to look closer: not a keyboard.
    if (vv.scale > 1.02) return;
    // Turned sideways: every height is new, and the keyboard hasn't been put away.
    if (window.innerWidth !== width) { width = window.innerWidth; tallest = 0; open = false; }
    tallest = Math.max(tallest, vv.height);
    clearTimeout(closing);
    const up = isUp();
    if (up) {
      root.dataset.keyboard = '';
      if (riders) {
        // Safari slides the whole page up to show the box; the chat fits what's in view, so it goes straight back.
        if (window.scrollY && root.dataset.scrollLocked === undefined) window.scrollTo(0, 0);
      }
      if (riders || fitters) {
        root.style.setProperty('--vv-h', `${vv.height}px`);
        root.style.setProperty('--vv-top', `${Math.max(0, vv.offsetTop)}px`);
      }
    } else {
      clear();
      // Put away with the phone's own button, the box would still count as being typed in, and the bar stay away.
      if (open && typingIn()) closing = setTimeout(() => { if (!isUp()) typingIn()?.blur(); }, 200);
    }
    open = up;
  };
  const run = () => look?.();
  vv.addEventListener('resize', run);
  vv.addEventListener('scroll', run);
  document.addEventListener('focusin', run);
  document.addEventListener('focusout', run);
  stop = () => {
    clearTimeout(closing);
    vv.removeEventListener('resize', run);
    vv.removeEventListener('scroll', run);
    document.removeEventListener('focusin', run);
    document.removeEventListener('focusout', run);
    clear();
    look = stop = null;
  };
}

/** Watches the keyboard while this is on screen. `ride`: an open chat, kept to what's in view above it. `'fit'`: only says what's in
 *  view, for something that has to end above the keyboard on a page that stays where it is (the front page's search, FindPin.tsx). */
export function useKeyboard(ride: boolean | 'fit' = false, on = true) {
  useLayoutEffect(() => {
    if (!on) return;
    if (users++ === 0) start();
    if (ride === 'fit') fitters++; else if (ride) riders++;
    look?.();
    return () => {
      if (ride === 'fit') fitters--; else if (ride) riders--;
      if (--users === 0) stop?.();
    };
  }, [ride, on]);
}
