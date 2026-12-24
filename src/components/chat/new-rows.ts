import { NEW_PART } from '@/lib/new-part';

// The tint on new messages (Build 38): `data-new` on a message's row (globals.css, "The new part"), put on and taken off
// here and not by React, so reading down a long chat never redraws it. '' is new; 'read' is fading.

export interface NewRows { list: HTMLElement; add: (row: HTMLElement) => void; stop: () => void }

/** Each row added loses its tint once it's been on screen for a second. `onSeen` runs as it does. */
export function watchNew(list: HTMLElement, onSeen: (row: HTMLElement) => void): NewRows {
  const timers = new Map<HTMLElement, ReturnType<typeof setTimeout>>(), inView = new Set<HTMLElement>();
  const seen = (row: HTMLElement) => {
    timers.delete(row);
    inView.delete(row);
    eye.unobserve(row);
    onSeen(row);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { delete row.dataset.new; return; }
    row.dataset.new = 'read';
    setTimeout(() => { if (row.dataset.new === 'read') delete row.dataset.new; }, NEW_PART.fadeMs);
  };
  const wait = (row: HTMLElement) => {
    clearTimeout(timers.get(row));
    if (document.visibilityState === 'visible') timers.set(row, setTimeout(() => seen(row), NEW_PART.seenMs));
  };
  const drop = (row: HTMLElement) => { clearTimeout(timers.get(row)); timers.delete(row); };
  const eye = new IntersectionObserver((all) => {
    for (const e of all) {
      const row = e.target as HTMLElement;
      if (e.isIntersecting) { inView.add(row); wait(row); } else { inView.delete(row); drop(row); }
    }
  }, { root: list, rootMargin: '-8px 0px' });
  // Nobody reads a hidden tab.
  const shown = () => inView.forEach(document.visibilityState === 'visible' ? wait : drop);
  document.addEventListener('visibilitychange', shown);
  return {
    list,
    add: (row) => { row.dataset.new = ''; eye.observe(row); },
    stop: () => {
      eye.disconnect();
      timers.forEach(clearTimeout);
      document.removeEventListener('visibilitychange', shown);
      list.querySelectorAll<HTMLElement>(':scope > [data-new]').forEach((row) => { delete row.dataset.new; });
    },
  };
}
