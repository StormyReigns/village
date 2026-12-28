// Whether live was asked for, and whether an address is on this PC (docs/local-database.md). Only answers questions: closing the
// door is only-local.mjs.
export const live = process.env.VILLAGE_LIVE === 'yes';

/** This PC, by any of its names: localhost, or a home network's number. */
export function isLocal(address) {
  let host;
  try { host = new URL(address).hostname; } catch { return false; }
  return /^(localhost|127\.\d+\.\d+\.\d+|\[::1\]|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)$/.test(host);
}
