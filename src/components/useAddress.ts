'use client';

import { useSyncExternalStore } from 'react';
import { useSearchParams } from 'next/navigation';

// What the address says after its "?" (`e`, `peek`, `sheet`...), for anything drawn on a Page (Build 74).
//
// Reading it with Next's own hook has a price: a page kept ready-made can't know it, so Next leaves out everything around the reader
// for the browser to draw. The open entry was read that way in every Block, so no Page's saved copy had an entry in it: a search engine
// read 184 words of Items, and a phone drew the whole list itself. Here the server draws the Page as it is with nothing after the "?", and
// the browser reads the real thing as it takes over. From then on it's Next's own hook.
const NOTHING = new URLSearchParams();
const useReal = typeof window === 'undefined' ? () => NOTHING : useSearchParams;
const never = () => () => {};
const isBare = () => typeof window !== 'undefined' && !window.location.search;

/** False only on the server and while the browser takes over what the server drew. */
export const useTakenOver = () => useSyncExternalStore(never, () => true, () => false);

export function useAddress(): URLSearchParams {
  // With nothing after the "?", what the server drew is already right, so nothing's drawn a second time.
  const real = useReal(), ready = useSyncExternalStore(never, () => true, isBare);
  return ready ? real : NOTHING;
}
