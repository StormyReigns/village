// The letters down the side of a long list in name order (Build 72, src/components/app/LongList.tsx).

/** A step of the rail: its letter, how many entries it has, and the first of them. */
export interface LetterStep { letter: string; n: number; first: string }

/** The letter a name is under: É is under E, and anything that isn't A to Z under "#". */
export function letterOf(name: string): string {
  const c = name.trim().normalize('NFD').charAt(0).toUpperCase();
  return c >= 'A' && c <= 'Z' ? c : '#';
}

/** The letters a list has, in the list's own order (so Z to A runs the other way). Only the ones with entries: every letter leads somewhere. */
export function letterSteps(list: readonly { id: string; name: string }[]): LetterStep[] {
  const steps = new Map<string, LetterStep>();
  for (const e of list) {
    const letter = letterOf(e.name), at = steps.get(letter);
    if (at) at.n++; else steps.set(letter, { letter, n: 1, first: e.id });
  }
  return [...steps.values()];
}
