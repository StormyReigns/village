import type { EntryContent } from '@/data/pages';
import { deviceDraft, deviceDrafts } from '@/lib/device-draft';

// A Draft being written is saved on this device as it's typed, so signing in partway
// (which leaves the page) or closing the form by accident doesn't lose it. One per entry
// (and one new entry per Block), through deviceDraft: a second fix never overwrites the first.

export interface Unsent {
  blockId: string;
  /** The entry being fixed, or none for a new entry. */
  entryId?: string;
  content: EntryContent;
  source: string;
  /** The question it answers, and the reply for the asker (docs/blocks/questions.md). */
  question?: { id: string; body: string };
  reply?: string;
  savedAt: number;
}

const kept = (gameId: string, blockId: string, entryId?: string) =>
  deviceDraft<Omit<Unsent, 'savedAt'>>({ game: gameId, kind: 'entry', block: blockId, entry: entryId ?? 'new' });

/** What was written and left unsent for this entry (or a new entry on this Block). */
export function readUnsent(gameId: string, blockId: string, entryId?: string): Unsent | null {
  const d = kept(gameId, blockId, entryId);
  const u = d.read();
  return u ? { ...u, blockId, entryId, savedAt: d.savedAt() ?? Date.now() } : null;
}

export function saveUnsent(gameId: string, u: Omit<Unsent, 'savedAt'> & { savedAt?: number }) {
  const { savedAt: _, ...rest } = u; // eslint-disable-line @typescript-eslint/no-unused-vars
  kept(gameId, u.blockId, u.entryId).save(rest);
}

export function clearUnsent(gameId: string, blockId: string, entryId?: string) {
  kept(gameId, blockId, entryId).clear();
}

/** Everything unsent in this game, newest first. */
export function listUnsent(gameId: string): Unsent[] {
  return deviceDrafts<Omit<Unsent, 'savedAt'>>(gameId, 'entry').flatMap((d) => d.about.block ? [{
    ...d.value, blockId: d.about.block, entryId: d.about.entry === 'new' ? undefined : d.about.entry, savedAt: d.savedAt,
  }] : []);
}

/** Anything worth keeping? An empty form isn't. */
export function hasWriting(c: EntryContent, source: string) {
  return Boolean(c.name.trim() || c.icon || c.videos?.length || c.description?.trim() || c.sections.some((s) => s.text.trim()) || source.trim());
}
