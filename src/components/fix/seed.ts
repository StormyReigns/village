'use client';

import { createContext } from 'react';
import type { Page } from '@/data/pages';

/**
 * What a fix sheet can open from at once (FixSheetForm): the Page being read, or a peeked entry's Page with just its
 * Block. The rest of the game's Pages (for link fixes on a rename and name suggestions) follow from the server while
 * the form is already open, so a tap on a pencil or "+" never waits on the network.
 */
export const FixSeed = createContext<Page | null>(null);
