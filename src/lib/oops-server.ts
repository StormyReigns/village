import 'server-only';
import type { Oops } from './oops';
import { noCounts, sendOops, visitorMay, type Counts } from './oops-send';

// The channel's address is read here and nowhere else. 'server-only' makes the build fail if the browser would ever get this file.

// One set of counts for the whole server: what hears server errors (src/instrumentation.ts) and the route are separate copies of this file.
const home = globalThis as typeof globalThis & { villageOops?: Counts };
const counts = () => (home.villageOops ??= noCounts());

export const tellOfOops = (o: Oops | null, browser: boolean) => sendOops(o, browser, {
  hook: process.env.ERRORS_DISCORD_WEBHOOK, deploy: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? '', counts: counts(),
});
export const visitorMaySend = (who: string) => visitorMay(counts(), who, Date.now());
