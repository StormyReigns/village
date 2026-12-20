// Where a chat activity line ("Eshmel was updated in the app") goes when tapped (Build 3, 2026-12-19): the thing
// it's about. A published entry or Block opens in the app; anything else opens its Draft in the Workshop
// (?draft=, which loads a Draft older than the newest 200 too), and the Draft's card says if its entry was since
// removed. The thread stays one tap away: the Draft card's "Chat", or Back from the app.

export interface Place { page: string; block: string }
/** An entry's place; `type` is its Block's (guides and timelines open in place, by #, others as a card by ?e=). */
export interface EntryPlace extends Place { slug: string; type?: string }
export interface Target { href: string; removed?: boolean }
/** What a Draft looked up by id says (for a line whose Draft the Workshop hasn't loaded). */
export interface DraftFacts { cardId: string | null; action: string | null; blockKey: string }

export const draftHref = (gameId: string, draftId: string) => `/g/${gameId}/workshop?draft=${draftId}`;
/** A Block in view on its Page (each Block is a section with its own id there). */
export const blockHref = (gameId: string, p: Place) => `/g/${gameId}/${p.page}#${p.block}`;
/** The address the app itself opens an entry at (as answerHref in src/lib/questions.ts): "block.slug" names one
 *  entry whatever else the Page holds. */
export const entryHref = (gameId: string, p: EntryPlace) =>
  p.type === 'guide' || p.type === 'timeline' ? `/g/${gameId}/${p.page}#${p.block}-${p.slug}` : `/g/${gameId}/${p.page}?e=${p.block}.${p.slug}`;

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
    return e ? { href: entryHref(gameId, e) } : { href: draftHref(gameId, draftId), removed: true };
  }
  if (d && (d.action === 'setup' || d.action === 'add_block' || d.action === 'add_page')) {
    const b = findBlock(d.blockKey);
    if (b) return { href: blockHref(gameId, b) };
  }
  if (d?.action === 'game') return { href: `/g/${gameId}` };
  return { href: draftHref(gameId, draftId) };
}
