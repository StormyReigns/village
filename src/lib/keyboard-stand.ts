// An iPhone only brings the keyboard up for a text box focused in the tap itself. When the box to type in isn't on the
// page yet, the tap focuses a stand-in nobody sees, and the real box takes over from it: the keyboard, once up, stays up.

/** Called in the tap. Gives back the way to let go of it, once the real box has the focus (or won't come). `mark`: its
 *  data attribute, for whoever looks for it. */
export function holdKeyboard(label: string, mark = 'keyboardStand'): () => void {
  const stand = document.createElement('input');
  stand.setAttribute('aria-label', label);
  stand.dataset[mark] = '';
  // 16px, or Safari zooms in on it.
  stand.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;padding:0;border:0;opacity:0;font-size:16px;pointer-events:none';
  document.body.append(stand);
  stand.focus({ preventScroll: true });
  return () => stand.remove();
}
