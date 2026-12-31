import type { Page } from '@/data/pages';
import type { Ref } from './refs.ts';
import { entryThread, blockThread } from './threads.ts';

/** What a chat, or a "#" in a message, is about, from the app's own Pages: an entry's name (never a spoiler's) or a Block's title. */
export function refKeyName(pages: Page[]): (r: Ref) => string | null {
  const names = new Map<string, string>();
  for (const p of pages) for (const b of p.blocks) {
    names.set(blockThread(b.id), b.title);
    for (const e of b.entries) {
      const name = e.spoiler ? 'A spoiler' : e.name;
      names.set(entryThread(b.id, e), name);
      names.set(`entry:${b.id}.${e.id}`, name);
    }
  }
  return (r) => names.get(r.key) ?? null;
}
