import 'server-only';
import { sameOops, type Oops } from './oops';
import { checkPush } from './push-check';
import { noCounts, sendOops, visitorMay, type Counts, type Keep } from './oops-send';
import { serverDb } from './youtube-server';

// The errors channel's address is read here and nowhere else. 'server-only' makes the build fail if the browser would ever get this file.

// One set of counts for the whole server: what hears server errors (src/instrumentation.ts) and the route are separate copies of this file.
const home = globalThis as typeof globalThis & { villageOops?: Counts };
const counts = () => (home.villageOops ??= noCounts());

/** Only the live site's errors are kept: a preview has the same database. */
const live = () => process.env.VERCEL_ENV === 'production';
const keep: Keep = async (o, browser, times) => {
  const db = serverDb();
  if (!db) throw new Error('No key.');
  const { data, error } = await db.rpc('keep_trouble', {
    p_browser: browser, p_same: sameOops(o), p_name: o.name, p_line: o.line, p_stack: o.stack, p_path: o.path, p_build: o.build, p_times: times,
  }).abortSignal(AbortSignal.timeout(4000));
  if (error) throw new Error(error.message);
  return typeof data === 'number' ? data : null;
};

export const tellOfOops = (o: Oops | null, browser: boolean) => sendOops(o, browser, {
  hook: process.env.ERRORS_DISCORD_WEBHOOK, keep: live() ? keep : null, deploy: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? '', counts: counts(),
});
/** Whether the channel can be reached, for the Admin. */
export const errorsPush = () => checkPush(process.env.ERRORS_DISCORD_WEBHOOK);
export const visitorMaySend = (who: string) => visitorMay(counts(), who, Date.now());
