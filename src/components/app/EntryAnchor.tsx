'use client';

import { createContext, useContext, useMemo } from 'react';
import type { Block, Entry, Page } from '@/data/pages';
import { sharePaths } from '@/data/pages/links';
import { HOLD_TOO } from '@/components/chat/useHold';
import { useTakenOver } from '@/components/useAddress';

// An entry in a list is a real link (Build 74, docs/blocks/README.md, "An entry is a link"): a search engine follows it, and a player can
// open it in a new tab or copy where it goes. A plain tap still does what the row always did (open the card over the list), and a hold
// still opens My play. So it's a button to a screen reader and to the tests, as before.

type Href = (block: Pick<Block, 'id'>, e: Pick<Entry, 'id'>) => string | undefined;
const Hrefs = createContext<Href | null>(null);

/** Around a Page's Blocks: where each of its entries lives. Without it (a preview in the Workshop) an entry is a plain button. */
export function EntryHrefs({ gameId, page, children }: { gameId: string; page: Page; children: React.ReactNode }) {
  const href = useMemo<Href>(() => {
    const all = sharePaths(gameId, page);
    return (b, e) => all.get(`${b.id}.${e.id}`);
  }, [gameId, page]);
  return <Hrefs.Provider value={href}>{children}</Hrefs.Provider>;
}

/** A tap that asks for something else than the row's own: a new tab, a new window, a download. */
const elsewhere = (e: React.MouseEvent) => e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0;

/** What opens an entry in a list: write it as you would its button. */
export function EntryAnchor({ block, entry, onOpen, ...rest }: {
  block: Pick<Block, 'id'>; entry: Pick<Entry, 'id'>; onOpen: (e: React.MouseEvent) => void;
} & Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, 'href' | 'onClick'>) {
  const href = useContext(Hrefs)?.(block, entry);
  if (!href) return <button type="button" onClick={onOpen} {...(rest as React.ButtonHTMLAttributes<HTMLButtonElement>)} />;
  return (
    <a href={href} role="button" draggable={false} {...{ [HOLD_TOO]: '' }} {...rest}
      onClick={(e) => { if (elsewhere(e)) return; e.preventDefault(); onOpen(e); }}
      // The space bar presses a button, but only scrolls on a link.
      onKeyDown={(e) => { if (e.key === ' ') { e.preventDefault(); e.currentTarget.click(); } }} />
  );
}

/**
 * Links to entries this view doesn't show as rows (pins on a map, a folded board), for whoever
 * reads the page without its scripts. Gone as soon as the scripts are there: a player never meets it.
 */
export function EntryIndex({ block }: { block: Block }) {
  const href = useContext(Hrefs), here = useTakenOver();
  if (here || !href) return null;
  const list = block.entries.filter((e) => !e.spoiler);
  return list.length ? <ul data-entry-index className="sr-only">{list.map((e) => <li key={e.id}><a href={href(block, e)} tabIndex={-1}>{e.name}</a></li>)}</ul> : null;
}

/** The same for a whole Page the browser draws itself, because it waits for the player's route: its name, its line and every entry's link. */
export function PageIndex({ gameId, page }: { gameId: string; page: Page }) {
  if (useTakenOver()) return null;
  return (
    <EntryHrefs gameId={gameId} page={page}>
      <div className="sr-only"><h1>{page.title}</h1><p>{page.blurb}</p></div>
      {page.blocks.map((b) => <EntryIndex key={b.id} block={b} />)}
    </EntryHrefs>
  );
}
