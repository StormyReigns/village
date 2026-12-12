'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import type { Block, Entry, Page } from '@/data/pages';
import { sharePath } from '@/data/pages/links';
import { blockVersion, entryVersion, isStale, withVersion } from '@/lib/share-version';

// Share links end in ?v=<content version> (src/lib/share-version.ts). Most versions come straight
// from the Block's data; a Tier list's comes from its community tallies, which load after the page,
// so the Tier list publishes it here and the Block's header (its Share button) reads it.

const versions = new Map<string, string>();
const listeners = new Set<() => void>();

/** A Tier list says its current version (null while loading). */
export function publishVersion(key: string, v: string | null) {
  if ((versions.get(key) ?? null) === v) return;
  if (v) versions.set(key, v); else versions.delete(key);
  listeners.forEach((f) => f());
}

export function usePublishedVersion(key: string): string | null {
  return useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => { listeners.delete(cb); }; },
    () => versions.get(key) ?? null,
    () => null,
  );
}

export const tierKey = (gameId: string, blockId: string) => `${gameId}/${blockId}`;

/** A Block's share version: a Tier list's from its tallies (once loaded), any other from its entries. */
export function useBlockVersion(gameId: string, block: Block): string | null {
  const tier = usePublishedVersion(tierKey(gameId, block.id));
  return block.type === 'tierlist' ? tier : blockVersion(block);
}

/** An entry's share path with its version on the end. */
export const entrySharePath = (gameId: string, page: Page, block: Block, entry: Entry) => withVersion(sharePath(gameId, page, block, entry), entryVersion(entry));

// The address the visitor arrived at, kept as soon as this code loads: the page tidies its address
// (/units/units?v=… becomes /units#units) before any effect could read it.
const arrived = typeof window === 'undefined' ? null : { path: decodeURIComponent(window.location.pathname), v: new URLSearchParams(window.location.search).get('v') };

/** The arrival path and ?v=, read once the page is in the browser (pages are prerendered). */
function useLinkVersion() {
  const [link, setLink] = useState<{ path: string; v: string | null } | null>(null);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- reading the address after hydration
  useEffect(() => { setLink(arrived); }, []);
  return link;
}

/**
 * True when this page was opened from a share link to this Block (or one of its entries) whose
 * version is older than what's here now: the content changed since the link was shared.
 */
export function useUpdatedSince(gameId: string, page: Page, block: Block, current: string | null): boolean {
  const link = useLinkVersion();
  if (!link?.v) return false;
  if (link.path === sharePath(gameId, page, block)) return isStale(link.v, current);
  const entry = block.entries.find((e) => sharePath(gameId, page, block, e) === link.path);
  return entry ? isStale(link.v, entryVersion(entry)) : false;
}
