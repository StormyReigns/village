// Many small questions asked in the same moment, as one (Build 77, docs/forums.md, "Fewer trips"): a list draws ten cards, each asks for its
// own thing, and the database is asked once for all ten.

interface Asker<T> { ok: (found: T | null) => void; no: (why: unknown) => void }

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
/** What the database can look for: an id of its own making. */
export const isId = (key: string) => UUID.test(key);
/** A message's number: a plain one, no longer than a number can be told apart. */
export const isNumber = (key: string) => /^[1-9]\d*$/.test(key) && Number.isSafeInteger(Number(key));

/** `read` gets the keys asked for in this moment, each once, `most` at a time, and gives back what it found, by key. One it didn't find is
 *  null; when it fails, so does everyone who asked with it. `can`: what may be asked for at all. A link in a chat can hold any words, and the
 *  database refuses a whole question over one that's no id, so such a one is null unasked. */
export function gather<T>(read: (keys: string[]) => Promise<Map<string, T>>, can: (key: string) => boolean = isId, most = 60): (key: string) => Promise<T | null> {
  let waiting = new Map<string, Asker<T>[]>();
  const go = () => {
    const all = [...waiting];
    waiting = new Map();
    for (let i = 0; i < all.length; i += most) {
      const some = all.slice(i, i + most);
      read(some.map(([key]) => key)).then(
        (found) => { for (const [key, who] of some) for (const w of who) w.ok(found.get(key) ?? null); },
        (why) => { for (const [, who] of some) for (const w of who) w.no(why); },
      );
    }
  };
  return (whole) => new Promise<T | null>((ok, no) => {
    if (!can(whole)) { ok(null); return; }
    // The database writes its ids small.
    const key = whole.toLowerCase();
    if (!waiting.size) setTimeout(go, 0);
    waiting.set(key, [...(waiting.get(key) ?? []), { ok, no }]);
  });
}
