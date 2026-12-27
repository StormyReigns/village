// Which card a name in text means, when two cards share it (Pokopia's "Red tall grass" is a habitat and an item).
// The word right after the name says so: "Red tall grass habitat" opens the one in Habitats. Without one, the last
// Page's card, as before.

export interface TextName {
  name: string;
  href: string;
  /** Its Block's and Page's titles, only on a name that more than one card has. */
  in?: string[];
}

/** "Habitats" as it's written after a name: habitats, habitat. */
const forms = (title: string) => {
  const t = title.trim().toLowerCase();
  return [...new Set([t, t.replace(/ies$/, 'y'), t.replace(/(ss|sh|ch|x)es$/, '$1'), t.replace(/(?<!s)s$/, '')])].filter((x) => x.length > 2);
};

/** Names by their lowercase, each with every card that has it, in the app's order. */
export function namesByWord(names: TextName[]): Map<string, TextName[]> {
  const out = new Map<string, TextName[]>();
  for (const n of names) {
    const k = n.name.toLowerCase();
    const had = out.get(k);
    if (had) had.push(n); else out.set(k, [n]);
  }
  return out;
}

/** The card a name means, by the text that comes right after it. */
export function cardFor(cards: TextName[] | undefined, after: string): string | undefined {
  if (!cards?.length) return undefined;
  if (cards.length > 1) {
    const next = after.toLowerCase().match(/^\s+\(?([\s\S]*)$/)?.[1] ?? '';
    const says = (c: TextName) => (c.in ?? []).some((t) => forms(t).some((w) => next.startsWith(w) && !/^[\p{L}\p{N}]/u.test(next.slice(w.length))));
    const told = cards.filter(says);
    if (told.length === 1) return told[0].href;
  }
  return cards[cards.length - 1].href;
}
