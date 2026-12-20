'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react';
import { readUnsent } from '@/app/g/[game]/workshop/unsent';
import { Check } from 'lucide-react';
import type { RouteOption } from '@/components/app/EntryPanel';

// The form itself is the Workshop's (EntryForm), loaded only when a fix is opened.
const FixSheetForm = dynamic(() => import('./FixSheetForm'), { ssr: false });

/**
 * "Suggest a fix" over the app (CLAUDE.md, "Workshop simplicity"): the Workshop's entry form opens as a sheet on the
 * page the player is reading, starts with "What's wrong?", and closes back to the same card with "Sent. Others will
 * check it." Pencils and "Needs ..." links on the card open it on their part. Links keep their Workshop address, so a
 * new tab (or no script) still reaches the Workshop.
 */
export function useFixSheet({ gameId, blockId, entryId, routes }: { gameId: string; blockId: string; entryId?: string; routes: RouteOption[] }) {
  // The part being fixed ('' for "What's wrong?"), or null while no fix is open. Without an entry, it adds
  // something new to the Block (its "+"), starting from a name when a link gives one.
  const [field, setField] = useState<string | null>(null);
  const [name, setName] = useState<string | undefined>();
  const [sent, setSent] = useState(false);
  // The sheet is a step in the browser's history, like an open entry (useOpenEntry) and Just built: the phone's
  // swipe-back or the browser's Back closes it, and closing it steps back. What was written is kept as it's typed
  // (unsent.ts), so Back loses nothing.
  const pushed = useRef(false);
  const open = useCallback((part = '') => {
    setSent(false);
    setField(part);
    if (!pushed.current) {
      // A fresh state object, never Next's own (see useOpenEntry), so Back closes the sheet.
      window.history.pushState({ villageFix: true }, '', window.location.href);
      pushed.current = true;
    }
  }, []);
  const shut = useCallback(() => {
    setField(null);
    if (pushed.current) { pushed.current = false; window.history.back(); }
  }, []);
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
    const u = readUnsent(gameId);
    if (!u || u.blockId !== blockId || u.entryId !== entryId) return;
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

  const sheet = field === null ? null : (
    <FixSheetForm gameId={gameId} blockId={blockId} entryId={entryId} name={name} field={field} routes={routes}
      onClose={shut} onSent={() => { shut(); setSent(true); }} />
  );
  const note = sent ? (
    <p role="status" className="mb-4 flex items-center gap-2 rounded-2xl bg-leaf-soft px-3 py-2 text-sm font-bold text-leaf">
      <Check size={16} className="shrink-0" aria-hidden="true" /> Sent. Others will check it.
    </p>
  ) : null;
  return { open, onClickCapture, sheet, note };
}
