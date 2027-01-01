// Where the keyboard is (docs/app-design.md, "With a keyboard").

/** On screen, and not in a part that's put away. */
const shown = (el: HTMLElement) => el.getClientRects().length > 0 && !el.closest('[inert]');

/**
 * Puts the keyboard on a whole part of the page (its main content, a sheet), so the next Tab goes on from there and a screen
 * reader starts reading there. It isn't something to press, so it wears no ring (`data-landed` in globals.css).
 */
export function landOn(el: HTMLElement) {
  if (!el.hasAttribute('tabindex')) el.tabIndex = -1;
  el.dataset.landed = '';
  el.focus({ preventScroll: true });
}

/** The page's main content. Next keeps screens you left in the page, hidden, each with its own: only the one on show counts. */
export const mainContent = () => [...document.querySelectorAll('main')].find(shown);

/** Whether the last thing pressed was a key: only then does something that moves the keyboard show where it went. */
let byKey = false;
if (typeof document !== 'undefined') {
  document.addEventListener('keydown', () => { byKey = true; }, true);
  for (const press of ['pointerdown', 'touchstart']) document.addEventListener(press, () => { byKey = false; }, { capture: true, passive: true });
}

/** For a small menu that opens (Popover.tsx), which keeps its own Tab and Escape. */
export const pressedByKey = () => byKey;

/** What Tab stops at in a box, in order. */
const STOPS = 'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), summary, iframe, [contenteditable="true"], [tabindex]';
/** Tab stops once in a group of radio buttons, at the picked one. */
const passed = (el: HTMLElement) => el instanceof HTMLInputElement && el.type === 'radio' && !el.checked && el.name !== ''
  && [...document.querySelectorAll<HTMLInputElement>('input[type="radio"]:checked')].some((r) => r.name === el.name && r.form === el.form);
export const reachable = (box: HTMLElement | null) => [...(box?.querySelectorAll<HTMLElement>(STOPS) ?? [])]
  .filter((x) => x.tabIndex >= 0 && shown(x) && getComputedStyle(x).visibility !== 'hidden' && !passed(x));

/**
 * Where Tab goes when the browser would take it out of a sheet. `stops`: how many each part of it has (the sheet, then the
 * video playing over it, if any). `at`: the part the keyboard is in, -1 for the page behind. `ahead`: whether that part has
 * another stop the way it's going. Null: the browser's own next stop is right.
 */
export function turn(stops: number[], at: number, ahead: boolean, back: boolean): { part: number; end: 'first' | 'last' } | null {
  if (at >= 0 && ahead) return null;
  const n = stops.length, from = at < 0 ? (back ? 0 : -1) : at;
  for (let i = 1; i <= n; i++) {
    const part = (((from + (back ? -i : i)) % n) + n) % n;
    if (stops[part]) return { part, end: back ? 'last' : 'first' };
  }
  // Nothing to press in it: the keyboard stays on the sheet itself.
  return { part: 0, end: 'first' };
}

interface Held { box: HTMLElement; onEscape: () => (() => void) | undefined }
/** The sheets that hold the keyboard, the top one last. */
const held: Held[] = [];
/** What had the keyboard before each sheet took it. */
const cameFrom = new WeakMap<Element, Element | null>();

/** The video player, while its spot is in the sheet on top: it's drawn over the sheet, not in it (VideoDock.tsx). */
const overSheet = () => [...document.querySelectorAll<HTMLElement>('[data-video-dock]')].filter((d) => d.style.zIndex !== '');

function onKey(e: KeyboardEvent) {
  const top = held.at(-1);
  if (!top) return;
  for (const h of held) delete h.box.dataset.noRing;
  if (e.key !== 'Tab' || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
  const parts = [top.box, ...overSheet()], now = document.activeElement;
  const at = parts.findIndex((p) => p.contains(now));
  // In something opened over the sheet (a small menu, a note with an Undo), which has its own way out.
  if (at < 0 && now?.closest('.skin-portal') && !held.some((h) => h.box.contains(now))) return;
  const stops = parts.map(reachable);
  const way = e.shiftKey ? Node.DOCUMENT_POSITION_PRECEDING : Node.DOCUMENT_POSITION_FOLLOWING;
  const ahead = at >= 0 && stops[at].some((s) => s !== now && now!.compareDocumentPosition(s) & way);
  const to = turn(stops.map((s) => s.length), at, ahead, e.shiftKey);
  if (!to) return;
  e.preventDefault();
  const el = stops[to.part].at(to.end === 'last' ? -1 : 0);
  if (el) el.focus(); else landOn(sheetIn(top.box));
}

/** Escape closes the sheet on top and nothing under it. Heard last, so whatever is open in it or over it can take the key first. */
function onEscape(e: KeyboardEvent) {
  if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing) return;
  const close = held.at(-1)?.onEscape();
  if (!close) return;
  e.preventDefault();
  close();
}

/** The sheet itself, in the dim around it. */
const sheetIn = (box: HTMLElement) => (box.matches('[role="dialog"]') ? box : box.querySelector<HTMLElement>('[role="dialog"]') ?? box);

const typing = (el: Element) => el.matches('input, textarea, select, [contenteditable="true"]');

/** What to go back to: what opened the sheet or, if that went with an earlier sheet (a card's loading shape, a menu's row), what opened that. */
function opener(box: Element): HTMLElement | null {
  let el = cameFrom.get(box) ?? null;
  while (el instanceof HTMLElement && !(el.isConnected && shown(el))) {
    let up: Element | null = el;
    while (up && !cameFrom.has(up)) up = up.parentElement;
    el = up ? cameFrom.get(up) ?? null : null;
  }
  return el instanceof HTMLElement && el !== document.body ? el : null;
}

/**
 * A sheet takes the keyboard while it's open (FocusHold.tsx): focus moves into it, unless something in it already took it,
 * Tab goes round inside, Escape calls `onEscape`, and focus goes back to `from` when it closes. Gives back the way to let go.
 */
export function holdFocus(box: HTMLElement, from: Element | null, escape: Held['onEscape']): () => void {
  const me: Held = { box, onEscape: escape };
  if (!held.length) {
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('keydown', onEscape);
  }
  // The top one is the last in the page, whichever was ready first.
  const over = held.findIndex((h) => box.compareDocumentPosition(h.box) & Node.DOCUMENT_POSITION_FOLLOWING);
  held.splice(over < 0 ? held.length : over, 0, me);
  cameFrom.set(box, from && !box.contains(from) ? from : null);
  if (!byKey) box.dataset.noRing = '';
  // After the sheet's own code, which may have a better place for it.
  const land = requestAnimationFrame(() => { if (held.at(-1) === me && !box.contains(document.activeElement)) landOn(sheetIn(box)); });
  return () => {
    cancelAnimationFrame(land);
    held.splice(held.indexOf(me), 1);
    if (!held.length) {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('keydown', onEscape);
    }
    // Only when it went away with the sheet: closing it may have put the keyboard somewhere on purpose (a reply box).
    if (document.activeElement !== document.body) return;
    const el = opener(box);
    // Closed by touch, a text box would bring the phone's keyboard up again.
    if (!el || (!byKey && typing(el))) return;
    if (!byKey) {
      el.dataset.noRing = '';
      el.addEventListener('blur', () => { delete el.dataset.noRing; }, { once: true });
    }
    el.focus({ preventScroll: true });
  };
}
