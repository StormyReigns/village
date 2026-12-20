'use client';

import { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { EntryContent, Page } from '@/data/pages';
import { Overlay } from '@/components/Overlay';
import { Piece } from '@/components/Piece';
import { useVillager } from '@/components/useVillager';
import type { RouteOption } from '@/components/app/EntryPanel';
import { appPagesForFix } from '@/app/actions';
import { EntryForm, type Posted } from '@/app/g/[game]/workshop/EntryForm';
import type { Unsent } from '@/app/g/[game]/workshop/unsent';
import { sendDraft, type NewDraft } from '@/app/g/[game]/workshop/useWorkshop';
import { FixSeed } from './seed';

/** Coming back from Discord's sign-in: this same page, card open, with "resume" to reopen the fix (useFixSheet). */
function backHere() {
  const url = new URL(window.location.href);
  url.searchParams.set('resume', '1');
  return url.pathname + url.search;
}

// Each game's Pages, fetched once a visit: the form suggests names from other Pages and fixes links on a rename.
const loaded = new Map<string, Page[]>();

/** The fix sheet's form (FixSheet.tsx): the Workshop's entry form, floating over the app. */
export default function FixSheetForm({ gameId, blockId, entryId, name, field, routes, onClose, onSent, card }: {
  gameId: string; blockId: string; entryId?: string; name?: string; field: string; routes: RouteOption[]; onClose: () => void; onSent: (p: Posted) => void;
  /** On the card itself instead of a sheet (Build 17): the slim bar's path, and your own waiting update when editing it. */
  card?: { path: string; replacing?: { draftId: string; content: EntryContent } };
}) {
  const me = useVillager();
  // The form opens at once from the Page on screen (FixSeed), when it holds this Block; the whole game follows.
  const seed = useContext(FixSeed);
  const seeded = useMemo(() => {
    const blocks = seed?.blocks.filter((b) => b.type !== 'tierlist') ?? [];
    return seed && blocks.some((b) => b.id === blockId) ? [{ ...seed, blocks }] : null;
  }, [seed, blockId]);
  const [all, setAll] = useState<Page[] | null>(() => loaded.get(gameId) ?? null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (all) return;
    let live = true;
    appPagesForFix(gameId).then((p) => { loaded.set(gameId, p); if (live) setAll(p); }).catch(() => live && setFailed(true));
    return () => { live = false; };
  }, [gameId, all]);
  const pages = all ?? seeded;
  // What was written for this same entry and left unsent comes back by itself (EntryForm). Unsent work on another
  // entry shows as "You have unsent work on X"; Resume opens that entry's card in the app with its fix open
  // (useFixSheet's "resume"), so the player stays in the app.
  const resume = useCallback((u: Unsent) => {
    for (const page of pages ?? []) {
      const block = page.blocks.find((b) => b.id === u.blockId);
      if (!block) continue;
      const entry = u.entryId ? block.entries.find((e) => e.id === u.entryId) : undefined;
      if (u.entryId && !entry) return;
      // The Page's own address with the card open (?e=), as signing in comes back to (backHere): a share address
      // rewrites itself on arrival and would drop "resume". A full load: this sheet holds a step in the browser's
      // history (useFixSheet), which a client-side move would leave behind, open, on the card it came from.
      const at = new URLSearchParams(entry ? { e: `${block.id}.${entry.id}`, resume: '1' } : { resume: '1' });
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign(`/g/${gameId}/${page.id}?${at}`);
      return;
    }
  }, [pages, gameId]);
  const postDraft = useCallback((d: NewDraft) => sendDraft(gameId, me?.id, d), [gameId, me]);

  if (!pages && card) {
    return (
      <div className="grid place-items-center gap-3 rounded-2xl p-8 ring-1 ring-line">
        {failed
          ? <p className="text-sm">Couldn&apos;t reach the village. Check your connection and try again.</p>
          : <><Piece size={40} color="var(--ink)" outline /><p className="text-sm text-muted">Opening…</p></>}
      </div>
    );
  }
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
    <EntryForm floating={!card} card={card} gameId={gameId} pages={pages} linksReady={Boolean(all) || failed} routes={routes} start={{ blockId, entryId, field: field || undefined, name }}
      me={me} postDraft={postDraft} signInNext={backHere()} onResume={resume}
      onClose={onClose} onPosted={onSent} onDiscard={onClose} />
  );
}
