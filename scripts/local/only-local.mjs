// Live only on purpose (docs/local-database.md). Everything run on this PC uses the database on this PC. The live one is reached
// only through the commands named ":live", which read .env.live, and that file is the one place that says VILLAGE_LIVE=yes.
//
// Loading this file also closes the door: without VILLAGE_LIVE, this program can't look up any Supabase project's address, so a
// forgotten setting fails with words instead of quietly asking the live database.
import dns from 'node:dns';
import { networkInterfaces } from 'node:os';
import { isLocal, live } from './is-local.mjs';

export { isLocal, live };

/** Stops unless the address is on this PC, or live was asked for. `what`: what was about to run. */
export function onlyLocal(address, what) {
  if (live || isLocal(address)) return;
  throw new Error(`${what} would use ${address || 'no address at all'}, which isn't on this PC. For the live site, use the command that ends in ":live" (docs/local-database.md).`);
}

/** This PC's address on the home network, for the phone. Null with no network. */
export function lanAddress() {
  const all = Object.entries(networkInterfaces()).filter(([name]) => !/vethernet|wsl|docker|virtual|loopback|tailscale|vpn/i.test(name))
    .flatMap(([name, list]) => list.filter((a) => a.family === 'IPv4' && !a.internal && isLocal(`http://${a.address}`)).map((a) => ({ name, address: a.address })));
  return (all.find((a) => /wi-?fi|wlan/i.test(a.name)) ?? all[0])?.address ?? null;
}

const LIVE_DATABASE = /(^|\.)supabase\.(co|com|in|net)$/i;
if (!live && !dns.lookup.village) {
  const real = dns.lookup, realAsync = dns.promises.lookup;
  const refuse = (host) => Object.assign(new Error(`${host} is the live database. This ran without VILLAGE_LIVE=yes, so it was stopped (docs/local-database.md).`), { code: 'ENOTLOCAL' });
  dns.lookup = Object.assign((host, options, done) => {
    if (LIVE_DATABASE.test(host)) return process.nextTick(typeof options === 'function' ? options : done, refuse(host));
    return real(host, options, done);
  }, { village: true });
  dns.promises.lookup = async (host, options) => { if (LIVE_DATABASE.test(host)) throw refuse(host); return realAsync(host, options); };
}
