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
