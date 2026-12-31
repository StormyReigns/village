// What the page on screen already has, for the live cards in it (Build 77, docs/forums.md, "Fewer trips"). A game's forum comes with the
// game's Pages, Blocks and entries, and loads its newest updates itself: a line about one of them needn't ask the database again.
import type { Block, Entry, Page } from '../data/pages/types.ts';
import { entryThread } from './threads.ts';

/** As long as any answer about a card is kept (linked.ts): after this the database is asked, as ever. */
export const OFFER_MS = 30_000;

/** Someone, as a line names them. */
export interface OfferedPerson { id: string; name: string; username: string; avatarUrl?: string | null }
export interface OfferedDraft { id: string; cardId: string | null; blockKey: string; title: string; action?: string; status: string; baseRevision: number | null }
/** What loads after the page: empty when it couldn't be read. */
export interface OfferedTalk { drafts: OfferedDraft[]; people: OfferedPerson[] }
export interface Spot { page: Page; block: Block; entry: Entry }

/** A Block as one is read on its own: without its entries. */
const bare = (block: Block): Block => ({ ...block, entries: [] });

export class PageOffer {
  private cards = new Map<string, Spot>();
  private blocks = new Map<string, { page: Page; block: Block }>();
  readonly at: number;
  readonly game: string;
  readonly talk: Promise<OfferedTalk>;
  constructor(game: string, pages: Page[], talk: Promise<OfferedTalk>, at = Date.now()) {
    this.game = game; this.talk = talk; this.at = at;
    for (const whole of pages) {
      const page = { ...whole, blocks: whole.blocks.map(bare) };
      whole.blocks.forEach((b, i) => {
        this.blocks.set(b.id, { page, block: page.blocks[i] });
        for (const entry of b.entries) this.cards.set(entryThread(b.id, entry), { page, block: { ...page.blocks[i], entries: [entry] }, entry });
      });
    }
  }
  /** For this game, and still young enough. */
  good = (game: string, now = Date.now()) => game === this.game && now - this.at < OFFER_MS;
  /** An update of the page's that has gone live. One still open when they loaded may have gone live since, and the line that says so asks here: that's for the database. */
  shipped = async (id: string) => (await this.talk).drafts.find((d) => d.id === id && d.status === 'stable') ?? null;
  block = (id: string) => this.blocks.get(id) ?? null;
  /** An entry by its chat's key. `after`: only one newer than this version of it, since the page may be a little older than the news about it. */
  entry(key: string, after?: number | null): Spot | null {
    const e = this.cards.get(key);
    return e && (after === undefined || (e.entry.ref?.revision ?? 0) > (after ?? 0)) ? e : null;
  }
}
