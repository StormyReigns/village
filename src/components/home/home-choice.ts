import { HOME_COOKIE, HOME_DEFAULT, type HomeKind } from '@/lib/home-switch';

/** Which front page this browser shows at "/" (the staff menu's switch, Build 37). Only in the browser. */
export function chosenHome(): HomeKind {
  const kept = document.cookie.split('; ').find((c) => c.startsWith(`${HOME_COOKIE}=`))?.split('=')[1];
  return kept === 'old' || kept === 'new' ? kept : HOME_DEFAULT;
}

/** Keeps the choice in a cookie, which the address rules read (home-switch.ts), and opens it afresh. */
export function setHome(kind: HomeKind) {
  document.cookie = `${HOME_COOKIE}=${kind}; path=/; max-age=${kind === HOME_DEFAULT ? 0 : 31536000}; samesite=lax`;
  // A whole new visit, on purpose: the pages this one has read ahead are the other home's.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign('/');
}
