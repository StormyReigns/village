'use client';

import { useCallback, useEffect, useState } from 'react';
import type { Page } from '@/data/pages';
import { Overlay } from '@/components/Overlay';
import { Piece } from '@/components/Piece';
import { useVillager } from '@/components/useVillager';
import type { RouteOption } from '@/components/app/EntryPanel';
import { appPagesForFix } from '@/app/actions';
import { EntryForm } from '@/app/g/[game]/workshop/EntryForm';
import { clearUnsent, readUnsent } from '@/app/g/[game]/workshop/unsent';
import { sendDraft, type NewDraft } from '@/app/g/[game]/workshop/useWorkshop';

/** Coming back from Discord's sign-in: this same page, card open, with "resume" to reopen the fix (useFixSheet). */
function backHere() {
  const url = new URL(window.location.href);
  url.searchParams.set('resume', '1');
  return url.pathname + url.search;
}

// Each game's Pages, fetched once a visit: the form suggests names from other Pages and fixes links on a rename.
const loaded = new Map<string, Page[]>();

/** The fix sheet's form (FixSheet.tsx): the Workshop's entry form, floating over the app. */
export default function FixSheetForm({ gameId, blockId, entryId, name, field, routes, onClose, onSent }: {
  gameId: string; blockId: string; entryId?: string; name?: string; field: string; routes: RouteOption[]; onClose: () => void; onSent: () => void;
}) {
  const me = useVillager();
  const [pages, setPages] = useState<Page[] | null>(() => loaded.get(gameId) ?? null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (pages) return;
    let live = true;
    appPagesForFix(gameId).then((p) => { loaded.set(gameId, p); if (live) setPages(p); }).catch(() => live && setFailed(true));
    return () => { live = false; };
  }, [gameId, pages]);
  // Picks up what was written for this same entry and left unsent.
  const [restore] = useState(() => { const u = readUnsent(gameId); return u && u.blockId === blockId && u.entryId === entryId ? u : null; });
  const postDraft = useCallback((d: NewDraft) => sendDraft(gameId, me?.id, d), [gameId, me]);

  if (!pages) {
    // The split outline is the loading look (CLAUDE.md, "Solid = built").
    return (
      <Overlay onClose={onClose}>
        <div role="dialog" aria-modal="true" aria-label={entryId ? 'Suggest a fix' : 'Add something new'} onClick={(e) => e.stopPropagation()}
          className="grid w-full max-w-lg place-items-center gap-3 rounded-t-[2rem] bg-card p-8 shadow-soft sm:rounded-[2rem]">
          {failed
            ? <p className="text-sm">Couldn&apos;t reach the village. Check your connection and try again.</p>
            : <><Piece size={48} color="var(--ink)" outline /><p className="text-sm text-muted">Opening…</p></>}
        </div>
      </Overlay>
    );
  }
  return (
    <EntryForm floating gameId={gameId} pages={pages} routes={routes} start={{ blockId, entryId, field: field || undefined, name }}
      restore={restore} me={me} postDraft={postDraft} signInNext={backHere()}
      onClose={onClose} onPosted={onSent} onDiscard={() => { clearUnsent(gameId); onClose(); }} />
  );
}
