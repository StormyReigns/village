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
 * Keeps the Page's lists out of an entry page's saved copy: they're 1.7 MB for Items, once for each of its 374 entries, and Vercel counts
 * saved pages by size (docs/database-use.md). Reading the address with Next's own hook is what does it: Next leaves whatever does
 * that for the browser to draw. The Page itself has them, as links.
 */
export function ListsLater({ children }: { children: ReactNode }) {
  useSearchParams();
  return children;
}
