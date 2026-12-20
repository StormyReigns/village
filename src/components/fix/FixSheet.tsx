'use client';

import { useCallback, useEffect, useReducer, useRef, useState, type MouseEvent } from 'react';
import { readUnsent } from '@/app/g/[game]/workshop/unsent';
import { Check } from 'lucide-react';
import type { RouteOption } from '@/components/app/EntryPanel';
import { reloadWaiting } from '@/components/app/waiting';
import type { EntryContent } from '@/data/pages';

// The form itself is the Workshop's (EntryForm), kept out of the page's own code. It's fetched once the browser is
// idle after a game page shows (warmForm), so a tap on a pencil or "+" opens it without waiting on a download.
// Once here it's drawn directly, not through next/dynamic: a lazy component suspends on its first draw, and React
// then holds the sheet back for up to 300ms after that (its throttle on revealing loaded content).
type Form = typeof import('./FixSheetForm').default;
let FixSheetForm: Form | null = null;
let loading: Promise<Form> | null = null;
function loadForm() {
  loading ??= import('./FixSheetForm').then((m) => (FixSheetForm = m.default)).catch((err) => { loading = null; throw err; });
  return loading;
}
let warmed = false;
function warmForm() {
  if (warmed) return;
  warmed = true;
  const go = () => { loadForm().catch(() => { warmed = false; }); };
  if ('requestIdleCallback' in window) requestIdleCallback(go, { timeout: 5000 });
  else setTimeout(go, 2000);
}

/**
 * "Suggest a fix" over the app (CLAUDE.md, "Workshop simplicity"): the Workshop's entry form opens as a sheet on the
 * page the player is reading, starts with "What's wrong?", and closes back to the same card with "Sent. Others will
 * check it." Pencils and "Needs ..." links on the card open it on their part. Links keep their Workshop address, so a
 * new tab (or no script) still reaches the Workshop.
 */
export function useFixSheet({ gameId, blockId, entryId, routes, card, onPosted }: {
  gameId: string; blockId: string; entryId?: string; routes: RouteOption[];
  /** Edit on the card itself (Build 17): the form takes the card's place (`editor`) instead of a sheet. `path` is the
   *  slim bar's "Units › Anna". */
  card?: { path: string };
  /** On the card, after posting: the new (or replaced) update, to open as its ghost. */
  onPosted?: (draftId: string) => void;
}) {
  // Your own waiting update, when editing it (its ghost's Edit).
  const [replacing, setReplacing] = useState<{ draftId: string; content: EntryContent } | null>(null);
  // The part being fixed ('' for "What's wrong?"), or null while no fix is open. Without an entry, it adds
  // something new to the Block (its "+"), starting from a name when a link gives one.
  const [field, setField] = useState<string | null>(null);
  const [name, setName] = useState<string | undefined>();
  const [sent, setSent] = useState(false);
  // The sheet is a step in the browser's history, like an open entry (useOpenEntry) and Just built: the phone's
  // swipe-back or the browser's Back closes it, and closing it steps back. What was written is kept as it's typed
  // (unsent.ts, one per entry), so Back loses nothing.
  const pushed = useRef(false);
  useEffect(warmForm, []);
  const open = useCallback((part = '') => {
    setSent(false);
    setReplacing(null);
    setField(part);
    if (!pushed.current) {
      // A fresh state object, never Next's own (see useOpenEntry), so Back closes the sheet.
      window.history.pushState({ villageFix: true }, '', window.location.href);
      pushed.current = true;
    }
  }, []);
  const shut = useCallback(() => {
    setField(null);
    setReplacing(null);
    if (pushed.current) { pushed.current = false; window.history.back(); }
  }, []);
  /** Edits your own waiting update on the card (saved over it, not sent again). */
  const openReplace = useCallback((draftId: string, content: EntryContent) => {
    open('');
    setReplacing({ draftId, content });
  }, [open]);
  useEffect(() => {
    if (field === null) return;
    const onPop = () => { if (pushed.current) { pushed.current = false; setField(null); } };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [field]);
  // Back from signing in with Discord (the page reloads with "resume"): reopen the fix that was being written.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get('resume') !== '1') return;
    if (!readUnsent(gameId, blockId, entryId)) return;
    url.searchParams.delete('resume');
    window.history.replaceState(window.history.state, '', url);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reading the URL after hydration
    open('');
  }, [gameId, blockId, entryId, open]);

  /** On a card: a click on any of its fix links (the button, a pencil, a "Needs ..." invite) opens the sheet instead. */
  const onClickCapture = useCallback((e: MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
    const a = (e.target as HTMLElement).closest<HTMLAnchorElement>(entryId ? 'a[href*="/workshop?fix="]' : 'a[href*="/workshop?add="]');
    if (!a) return;
    const url = new URL(a.href);
    if (entryId) {
      const [b, en] = (url.searchParams.get('fix') ?? '').split('.');
      if (b !== blockId || en !== entryId) return;
    } else if (url.searchParams.get('add') !== blockId) return;
    e.preventDefault();
    e.stopPropagation();
    setName(url.searchParams.get('name') ?? undefined);
    open(url.searchParams.get('field') ?? '');
  }, [blockId, entryId, open]);

  // A tap before the idle fetch finished: fetch it now and draw the sheet when it lands. If it can't be fetched,
  // the link's own Workshop address still works.
  const [, formLoaded] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    if (field === null || FixSheetForm) return;
    let live = true;
    loadForm().then(() => live && formLoaded()).catch(() => {
      // A full load, like FixSheetForm's Resume: the sheet holds a step in the browser's history.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      if (live) window.location.assign(`/g/${gameId}/workshop?${entryId ? `fix=${blockId}.${entryId}` : `add=${blockId}`}`);
    });
    return () => { live = false; };
  }, [field, gameId, blockId, entryId]);

  const form = field === null || !FixSheetForm ? null : (
    <FixSheetForm gameId={gameId} blockId={blockId} entryId={entryId} name={name} field={field} routes={routes}
      card={entryId && card ? { path: card.path, replacing: replacing ?? undefined } : undefined}
      onClose={shut} onSent={(p) => {
        if (entryId && card && onPosted && p.draftId && !p.removal) {
          // The card goes straight to the new update's ghost, which takes over this step in the history.
          setField(null);
          setReplacing(null);
          pushed.current = false;
          onPosted(p.draftId);
        } else { shut(); setSent(true); }
        reloadWaiting(gameId);
      }} />
  );
  const inline = Boolean(entryId && card);
  const sheet = inline ? null : form;
  const note = sent ? (
    <p role="status" className="mb-4 flex items-center gap-2 rounded-2xl bg-leaf-soft px-3 py-2 text-sm font-bold text-leaf">
      <Check size={16} className="shrink-0" aria-hidden="true" /> Sent. Others will check it.
    </p>
  ) : null;
  return { open, openReplace, onClickCapture, sheet, note, editing: inline && field !== null, editor: inline ? form : null };
}
