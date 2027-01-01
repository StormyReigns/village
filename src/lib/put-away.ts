import { ownPictures } from './forum.ts';

// A message that waits for staff, or that they kept hidden after a serious report, keeps its pictures in the private place concerns use
// (docs/staff.md, "Serious reports"). Where each file belongs is read from the database, never from whoever asks.

export const PUBLIC_PLACE = 'chat-images', PRIVATE_PLACE = 'held-pictures';

export interface HeldRow {
  id: number; author_id: string | null; game_id: string | null; attachments: { path?: unknown }[] | null;
  poll?: { options?: { image?: { path?: unknown } | null }[] } | null; held_at: string | null; removed_at: string | null;
}
/** What the work needs from the server: the database and the files. Each throws when it couldn't be done. */
export interface Places {
  message: (id: number) => Promise<HeldRow | null>;
  /** Whether it was ever reported for a reason that hides a message. */
  reported: (id: number) => Promise<boolean>;
  /** The same villager's messages that are out of sight. */
  hidden: (author: string) => Promise<HeldRow[]>;
  /** Which of these pictures a concern keeps out of sight. */
  kept: (refs: string[]) => Promise<string[]>;
  /** False when there was nothing there to move, as when it was done before. */
  move: (path: string, away: boolean) => Promise<boolean>;
}

/** The pictures a message put in storage, its poll's too: its author's own only, whatever addresses it names. */
export function picturesIn(m: HeldRow): string[] {
  const all = [...(Array.isArray(m.attachments) ? m.attachments : []).map((a) => a?.path), ...(m.poll?.options ?? []).map((o) => o?.image?.path)];
  return [...new Set(ownPictures(all.filter((p): p is string => typeof p === 'string'), m.author_id, m.game_id ? [m.game_id] : ['_site', '_talk']))];
}

/** Puts a message's pictures where they belong now. Safe to ask again: what's in its place stays. Returns how many moved. */
export async function settle(id: number, at: Places): Promise<number> {
  const m = await at.message(id);
  const paths = m ? picturesIn(m) : [];
  if (!m || !paths.length || !(m.held_at || await at.reported(id))) return 0;
  const away = Boolean(m.held_at || m.removed_at);
  let go = paths;
  if (!away) {
    // Another hidden message, or a concern, may keep the same picture out of sight.
    const others = new Set((await at.hidden(m.author_id!)).filter((x) => x.id !== m.id).flatMap(picturesIn));
    const kept = new Set(await at.kept(paths.map((p) => `${PUBLIC_PLACE}/${p}`)));
    go = paths.filter((p) => !others.has(p) && !kept.has(`${PUBLIC_PLACE}/${p}`));
  }
  const moved = await Promise.all(go.map((p) => at.move(p, away)));
  return moved.filter(Boolean).length;
}
