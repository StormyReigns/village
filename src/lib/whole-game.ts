import type { Entry, Page } from '../data/pages/types.ts';

// A game's Pages come in two halves (Build 84, docs/database-use.md, "Pages Vercel saves"): the outline, its Pages and Blocks without
// their entries, sent with the page, and the entries, which the browser asks for once (/api/entries) and keeps. Saved with each of four
// pages, the entries were most of what Vercel stored, and one changed entry wrote all of it again.

/** A game's entries, by Block. */
export type GameEntries = Record<string, Entry[]>;

/** What a page sends: the outline, and which entries go with it (null: the game has none, so there's nothing to ask for). */
export interface GameOutline { pages: Page[]; version: string | null }

export const outlinePages = (pages: Page[]): Page[] => pages.map((p) => ({ ...p, blocks: p.blocks.map((b) => ({ ...b, entries: [] })) }));
export const entriesIn = (pages: Page[]): GameEntries => Object.fromEntries(pages.flatMap((p) => p.blocks).filter((b) => b.entries.length).map((b) => [b.id, b.entries]));
/** The two halves put together. A Block newer than the entries at hand has none until they come. */
export const withEntries = (pages: Page[], entries: GameEntries): Page[] => pages.map((p) => ({ ...p, blocks: p.blocks.map((b) => ({ ...b, entries: entries[b.id] ?? [] })) }));

/** Where the entries are. The version is in the address, so an answer can be kept for good. */
export const entriesPath = (gameId: string, version: string) => `/api/entries/${encodeURIComponent(gameId)}?v=${version}`;
