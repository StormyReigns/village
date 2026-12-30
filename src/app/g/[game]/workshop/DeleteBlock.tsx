'use client';

import { useState } from 'react';
import type { Block, EntryContent } from '@/data/pages';
import { usedBy } from '@/lib/block-types';
import { isSheets } from '@/lib/planner';
import type { NewDraft } from './useWorkshop';

// Deleting a Block (docs/workshop.md, "Deleting a Block"): always a suggestion, a moderator's own too, since it takes something from
// everyone. Published by ship_block_removal in 20270114000000_delete_blocks.sql, which keeps everything that was in it.

type Doomed = Pick<Block, 'id' | 'type' | 'title' | 'entries' | 'tierSetup' | 'planSetup'>;

/** What a deletion's Draft carries: the Block's name and, once published, the Page it was on (the database writes that). */
export const deletionOf = (content: unknown) => content as { was?: { page?: string } };

/** What players lose sight of, and what's kept. */
function whatGoes(b: Doomed): string {
  if (isSheets(b)) return 'Players won’t find their sheets in the app while it’s gone. Their sheets are kept.';
  if (b.type === 'planner') return 'Players won’t find their party here while it’s gone. Their parties are kept.';
  if (b.type === 'tierlist') return 'Everyone’s rankings leave the app with it. They’re kept.';
  const n = b.entries.length;
  return n ? `${n === 1 ? 'The entry in it leaves' : `The ${n.toLocaleString('en-US')} entries in it leave`} the app too. ${n === 1 ? 'It’s' : 'They’re'} kept.` : 'There’s nothing in it.';
}

export function DeleteBlock({ block, blocks, postDraft, onSubmitted, onClose }: {
  block: Doomed & { page: { title: string } }; blocks: Doomed[];
  postDraft: (d: NewDraft) => Promise<{ error?: string; id?: string }>;
  onSubmitted: (draftId: string) => void; onClose: () => void;
}) {
  const [why, setWhy] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const user = usedBy(block.id, blocks);
  const send = async () => {
    if (!why.trim()) { setNote('Say why it should go, so others can check.'); return; }
    setBusy(true);
    const content: EntryContent = { name: block.title, sections: [], categories: {} };
    const res = await postDraft({ blockKey: block.id, kind: 'opinion', action: 'remove_block', title: `Delete ${block.title}`.slice(0, 120), content, source: why.trim(), theory: false });
    setBusy(false);
    if (res.error || !res.id) { setNote(/drafts_action_check/.test(res.error ?? '') ? 'Deleting is almost ready: the database needs one more update.' : res.error ?? 'Couldn’t send it. Try again in a moment.'); return; }
    onSubmitted(res.id);
  };
  return (
    <form onSubmit={(e) => { e.preventDefault(); void send(); }} className="grid gap-3">
      <h2 className="font-display text-xl leading-tight">Delete {block.title}?</h2>
      {user ? (
        <>
          <p className="text-sm"><b>{user.title}</b> works from this Block, so {user.title} has to go first.</p>
          <button type="button" onClick={onClose} className="w-fit rounded-full bg-card px-4 py-2 text-sm font-bold ring-1 ring-line hover:ring-ink">OK</button>
        </>
      ) : (
        <>
          <p className="text-sm">It’s on the {block.page.title} Page. {whatGoes(block)} It stays in the app until a moderator approves this, and they can bring it back later.</p>
          <label className="grid gap-1 text-sm font-bold">Why should it go?
            <input value={why} onChange={(e) => { setWhy(e.target.value); setNote(''); }} maxLength={300} placeholder="Added twice by mistake"
              className="min-h-11 rounded-xl bg-card px-3 text-base font-normal ring-1 ring-line outline-none placeholder:text-muted focus:ring-2 focus:ring-sky" />
          </label>
          {note && <p role="status" className="text-sm text-berry">{note}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={busy} className="btn-primary min-h-11 rounded-full px-5 text-sm font-bold disabled:opacity-60">{busy ? 'Sending…' : 'Send'}</button>
            <button type="button" onClick={onClose} className="min-h-11 rounded-full bg-card px-4 text-sm font-bold ring-1 ring-line hover:ring-ink">Keep it</button>
          </div>
        </>
      )}
    </form>
  );
}

/** Inside the Draft's card: why, and what leaves while it's still to be decided. */
export function DeleteDraftCard({ reason, block, undecided }: { reason: string | null; block?: Doomed; undecided: boolean }) {
  return (
    <div className="grid gap-1 text-sm">
      {reason && <p><span className="font-bold">Why:</span> {reason}</p>}
      {undecided && block && <p className="text-muted">{whatGoes(block)}</p>}
    </div>
  );
}
