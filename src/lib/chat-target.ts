// Where a chat activity line ("Eshmel was updated in the app") goes when tapped (Build 3, 2026-12-19): the thing
// it's about. A published entry or Block opens in the app; anything else opens its Draft in the Workshop
// (?draft=, which loads a Draft older than the newest 200 too), and the Draft's card says if its entry was since
// removed. The thread stays one tap away: the Draft card's "Chat", or Back from the app.

export interface Place { page: string; block: string }
/** An entry's place; `type` is its Block's (a timeline's moment is a place on its Page, by #; everything else opens, by ?e=). */
export interface EntryPlace extends Place { slug: string; type?: string }
export interface Target { href: string; removed?: boolean }
/** What a Draft looked up by id says (for a line whose Draft the Workshop hasn't loaded). `status`, when known: a
 *  waiting update on an entry opens as its ghost in the app (Build 16). */
export interface DraftFacts { cardId: string | null; action: string | null; blockKey: string; status?: string }

export const draftHref = (gameId: string, draftId: string) => `/g/${gameId}/workshop?draft=${draftId}`;
/** A Block in view on its Page (each Block is a section with its own id there). */
export const blockHref = (gameId: string, p: Place) => `/g/${gameId}/${p.page}#${p.block}`;
/** The address an entry opens at, the one place it's written (chat cards, search, answers, My map): "block.slug" names one
 *  entry whatever else the Page holds. A guide opens by it too: its "#" only ever reached the Page (2026-12-29). */
export const entryHref = (gameId: string, p: EntryPlace) =>
  p.type === 'timeline' ? `/g/${gameId}/${p.page}#${p.block}-${p.slug}` : `/g/${gameId}/${p.page}?e=${p.block}.${p.slug}`;

/** A step or section of a walkthrough, opened at it (docs/blocks/guides.md, "Walkthroughs"). */
export const stepHref = (gameId: string, p: EntryPlace, step: string) => `/g/${gameId}/${p.page}?e=${p.block}.${p.slug}&step=${step}`;

/** A waiting update over its entry in the app (Ghost.tsx reads ?ghost=). Timeline rows have no ghosts yet: null. */
export const ghostHref = (gameId: string, p: EntryPlace, draftId: string) =>
  p.type === 'timeline' ? null : `/g/${gameId}/${p.page}?e=${p.block}.${p.slug}&ghost=${draftId}`;

/**
 * The line's target from what the Workshop has loaded, or 'lookup' when it needs the Draft's own row first (a new
 * entry, setup or suggested Block whose Draft isn't among those loaded). `key` is the line's thread, resolved.
 */
export function lineTarget(gameId: string, ev: { type: string; draft: string; removed?: boolean } | null | undefined, key: string | null,
  findCard: (card: string) => EntryPlace | null, findBlock: (block: string) => Place | null): Target | 'lookup' {
  const kind = key?.slice(0, key.indexOf(':')), id = key?.slice(key.indexOf(':') + 1) ?? '';
  if (ev?.type === 'batch_published') {
    const b = kind === 'block' ? findBlock(id) : null;
    return { href: b ? blockHref(gameId, b) : `/g/${gameId}/workshop` };
  }
  if (!ev?.draft) return { href: `/g/${gameId}/workshop` };
  if (ev.removed) return { href: draftHref(gameId, ev.draft), removed: true };
  // Taken back by its author: its card and talk are in the Workshop.
  if (ev.type === 'withdrawn') return { href: draftHref(gameId, ev.draft) };
  // A new version of a waiting update: whether it's still waiting needs its row.
  if (ev.type === 'replaced') return 'lookup';
  if (kind === 'card') {
    const e = findCard(id);
    return e ? { href: entryHref(gameId, e) } : { href: draftHref(gameId, ev.draft), removed: true };
  }
  if (kind === 'block') {
    const b = findBlock(id);
    return { href: b ? blockHref(gameId, b) : draftHref(gameId, ev.draft) };
  }
  return 'lookup';
}

/** The target once the Draft's row is in hand. */
export function draftTarget(gameId: string, draftId: string, d: DraftFacts | null,
  findCard: (card: string) => EntryPlace | null, findBlock: (block: string) => Place | null): Target {
  if (d?.cardId) {
    const e = findCard(d.cardId);
    if (!e) return { href: draftHref(gameId, draftId), removed: true };
    // Still waiting: it opens as its ghost over the entry, where its talk is one tap away; else in the Workshop.
    if (d.status === 'open' || d.status === 'checking') return { href: ghostHref(gameId, e, draftId) ?? draftHref(gameId, draftId) };
    return d.status && d.action !== 'remove' && d.status !== 'stable' ? { href: draftHref(gameId, draftId) } : { href: entryHref(gameId, e) };
  }
  if (d && (d.action === 'setup' || d.action === 'add_block' || d.action === 'add_page')) {
    const b = findBlock(d.blockKey);
    if (b) return { href: blockHref(gameId, b) };
  }
  if (d?.action === 'game') return { href: `/g/${gameId}` };
  return { href: draftHref(gameId, draftId) };
}
