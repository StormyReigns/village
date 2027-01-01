import { createHash, timingSafeEqual } from 'node:crypto';

const hash = (s: string) => createHash('sha256').update(s).digest();

/** Whether it's Vercel's own timer that asks (vercel.json, "crons"): it sends CRON_SECRET. Without a secret, nobody is. */
export function fromTimer(req: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  return Boolean(secret) && timingSafeEqual(hash(req.headers.get('authorization') ?? ''), hash(`Bearer ${secret}`));
}
