/** The longest a server read waits for the database. Past it the read has failed, and its caller says so or shows what it had. */
export const READ_MS = 8000;

/** `fetch` that gives up after `ms`, answer's body included, or sooner if its caller does. It stops as if called off ("AbortError"):
 *  Supabase's library asks three more times after a plain time-out, which made eight seconds forty. */
export const timed = (ms = READ_MS, ask: typeof fetch = fetch): typeof fetch => (input, init) => {
  const limit = new AbortController();
  const t = setTimeout(() => limit.abort(), ms);
  (t as { unref?: () => void }).unref?.();
  return ask(input, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, limit.signal]) : limit.signal });
};

/** The same for reads only: a write is never given up on halfway, since nobody would know whether it went in. */
export const timedReads: typeof fetch = (input, init) => (/^(get|head)$/i.test(init?.method ?? 'GET') ? timed() : fetch)(input, init);
