'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { ChevronRight, Clock, Hammer, MessageCircle, Plus, X } from 'lucide-react';
import { Overlay } from '@/components/Overlay';
import { useWaitingTotal } from './waiting';
import type { NavPage } from './AppNav';

/**
 * The Home button's swipe up (Build 22, docs/home-button.md): builder tools for the Page you're on, as a sheet over the
 * app. All of it already exists elsewhere; this only gathers the ways in: the Page in the Workshop, its updates waiting
 * for votes (Build 14's data, waiting.ts), adding to one of its Blocks (the Block's own "+", so it opens over the app),
 * and the Page's talk in the Workshop's chat. On the game's home (no Page) it offers the Workshop and its chat.
 * Under reduced motion the sheet appears without sliding (`.rise` only moves with motion allowed).
 */
export default function HomeTools({ gameId, page, talkHref, onClose }: {
  gameId: string; page?: NavPage; pages: NavPage[]; talkHref: string; onClose: () => void;
}) {
  const home = `/g/${gameId}`;
  const waiting = useWaitingTotal(gameId, page ? page.blocks.map((b) => b.id) : []);
  const q = page ? `page=${encodeURIComponent(page.id)}` : '';
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose]);

  // The Block's own "+" in the page opens the add sheet over the app; without it (not drawn yet), the Workshop.
  const add = (blockId: string) => (e: React.MouseEvent) => {
    const plus = document.querySelector<HTMLAnchorElement>(`#${CSS.escape(blockId)} a[href$="workshop?add=${CSS.escape(blockId)}"]`);
    if (!plus) return;
    e.preventDefault();
    onClose();
    requestAnimationFrame(() => plus.click());
  };

  const row = 'flex items-center gap-3 rounded-2xl px-3 py-3 font-bold hover:bg-card-2';
  return (
    <Overlay onClose={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="home-tools-title" data-home-tools onClick={(e) => e.stopPropagation()}
        className="rise w-full max-w-md rounded-t-[2rem] bg-card p-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-ink shadow-soft sm:rounded-[2rem]">
        <div className="flex items-center gap-2 px-1">
          <Hammer size={18} className="shrink-0 text-leaf" aria-hidden="true" />
          <h2 id="home-tools-title" className="min-w-0 flex-1 truncate font-display text-lg">Builder tools{page ? ` · ${page.title}` : ''}</h2>
          <button type="button" onClick={onClose} aria-label="Close builder tools" className="grid size-8 place-items-center rounded-full text-muted hover:bg-card-2 hover:text-ink">
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <p className="px-1 text-xs text-muted">First version · Build 22</p>
        <nav aria-label="Builder tools" className="mt-2 grid gap-0.5">
          <Link href={`${home}/workshop${q ? `?${q}` : ''}`} onClick={onClose} className={row}>
            <Hammer size={18} aria-hidden="true" />
            <span className="flex-1">{page ? `${page.title} in the Workshop` : 'Open the Workshop'}</span>
            <ChevronRight size={16} className="text-muted" aria-hidden="true" />
          </Link>
          <Link href={`${home}/workshop?${q ? `${q}&` : ''}tab=drafts`} onClick={onClose} className={row} data-home-waiting={waiting ?? undefined}>
            <Clock size={18} aria-hidden="true" />
            <span className="flex-1">
              Waiting for votes
              <span className="block text-xs font-normal text-muted">
                {!page ? 'Updates other players sent' : waiting === null ? 'Counting…' : waiting === 0 ? 'No fixes waiting on this Page' : `${waiting} ${waiting === 1 ? 'fix' : 'fixes'} on this Page`}
              </span>
            </span>
            <ChevronRight size={16} className="text-muted" aria-hidden="true" />
          </Link>
          {page?.blocks.filter((b) => b.add).map((b) => (
            <Link key={b.id} href={`${home}/workshop?add=${b.id}`} onClick={add(b.id)} className={row}>
              <Plus size={18} aria-hidden="true" />
              <span className="flex-1">Add to {b.title}</span>
              <ChevronRight size={16} className="text-muted" aria-hidden="true" />
            </Link>
          ))}
          <Link href={talkHref} onClick={onClose} className={row}>
            <MessageCircle size={18} aria-hidden="true" />
            <span className="flex-1">
              Discussion
              <span className="block text-xs font-normal text-muted">In the Workshop&apos;s chat</span>
            </span>
            <ChevronRight size={16} className="text-muted" aria-hidden="true" />
          </Link>
        </nav>
      </div>
    </Overlay>
  );
}
