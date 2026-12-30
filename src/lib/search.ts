// Forgiving search for players. People type questions ("how do i get goliath"), half-names
// ("giant meat") and typos ("golath"), so:
//   - filler words (how, do, i, get, where...) are ignored,
//   - results are ranked by how many words matched instead of needing every word,
//   - a name can be one letter off (an extra, missing, wrong or swapped letter),
//   - a few game words count as the same ("join" finds "Recruit", "defeat" finds "beat").

const FILLER = new Set([
  'how', 'do', 'does', 'did', 'i', 'get', 'got', 'where', 'find', 'to', 'the', 'is', 'are', 'a', 'an', 'can',
  'you', 'what', 'whats', 'of', 'in', 'for', 'my', 'me', 'on', 'with', 'and', 'who', 'when', 'which', 'it', 'at',
]);

/** Words players use for the same thing: each finds the others. Kept to ones that mean the same
 *  in any game, so a search never pulls in something unrelated. */
const SAME_WORDS = [
  ['join', 'joins', 'joined', 'joining', 'recruit', 'recruits', 'recruited', 'recruiting', 'recruitment'],
  // Not "kill": weapon names ("Killing Edge") would turn up for every "how do I beat…".
  ['beat', 'beating', 'defeat', 'defeating'],
  ['money', 'gold', 'funds', 'cash'],
  ['xp', 'exp', 'experience'],
  ['job', 'jobs', 'class', 'classes'],
  ['promote', 'promotion', 'promoting'],
];
const SAME = new Map(SAME_WORDS.flatMap((group) => group.map((w) => [w, group] as const)));

/** Lowercase words, without accents or apostrophes ("Giant's" becomes "giants"). */
export function words(text: string) {
  return text.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/['’]/g, '')
    .split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

/** The words worth searching for. A search made only of filler keeps them all. */
export function searchWords(query: string) {
  const all = words(query);
  const kept = all.filter((w) => !FILLER.has(w));
  return kept.length ? kept : all;
}

/** The words that name something: no filler and none of the shared game verbs ("join", "beat"),
 *  so "how does anna join" looks for Anna, not for "Joint-Relief Gloves". */
export function nameSearch(query: string) {
  return searchWords(query).filter((w) => !SAME.has(w)).join(' ');
}

/** Are two words at most one letter apart? */
export function oneOff(a: string, b: string) {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (a.length === b.length) {
    return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  }
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}

/** Letters to change to turn one word into another (for "did you mean"). */
function distance(a: string, b: string) {
  const row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cur = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
  }
  return row[b.length];
}

export interface Searchable { name: string; text: string }

/** A thing's words, split once: a search that keeps hold of what it looks through (Page search) asks again on every pause. */
const split = new WeakMap<Searchable, { nameWords: string[]; name: string; hayWords: string[]; hay: string }>();
function splitOf(item: Searchable) {
  let s = split.get(item);
  if (!s) {
    const nameWords = words(item.name), hayWords = words(item.text);
    split.set(item, (s = { nameWords, name: nameWords.join(' '), hayWords, hay: hayWords.join(' ') }));
  }
  return s;
}

/** How well one thing fits the search words: how many matched, and a score to sort by. */
function score(q: string[], item: Searchable) {
  const { nameWords, name, hayWords, hay } = splitOf(item);
  const fit = (w: string) => nameWords.some((n) => n.startsWith(w)) ? 4 : name.includes(w) ? 3
    : w.length >= 4 && nameWords.some((n) => oneOff(n, w)) ? 2 : hay.includes(w) ? 1 : 0;
  // A word that means the same counts only where a whole word starts with it, never as a typo.
  const fitSame = (w: string) => nameWords.some((n) => n.startsWith(w)) ? 3.5 : hayWords.some((h) => h.startsWith(w)) ? 0.5 : 0;
  let matched = 0, points = 0;
  for (const w of q) {
    // The word as typed, or one that means the same (a little less, so the typed word wins a tie).
    const best = Math.max(fit(w), ...(SAME.get(w) ?? []).filter((s) => s !== w).map(fitSame));
    if (best > 0) { matched++; points += best; }
  }
  return { matched, points: points + (matched === q.length ? 2 : 0) };
}

/** Things that match at least one search word, best first. */
export function rank<T>(items: T[], query: string, view: (item: T) => Searchable): T[] {
  const q = searchWords(query);
  if (!q.length) return items;
  return items
    .map((item) => ({ item, ...score(q, view(item)) }))
    .filter((r) => r.matched > 0)
    .sort((a, b) => b.matched - a.matched || b.points - a.points)
    .map((r) => r.item);
}

/** Names that look like what was typed, for "Did you mean" when nothing matched. */
export function closest<T>(items: T[], query: string, view: (item: T) => Searchable, max = 3): T[] {
  const q = searchWords(query).filter((w) => w.length >= 3);
  if (!q.length) return [];
  return items
    .map((item) => {
      const nameWords = words(view(item).name);
      // How far off the closest word is, allowing more slack for longer words.
      const best = Math.min(...q.flatMap((w) => nameWords.map((n) => distance(w, n.slice(0, w.length + 2)) - Math.floor(w.length / 3))));
      return { item, best };
    })
    .filter((r) => r.best <= 0)
    .sort((a, b) => a.best - b.best)
    .slice(0, max)
    .map((r) => r.item);
}

/** How well a name fits what's typed at the start of it, or 0 when any of the words isn't in it. */
function nameScore(q: string[], name: string) {
  const parts = words(name);
  let points = 0;
  for (const w of q) {
    const fit = parts.includes(w) ? 5 : parts.some((p) => p.startsWith(w)) ? 4 : w.length >= 3 && parts.some((p) => p.includes(w)) ? 2
      : w.length >= 4 && parts.some((p) => oneOff(p, w)) ? 1 : 0;
    if (!fit) return 0;
    points += fit;
  }
  // The name itself, then names that start with it, then the shorter ones.
  const whole = parts.join(' '), typed = q.join(' ');
  return points + (whole === typed ? 4 : whole.startsWith(typed) ? 2 : 0) + 1 / (1 + whole.length);
}

/**
 * Things whose name fits every word typed, best first: for picking one by name ("#beth"), where `rank` would also offer
 * whatever mentions her. One letter off still counts. Unlike a search, "the" and "is" have to be in the name too, so a
 * sentence typed after a name stops fitting.
 */
export function rankNames<T>(items: T[], query: string, name: (item: T) => string): T[] {
  const q = words(query);
  if (!q.length) return [];
  return items.map((item) => ({ item, s: nameScore(q, name(item)) })).filter((r) => r.s > 0).sort((a, b) => b.s - a.s).map((r) => r.item);
}
