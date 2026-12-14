/**
 * Holds the page still while a sheet or modal is open (CLAUDE.md, "Layers"). iPhone Safari ignores overflow: hidden
 * and overscroll-behavior on the page, so the body is pinned in place instead (position: fixed, moved up by how far
 * the page was scrolled, so nothing visibly jumps), and put back with the same scroll position on close. Counted, so
 * a sheet opened from a sheet only lets go when the last one closes. Browser only.
 */
let holders = 0;
let saved: { y: number; style: string | null } | null = null;

export function lockScroll() {
  if (holders++ > 0) return;
  const body = document.body;
  const y = window.scrollY;
  // On a computer the scrollbar disappears: make up its width so the page doesn't shift sideways.
  const bar = window.innerWidth - document.documentElement.clientWidth;
  saved = { y, style: body.getAttribute('style') };
  body.style.position = 'fixed';
  body.style.top = `-${y}px`;
  body.style.left = '0';
  body.style.right = '0';
  body.style.width = '100%';
  body.style.overflow = 'hidden';
  if (bar > 0) body.style.paddingRight = `calc(env(safe-area-inset-right) + ${bar}px)`;
  document.documentElement.dataset.scrollLocked = '';
}

export function unlockScroll() {
  if (holders === 0 || --holders > 0 || !saved) return;
  const body = document.body;
  if (saved.style === null) body.removeAttribute('style');
  else body.setAttribute('style', saved.style);
  delete document.documentElement.dataset.scrollLocked;
  // Straight back to where it was, even where the page scrolls smoothly.
  const html = document.documentElement;
  const before = html.style.scrollBehavior;
  html.style.scrollBehavior = 'auto';
  window.scrollTo(0, saved.y);
  html.style.scrollBehavior = before;
  saved = null;
}
