'use client';

import type { ReactNode } from 'react';
import { useSearchParams } from 'next/navigation';
import type { ShareFacts } from '@/lib/share-facts';
import { useTakenOver } from '@/components/useAddress';

// An entry's own page as something without scripts reads it (Build 74): its name and what it says, the same spoiler-safe facts its share
// card shows. Never drawn: the entry opens over its Page a moment later, as it always has, and these words leave as it does.
export function EntryWords({ name, facts }: { name: string; facts: ShareFacts }) {
  if (useTakenOver()) return null;
  return (
    <article data-entry-words className="sr-only">
      <h1>{name}</h1>
      {facts.line && <p>{facts.line}</p>}
      {facts.steps && <ol>{facts.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>}
      {facts.fields.map((f, i) => <section key={i}><h2>{f.label}</h2>{f.lines.map((l, n) => <p key={n}>{l}</p>)}</section>)}
      {facts.stats && <section><h2>{facts.stats.label}</h2><p>{facts.stats.items.map((s) => `${s.short} ${s.value}`).join(', ')}</p></section>}
      {facts.steps && facts.tip && <p>{facts.tip}</p>}
    </article>
  );
}

/**
 * What only the browser draws. On an entry's own page that's the Page's lists: for Items they're 1.3 MB, sent again with each of its 374
 * entries, and the Page itself has them, as links. On a Page that waits for the player's route it's the whole Page. Reading the address
 * with Next's own hook keeps it out of a saved page; an entry's page isn't saved, so there it's left out by hand.
 */
export function ListsLater({ place, children }: { /** What holds its place (PagePlace). */ place: ReactNode; children: ReactNode }) {
  useSearchParams();
  return useTakenOver() ? children : place;
}
