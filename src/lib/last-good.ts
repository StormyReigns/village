/**
 * The last answer that arrived, for when the next one doesn't. `ask` reads; when that fails, everyone gets what was read before
 * (`old`), and it isn't asked again for `keepMs`, so an outage isn't waited for on every page. With nothing read before, the failure is
 * passed on: nobody is told something false. One per server, for as long as it runs.
 */
export function lastGood<T>(keepMs = 60_000) {
  let last: T | undefined, down = false;
  /** `pass`: throws on again what isn't a failure at all (Next stops a page being drawn by throwing). */
  return async (ask: () => Promise<T>, pass: (e: unknown) => void = () => {}): Promise<{ data: T; old: boolean }> => {
    if (down && last !== undefined) return { data: last, old: true };
    try {
      last = await ask();
      return { data: last, old: false };
    } catch (e) {
      pass(e);
      if (last === undefined) throw e;
      console.warn("Couldn't be read, so the last answer stands:", e);
      down = true;
      const t = setTimeout(() => { down = false; }, keepMs);
      (t as { unref?: () => void }).unref?.();
      return { data: last, old: true };
    }
  };
}
