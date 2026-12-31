'use client';

import { useTakenOver } from '@/components/useAddress';
import { EARLY_HANDS } from '@/lib/land';

/** Sent with a Page's lists, which are there to scroll before the scripts are (Build 74): notes that the player already has. */
export function EarlyHands() {
  return useTakenOver() ? null : <script dangerouslySetInnerHTML={{ __html: EARLY_HANDS }} />;
}
