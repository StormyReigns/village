import 'server-only';
import { checkPush } from './push-check';
import { tellOfSerious, type Desk, type Waiting } from './serious';
import { serverDb } from './youtube-server';

// The reports channel's address is read here and nowhere else.

function desk(): Desk | null {
  const db = serverDb();
  return db && {
    claim: async () => { const { data, error } = await db.rpc('claim_serious'); if (error) throw new Error(error.message); return (data ?? []) as Waiting[]; },
    told: async (ids) => { const { error } = await db.rpc('serious_told', { p_ids: ids }); if (error) throw new Error(error.message); },
  };
}
/** Whether the channel can be reached, for the Admin. */
export const reportsPush = () => checkPush(process.env.REPORTS_DISCORD_WEBHOOK);
/** Only the live site tells: a preview has the same database. */
export const tellOfSeriousNow = () => (process.env.VERCEL_ENV === 'production' ? tellOfSerious({ hook: process.env.REPORTS_DISCORD_WEBHOOK, desk: desk() }) : Promise.resolve(0));
